"""
Celery tasks for image processing operations.
"""
import asyncio
import logging
import uuid
from typing import Dict, Any, Optional

from celery import current_task
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select

from .celery_app import celery_app
from .image_processor import ImageProcessorService
from .file_storage import FileStorageService
from .virus_scanner import VirusScannerService
from ..db.database import async_session_maker
from ..models.file import ProjectFile, FileStatus
from ..schemas.image import ImageProcessingParams

logger = logging.getLogger(__name__)


@celery_app.task(bind=True)
def scan_uploaded_file(self, file_id: str) -> Dict[str, Any]:
    """
    Scan uploaded file for viruses.

    Args:
        file_id: ID of the uploaded file

    Returns:
        Dictionary with scan results
    """
    try:
        # Update task state
        self.update_state(state='PROGRESS', meta={'stage': 'starting_scan'})

        # Run async scan
        result = asyncio.run(_scan_file_async(file_id, self.request.id))

        self.update_state(state='SUCCESS', meta={'result': result})
        return result

    except Exception as e:
        logger.error(f"File scan task failed for {file_id}: {str(e)}")
        self.update_state(
            state='FAILURE',
            meta={'error': str(e), 'stage': 'scan_failed'}
        )
        raise


@celery_app.task(bind=True)
def process_image_task(
    self,
    file_id: str,
    processing_params: Dict[str, Any],
    user_id: str
) -> Dict[str, Any]:
    """
    Process an image with specified transformations.

    Args:
        file_id: ID of the file to process
        processing_params: Processing parameters
        user_id: ID of the user requesting processing

    Returns:
        Dictionary with processing results
    """
    try:
        # Update task state
        self.update_state(state='PROGRESS', meta={'stage': 'starting_processing'})

        # Run async processing
        result = asyncio.run(_process_image_async(
            file_id,
            processing_params,
            user_id,
            self.request.id
        ))

        self.update_state(state='SUCCESS', meta={'result': result})
        return result

    except Exception as e:
        logger.error(f"Image processing task failed for {file_id}: {str(e)}")
        self.update_state(
            state='FAILURE',
            meta={'error': str(e), 'stage': 'processing_failed'}
        )
        raise


@celery_app.task(bind=True)
def batch_process_images(
    self,
    file_ids: list[str],
    processing_params: Dict[str, Any],
    user_id: str
) -> Dict[str, Any]:
    """
    Process multiple images with the same parameters.

    Args:
        file_ids: List of file IDs to process
        processing_params: Processing parameters
        user_id: ID of the user requesting processing

    Returns:
        Dictionary with batch processing results
    """
    try:
        total_files = len(file_ids)
        processed_files = []
        failed_files = []

        for i, file_id in enumerate(file_ids):
            try:
                # Update progress
                progress = (i / total_files) * 100
                self.update_state(
                    state='PROGRESS',
                    meta={
                        'stage': 'processing_batch',
                        'current_file': i + 1,
                        'total_files': total_files,
                        'progress': progress
                    }
                )

                # Process individual file
                result = asyncio.run(_process_image_async(
                    file_id,
                    processing_params,
                    user_id,
                    f"{self.request.id}_{i}"
                ))

                processed_files.append({
                    'file_id': file_id,
                    'result': result
                })

            except Exception as e:
                logger.error(f"Failed to process file {file_id} in batch: {str(e)}")
                failed_files.append({
                    'file_id': file_id,
                    'error': str(e)
                })

        result = {
            'total_files': total_files,
            'processed_count': len(processed_files),
            'failed_count': len(failed_files),
            'processed_files': processed_files,
            'failed_files': failed_files
        }

        self.update_state(state='SUCCESS', meta={'result': result})
        return result

    except Exception as e:
        logger.error(f"Batch processing task failed: {str(e)}")
        self.update_state(
            state='FAILURE',
            meta={'error': str(e), 'stage': 'batch_failed'}
        )
        raise


# Async helper functions

async def _scan_file_async(file_id: str, task_id: str) -> Dict[str, Any]:
    """Async wrapper for file scanning."""
    async with async_session_maker() as db:
        try:
            # Get file record
            result = await db.execute(
                select(ProjectFile).where(ProjectFile.id == uuid.UUID(file_id))
            )
            file_record = result.scalar_one_or_none()

            if not file_record:
                raise ValueError(f"File {file_id} not found")

            # Initialize services
            storage_service = FileStorageService()
            virus_scanner = VirusScannerService()

            # Get file path for scanning
            file_path = await storage_service.get_file_path(file_record)

            # Update status to processing
            file_record.status = FileStatus.PROCESSING
            await db.commit()

            # Perform virus scan
            await virus_scanner.scan_and_update_file_status(file_record, file_path)

            # Commit status update
            await db.commit()

            return {
                'file_id': file_id,
                'task_id': task_id,
                'status': file_record.status.value,
                'message': 'File scan completed successfully'
            }

        except Exception as e:
            # Update file status to error
            if 'file_record' in locals():
                file_record.status = FileStatus.ERROR
                file_record.processing_error = f"Scan failed: {str(e)}"
                await db.commit()

            raise e


async def _process_image_async(
    file_id: str,
    processing_params: Dict[str, Any],
    user_id: str,
    task_id: str
) -> Dict[str, Any]:
    """Async wrapper for image processing."""
    async with async_session_maker() as db:
        try:
            # Get file record
            result = await db.execute(
                select(ProjectFile).where(ProjectFile.id == uuid.UUID(file_id))
            )
            file_record = result.scalar_one_or_none()

            if not file_record:
                raise ValueError(f"File {file_id} not found")

            if file_record.status != FileStatus.READY:
                raise ValueError(f"File is not ready for processing (status: {file_record.status})")

            # Initialize services
            storage_service = FileStorageService()
            processor = ImageProcessorService()

            # Update status to processing
            file_record.status = FileStatus.PROCESSING
            await db.commit()

            # Get file paths
            input_path = await storage_service.get_file_path(file_record)

            # Parse processing parameters
            params = ImageProcessingParams(**processing_params)

            # Generate output filename
            output_filename = f"{uuid.uuid4()}_processed.png"
            output_path = f"/tmp/{output_filename}"  # Temporary output path

            # Process the image
            processed_metadata = await processor.process_image(
                input_path,
                output_path,
                params
            )

            # Read processed file content
            with open(output_path, 'rb') as f:
                processed_content = f.read()

            # Store processed file
            processed_file_path = await storage_service.store_processed_file(
                processed_content,
                file_record,
                "_processed"
            )

            # Update file record
            file_record.status = FileStatus.READY
            file_record.processing_error = None
            file_record.processed_at = processed_metadata.file_size  # Placeholder

            await db.commit()

            # Clean up temporary file
            import os
            try:
                os.unlink(output_path)
            except Exception:
                pass

            return {
                'file_id': file_id,
                'task_id': task_id,
                'processed_file_path': processed_file_path,
                'metadata': {
                    'format': processed_metadata.format,
                    'dimensions': f"{processed_metadata.dimensions.width}x{processed_metadata.dimensions.height}",
                    'file_size': processed_metadata.file_size
                },
                'message': 'Image processing completed successfully'
            }

        except Exception as e:
            # Update file status to error
            if 'file_record' in locals():
                file_record.status = FileStatus.ERROR
                file_record.processing_error = f"Processing failed: {str(e)}"
                await db.commit()

            raise e


@celery_app.task
def cleanup_temp_files() -> Dict[str, Any]:
    """
    Periodic task to clean up temporary files.

    Returns:
        Dictionary with cleanup results
    """
    try:
        storage_service = FileStorageService()
        asyncio.run(storage_service.cleanup_temp_files())

        return {
            'message': 'Temporary file cleanup completed',
            'timestamp': str(asyncio.get_event_loop().time())
        }

    except Exception as e:
        logger.error(f"Temp file cleanup failed: {str(e)}")
        raise


@celery_app.task
def health_check() -> Dict[str, Any]:
    """
    Health check task for monitoring.

    Returns:
        Dictionary with health status
    """
    try:
        # Check services
        virus_scanner = VirusScannerService()
        scanner_health = asyncio.run(virus_scanner.health_check())

        return {
            'status': 'healthy',
            'worker_id': current_task.request.hostname,
            'services': {
                'virus_scanner': scanner_health
            }
        }

    except Exception as e:
        logger.error(f"Health check failed: {str(e)}")
        return {
            'status': 'unhealthy',
            'error': str(e)
        }