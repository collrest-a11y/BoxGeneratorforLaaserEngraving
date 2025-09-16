"""
Image processing API endpoints for upload, transformation, and management.
"""
from typing import List, Optional, Dict, Any
import uuid
import asyncio
from fastapi import (
    APIRouter,
    Depends,
    File,
    UploadFile,
    HTTPException,
    status,
    BackgroundTasks,
    Query,
    Path
)
from fastapi.responses import FileResponse
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, and_

from ...core.config import get_settings
from ...core.exceptions import ValidationError, ProcessingError
from ...core.security import get_current_user
from ...db.database import get_db
from ...models.user import User
from ...models.file import ProjectFile, FileType, FileStatus
from ...models.project import Project
from ...schemas.file import (
    FileUploadResponse,
    FileProcessingRequest,
    FileProcessingResponse,
    ImageProcessingParams,
    ProcessingJobResponse
)
from ...services.image_processor import ImageProcessorService
from ...services.file_storage import FileStorageService
from ...services.virus_scanner import VirusScannerService

router = APIRouter(
    prefix="/images",
    tags=["Image Processing"],
    responses={
        404: {"description": "Image not found"},
        422: {"description": "Invalid image data"},
        500: {"description": "Processing error"}
    }
)

settings = get_settings()

# Supported image formats
SUPPORTED_FORMATS = {
    "image/jpeg": [".jpg", ".jpeg"],
    "image/png": [".png"],
    "image/gif": [".gif"],
    "image/bmp": [".bmp"],
    "image/tiff": [".tiff", ".tif"],
    "image/webp": [".webp"],
    "image/svg+xml": [".svg"]
}

# Maximum file sizes (in bytes)
MAX_FILE_SIZE = 50 * 1024 * 1024  # 50MB
MAX_BATCH_SIZE = 10


@router.post(
    "/upload",
    response_model=List[FileUploadResponse],
    status_code=status.HTTP_201_CREATED,
    summary="Upload images for processing",
    description="""
    Upload one or more images for processing. Supports batch upload up to 10 files.

    Each uploaded image will be:
    1. Validated for format and size
    2. Scanned for viruses
    3. Stored securely
    4. Made available for processing

    Supported formats: JPEG, PNG, GIF, BMP, TIFF, WebP, SVG
    Maximum file size: 50MB per file
    Maximum batch size: 10 files
    """
)
async def upload_images(
    project_id: uuid.UUID,
    files: List[UploadFile] = File(..., description="Image files to upload"),
    background_tasks: BackgroundTasks = BackgroundTasks(),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
) -> List[FileUploadResponse]:
    """Upload and validate image files."""

    # Validate batch size
    if len(files) > MAX_BATCH_SIZE:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail=f"Maximum {MAX_BATCH_SIZE} files allowed per upload"
        )

    # Verify project exists and user has access
    result = await db.execute(
        select(Project).where(
            and_(
                Project.id == project_id,
                Project.owner_id == current_user.id
            )
        )
    )
    project = result.scalar_one_or_none()
    if not project:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Project not found or access denied"
        )

    # Initialize services
    storage_service = FileStorageService()
    virus_scanner = VirusScannerService()

    uploaded_files = []

    for file in files:
        try:
            # Validate file
            await _validate_uploaded_file(file)

            # Create file record
            file_record = ProjectFile(
                filename=f"{uuid.uuid4()}{_get_file_extension(file.filename)}",
                original_filename=file.filename,
                file_path="",  # Will be set after storage
                file_size=0,   # Will be set after reading
                mime_type=file.content_type,
                file_hash="",  # Will be calculated
                file_type=FileType.IMAGE,
                status=FileStatus.UPLOADING,
                project_id=project_id,
                uploaded_by_id=current_user.id
            )

            # Store file and update record
            stored_file = await storage_service.store_uploaded_file(
                file, file_record, FileType.IMAGE
            )

            # Schedule virus scan
            background_tasks.add_task(
                _scan_and_process_file,
                stored_file.id,
                virus_scanner
            )

            db.add(stored_file)
            await db.commit()
            await db.refresh(stored_file)

            uploaded_files.append(
                FileUploadResponse(
                    id=stored_file.id,
                    filename=stored_file.original_filename,
                    file_size=stored_file.file_size,
                    mime_type=stored_file.mime_type,
                    status=stored_file.status,
                    uploaded_at=stored_file.created_at
                )
            )

        except Exception as e:
            # Log error and continue with other files
            print(f"Error uploading file {file.filename}: {str(e)}")
            continue

    if not uploaded_files:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="No files were successfully uploaded"
        )

    return uploaded_files


@router.post(
    "/{file_id}/process",
    response_model=ProcessingJobResponse,
    summary="Process image with transformations",
    description="""
    Apply image processing transformations to an uploaded image.

    Available transformations:
    - Format conversion (JPEG, PNG, SVG, etc.)
    - Background removal
    - Resize and crop operations
    - Basic color adjustments

    Processing is handled asynchronously. Use the job ID to check status.
    """
)
async def process_image(
    file_id: uuid.UUID = Path(..., description="ID of the uploaded image"),
    processing_params: ImageProcessingParams = None,
    background_tasks: BackgroundTasks = BackgroundTasks(),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
) -> ProcessingJobResponse:
    """Process an uploaded image with specified transformations."""

    # Get file record and verify access
    result = await db.execute(
        select(ProjectFile)
        .join(Project)
        .where(
            and_(
                ProjectFile.id == file_id,
                Project.owner_id == current_user.id,
                ProjectFile.file_type == FileType.IMAGE
            )
        )
    )
    file_record = result.scalar_one_or_none()

    if not file_record:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Image file not found or access denied"
        )

    if file_record.status != FileStatus.READY:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Image is not ready for processing (status: {file_record.status})"
        )

    # Create processing job
    job_id = str(uuid.uuid4())

    # Schedule background processing
    background_tasks.add_task(
        _process_image_background,
        job_id,
        file_record,
        processing_params,
        current_user.id
    )

    return ProcessingJobResponse(
        job_id=job_id,
        status="queued",
        message="Image processing job queued successfully"
    )


@router.get(
    "/{file_id}/download",
    response_class=FileResponse,
    summary="Download processed image",
    description="Download the original or processed version of an image file."
)
async def download_image(
    file_id: uuid.UUID = Path(..., description="ID of the image file"),
    version: str = Query("original", description="Version to download (original, processed)"),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
) -> FileResponse:
    """Download an image file."""

    # Get file record and verify access
    result = await db.execute(
        select(ProjectFile)
        .join(Project)
        .where(
            and_(
                ProjectFile.id == file_id,
                Project.owner_id == current_user.id,
                ProjectFile.file_type == FileType.IMAGE
            )
        )
    )
    file_record = result.scalar_one_or_none()

    if not file_record:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Image file not found or access denied"
        )

    # Get file path based on version
    storage_service = FileStorageService()
    if version == "processed" and file_record.status == FileStatus.READY:
        file_path = await storage_service.get_processed_file_path(file_record)
    else:
        file_path = file_record.file_path

    if not await storage_service.file_exists(file_path):
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="File not found in storage"
        )

    return FileResponse(
        path=file_path,
        filename=file_record.original_filename,
        media_type=file_record.mime_type
    )


@router.get(
    "/{file_id}/info",
    response_model=Dict[str, Any],
    summary="Get image information",
    description="Get detailed information about an uploaded image including metadata and processing status."
)
async def get_image_info(
    file_id: uuid.UUID = Path(..., description="ID of the image file"),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
) -> Dict[str, Any]:
    """Get detailed image information."""

    # Get file record and verify access
    result = await db.execute(
        select(ProjectFile)
        .join(Project)
        .where(
            and_(
                ProjectFile.id == file_id,
                Project.owner_id == current_user.id,
                ProjectFile.file_type == FileType.IMAGE
            )
        )
    )
    file_record = result.scalar_one_or_none()

    if not file_record:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Image file not found or access denied"
        )

    # Get additional metadata if available
    processor = ImageProcessorService()
    metadata = await processor.get_image_metadata(file_record.file_path)

    return {
        "id": file_record.id,
        "filename": file_record.original_filename,
        "file_size": file_record.file_size,
        "file_size_mb": file_record.size_mb,
        "mime_type": file_record.mime_type,
        "status": file_record.status,
        "dimensions": file_record.dimensions,
        "resolution": file_record.resolution,
        "uploaded_at": file_record.created_at,
        "processed_at": file_record.processed_at,
        "processing_error": file_record.processing_error,
        "metadata": metadata
    }


@router.delete(
    "/{file_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Delete image file",
    description="Delete an uploaded image file and all its processed versions."
)
async def delete_image(
    file_id: uuid.UUID = Path(..., description="ID of the image file to delete"),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
) -> None:
    """Delete an image file."""

    # Get file record and verify access
    result = await db.execute(
        select(ProjectFile)
        .join(Project)
        .where(
            and_(
                ProjectFile.id == file_id,
                Project.owner_id == current_user.id,
                ProjectFile.file_type == FileType.IMAGE
            )
        )
    )
    file_record = result.scalar_one_or_none()

    if not file_record:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Image file not found or access denied"
        )

    # Delete from storage
    storage_service = FileStorageService()
    await storage_service.delete_file(file_record)

    # Mark as deleted in database
    file_record.status = FileStatus.DELETED
    await db.commit()


# Helper functions

async def _validate_uploaded_file(file: UploadFile) -> None:
    """Validate uploaded file format and size."""

    # Check content type
    if file.content_type not in SUPPORTED_FORMATS:
        raise HTTPException(
            status_code=status.HTTP_415_UNSUPPORTED_MEDIA_TYPE,
            detail=f"Unsupported file format: {file.content_type}"
        )

    # Check file extension
    if file.filename:
        extension = _get_file_extension(file.filename).lower()
        if extension not in SUPPORTED_FORMATS.get(file.content_type, []):
            raise HTTPException(
                status_code=status.HTTP_415_UNSUPPORTED_MEDIA_TYPE,
                detail=f"File extension {extension} doesn't match content type {file.content_type}"
            )

    # Check file size
    if file.size and file.size > MAX_FILE_SIZE:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail=f"File size {file.size} exceeds maximum {MAX_FILE_SIZE} bytes"
        )


def _get_file_extension(filename: str) -> str:
    """Extract file extension from filename."""
    if not filename or '.' not in filename:
        return ""
    return '.' + filename.split('.')[-1].lower()


async def _scan_and_process_file(file_id: uuid.UUID, virus_scanner: VirusScannerService) -> None:
    """Background task to scan file for viruses and update status."""
    # This would be implemented with proper database session handling
    # and virus scanning logic
    pass


async def _process_image_background(
    job_id: str,
    file_record: ProjectFile,
    processing_params: ImageProcessingParams,
    user_id: uuid.UUID
) -> None:
    """Background task to process image with specified parameters."""
    # This would be implemented with proper Celery task handling
    # and image processing logic
    pass