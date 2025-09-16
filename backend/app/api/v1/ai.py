"""
AI generation and model management API endpoints.
"""

import logging
import uuid
from typing import List, Optional, Dict, Any
from fastapi import APIRouter, Depends, HTTPException, BackgroundTasks, status
from sqlalchemy.ext.asyncio import AsyncSession
from pydantic import BaseModel, Field

from ...auth.dependencies import get_current_user
from ...db.database import get_async_session
from ...models.user import User
from ...services.ai_processor import AIProcessorService, GenerationRequest, LaserOptimizationParams
from ...services.ai.model_manager import ModelManager
from ...services.ai.prompt_processor import PromptProcessor, LaserStyle
from ...services.ai.cloud_ai import CloudAIService, CloudProvider, CloudGenerationRequest
from ...services.ai_tasks import (
    generate_ai_image, batch_generate_ai_images, optimize_image_for_laser,
    process_ai_generation_queue, enhance_image_quality
)
from ...core.exceptions import AIProcessingError

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/ai", tags=["AI Generation"])


# Request/Response Models

class GenerationParams(BaseModel):
    """AI image generation parameters."""
    prompt: str = Field(..., min_length=1, max_length=1000, description="Text prompt for image generation")
    negative_prompt: Optional[str] = Field(None, max_length=500, description="Negative prompt to avoid")
    model: str = Field("sd-2-1", description="AI model to use")
    width: int = Field(512, ge=256, le=2048, description="Image width")
    height: int = Field(512, ge=256, le=2048, description="Image height")
    num_inference_steps: int = Field(20, ge=10, le=100, description="Number of denoising steps")
    guidance_scale: float = Field(7.5, ge=1.0, le=20.0, description="Guidance scale")
    seed: Optional[int] = Field(None, ge=0, description="Random seed for reproducibility")
    optimize_for_laser: bool = Field(True, description="Apply laser optimization")


class BatchGenerationParams(BaseModel):
    """Batch AI image generation parameters."""
    prompts: List[str] = Field(..., min_items=1, max_items=10, description="List of prompts to generate")
    base_params: GenerationParams = Field(..., description="Base generation parameters")
    variations: bool = Field(False, description="Generate variations of prompts")


class CloudGenerationParams(BaseModel):
    """Cloud AI generation parameters."""
    provider: CloudProvider = Field(..., description="Cloud AI provider")
    prompt: str = Field(..., min_length=1, max_length=1000, description="Text prompt")
    negative_prompt: Optional[str] = Field(None, max_length=500, description="Negative prompt")
    model: str = Field(..., description="Provider-specific model name")
    width: int = Field(512, ge=256, le=2048, description="Image width")
    height: int = Field(512, ge=256, le=2048, description="Image height")
    num_images: int = Field(1, ge=1, le=4, description="Number of images to generate")
    guidance_scale: float = Field(7.5, ge=1.0, le=20.0, description="Guidance scale")
    num_inference_steps: int = Field(50, ge=10, le=100, description="Number of steps")
    seed: Optional[int] = Field(None, description="Random seed")


class PromptOptimizationRequest(BaseModel):
    """Request for prompt optimization."""
    prompt: str = Field(..., min_length=1, max_length=1000, description="Original prompt")
    style: Optional[LaserStyle] = Field(None, description="Target laser style")


class ModelDownloadRequest(BaseModel):
    """Request to download a model."""
    model_id: str = Field(..., description="Model identifier to download")


class LaserOptimizationRequest(BaseModel):
    """Request for laser optimization."""
    file_id: str = Field(..., description="File ID to optimize")
    optimization_type: str = Field("auto", description="Type of optimization")
    contrast_boost: float = Field(1.2, ge=0.5, le=3.0, description="Contrast boost factor")
    brightness_adjustment: float = Field(0.0, ge=-0.5, le=0.5, description="Brightness adjustment")
    threshold: int = Field(127, ge=0, le=255, description="Threshold for binary conversion")
    target_width: Optional[int] = Field(None, ge=100, le=4000, description="Target width")
    target_height: Optional[int] = Field(None, ge=100, le=4000, description="Target height")


# Response Models

class GenerationJobResponse(BaseModel):
    """AI generation job response."""
    job_id: str
    status: str
    progress: float
    created_at: str
    started_at: Optional[str] = None
    completed_at: Optional[str] = None
    result_path: Optional[str] = None
    error_message: Optional[str] = None


class ModelInfoResponse(BaseModel):
    """Model information response."""
    id: str
    name: str
    description: str
    model_type: str
    size_gb: float
    status: str
    requirements: Dict[str, Any]
    installed_at: Optional[str] = None
    last_used: Optional[str] = None


class QueueStatusResponse(BaseModel):
    """Queue status response."""
    queue_length: int
    active_jobs: int
    is_processing: bool
    stats: Dict[str, Any]


# Endpoints

@router.post("/generate", response_model=Dict[str, str])
async def generate_image(
    params: GenerationParams,
    background_tasks: BackgroundTasks,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_async_session)
):
    """
    Generate a single AI image.
    """
    try:
        # Create generation request
        generation_params = {
            "prompt": params.prompt,
            "negative_prompt": params.negative_prompt,
            "model": params.model,
            "width": params.width,
            "height": params.height,
            "num_inference_steps": params.num_inference_steps,
            "guidance_scale": params.guidance_scale,
            "seed": params.seed,
            "optimize_for_laser": params.optimize_for_laser
        }

        # Generate job ID
        job_id = str(uuid.uuid4())

        # Submit task to Celery
        task = generate_ai_image.delay(
            job_id=job_id,
            generation_params=generation_params,
            user_id=str(current_user.id)
        )

        logger.info(f"Submitted AI generation job {job_id} for user {current_user.id}")

        return {
            "job_id": job_id,
            "task_id": task.id,
            "status": "submitted",
            "message": "AI image generation started"
        }

    except Exception as e:
        logger.error(f"Failed to submit AI generation: {e}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to start AI generation: {str(e)}"
        )


@router.post("/generate/batch", response_model=Dict[str, Any])
async def generate_batch_images(
    params: BatchGenerationParams,
    background_tasks: BackgroundTasks,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_async_session)
):
    """
    Generate multiple AI images in batch.
    """
    try:
        # Process prompts and generate variations if requested
        prompts = params.prompts
        if params.variations:
            prompt_processor = PromptProcessor()
            expanded_prompts = []
            for prompt in prompts:
                variations = prompt_processor.generate_variations(prompt, count=3)
                expanded_prompts.extend([var["prompt"] for var in variations])
            prompts = expanded_prompts

        # Prepare generation parameters for each prompt
        job_ids = []
        generation_params_list = []

        for prompt in prompts:
            job_id = str(uuid.uuid4())
            job_ids.append(job_id)

            gen_params = {
                "prompt": prompt,
                "negative_prompt": params.base_params.negative_prompt,
                "model": params.base_params.model,
                "width": params.base_params.width,
                "height": params.base_params.height,
                "num_inference_steps": params.base_params.num_inference_steps,
                "guidance_scale": params.base_params.guidance_scale,
                "seed": params.base_params.seed,
                "optimize_for_laser": params.base_params.optimize_for_laser
            }
            generation_params_list.append(gen_params)

        # Submit batch task to Celery
        task = batch_generate_ai_images.delay(
            job_ids=job_ids,
            generation_params_list=generation_params_list,
            user_id=str(current_user.id)
        )

        logger.info(f"Submitted batch AI generation with {len(job_ids)} jobs for user {current_user.id}")

        return {
            "batch_id": task.id,
            "job_ids": job_ids,
            "total_jobs": len(job_ids),
            "status": "submitted",
            "message": f"Batch AI generation started with {len(job_ids)} images"
        }

    except Exception as e:
        logger.error(f"Failed to submit batch AI generation: {e}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to start batch AI generation: {str(e)}"
        )


@router.post("/generate/cloud", response_model=Dict[str, str])
async def generate_cloud_image(
    params: CloudGenerationParams,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_async_session)
):
    """
    Generate AI image using cloud providers.
    """
    try:
        cloud_ai = CloudAIService()

        if not cloud_ai.is_provider_available(params.provider):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Provider {params.provider.value} not configured"
            )

        # Create cloud generation request
        cloud_request = CloudGenerationRequest(
            provider=params.provider,
            model=params.model,
            prompt=params.prompt,
            negative_prompt=params.negative_prompt,
            width=params.width,
            height=params.height,
            num_images=params.num_images,
            guidance_scale=params.guidance_scale,
            num_inference_steps=params.num_inference_steps,
            seed=params.seed
        )

        # Generate using cloud service
        result = await cloud_ai.generate_image(cloud_request)

        logger.info(f"Generated {len(result.images)} images using {params.provider.value} for user {current_user.id}")

        return {
            "provider": result.provider.value,
            "model": result.model,
            "images": result.images,
            "generation_time": result.generation_time,
            "cost_estimate": result.cost_estimate,
            "message": "Cloud AI generation completed"
        }

    except Exception as e:
        logger.error(f"Failed cloud AI generation: {e}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Cloud AI generation failed: {str(e)}"
        )


@router.get("/jobs/{job_id}", response_model=GenerationJobResponse)
async def get_job_status(
    job_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_async_session)
):
    """
    Get status of an AI generation job.
    """
    try:
        ai_processor = AIProcessorService()
        job_status = await ai_processor.get_job_status(job_id)

        if not job_status:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Job not found"
            )

        # Convert to response model
        return GenerationJobResponse(
            job_id=job_status.id,
            status=job_status.status.value,
            progress=job_status.progress,
            created_at=job_status.created_at.isoformat(),
            started_at=job_status.started_at.isoformat() if job_status.started_at else None,
            completed_at=job_status.completed_at.isoformat() if job_status.completed_at else None,
            result_path=job_status.images[0] if job_status.images else None,
            error_message=job_status.error_message
        )

    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Failed to get job status: {e}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to get job status: {str(e)}"
        )


@router.delete("/jobs/{job_id}")
async def cancel_job(
    job_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_async_session)
):
    """
    Cancel an AI generation job.
    """
    try:
        ai_processor = AIProcessorService()
        success = await ai_processor.cancel_job(job_id)

        if not success:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Job could not be cancelled (may already be completed or running)"
            )

        return {"message": f"Job {job_id} cancelled successfully"}

    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Failed to cancel job: {e}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to cancel job: {str(e)}"
        )


@router.get("/queue/status", response_model=QueueStatusResponse)
async def get_queue_status(
    current_user: User = Depends(get_current_user)
):
    """
    Get AI generation queue status.
    """
    try:
        ai_processor = AIProcessorService()
        queue_status = ai_processor.get_queue_status()

        return QueueStatusResponse(**queue_status)

    except Exception as e:
        logger.error(f"Failed to get queue status: {e}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to get queue status: {str(e)}"
        )


@router.get("/models/", response_model=List[ModelInfoResponse])
async def list_models(current_user: User = Depends(get_current_user)):
    """
    Get list of available AI models.
    """
    try:
        model_manager = ModelManager()
        models = model_manager.list_models()

        return [
            ModelInfoResponse(
                id=model.id,
                name=model.name,
                description=model.description,
                model_type=model.model_type,
                size_gb=model.size_gb,
                status=model.status,
                requirements=model.requirements,
                installed_at=model.installed_at.isoformat() if model.installed_at else None,
                last_used=model.last_used.isoformat() if model.last_used else None
            )
            for model in models
        ]

    except Exception as e:
        logger.error(f"Failed to list models: {e}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to list models: {str(e)}"
        )


@router.post("/models/download", response_model=Dict[str, str])
async def download_model(
    request: ModelDownloadRequest,
    background_tasks: BackgroundTasks,
    current_user: User = Depends(get_current_user)
):
    """
    Download and install an AI model.
    """
    try:
        model_manager = ModelManager()

        # Check if model exists
        model_info = model_manager.get_model(request.model_id)
        if not model_info:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Model not found"
            )

        # Start download in background
        def download_callback(progress: float):
            logger.info(f"Model {request.model_id} download progress: {progress:.1%}")

        background_tasks.add_task(
            model_manager.download_model,
            request.model_id,
            download_callback
        )

        return {
            "model_id": request.model_id,
            "status": "download_started",
            "message": f"Model {request.model_id} download started"
        }

    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Failed to start model download: {e}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to start model download: {str(e)}"
        )


@router.delete("/models/{model_id}")
async def delete_model(
    model_id: str,
    current_user: User = Depends(get_current_user)
):
    """
    Delete an installed AI model.
    """
    try:
        model_manager = ModelManager()
        success = await model_manager.delete_model(model_id)

        if not success:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Model could not be deleted"
            )

        return {"message": f"Model {model_id} deleted successfully"}

    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Failed to delete model: {e}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to delete model: {str(e)}"
        )


@router.post("/prompts/optimize", response_model=Dict[str, Any])
async def optimize_prompt(
    request: PromptOptimizationRequest,
    current_user: User = Depends(get_current_user)
):
    """
    Optimize prompt for laser engraving.
    """
    try:
        prompt_processor = PromptProcessor()

        # Optimize prompt
        optimized_prompt, negative_prompt = prompt_processor.optimize_for_laser(
            request.prompt,
            request.style
        )

        # Validate safety
        is_safe, warnings = prompt_processor.validate_prompt_safety(request.prompt)

        return {
            "original_prompt": request.prompt,
            "optimized_prompt": optimized_prompt,
            "negative_prompt": negative_prompt,
            "detected_style": request.style.value if request.style else "auto",
            "is_safe": is_safe,
            "warnings": warnings
        }

    except Exception as e:
        logger.error(f"Failed to optimize prompt: {e}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to optimize prompt: {str(e)}"
        )


@router.get("/prompts/templates", response_model=Dict[str, Any])
async def get_prompt_templates(current_user: User = Depends(get_current_user)):
    """
    Get available prompt templates.
    """
    try:
        prompt_processor = PromptProcessor()
        templates = prompt_processor.get_all_templates()

        return {"templates": templates}

    except Exception as e:
        logger.error(f"Failed to get prompt templates: {e}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to get prompt templates: {str(e)}"
        )


@router.post("/optimize/laser", response_model=Dict[str, str])
async def optimize_for_laser(
    request: LaserOptimizationRequest,
    background_tasks: BackgroundTasks,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_async_session)
):
    """
    Optimize image for laser cutting/engraving.
    """
    try:
        optimization_params = {
            "optimization_type": request.optimization_type,
            "contrast_boost": request.contrast_boost,
            "brightness_adjustment": request.brightness_adjustment,
            "threshold": request.threshold,
            "target_width": request.target_width,
            "target_height": request.target_height
        }

        # Submit optimization task
        task = optimize_image_for_laser.delay(
            file_id=request.file_id,
            optimization_params=optimization_params,
            user_id=str(current_user.id)
        )

        return {
            "task_id": task.id,
            "file_id": request.file_id,
            "status": "optimization_started",
            "message": "Laser optimization started"
        }

    except Exception as e:
        logger.error(f"Failed to start laser optimization: {e}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to start laser optimization: {str(e)}"
        )


@router.get("/providers/cloud", response_model=List[str])
async def get_cloud_providers(current_user: User = Depends(get_current_user)):
    """
    Get available cloud AI providers.
    """
    try:
        cloud_ai = CloudAIService()
        providers = [provider.value for provider in cloud_ai.get_configured_providers()]

        return providers

    except Exception as e:
        logger.error(f"Failed to get cloud providers: {e}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to get cloud providers: {str(e)}"
        )


@router.get("/providers/{provider}/models", response_model=Dict[str, Any])
async def get_provider_models(
    provider: str,
    current_user: User = Depends(get_current_user)
):
    """
    Get available models for a cloud provider.
    """
    try:
        # Convert string to enum
        try:
            provider_enum = CloudProvider(provider)
        except ValueError:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Unknown provider: {provider}"
            )

        cloud_ai = CloudAIService()
        models = await cloud_ai.get_available_models(provider_enum)

        return {"provider": provider, "models": models}

    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Failed to get provider models: {e}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to get provider models: {str(e)}"
        )