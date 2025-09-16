"""
Celery tasks for AI image generation and processing operations.
"""
import asyncio
import logging
import uuid
import tempfile
import os
import time
from typing import Dict, Any, Optional, List
from datetime import datetime

from celery import current_task
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select

from .celery_app import celery_app
from .ai_processor import AIProcessorService, GenerationRequest, GenerationStatus, LaserOptimizationParams
from .file_storage import FileStorageService
from ..db.database import async_session_maker
from ..models.file import ProjectFile, FileStatus
from ..core.exceptions import ProcessingError

logger = logging.getLogger(__name__)


@celery_app.task(bind=True)
def generate_ai_image(
    self,
    job_id: str,
    generation_params: Dict[str, Any],
    user_id: Optional[str] = None
) -> Dict[str, Any]:
    """
    Generate AI image using Stable Diffusion.

    Args:
        job_id: AI generation job ID
        generation_params: Generation parameters
        user_id: ID of the user requesting generation

    Returns:
        Dictionary with generation results
    """
    try:
        # Update task state
        self.update_state(state='PROGRESS', meta={'stage': 'initializing_ai_model'})

        # Run async generation
        result = asyncio.run(_generate_ai_image_async(
            job_id,
            generation_params,
            user_id,
            self.request.id
        ))

        self.update_state(state='SUCCESS', meta={'result': result})
        return result

    except Exception as e:
        logger.error(f"AI generation task failed for job {job_id}: {str(e)}")
        self.update_state(
            state='FAILURE',
            meta={'error': str(e), 'stage': 'generation_failed'}
        )
        # Update job status in processor
        asyncio.run(_update_job_status_async(job_id, GenerationStatus.FAILED, str(e)))
        raise


@celery_app.task(bind=True)
def batch_generate_ai_images(
    self,
    job_ids: List[str],
    generation_params_list: List[Dict[str, Any]],
    user_id: Optional[str] = None
) -> Dict[str, Any]:
    """
    Generate multiple AI images in batch.

    Args:
        job_ids: List of AI generation job IDs
        generation_params_list: List of generation parameters
        user_id: ID of the user requesting generation

    Returns:
        Dictionary with batch generation results
    """
    try:
        total_jobs = len(job_ids)
        completed_jobs = []
        failed_jobs = []

        for i, (job_id, params) in enumerate(zip(job_ids, generation_params_list)):
            try:
                # Update progress
                progress = (i / total_jobs) * 100
                self.update_state(
                    state='PROGRESS',
                    meta={
                        'stage': 'batch_generation',
                        'current_job': i + 1,
                        'total_jobs': total_jobs,
                        'progress': progress,
                        'current_job_id': job_id
                    }
                )

                # Generate individual image
                result = asyncio.run(_generate_ai_image_async(
                    job_id,
                    params,
                    user_id,
                    f"{self.request.id}_{i}"
                ))

                completed_jobs.append({
                    'job_id': job_id,
                    'result': result
                })

            except Exception as e:
                logger.error(f"Failed to generate AI image for job {job_id} in batch: {str(e)}")
                failed_jobs.append({
                    'job_id': job_id,
                    'error': str(e)
                })
                # Update individual job status
                asyncio.run(_update_job_status_async(job_id, GenerationStatus.FAILED, str(e)))

        result = {
            'total_jobs': total_jobs,
            'completed_count': len(completed_jobs),
            'failed_count': len(failed_jobs),
            'completed_jobs': completed_jobs,
            'failed_jobs': failed_jobs
        }

        self.update_state(state='SUCCESS', meta={'result': result})
        return result

    except Exception as e:
        logger.error(f"Batch AI generation task failed: {str(e)}")
        self.update_state(
            state='FAILURE',
            meta={'error': str(e), 'stage': 'batch_failed'}
        )
        raise


@celery_app.task(bind=True)
def optimize_image_for_laser(
    self,
    file_id: str,
    optimization_params: Dict[str, Any],
    user_id: str
) -> Dict[str, Any]:
    """
    Optimize an image for laser cutting/engraving.

    Args:
        file_id: ID of the file to optimize
        optimization_params: Laser optimization parameters
        user_id: ID of the user requesting optimization

    Returns:
        Dictionary with optimization results
    """
    try:
        # Update task state
        self.update_state(state='PROGRESS', meta={'stage': 'starting_laser_optimization'})

        # Run async optimization
        result = asyncio.run(_optimize_for_laser_async(
            file_id,
            optimization_params,
            user_id,
            self.request.id
        ))

        self.update_state(state='SUCCESS', meta={'result': result})
        return result

    except Exception as e:
        logger.error(f"Laser optimization task failed for {file_id}: {str(e)}")
        self.update_state(
            state='FAILURE',
            meta={'error': str(e), 'stage': 'optimization_failed'}
        )
        raise


@celery_app.task(bind=True)
def process_ai_generation_queue(
    self,
    queue_id: str,
    generation_requests: List[Dict[str, Any]],
    user_id: str
) -> Dict[str, Any]:
    """
    Process a queue of AI generation requests with intelligent batching.

    Args:
        queue_id: Queue processing ID
        generation_requests: List of generation requests
        user_id: ID of the user requesting generation

    Returns:
        Dictionary with queue processing results
    """
    try:
        total_requests = len(generation_requests)
        processed_requests = []
        failed_requests = []

        # Initialize AI processor
        ai_processor = AIProcessorService()

        for i, request_data in enumerate(generation_requests):
            try:
                # Update progress
                progress = (i / total_requests) * 100
                self.update_state(
                    state='PROGRESS',
                    meta={
                        'stage': 'queue_processing',
                        'current_request': i + 1,
                        'total_requests': total_requests,
                        'progress': progress,
                        'queue_id': queue_id
                    }
                )

                # Create generation job
                request = GenerationRequest(**request_data)
                job_id = asyncio.run(ai_processor.create_generation_job(request, user_id))

                # Generate the image
                result = asyncio.run(_generate_ai_image_async(
                    job_id,
                    request_data,
                    user_id,
                    f"{self.request.id}_{i}"
                ))

                processed_requests.append({
                    'request_index': i,
                    'job_id': job_id,
                    'result': result
                })

            except Exception as e:
                logger.error(f"Failed to process generation request {i} in queue {queue_id}: {str(e)}")
                failed_requests.append({
                    'request_index': i,
                    'error': str(e)
                })

        result = {
            'queue_id': queue_id,
            'total_requests': total_requests,
            'processed_count': len(processed_requests),
            'failed_count': len(failed_requests),
            'processed_requests': processed_requests,
            'failed_requests': failed_requests
        }

        self.update_state(state='SUCCESS', meta={'result': result})
        return result

    except Exception as e:
        logger.error(f"AI generation queue processing failed for {queue_id}: {str(e)}")
        self.update_state(
            state='FAILURE',
            meta={'error': str(e), 'stage': 'queue_failed'}
        )
        raise


@celery_app.task(bind=True)
def enhance_image_quality(
    self,
    file_id: str,
    enhancement_params: Dict[str, Any],
    user_id: str
) -> Dict[str, Any]:
    """
    Enhance image quality for better laser engraving results.

    Args:
        file_id: ID of the file to enhance
        enhancement_params: Enhancement parameters
        user_id: ID of the user requesting enhancement

    Returns:
        Dictionary with enhancement results
    """
    try:
        # Update task state
        self.update_state(state='PROGRESS', meta={'stage': 'starting_quality_enhancement'})

        # Run async enhancement
        result = asyncio.run(_enhance_image_quality_async(
            file_id,
            enhancement_params,
            user_id,
            self.request.id
        ))

        self.update_state(state='SUCCESS', meta={'result': result})
        return result

    except Exception as e:
        logger.error(f"Image quality enhancement task failed for {file_id}: {str(e)}")
        self.update_state(
            state='FAILURE',
            meta={'error': str(e), 'stage': 'enhancement_failed'}
        )
        raise


@celery_app.task
def cleanup_ai_temp_files() -> Dict[str, Any]:
    """
    Periodic task to clean up AI generation temporary files.

    Returns:
        Dictionary with cleanup results
    """
    try:
        ai_processor = AIProcessorService()

        # Clean up old jobs
        cleanup_count = asyncio.run(ai_processor.cleanup_old_jobs(max_age_hours=24))

        # Clean up temp files in AI processing directory
        temp_dir = "/tmp/ai_processing"
        if os.path.exists(temp_dir):
            file_count = 0
            for file in os.listdir(temp_dir):
                file_path = os.path.join(temp_dir, file)
                if os.path.isfile(file_path):
                    # Remove files older than 1 hour
                    if time.time() - os.path.getmtime(file_path) > 3600:
                        os.unlink(file_path)
                        file_count += 1

            logger.info(f"Cleaned up {file_count} temporary AI files")

        return {
            'message': 'AI temporary file cleanup completed',
            'jobs_cleaned': cleanup_count,
            'files_cleaned': file_count if 'file_count' in locals() else 0,
            'timestamp': datetime.utcnow().isoformat()
        }

    except Exception as e:
        logger.error(f"AI temp file cleanup failed: {str(e)}")
        raise


@celery_app.task
def ai_model_health_check() -> Dict[str, Any]:
    """
    Health check task for AI models and GPU resources.

    Returns:
        Dictionary with health status
    """
    try:
        ai_processor = AIProcessorService()

        # Check device availability
        device_status = {
            'device': ai_processor.device,
            'cuda_available': ai_processor.device == 'cuda',
            'models_available': len(ai_processor.get_available_models()) > 0
        }

        # Check GPU memory if CUDA is available
        if ai_processor.device == 'cuda':
            import torch
            device_status['gpu_memory'] = {
                'allocated': torch.cuda.memory_allocated(),
                'cached': torch.cuda.memory_reserved(),
                'free': torch.cuda.get_device_properties(0).total_memory - torch.cuda.memory_reserved()
            }

        return {
            'status': 'healthy',
            'worker_id': current_task.request.hostname,
            'ai_services': device_status,
            'active_jobs': len(ai_processor.active_jobs),
            'timestamp': datetime.utcnow().isoformat()
        }

    except Exception as e:
        logger.error(f"AI health check failed: {str(e)}")
        return {
            'status': 'unhealthy',
            'error': str(e),
            'timestamp': datetime.utcnow().isoformat()
        }


# Async helper functions

async def _generate_ai_image_async(
    job_id: str,
    generation_params: Dict[str, Any],
    user_id: Optional[str],
    task_id: str
) -> Dict[str, Any]:
    """Async wrapper for AI image generation."""
    try:
        # Initialize services
        ai_processor = AIProcessorService()
        storage_service = FileStorageService()

        # Get job from processor
        job = await ai_processor.get_job_status(job_id)
        if not job:
            raise ValueError(f"AI generation job {job_id} not found")

        # Update job status to processing
        job.status = GenerationStatus.PROCESSING
        start_time = time.time()

        # Create temporary directory for AI outputs
        temp_dir = "/tmp/ai_processing"
        os.makedirs(temp_dir, exist_ok=True)

        # Initialize AI services
        from ..services.ai.stable_diffusion import StableDiffusionService
        from ..services.ai.model_manager import ModelManager
        from ..services.ai.image_optimizer import ImageOptimizer, OptimizationParams, OptimizationType

        sd_service = StableDiffusionService()
        model_manager = ModelManager()
        image_optimizer = ImageOptimizer()

        # Get generation parameters
        prompt = generation_params.get('prompt', 'AI Generated Image')
        negative_prompt = generation_params.get('negative_prompt', '')
        width = generation_params.get('width', 512)
        height = generation_params.get('height', 512)
        num_inference_steps = generation_params.get('num_inference_steps', 20)
        guidance_scale = generation_params.get('guidance_scale', 7.5)
        seed = generation_params.get('seed')
        model_id = generation_params.get('model', 'sd-2-1')

        try:
            # Ensure model is available
            model_info = model_manager.get_model(model_id)
            if not model_info or model_info.status != 'installed':
                logger.warning(f"Model {model_id} not installed, falling back to placeholder generation")
                # Fallback to placeholder generation for now
                from PIL import Image, ImageDraw
                img = Image.new('RGB', (width, height), color='white')
                draw = ImageDraw.Draw(img)
                draw.rectangle([50, 50, width-50, height-50], outline='black', width=3)
                draw.text((60, 60), f"AI: {prompt[:50]}...", fill='black')
                temp_image_path = os.path.join(temp_dir, f"{job_id}.png")
                img.save(temp_image_path, 'PNG')
            else:
                # Load the model if needed
                if not sd_service.is_model_loaded() or sd_service.current_model_id != model_info.huggingface_id:
                    logger.info(f"Loading model: {model_info.huggingface_id}")
                    await sd_service.load_model(model_info.huggingface_id)

                # Generate the image using Stable Diffusion
                logger.info(f"Generating image with prompt: {prompt[:100]}...")
                generated_image = await sd_service.generate_image(
                    prompt=prompt,
                    negative_prompt=negative_prompt,
                    width=width,
                    height=height,
                    num_inference_steps=num_inference_steps,
                    guidance_scale=guidance_scale,
                    seed=seed
                )

                # Save generated image
                temp_image_path = os.path.join(temp_dir, f"{job_id}.png")
                generated_image.save(temp_image_path, 'PNG')

                # Mark model as used
                await model_manager.mark_model_used(model_id)

        except Exception as model_error:
            logger.error(f"AI model generation failed: {model_error}")
            logger.info("Falling back to placeholder generation")
            # Fallback to placeholder generation
            from PIL import Image, ImageDraw
            img = Image.new('RGB', (width, height), color='white')
            draw = ImageDraw.Draw(img)
            draw.rectangle([50, 50, width-50, height-50], outline='black', width=3)
            draw.text((60, 60), f"Fallback: {prompt[:45]}...", fill='black')
            temp_image_path = os.path.join(temp_dir, f"{job_id}.png")
            img.save(temp_image_path, 'PNG')

        # Apply laser optimization if requested
        if generation_params.get('optimize_for_laser', True):
            optimized_path = os.path.join(temp_dir, f"{job_id}_optimized.png")

            # Determine optimization type based on laser type and material
            laser_type = generation_params.get('laser_type', 'engraving')
            optimization_type_mapping = {
                'engraving': OptimizationType.ENGRAVING,
                'cutting': OptimizationType.CUTTING,
                'scoring': OptimizationType.LINE_ART,
                'marking': OptimizationType.SILHOUETTE
            }

            optimization_type = optimization_type_mapping.get(laser_type, OptimizationType.AUTO)

            # Create optimization parameters
            optimization_params = OptimizationParams(
                optimization_type=optimization_type,
                contrast_boost=1.5,
                edge_enhancement=True,
                noise_reduction=True,
                size_optimization=True
            )

            try:
                # Optimize the generated image
                optimization_result = image_optimizer.optimize_for_laser(
                    temp_image_path,
                    optimized_path,
                    optimization_params
                )

                logger.info(f"Laser optimization completed with quality score: {optimization_result.quality_score:.2f}")

                # Use optimized image as final result
                final_image_path = optimized_path
            except Exception as opt_error:
                logger.error(f"Laser optimization failed: {opt_error}")
                # Use original image if optimization fails
                final_image_path = temp_image_path
        else:
            final_image_path = temp_image_path

        # Store the generated image
        with open(final_image_path, 'rb') as f:
            image_content = f.read()

        # Store in permanent location
        stored_path = await storage_service.store_ai_generated_file(
            image_content,
            f"ai_generated_{job_id}.png",
            user_id
        )

        # Clean up temporary files
        try:
            if os.path.exists(temp_image_path):
                os.unlink(temp_image_path)
            if 'optimized_path' in locals() and os.path.exists(optimized_path):
                os.unlink(optimized_path)
        except Exception:
            pass

        # Update job status
        processing_time = time.time() - start_time
        job.status = GenerationStatus.COMPLETED
        job.completed_at = datetime.utcnow()
        job.processing_time = processing_time
        job.images = [stored_path]

        return {
            'job_id': job_id,
            'task_id': task_id,
            'image_path': stored_path,
            'processing_time': processing_time,
            'metadata': {
                'prompt': generation_params.get('prompt'),
                'model': generation_params.get('model'),
                'dimensions': f"{width}x{height}",
                'optimized_for_laser': generation_params.get('optimize_for_laser', True)
            },
            'message': 'AI image generation completed successfully'
        }

    except Exception as e:
        # Update job status to failed
        await _update_job_status_async(job_id, GenerationStatus.FAILED, str(e))
        raise e


async def _optimize_for_laser_async(
    file_id: str,
    optimization_params: Dict[str, Any],
    user_id: str,
    task_id: str
) -> Dict[str, Any]:
    """Async wrapper for laser optimization."""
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
            ai_processor = AIProcessorService()
            storage_service = FileStorageService()

            # Update status to processing
            file_record.status = FileStatus.PROCESSING
            await db.commit()

            # Get file path
            input_path = await storage_service.get_file_path(file_record)

            # Parse optimization parameters
            params = LaserOptimizationParams(**optimization_params)

            # Generate output filename
            output_filename = f"{uuid.uuid4()}_laser_optimized.png"
            output_path = f"/tmp/{output_filename}"

            # Optimize for laser
            optimized_metadata = await ai_processor.optimize_for_laser_cutting(
                input_path,
                output_path,
                params
            )

            # Read optimized file content
            with open(output_path, 'rb') as f:
                optimized_content = f.read()

            # Store optimized file
            optimized_file_path = await storage_service.store_processed_file(
                optimized_content,
                file_record,
                "_laser_optimized"
            )

            # Update file record
            file_record.status = FileStatus.READY
            file_record.processing_error = None
            await db.commit()

            # Clean up temporary file
            try:
                os.unlink(output_path)
            except Exception:
                pass

            return {
                'file_id': file_id,
                'task_id': task_id,
                'optimized_file_path': optimized_file_path,
                'metadata': {
                    'format': optimized_metadata.format,
                    'dimensions': f"{optimized_metadata.dimensions.width}x{optimized_metadata.dimensions.height}",
                    'file_size': optimized_metadata.file_size,
                    'optimization_params': optimization_params
                },
                'message': 'Laser optimization completed successfully'
            }

        except Exception as e:
            # Update file status to error
            if 'file_record' in locals():
                file_record.status = FileStatus.ERROR
                file_record.processing_error = f"Laser optimization failed: {str(e)}"
                await db.commit()

            raise e


async def _enhance_image_quality_async(
    file_id: str,
    enhancement_params: Dict[str, Any],
    user_id: str,
    task_id: str
) -> Dict[str, Any]:
    """Async wrapper for image quality enhancement."""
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

            # Update status to processing
            file_record.status = FileStatus.PROCESSING
            await db.commit()

            # Get file path
            input_path = await storage_service.get_file_path(file_record)

            # Apply enhancement (placeholder implementation)
            from PIL import Image, ImageEnhance

            with Image.open(input_path) as img:
                enhanced_img = img.copy()

                # Apply enhancements based on parameters
                if enhancement_params.get('contrast_boost', 0) > 0:
                    enhancer = ImageEnhance.Contrast(enhanced_img)
                    enhanced_img = enhancer.enhance(1.0 + enhancement_params['contrast_boost'])

                if enhancement_params.get('sharpness_boost', 0) > 0:
                    enhancer = ImageEnhance.Sharpness(enhanced_img)
                    enhanced_img = enhancer.enhance(1.0 + enhancement_params['sharpness_boost'])

                # Save enhanced image
                output_filename = f"{uuid.uuid4()}_enhanced.png"
                output_path = f"/tmp/{output_filename}"
                enhanced_img.save(output_path, 'PNG', optimize=True)

            # Read enhanced file content
            with open(output_path, 'rb') as f:
                enhanced_content = f.read()

            # Store enhanced file
            enhanced_file_path = await storage_service.store_processed_file(
                enhanced_content,
                file_record,
                "_enhanced"
            )

            # Update file record
            file_record.status = FileStatus.READY
            file_record.processing_error = None
            await db.commit()

            # Clean up temporary file
            try:
                os.unlink(output_path)
            except Exception:
                pass

            return {
                'file_id': file_id,
                'task_id': task_id,
                'enhanced_file_path': enhanced_file_path,
                'enhancement_params': enhancement_params,
                'message': 'Image quality enhancement completed successfully'
            }

        except Exception as e:
            # Update file status to error
            if 'file_record' in locals():
                file_record.status = FileStatus.ERROR
                file_record.processing_error = f"Enhancement failed: {str(e)}"
                await db.commit()

            raise e


async def _update_job_status_async(
    job_id: str,
    status: GenerationStatus,
    error_message: Optional[str] = None
) -> None:
    """Update AI generation job status."""
    try:
        ai_processor = AIProcessorService()
        job = await ai_processor.get_job_status(job_id)

        if job:
            job.status = status
            if error_message:
                job.error_message = error_message
            if status in [GenerationStatus.COMPLETED, GenerationStatus.FAILED, GenerationStatus.CANCELLED]:
                job.completed_at = datetime.utcnow()

    except Exception as e:
        logger.error(f"Failed to update job status for {job_id}: {str(e)}")