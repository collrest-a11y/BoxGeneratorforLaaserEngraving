"""
File storage service for managing uploaded files and S3/MinIO integration.
"""
import asyncio
import hashlib
import logging
import os
import tempfile
import uuid
from pathlib import Path
from typing import Optional, BinaryIO
import aiofiles
import boto3
from botocore.exceptions import ClientError
from fastapi import UploadFile

from ..core.config import get_settings
from ..core.exceptions import StorageError
from ..models.file import ProjectFile, FileType

logger = logging.getLogger(__name__)
settings = get_settings()


class FileStorageService:
    """Service for managing file storage operations."""

    def __init__(self):
        """Initialize the file storage service."""
        self.settings = settings
        self.local_storage_path = Path(self.settings.UPLOAD_DIR)
        self.local_storage_path.mkdir(parents=True, exist_ok=True)

        # Initialize S3/MinIO client if configured
        self.s3_client = None
        if hasattr(settings, 'AWS_ACCESS_KEY_ID') and settings.AWS_ACCESS_KEY_ID:
            self.s3_client = boto3.client(
                's3',
                endpoint_url=getattr(settings, 'S3_ENDPOINT_URL', None),
                aws_access_key_id=settings.AWS_ACCESS_KEY_ID,
                aws_secret_access_key=settings.AWS_SECRET_ACCESS_KEY,
                region_name=getattr(settings, 'AWS_DEFAULT_REGION', 'us-east-1')
            )

        self.use_s3 = self.s3_client is not None
        self.bucket_name = getattr(settings, 'S3_BUCKET_NAME', 'laser-engraving-files')

    async def store_uploaded_file(
        self,
        upload_file: UploadFile,
        file_record: ProjectFile,
        file_type: FileType
    ) -> ProjectFile:
        """
        Store an uploaded file and update the file record.

        Args:
            upload_file: FastAPI uploaded file
            file_record: Database file record to update
            file_type: Type of file being stored

        Returns:
            Updated file record with storage information
        """
        try:
            # Read file content
            content = await upload_file.read()
            file_size = len(content)

            # Calculate file hash
            file_hash = hashlib.sha256(content).hexdigest()

            # Generate storage path
            storage_path = self._generate_storage_path(file_record, file_type)

            # Store file based on configuration
            if self.use_s3:
                await self._store_to_s3(content, storage_path)
                file_path = f"s3://{self.bucket_name}/{storage_path}"
            else:
                await self._store_to_local(content, storage_path)
                file_path = str(self.local_storage_path / storage_path)

            # Update file record
            file_record.file_path = file_path
            file_record.file_size = file_size
            file_record.file_hash = file_hash
            file_record.status = file_record.status  # Keep current status

            logger.info(f"Stored file {file_record.filename} ({file_size} bytes) at {file_path}")

            return file_record

        except Exception as e:
            logger.error(f"Failed to store file {upload_file.filename}: {str(e)}")
            raise StorageError(f"File storage failed: {str(e)}")

    async def get_file_content(self, file_record: ProjectFile) -> bytes:
        """
        Retrieve file content from storage.

        Args:
            file_record: Database file record

        Returns:
            File content as bytes
        """
        try:
            if file_record.file_path.startswith('s3://'):
                return await self._get_from_s3(file_record.file_path)
            else:
                return await self._get_from_local(file_record.file_path)

        except Exception as e:
            logger.error(f"Failed to retrieve file {file_record.filename}: {str(e)}")
            raise StorageError(f"File retrieval failed: {str(e)}")

    async def get_file_path(self, file_record: ProjectFile) -> str:
        """
        Get local file path for processing.

        For S3 files, this downloads to a temporary location.
        For local files, returns the existing path.

        Args:
            file_record: Database file record

        Returns:
            Local file path
        """
        try:
            if file_record.file_path.startswith('s3://'):
                # Download to temporary file
                content = await self._get_from_s3(file_record.file_path)
                temp_path = await self._create_temp_file(content, file_record.filename)
                return temp_path
            else:
                return file_record.file_path

        except Exception as e:
            logger.error(f"Failed to get file path for {file_record.filename}: {str(e)}")
            raise StorageError(f"Could not access file: {str(e)}")

    async def get_processed_file_path(self, file_record: ProjectFile) -> str:
        """
        Get path for processed version of a file.

        Args:
            file_record: Database file record

        Returns:
            Path to processed file
        """
        base_path = file_record.file_path
        if base_path.startswith('s3://'):
            # For S3, modify the key
            s3_key = base_path.replace(f's3://{self.bucket_name}/', '')
            processed_key = f"processed/{s3_key}"
            return f"s3://{self.bucket_name}/{processed_key}"
        else:
            # For local storage, add processed directory
            path = Path(base_path)
            processed_path = path.parent / "processed" / path.name
            return str(processed_path)

    async def store_processed_file(
        self,
        content: bytes,
        original_file_record: ProjectFile,
        suffix: str = "_processed"
    ) -> str:
        """
        Store a processed version of a file.

        Args:
            content: Processed file content
            original_file_record: Original file record
            suffix: Suffix to add to filename

        Returns:
            Path to stored processed file
        """
        try:
            # Generate processed file path
            original_path = Path(original_file_record.filename)
            processed_filename = f"{original_path.stem}{suffix}{original_path.suffix}"

            if self.use_s3:
                # Store to S3 in processed directory
                s3_key = f"processed/{original_file_record.project_id}/{processed_filename}"
                await self._store_to_s3(content, s3_key)
                return f"s3://{self.bucket_name}/{s3_key}"
            else:
                # Store to local processed directory
                processed_dir = self.local_storage_path / "processed" / str(original_file_record.project_id)
                processed_dir.mkdir(parents=True, exist_ok=True)
                processed_path = processed_dir / processed_filename
                await self._store_to_local(content, str(processed_path.relative_to(self.local_storage_path)))
                return str(processed_path)

        except Exception as e:
            logger.error(f"Failed to store processed file: {str(e)}")
            raise StorageError(f"Processed file storage failed: {str(e)}")

    async def delete_file(self, file_record: ProjectFile) -> None:
        """
        Delete a file from storage.

        Args:
            file_record: Database file record
        """
        try:
            if file_record.file_path.startswith('s3://'):
                await self._delete_from_s3(file_record.file_path)
            else:
                await self._delete_from_local(file_record.file_path)

            # Also delete processed version if it exists
            try:
                processed_path = await self.get_processed_file_path(file_record)
                if await self.file_exists(processed_path):
                    if processed_path.startswith('s3://'):
                        await self._delete_from_s3(processed_path)
                    else:
                        await self._delete_from_local(processed_path)
            except Exception:
                pass  # Ignore errors when deleting processed files

            # Delete thumbnail if it exists
            if file_record.thumbnail_path:
                try:
                    if file_record.thumbnail_path.startswith('s3://'):
                        await self._delete_from_s3(file_record.thumbnail_path)
                    else:
                        await self._delete_from_local(file_record.thumbnail_path)
                except Exception:
                    pass  # Ignore thumbnail deletion errors

            logger.info(f"Deleted file {file_record.filename}")

        except Exception as e:
            logger.error(f"Failed to delete file {file_record.filename}: {str(e)}")
            raise StorageError(f"File deletion failed: {str(e)}")

    async def file_exists(self, file_path: str) -> bool:
        """
        Check if a file exists in storage.

        Args:
            file_path: Path to check

        Returns:
            True if file exists, False otherwise
        """
        try:
            if file_path.startswith('s3://'):
                return await self._s3_file_exists(file_path)
            else:
                return Path(file_path).exists()

        except Exception:
            return False

    def _generate_storage_path(self, file_record: ProjectFile, file_type: FileType) -> str:
        """Generate storage path for a file."""
        # Organize files by project and type
        return f"{file_type.value}/{file_record.project_id}/{file_record.filename}"

    async def _store_to_s3(self, content: bytes, key: str) -> None:
        """Store file content to S3."""
        try:
            self.s3_client.put_object(
                Bucket=self.bucket_name,
                Key=key,
                Body=content,
                ServerSideEncryption='AES256'  # Encrypt at rest
            )

        except ClientError as e:
            logger.error(f"S3 upload failed for key {key}: {str(e)}")
            raise StorageError(f"S3 upload failed: {str(e)}")

    async def _store_to_local(self, content: bytes, relative_path: str) -> None:
        """Store file content to local filesystem."""
        try:
            full_path = self.local_storage_path / relative_path
            full_path.parent.mkdir(parents=True, exist_ok=True)

            async with aiofiles.open(full_path, 'wb') as f:
                await f.write(content)

        except Exception as e:
            logger.error(f"Local storage failed for {relative_path}: {str(e)}")
            raise StorageError(f"Local storage failed: {str(e)}")

    async def _get_from_s3(self, s3_path: str) -> bytes:
        """Retrieve file content from S3."""
        try:
            # Extract bucket and key from S3 path
            s3_key = s3_path.replace(f's3://{self.bucket_name}/', '')

            response = self.s3_client.get_object(
                Bucket=self.bucket_name,
                Key=s3_key
            )

            return response['Body'].read()

        except ClientError as e:
            logger.error(f"S3 download failed for {s3_path}: {str(e)}")
            raise StorageError(f"S3 download failed: {str(e)}")

    async def _get_from_local(self, file_path: str) -> bytes:
        """Retrieve file content from local filesystem."""
        try:
            async with aiofiles.open(file_path, 'rb') as f:
                return await f.read()

        except Exception as e:
            logger.error(f"Local file read failed for {file_path}: {str(e)}")
            raise StorageError(f"Local file read failed: {str(e)}")

    async def _delete_from_s3(self, s3_path: str) -> None:
        """Delete file from S3."""
        try:
            s3_key = s3_path.replace(f's3://{self.bucket_name}/', '')

            self.s3_client.delete_object(
                Bucket=self.bucket_name,
                Key=s3_key
            )

        except ClientError as e:
            logger.error(f"S3 deletion failed for {s3_path}: {str(e)}")
            raise StorageError(f"S3 deletion failed: {str(e)}")

    async def _delete_from_local(self, file_path: str) -> None:
        """Delete file from local filesystem."""
        try:
            path = Path(file_path)
            if path.exists():
                path.unlink()

        except Exception as e:
            logger.error(f"Local file deletion failed for {file_path}: {str(e)}")
            raise StorageError(f"Local file deletion failed: {str(e)}")

    async def _s3_file_exists(self, s3_path: str) -> bool:
        """Check if file exists in S3."""
        try:
            s3_key = s3_path.replace(f's3://{self.bucket_name}/', '')

            self.s3_client.head_object(
                Bucket=self.bucket_name,
                Key=s3_key
            )
            return True

        except ClientError:
            return False

    async def _create_temp_file(self, content: bytes, filename: str) -> str:
        """Create temporary file with content."""
        try:
            # Extract file extension
            ext = Path(filename).suffix

            # Create temporary file
            temp_fd, temp_path = tempfile.mkstemp(suffix=ext)

            try:
                with os.fdopen(temp_fd, 'wb') as temp_file:
                    temp_file.write(content)

                return temp_path

            except Exception:
                # Clean up on error
                os.close(temp_fd)
                os.unlink(temp_path)
                raise

        except Exception as e:
            logger.error(f"Temporary file creation failed: {str(e)}")
            raise StorageError(f"Temporary file creation failed: {str(e)}")

    async def cleanup_temp_files(self) -> None:
        """Clean up old temporary files."""
        # This would be called periodically to clean up temp files
        # Implementation depends on temp file tracking strategy
        pass