"""
File-related Pydantic schemas.
"""
import uuid
from typing import Optional
from datetime import datetime
from pydantic import Field, field_validator
from ..models.file import FileType, FileStatus
from .base import BaseSchema, TimestampSchema
from .user import UserSummary


class FileBase(BaseSchema):
    """Base file schema with common fields."""

    filename: str = Field(..., min_length=1, max_length=255)
    file_type: FileType
    dimensions: Optional[str] = Field(None, max_length=100)
    resolution: Optional[str] = Field(None, max_length=50)


class FileUploadRequest(BaseSchema):
    """Schema for file upload request metadata."""

    filename: str = Field(..., min_length=1, max_length=255)
    file_size: int = Field(..., ge=1, description="File size in bytes")
    mime_type: str = Field(..., max_length=100)
    file_type: Optional[FileType] = None  # Will be auto-detected if not provided

    @field_validator('file_size')
    @classmethod
    def validate_file_size(cls, v):
        max_size = 50 * 1024 * 1024  # 50MB
        if v > max_size:
            raise ValueError(f'File size cannot exceed {max_size} bytes')
        return v

    class Config:
        json_schema_extra = {
            "example": {
                "filename": "design.svg",
                "file_size": 1024000,
                "mime_type": "image/svg+xml",
                "file_type": "design"
            }
        }


class FileUploadResponse(BaseSchema):
    """Schema for file upload response."""

    file_id: uuid.UUID
    upload_url: str
    expires_in: int = 3600  # seconds

    class Config:
        json_schema_extra = {
            "example": {
                "file_id": "123e4567-e89b-12d3-a456-426614174000",
                "upload_url": "https://storage.example.com/upload?token=...",
                "expires_in": 3600
            }
        }


class FileProcessingRequest(BaseSchema):
    """Schema for file processing request."""

    file_id: uuid.UUID
    processing_options: Optional[dict] = Field(None, description="Processing options")


class FileUpdate(BaseSchema):
    """Schema for updating file information."""

    filename: Optional[str] = Field(None, min_length=1, max_length=255)
    dimensions: Optional[str] = Field(None, max_length=100)
    resolution: Optional[str] = Field(None, max_length=50)


class FileResponse(FileBase, TimestampSchema):
    """Schema for file response."""

    id: uuid.UUID
    original_filename: str
    file_path: str
    file_size: int
    mime_type: str
    file_hash: str
    status: FileStatus
    thumbnail_path: Optional[str] = None
    processing_error: Optional[str] = None
    processed_at: Optional[str] = None
    project_id: uuid.UUID
    uploaded_by: UserSummary
    download_url: Optional[str] = None
    size_mb: float

    class Config:
        json_schema_extra = {
            "example": {
                "id": "123e4567-e89b-12d3-a456-426614174000",
                "filename": "design_v2.svg",
                "original_filename": "design.svg",
                "file_path": "/uploads/projects/456/design_v2.svg",
                "file_size": 1024000,
                "size_mb": 1.02,
                "mime_type": "image/svg+xml",
                "file_hash": "sha256:abcd1234...",
                "file_type": "design",
                "status": "ready",
                "dimensions": "800x600",
                "resolution": "96dpi",
                "thumbnail_path": "/thumbnails/design_v2_thumb.png",
                "project_id": "456e7890-e89b-12d3-a456-426614174000",
                "uploaded_by": {
                    "id": "789e0123-e89b-12d3-a456-426614174000",
                    "email": "user@example.com",
                    "full_name": "John Doe"
                },
                "download_url": "https://storage.example.com/download/...",
                "created_at": "2024-01-01T00:00:00Z",
                "updated_at": "2024-01-01T00:00:00Z"
            }
        }


class FileSummary(BaseSchema):
    """Minimal file schema for references."""

    id: uuid.UUID
    filename: str
    file_type: FileType
    status: FileStatus
    file_size: int
    size_mb: float
    thumbnail_path: Optional[str] = None
    created_at: str


class FileListFilters(BaseSchema):
    """Schema for file filtering options."""

    file_type: Optional[FileType] = None
    status: Optional[FileStatus] = None
    search: Optional[str] = Field(None, max_length=255)
    uploaded_by_id: Optional[uuid.UUID] = None

    class Config:
        json_schema_extra = {
            "example": {
                "file_type": "design",
                "status": "ready",
                "search": "logo",
                "uploaded_by_id": "123e4567-e89b-12d3-a456-426614174000"
            }
        }


class FileStats(BaseSchema):
    """Schema for file statistics."""

    total_files: int
    files_by_type: dict
    files_by_status: dict
    total_size_mb: float
    average_size_mb: float

    class Config:
        json_schema_extra = {
            "example": {
                "total_files": 25,
                "files_by_type": {
                    "design": 15,
                    "image": 8,
                    "document": 2
                },
                "files_by_status": {
                    "ready": 23,
                    "processing": 1,
                    "error": 1
                },
                "total_size_mb": 156.7,
                "average_size_mb": 6.3
            }
        }


class BulkFileOperation(BaseSchema):
    """Schema for bulk file operations."""

    file_ids: list[uuid.UUID] = Field(..., min_length=1)
    operation: str = Field(..., description="Operation to perform")
    options: Optional[dict] = Field(None, description="Operation options")

    class Config:
        json_schema_extra = {
            "example": {
                "file_ids": [
                    "123e4567-e89b-12d3-a456-426614174000",
                    "456e7890-e89b-12d3-a456-426614174000"
                ],
                "operation": "delete",
                "options": {}
            }
        }


class BulkFileOperationResponse(BaseSchema):
    """Schema for bulk file operation response."""

    success_count: int
    error_count: int
    errors: list[dict] = []

    class Config:
        json_schema_extra = {
            "example": {
                "success_count": 2,
                "error_count": 0,
                "errors": []
            }
        }


# Additional schemas for image processing

class FileUploadResponse(BaseSchema):
    """Response for file upload."""
    id: uuid.UUID = Field(..., description="File ID")
    filename: str = Field(..., description="Original filename")
    file_size: int = Field(..., description="File size in bytes")
    mime_type: str = Field(..., description="MIME type")
    status: str = Field(..., description="Upload status")
    uploaded_at: datetime = Field(..., description="Upload timestamp")


class FileProcessingRequest(BaseSchema):
    """Schema for file processing request."""
    file_id: uuid.UUID
    processing_options: Optional[dict] = Field(None, description="Processing options")


class FileProcessingResponse(BaseSchema):
    """Schema for file processing response."""
    job_id: str = Field(..., description="Processing job ID")
    status: str = Field(..., description="Processing status")
    message: str = Field(..., description="Status message")


class ProcessingJobResponse(BaseSchema):
    """Response for processing job creation."""
    job_id: str = Field(..., description="Processing job ID")
    status: str = Field(..., description="Job status")
    message: str = Field(..., description="Status message")
    estimated_duration: Optional[int] = Field(None, description="Estimated processing time in seconds")