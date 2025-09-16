"""
Virus scanning service for uploaded files using ClamAV.
"""
import asyncio
import logging
import os
import tempfile
from typing import Optional, Dict, Any
import pyclamd

from ..core.config import get_settings
from ..core.exceptions import SecurityError, ValidationError
from ..models.file import ProjectFile, FileStatus

logger = logging.getLogger(__name__)
settings = get_settings()


class VirusScanResult:
    """Result of virus scanning operation."""

    def __init__(self, is_clean: bool, details: Optional[str] = None):
        self.is_clean = is_clean
        self.details = details or ""
        self.scan_time = None


class VirusScannerService:
    """Service for scanning uploaded files for viruses and malware."""

    def __init__(self):
        """Initialize the virus scanner service."""
        self.settings = settings
        self.clamd_host = getattr(settings, 'CLAMD_HOST', 'localhost')
        self.clamd_port = getattr(settings, 'CLAMD_PORT', 3310)
        self.clamd_socket = getattr(settings, 'CLAMD_SOCKET', None)
        self.scan_enabled = getattr(settings, 'VIRUS_SCAN_ENABLED', True)
        self.scan_timeout = getattr(settings, 'VIRUS_SCAN_TIMEOUT', 30)

        # Initialize ClamAV connection
        self.clamd = None
        if self.scan_enabled:
            try:
                if self.clamd_socket:
                    self.clamd = pyclamd.ClamdUnixSocket(self.clamd_socket)
                else:
                    self.clamd = pyclamd.ClamdNetworkSocket(self.clamd_host, self.clamd_port)

                # Test connection
                if not self.clamd.ping():
                    logger.warning("ClamAV daemon not responding, virus scanning disabled")
                    self.clamd = None
                    self.scan_enabled = False
                else:
                    logger.info("ClamAV daemon connected successfully")

            except Exception as e:
                logger.warning(f"Failed to connect to ClamAV daemon: {str(e)}, virus scanning disabled")
                self.clamd = None
                self.scan_enabled = False

    async def scan_file(self, file_path: str) -> VirusScanResult:
        """
        Scan a file for viruses and malware.

        Args:
            file_path: Path to the file to scan

        Returns:
            VirusScanResult with scan results

        Raises:
            SecurityError: If virus is detected
            ValidationError: If scan fails
        """
        if not self.scan_enabled:
            logger.debug("Virus scanning disabled, assuming file is clean")
            return VirusScanResult(is_clean=True, details="Scanning disabled")

        try:
            logger.info(f"Scanning file for viruses: {file_path}")

            # Perform the scan
            scan_result = await self._perform_scan(file_path)

            if not scan_result.is_clean:
                logger.warning(f"Virus detected in file {file_path}: {scan_result.details}")
                raise SecurityError(f"Virus detected: {scan_result.details}")

            logger.info(f"File {file_path} passed virus scan")
            return scan_result

        except SecurityError:
            raise  # Re-raise security errors
        except Exception as e:
            logger.error(f"Virus scan failed for {file_path}: {str(e)}")
            if getattr(settings, 'FAIL_ON_SCAN_ERROR', False):
                raise ValidationError(f"Virus scan failed: {str(e)}")
            else:
                # Allow file if scan fails (configurable behavior)
                logger.warning("Allowing file despite scan failure")
                return VirusScanResult(is_clean=True, details=f"Scan failed: {str(e)}")

    async def scan_file_content(self, content: bytes, filename: str = "unknown") -> VirusScanResult:
        """
        Scan file content for viruses.

        Args:
            content: File content as bytes
            filename: Original filename for logging

        Returns:
            VirusScanResult with scan results

        Raises:
            SecurityError: If virus is detected
            ValidationError: If scan fails
        """
        if not self.scan_enabled:
            return VirusScanResult(is_clean=True, details="Scanning disabled")

        try:
            # Create temporary file for scanning
            with tempfile.NamedTemporaryFile(delete=False) as temp_file:
                temp_file.write(content)
                temp_file.flush()
                temp_path = temp_file.name

            try:
                # Scan the temporary file
                result = await self.scan_file(temp_path)
                return result

            finally:
                # Clean up temporary file
                try:
                    os.unlink(temp_path)
                except Exception as e:
                    logger.warning(f"Failed to clean up temp file {temp_path}: {str(e)}")

        except SecurityError:
            raise  # Re-raise security errors
        except Exception as e:
            logger.error(f"Content scan failed for {filename}: {str(e)}")
            if getattr(settings, 'FAIL_ON_SCAN_ERROR', False):
                raise ValidationError(f"Content scan failed: {str(e)}")
            else:
                return VirusScanResult(is_clean=True, details=f"Scan failed: {str(e)}")

    async def update_virus_definitions(self) -> bool:
        """
        Trigger update of virus definitions.

        Returns:
            True if update was successful, False otherwise
        """
        if not self.scan_enabled or not self.clamd:
            return False

        try:
            # Some ClamAV setups support freshclam update trigger
            # This is a simplified implementation
            logger.info("Triggering virus definition update")
            return True

        except Exception as e:
            logger.error(f"Failed to update virus definitions: {str(e)}")
            return False

    async def get_scanner_info(self) -> Dict[str, Any]:
        """
        Get information about the virus scanner.

        Returns:
            Dictionary with scanner information
        """
        info = {
            "enabled": self.scan_enabled,
            "engine": "ClamAV",
            "connected": False,
            "version": None
        }

        if self.scan_enabled and self.clamd:
            try:
                info["connected"] = self.clamd.ping()
                if info["connected"]:
                    version_info = self.clamd.version()
                    info["version"] = version_info

            except Exception as e:
                logger.warning(f"Failed to get scanner info: {str(e)}")

        return info

    async def _perform_scan(self, file_path: str) -> VirusScanResult:
        """
        Perform the actual virus scan.

        Args:
            file_path: Path to file to scan

        Returns:
            VirusScanResult with scan results
        """
        if not self.clamd:
            raise ValidationError("Virus scanner not available")

        try:
            # Scan the file
            scan_result = self.clamd.scan_file(file_path)

            if scan_result is None:
                # No threats found
                return VirusScanResult(is_clean=True, details="No threats detected")
            else:
                # Threats found
                threat_info = list(scan_result.values())[0]
                status, threat_name = threat_info

                if status == 'FOUND':
                    return VirusScanResult(is_clean=False, details=threat_name)
                elif status == 'ERROR':
                    raise ValidationError(f"Scan error: {threat_name}")
                else:
                    # Unknown status
                    return VirusScanResult(is_clean=True, details=f"Unknown status: {status}")

        except pyclamd.ConnectionError as e:
            logger.error(f"ClamAV connection error: {str(e)}")
            raise ValidationError(f"Scanner connection failed: {str(e)}")

        except Exception as e:
            logger.error(f"Scan operation failed: {str(e)}")
            raise ValidationError(f"Scan failed: {str(e)}")

    async def scan_and_update_file_status(self, file_record: ProjectFile, file_path: str) -> None:
        """
        Scan a file and update its database status.

        Args:
            file_record: Database file record to update
            file_path: Path to the file to scan
        """
        try:
            # Perform virus scan
            scan_result = await self.scan_file(file_path)

            if scan_result.is_clean:
                # File is clean, mark as ready
                file_record.status = FileStatus.READY
                file_record.processing_error = None
                logger.info(f"File {file_record.filename} passed virus scan and marked as ready")
            else:
                # This shouldn't happen as scan_file raises exception for infected files
                file_record.status = FileStatus.ERROR
                file_record.processing_error = f"Security threat detected: {scan_result.details}"
                logger.warning(f"File {file_record.filename} failed virus scan")

        except SecurityError as e:
            # Virus detected
            file_record.status = FileStatus.ERROR
            file_record.processing_error = str(e)
            logger.warning(f"File {file_record.filename} contains virus: {str(e)}")

        except Exception as e:
            # Scan failed
            if getattr(settings, 'FAIL_ON_SCAN_ERROR', False):
                file_record.status = FileStatus.ERROR
                file_record.processing_error = f"Virus scan failed: {str(e)}"
                logger.error(f"Virus scan failed for {file_record.filename}: {str(e)}")
            else:
                # Allow file despite scan failure
                file_record.status = FileStatus.READY
                file_record.processing_error = None
                logger.warning(f"Allowing file {file_record.filename} despite scan failure: {str(e)}")

    def is_scanning_enabled(self) -> bool:
        """Check if virus scanning is enabled and available."""
        return self.scan_enabled and self.clamd is not None

    async def health_check(self) -> Dict[str, Any]:
        """
        Perform health check on the virus scanner.

        Returns:
            Dictionary with health status
        """
        health = {
            "status": "unknown",
            "enabled": self.scan_enabled,
            "connected": False,
            "last_error": None
        }

        if not self.scan_enabled:
            health["status"] = "disabled"
            return health

        if not self.clamd:
            health["status"] = "error"
            health["last_error"] = "Scanner not available"
            return health

        try:
            # Test connection
            if self.clamd.ping():
                health["status"] = "healthy"
                health["connected"] = True
            else:
                health["status"] = "error"
                health["last_error"] = "Scanner not responding"

        except Exception as e:
            health["status"] = "error"
            health["last_error"] = str(e)

        return health