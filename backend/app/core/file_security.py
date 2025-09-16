"""
File upload security utilities with virus scanning and validation.
"""
import os
import magic
import hashlib
import tempfile
import filetype
from typing import Optional, List, Dict, Tuple
from pathlib import Path
import pyclamd
import aiofiles
from fastapi import UploadFile, HTTPException, status
from loguru import logger
from PIL import Image, ExifTags
import cv2
import numpy as np

from .config import settings


class FileSecurityError(Exception):
    """Base exception for file security errors."""
    pass


class VirusScanError(FileSecurityError):
    """Exception raised when virus scanning fails."""
    pass


class FileValidationError(FileSecurityError):
    """Exception raised when file validation fails."""
    pass


class FileUploadSecurity:
    """
    Comprehensive file upload security with virus scanning, type validation,
    content sanitization, and metadata stripping.
    """

    # Maximum file sizes by type (in bytes)
    MAX_FILE_SIZES = {
        'image': 20 * 1024 * 1024,  # 20MB for images
        'vector': 10 * 1024 * 1024,  # 10MB for vector files
        'document': 50 * 1024 * 1024,  # 50MB for documents
    }

    # Allowed MIME types by category
    ALLOWED_MIME_TYPES = {
        'image': {
            'image/jpeg', 'image/png', 'image/gif', 'image/bmp',
            'image/webp', 'image/tiff', 'image/svg+xml'
        },
        'vector': {
            'image/svg+xml', 'application/pdf', 'application/postscript',
            'application/dxf', 'application/dwg'
        },
        'document': {
            'application/pdf', 'text/plain', 'application/json'
        }
    }

    # File extensions by category
    ALLOWED_EXTENSIONS = {
        'image': {'.jpg', '.jpeg', '.png', '.gif', '.bmp', '.webp', '.tiff', '.svg'},
        'vector': {'.svg', '.pdf', '.eps', '.dxf', '.dwg'},
        'document': {'.pdf', '.txt', '.json'}
    }

    # Dangerous file signatures to block
    DANGEROUS_SIGNATURES = [
        b'\x4d\x5a',  # PE executable
        b'\x7f\x45\x4c\x46',  # ELF executable
        b'#!/bin/',  # Shell script
        b'<?php',  # PHP script
        b'<script',  # JavaScript
        b'javascript:',  # JavaScript URL
        b'vbscript:',  # VBScript URL
    ]

    def __init__(self):
        """Initialize file security scanner."""
        self.clamd_client = None
        self._init_clamav()

    def _init_clamav(self) -> None:
        """Initialize ClamAV daemon connection."""
        try:
            # Try to connect to ClamAV daemon
            self.clamd_client = pyclamd.ClamdUnixSocket()
            if not self.clamd_client.ping():
                # Try TCP connection if Unix socket fails
                self.clamd_client = pyclamd.ClamdNetworkSocket()
                if not self.clamd_client.ping():
                    logger.warning("ClamAV daemon not available, virus scanning disabled")
                    self.clamd_client = None
                else:
                    logger.info("Connected to ClamAV via TCP")
            else:
                logger.info("Connected to ClamAV via Unix socket")
        except Exception as e:
            logger.warning(f"Failed to initialize ClamAV: {e}")
            self.clamd_client = None

    async def scan_file(self, file: UploadFile, file_category: str = 'image') -> Dict[str, any]:
        """
        Comprehensive file security scan including virus scanning and validation.

        Args:
            file: The uploaded file to scan
            file_category: Category of file ('image', 'vector', 'document')

        Returns:
            Dict containing scan results and file metadata

        Raises:
            FileValidationError: If file fails validation
            VirusScanError: If virus is detected or scan fails
        """
        # Create temporary file for processing
        with tempfile.NamedTemporaryFile(delete=False) as temp_file:
            try:
                # Read file content
                content = await file.read()
                temp_file.write(content)
                temp_file.flush()

                # Reset file position
                await file.seek(0)

                # Perform comprehensive validation
                scan_result = await self._comprehensive_scan(
                    temp_file.name,
                    file.filename or 'unknown',
                    content,
                    file_category
                )

                return scan_result

            finally:
                # Clean up temporary file
                try:
                    os.unlink(temp_file.name)
                except OSError:
                    pass

    async def _comprehensive_scan(
        self,
        file_path: str,
        filename: str,
        content: bytes,
        file_category: str
    ) -> Dict[str, any]:
        """Perform comprehensive file security scan."""

        scan_result = {
            'filename': filename,
            'file_size': len(content),
            'file_category': file_category,
            'mime_type': None,
            'file_hash': hashlib.sha256(content).hexdigest(),
            'is_safe': False,
            'warnings': [],
            'metadata': {}
        }

        # 1. File size validation
        await self._validate_file_size(len(content), file_category, scan_result)

        # 2. File extension validation
        await self._validate_file_extension(filename, file_category, scan_result)

        # 3. MIME type detection and validation
        await self._validate_mime_type(file_path, content, file_category, scan_result)

        # 4. Content signature validation
        await self._validate_file_signature(content, scan_result)

        # 5. Virus scanning
        await self._virus_scan(file_path, scan_result)

        # 6. Content-specific validation
        await self._validate_file_content(file_path, content, file_category, scan_result)

        # 7. Metadata extraction and sanitization
        await self._extract_and_sanitize_metadata(file_path, file_category, scan_result)

        # Set final safety status
        scan_result['is_safe'] = len(scan_result['warnings']) == 0

        return scan_result

    async def _validate_file_size(self, file_size: int, file_category: str, scan_result: Dict) -> None:
        """Validate file size against category limits."""
        max_size = self.MAX_FILE_SIZES.get(file_category, settings.MAX_UPLOAD_SIZE)

        if file_size > max_size:
            scan_result['warnings'].append(
                f"File size {file_size} exceeds maximum {max_size} for {file_category}"
            )

        if file_size == 0:
            scan_result['warnings'].append("File is empty")

    async def _validate_file_extension(self, filename: str, file_category: str, scan_result: Dict) -> None:
        """Validate file extension against allowed extensions."""
        file_ext = Path(filename).suffix.lower()
        allowed_exts = self.ALLOWED_EXTENSIONS.get(file_category, set())

        if file_ext not in allowed_exts:
            scan_result['warnings'].append(
                f"File extension '{file_ext}' not allowed for {file_category}"
            )

    async def _validate_mime_type(
        self,
        file_path: str,
        content: bytes,
        file_category: str,
        scan_result: Dict
    ) -> None:
        """Validate MIME type using multiple methods."""

        # Use python-magic for MIME type detection
        try:
            mime_type = magic.from_file(file_path, mime=True)
            scan_result['mime_type'] = mime_type
        except Exception as e:
            logger.warning(f"Failed to detect MIME type with magic: {e}")

        # Use filetype as backup
        try:
            kind = filetype.guess(content)
            if kind:
                backup_mime = kind.mime
                if not scan_result['mime_type']:
                    scan_result['mime_type'] = backup_mime
                elif scan_result['mime_type'] != backup_mime:
                    scan_result['warnings'].append(
                        f"MIME type mismatch: magic={scan_result['mime_type']}, filetype={backup_mime}"
                    )
        except Exception as e:
            logger.warning(f"Failed to detect MIME type with filetype: {e}")

        # Validate against allowed MIME types
        if scan_result['mime_type']:
            allowed_mimes = self.ALLOWED_MIME_TYPES.get(file_category, set())
            if scan_result['mime_type'] not in allowed_mimes:
                scan_result['warnings'].append(
                    f"MIME type '{scan_result['mime_type']}' not allowed for {file_category}"
                )

    async def _validate_file_signature(self, content: bytes, scan_result: Dict) -> None:
        """Validate file signature against dangerous patterns."""

        # Check for dangerous file signatures
        for signature in self.DANGEROUS_SIGNATURES:
            if content.startswith(signature) or signature in content[:1024]:
                scan_result['warnings'].append(
                    f"Dangerous file signature detected: {signature.hex()}"
                )

        # Check for embedded scripts in various formats
        content_lower = content.lower()
        dangerous_patterns = [
            b'<script', b'javascript:', b'vbscript:', b'onload=', b'onerror=',
            b'eval(', b'document.write', b'unescape(', b'fromcharcode('
        ]

        for pattern in dangerous_patterns:
            if pattern in content_lower:
                scan_result['warnings'].append(
                    f"Potentially dangerous script pattern detected: {pattern.decode('utf-8', errors='ignore')}"
                )

    async def _virus_scan(self, file_path: str, scan_result: Dict) -> None:
        """Perform virus scanning using ClamAV."""

        if not self.clamd_client:
            scan_result['warnings'].append("Virus scanning unavailable - ClamAV not connected")
            return

        try:
            # Scan file for viruses
            scan_result_clamd = self.clamd_client.scan_file(file_path)

            if scan_result_clamd:
                # Virus detected
                virus_name = scan_result_clamd[file_path][1] if file_path in scan_result_clamd else 'Unknown'
                scan_result['warnings'].append(f"Virus detected: {virus_name}")
                logger.warning(f"Virus detected in uploaded file: {virus_name}")
            else:
                # File is clean
                logger.debug("File passed virus scan")

        except Exception as e:
            logger.error(f"Virus scanning failed: {e}")
            scan_result['warnings'].append(f"Virus scan failed: {str(e)}")

    async def _validate_file_content(
        self,
        file_path: str,
        content: bytes,
        file_category: str,
        scan_result: Dict
    ) -> None:
        """Perform content-specific validation based on file category."""

        if file_category == 'image':
            await self._validate_image_content(file_path, scan_result)
        elif file_category == 'vector':
            await self._validate_vector_content(content, scan_result)
        elif file_category == 'document':
            await self._validate_document_content(content, scan_result)

    async def _validate_image_content(self, file_path: str, scan_result: Dict) -> None:
        """Validate image file content and structure."""

        try:
            # Validate with PIL
            with Image.open(file_path) as img:
                # Verify image can be loaded
                img.verify()

                # Reopen for further processing (verify() closes the image)
                with Image.open(file_path) as img2:
                    scan_result['metadata']['image_format'] = img2.format
                    scan_result['metadata']['image_mode'] = img2.mode
                    scan_result['metadata']['image_size'] = img2.size

                    # Check for reasonable image dimensions
                    width, height = img2.size
                    if width > 20000 or height > 20000:
                        scan_result['warnings'].append(
                            f"Image dimensions very large: {width}x{height}"
                        )

                    if width * height > 100_000_000:  # 100 megapixels
                        scan_result['warnings'].append(
                            "Image has excessive pixel count"
                        )

        except Exception as e:
            scan_result['warnings'].append(f"Invalid image file: {str(e)}")

        # Additional validation with OpenCV for supported formats
        try:
            img_array = cv2.imread(file_path)
            if img_array is not None:
                # Check for reasonable image properties
                if len(img_array.shape) not in [2, 3]:
                    scan_result['warnings'].append("Invalid image array dimensions")

        except Exception as e:
            logger.debug(f"OpenCV validation failed (may be normal): {e}")

    async def _validate_vector_content(self, content: bytes, scan_result: Dict) -> None:
        """Validate vector file content."""

        # For SVG files, check for dangerous elements
        if scan_result.get('mime_type') == 'image/svg+xml':
            content_str = content.decode('utf-8', errors='ignore').lower()

            dangerous_svg_elements = [
                '<script', '<object', '<embed', '<iframe', '<link',
                'javascript:', 'data:text/html', 'xlink:href="data:'
            ]

            for element in dangerous_svg_elements:
                if element in content_str:
                    scan_result['warnings'].append(
                        f"Dangerous SVG element detected: {element}"
                    )

    async def _validate_document_content(self, content: bytes, scan_result: Dict) -> None:
        """Validate document file content."""

        # Check for reasonable text content
        try:
            if scan_result.get('mime_type') == 'text/plain':
                text = content.decode('utf-8')
                if len(text) == 0:
                    scan_result['warnings'].append("Empty text document")

        except UnicodeDecodeError:
            scan_result['warnings'].append("Invalid text encoding")

    async def _extract_and_sanitize_metadata(
        self,
        file_path: str,
        file_category: str,
        scan_result: Dict
    ) -> None:
        """Extract file metadata and check for sensitive information."""

        if file_category == 'image':
            try:
                with Image.open(file_path) as img:
                    exif_data = img.getexif()

                    if exif_data:
                        sensitive_tags = []
                        location_tags = [
                            'GPSInfo', 'GPS GPSLatitudeRef', 'GPS GPSLatitude',
                            'GPS GPSLongitudeRef', 'GPS GPSLongitude'
                        ]

                        for tag_id, value in exif_data.items():
                            tag_name = ExifTags.TAGS.get(tag_id, tag_id)

                            # Check for location data
                            if any(loc_tag in str(tag_name) for loc_tag in location_tags):
                                sensitive_tags.append(tag_name)

                        if sensitive_tags:
                            scan_result['warnings'].append(
                                f"Sensitive metadata detected: {', '.join(sensitive_tags)}"
                            )
                            scan_result['metadata']['has_sensitive_exif'] = True

                        scan_result['metadata']['exif_tags_count'] = len(exif_data)

            except Exception as e:
                logger.debug(f"EXIF extraction failed: {e}")

    async def sanitize_file(self, file_path: str, file_category: str) -> str:
        """
        Sanitize file by removing metadata and potentially dangerous content.

        Args:
            file_path: Path to the file to sanitize
            file_category: Category of the file

        Returns:
            Path to the sanitized file
        """

        if file_category == 'image':
            return await self._sanitize_image(file_path)
        elif file_category == 'vector' and file_path.lower().endswith('.svg'):
            return await self._sanitize_svg(file_path)
        else:
            # For other file types, return original (no sanitization implemented)
            return file_path

    async def _sanitize_image(self, file_path: str) -> str:
        """Sanitize image by removing EXIF data and other metadata."""

        try:
            # Create sanitized file path
            sanitized_path = file_path + '.sanitized'

            with Image.open(file_path) as img:
                # Create new image without metadata
                sanitized_img = Image.new(img.mode, img.size)
                sanitized_img.putdata(list(img.getdata()))

                # Save without metadata
                sanitized_img.save(sanitized_path, format=img.format)

            return sanitized_path

        except Exception as e:
            logger.error(f"Image sanitization failed: {e}")
            return file_path

    async def _sanitize_svg(self, file_path: str) -> str:
        """Sanitize SVG by removing potentially dangerous elements."""

        try:
            sanitized_path = file_path + '.sanitized'

            async with aiofiles.open(file_path, 'r', encoding='utf-8') as f:
                content = await f.read()

            # Remove dangerous elements (basic sanitization)
            dangerous_elements = [
                r'<script[^>]*>.*?</script>',
                r'<object[^>]*>.*?</object>',
                r'<embed[^>]*>.*?</embed>',
                r'<iframe[^>]*>.*?</iframe>',
                r'javascript:',
                r'data:text/html'
            ]

            import re
            for pattern in dangerous_elements:
                content = re.sub(pattern, '', content, flags=re.IGNORECASE | re.DOTALL)

            async with aiofiles.open(sanitized_path, 'w', encoding='utf-8') as f:
                await f.write(content)

            return sanitized_path

        except Exception as e:
            logger.error(f"SVG sanitization failed: {e}")
            return file_path


# Global file security instance
file_security = FileUploadSecurity()


async def secure_file_upload(
    file: UploadFile,
    file_category: str = 'image',
    auto_sanitize: bool = True
) -> Tuple[Dict[str, any], Optional[str]]:
    """
    Secure file upload with comprehensive validation and optional sanitization.

    Args:
        file: The uploaded file
        file_category: Category of file ('image', 'vector', 'document')
        auto_sanitize: Whether to automatically sanitize the file

    Returns:
        Tuple of (scan_result, sanitized_file_path)

    Raises:
        HTTPException: If file is not safe for upload
    """

    # Perform security scan
    scan_result = await file_security.scan_file(file, file_category)

    # Check if file is safe
    if not scan_result['is_safe']:
        logger.warning(f"Unsafe file upload blocked: {scan_result['filename']} - {scan_result['warnings']}")
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={
                'error': 'File upload rejected',
                'warnings': scan_result['warnings'],
                'file_hash': scan_result['file_hash']
            }
        )

    sanitized_path = None
    if auto_sanitize and scan_result.get('metadata', {}).get('has_sensitive_exif'):
        # Create temporary file for sanitization
        with tempfile.NamedTemporaryFile(delete=False, suffix=Path(file.filename or 'temp').suffix) as temp_file:
            content = await file.read()
            temp_file.write(content)
            temp_file.flush()

            sanitized_path = await file_security.sanitize_file(temp_file.name, file_category)

            # Reset file position
            await file.seek(0)

    return scan_result, sanitized_path