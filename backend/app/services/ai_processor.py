"""
AI Processing Pipeline & Optimization Service.

This service orchestrates the AI image generation and optimization pipeline specifically
designed for laser cutting and engraving applications. It handles prompt engineering,
batch processing, and post-processing optimization for laser-compatible outputs.
"""
import asyncio
import logging
import uuid
import tempfile
import os
from datetime import datetime, timedelta
from typing import Optional, Dict, Any, List, Tuple, Union
from pathlib import Path
from dataclasses import dataclass, asdict
from enum import Enum
import json

import cv2
import numpy as np
from PIL import Image, ImageEnhance, ImageFilter, ImageOps
import torch

from ..core.config import get_settings
from ..core.exceptions import ProcessingError, ValidationError
from ..services.image_processor import ImageProcessorService
from ..services.file_storage import FileStorageService
from ..schemas.image import ImageMetadata, ImageDimensions

logger = logging.getLogger(__name__)
settings = get_settings()


class GenerationStatus(str, Enum):
    """AI generation job status."""
    PENDING = "pending"
    PROCESSING = "processing"
    COMPLETED = "completed"
    FAILED = "failed"
    CANCELLED = "cancelled"


class AIModel(str, Enum):
    """Available AI models."""
    STABLE_DIFFUSION_1_5 = "stable-diffusion-v1-5"
    STABLE_DIFFUSION_2_1 = "stable-diffusion-2-1"
    STABLE_DIFFUSION_XL = "stable-diffusion-xl-base-1.0"
    OPENJOURNEY = "prompthero/openjourney"
    ANYTHING_V4 = "andite/anything-v4.0"


class LaserType(str, Enum):
    """Laser cutting/engraving types."""
    ENGRAVING = "engraving"
    CUTTING = "cutting"
    SCORING = "scoring"
    MARKING = "marking"


class MaterialType(str, Enum):
    """Material types for laser processing."""
    WOOD = "wood"
    ACRYLIC = "acrylic"
    LEATHER = "leather"
    CARDBOARD = "cardboard"
    METAL = "metal"
    FABRIC = "fabric"
    GLASS = "glass"


@dataclass
class GenerationRequest:
    """AI image generation request parameters."""
    prompt: str
    negative_prompt: Optional[str] = None
    width: int = 512
    height: int = 512
    num_inference_steps: int = 20
    guidance_scale: float = 7.5
    seed: Optional[int] = None
    model: AIModel = AIModel.STABLE_DIFFUSION_1_5
    laser_type: LaserType = LaserType.ENGRAVING
    material_type: MaterialType = MaterialType.WOOD
    optimize_for_laser: bool = True
    batch_size: int = 1
    num_variations: int = 1


@dataclass
class GenerationResult:
    """AI image generation result."""
    job_id: str
    status: GenerationStatus
    images: List[str]  # File paths
    metadata: Dict[str, Any]
    created_at: datetime
    completed_at: Optional[datetime] = None
    error_message: Optional[str] = None
    processing_time: Optional[float] = None


@dataclass
class PromptTemplate:
    """Laser-optimized prompt template."""
    name: str
    category: str
    base_prompt: str
    laser_keywords: List[str]
    negative_prompt: str
    recommended_settings: Dict[str, Any]


@dataclass
class LaserOptimizationParams:
    """Parameters for laser-specific image optimization."""
    contrast_boost: float = 1.5
    detail_threshold: float = 0.1
    edge_enhancement: bool = True
    size_optimization: bool = True
    vectorization_quality: str = "medium"  # low, medium, high
    line_weight_min: float = 0.1  # mm
    gradient_removal: bool = True


class AIProcessorService:
    """
    Main AI processing service for laser-optimized image generation.

    Handles the complete workflow from prompt to laser-ready output:
    1. Intelligent prompt engineering for laser applications
    2. AI model management and generation
    3. Batch processing and queue management
    4. Laser-specific post-processing optimization
    5. Format conversion and output preparation
    """

    def __init__(self):
        """Initialize the AI processor service."""
        self.image_processor = ImageProcessorService()
        self.file_storage = FileStorageService()
        self.active_jobs: Dict[str, GenerationResult] = {}
        self.prompt_templates = self._load_prompt_templates()
        self.device = self._detect_device()

        # AI model will be loaded lazily
        self._current_model = None
        self._current_model_name = None

    def _detect_device(self) -> str:
        """Detect available compute device (CUDA, MPS, CPU)."""
        if torch.cuda.is_available():
            return "cuda"
        elif hasattr(torch.backends, 'mps') and torch.backends.mps.is_available():
            return "mps"
        else:
            return "cpu"

    def _load_prompt_templates(self) -> Dict[str, PromptTemplate]:
        """Load predefined prompt templates optimized for laser cutting."""
        templates = {
            "simple_icon": PromptTemplate(
                name="Simple Icon",
                category="icons",
                base_prompt="simple {subject} icon, minimal design, black and white, high contrast, clean lines, no background",
                laser_keywords=["simple", "minimal", "clean lines", "high contrast"],
                negative_prompt="complex details, gradients, shadows, photorealistic, blurry, low contrast, fine textures",
                recommended_settings={
                    "guidance_scale": 8.0,
                    "num_inference_steps": 25,
                    "width": 512,
                    "height": 512
                }
            ),
            "geometric_pattern": PromptTemplate(
                name="Geometric Pattern",
                category="patterns",
                base_prompt="geometric {pattern} pattern, repeating design, bold lines, high contrast, laser cut style",
                laser_keywords=["geometric", "bold lines", "repeating", "laser cut style"],
                negative_prompt="organic shapes, curves, gradients, soft edges, photorealistic textures",
                recommended_settings={
                    "guidance_scale": 9.0,
                    "num_inference_steps": 30,
                    "width": 512,
                    "height": 512
                }
            ),
            "text_design": PromptTemplate(
                name="Text Design",
                category="typography",
                base_prompt="typography design '{text}', bold font, high contrast, laser engraving style, decorative elements",
                laser_keywords=["typography", "bold font", "laser engraving style", "decorative"],
                negative_prompt="thin fonts, script fonts, complex backgrounds, gradients, photorealistic",
                recommended_settings={
                    "guidance_scale": 7.5,
                    "num_inference_steps": 20,
                    "width": 768,
                    "height": 256
                }
            ),
            "nature_silhouette": PromptTemplate(
                name="Nature Silhouette",
                category="nature",
                base_prompt="silhouette of {subject}, black shape on white background, clean edges, nature design",
                laser_keywords=["silhouette", "clean edges", "black and white"],
                negative_prompt="details inside silhouette, gradients, complex textures, photorealistic",
                recommended_settings={
                    "guidance_scale": 8.5,
                    "num_inference_steps": 25,
                    "width": 512,
                    "height": 512
                }
            ),
            "logo_design": PromptTemplate(
                name="Logo Design",
                category="logos",
                base_prompt="logo design for {company}, modern, minimalist, vector style, single color, professional",
                laser_keywords=["logo", "minimalist", "vector style", "single color"],
                negative_prompt="complex gradients, multiple colors, photorealistic, fine details",
                recommended_settings={
                    "guidance_scale": 7.0,
                    "num_inference_steps": 30,
                    "width": 512,
                    "height": 512
                }
            )
        }
        return templates

    async def optimize_prompt_for_laser(
        self,
        prompt: str,
        laser_type: LaserType = LaserType.ENGRAVING,
        material_type: MaterialType = MaterialType.WOOD
    ) -> Tuple[str, str]:
        """
        Optimize a user prompt for laser cutting applications.

        Args:
            prompt: Original user prompt
            laser_type: Type of laser operation
            material_type: Target material

        Returns:
            Tuple of (optimized_prompt, negative_prompt)
        """
        try:
            # Base laser optimization keywords
            laser_keywords = [
                "high contrast",
                "clean lines",
                "bold design",
                "laser engraving style"
            ]

            # Material-specific adjustments
            if material_type == MaterialType.WOOD:
                laser_keywords.extend(["wood engraving", "rustic"])
            elif material_type == MaterialType.ACRYLIC:
                laser_keywords.extend(["modern", "sleek"])
            elif material_type == MaterialType.LEATHER:
                laser_keywords.extend(["embossed", "textured"])

            # Laser type adjustments
            if laser_type == LaserType.CUTTING:
                laser_keywords.extend(["vector design", "outline only"])
            elif laser_type == LaserType.ENGRAVING:
                laser_keywords.extend(["detailed texture", "depth variation"])

            # Build optimized prompt
            optimized_prompt = f"{prompt}, {', '.join(laser_keywords)}"

            # Standard negative prompt for laser applications
            negative_prompt = (
                "photorealistic, gradients, soft edges, blur, low contrast, "
                "fine details, complex textures, multiple colors, shadows, "
                "depth of field, bokeh, noise, artifacts"
            )

            return optimized_prompt, negative_prompt

        except Exception as e:
            logger.error(f"Prompt optimization failed: {str(e)}")
            raise ProcessingError(f"Failed to optimize prompt: {str(e)}")

    async def apply_prompt_template(
        self,
        template_name: str,
        variables: Dict[str, str]
    ) -> Tuple[str, str, Dict[str, Any]]:
        """
        Apply a predefined prompt template with variable substitution.

        Args:
            template_name: Name of the template to use
            variables: Variables to substitute in template

        Returns:
            Tuple of (prompt, negative_prompt, settings)
        """
        try:
            if template_name not in self.prompt_templates:
                raise ValueError(f"Template '{template_name}' not found")

            template = self.prompt_templates[template_name]

            # Substitute variables in the base prompt
            prompt = template.base_prompt.format(**variables)

            return prompt, template.negative_prompt, template.recommended_settings

        except Exception as e:
            logger.error(f"Template application failed: {str(e)}")
            raise ProcessingError(f"Failed to apply template: {str(e)}")

    async def generate_prompt_variations(
        self,
        base_prompt: str,
        num_variations: int = 5
    ) -> List[str]:
        """
        Generate variations of a base prompt for diverse results.

        Args:
            base_prompt: Base prompt to vary
            num_variations: Number of variations to generate

        Returns:
            List of prompt variations
        """
        try:
            # Style variations
            style_modifiers = [
                "minimalist style",
                "geometric style",
                "art deco style",
                "modern design",
                "vintage style",
                "industrial design"
            ]

            # Technique variations
            technique_modifiers = [
                "line art style",
                "silhouette design",
                "stencil design",
                "blueprint style",
                "technical drawing"
            ]

            variations = []
            for i in range(num_variations):
                if i < len(style_modifiers):
                    variation = f"{base_prompt}, {style_modifiers[i]}"
                elif i - len(style_modifiers) < len(technique_modifiers):
                    idx = i - len(style_modifiers)
                    variation = f"{base_prompt}, {technique_modifiers[idx]}"
                else:
                    # Combine modifiers for additional variations
                    style_idx = i % len(style_modifiers)
                    tech_idx = (i // len(style_modifiers)) % len(technique_modifiers)
                    variation = f"{base_prompt}, {style_modifiers[style_idx]}, {technique_modifiers[tech_idx]}"

                variations.append(variation)

            return variations

        except Exception as e:
            logger.error(f"Prompt variation generation failed: {str(e)}")
            raise ProcessingError(f"Failed to generate prompt variations: {str(e)}")

    async def create_generation_job(
        self,
        request: GenerationRequest,
        user_id: Optional[str] = None
    ) -> str:
        """
        Create a new AI generation job.

        Args:
            request: Generation request parameters
            user_id: Optional user ID for tracking

        Returns:
            Job ID for tracking
        """
        try:
            job_id = str(uuid.uuid4())

            # Optimize prompt if requested
            if request.optimize_for_laser:
                optimized_prompt, negative_prompt = await self.optimize_prompt_for_laser(
                    request.prompt,
                    request.laser_type,
                    request.material_type
                )
                request.prompt = optimized_prompt
                if not request.negative_prompt:
                    request.negative_prompt = negative_prompt

            # Create job record
            job = GenerationResult(
                job_id=job_id,
                status=GenerationStatus.PENDING,
                images=[],
                metadata={
                    "request": asdict(request),
                    "user_id": user_id,
                    "device": self.device
                },
                created_at=datetime.utcnow()
            )

            self.active_jobs[job_id] = job

            logger.info(f"Created AI generation job {job_id} for user {user_id}")
            return job_id

        except Exception as e:
            logger.error(f"Job creation failed: {str(e)}")
            raise ProcessingError(f"Failed to create generation job: {str(e)}")

    async def get_job_status(self, job_id: str) -> Optional[GenerationResult]:
        """
        Get the status of a generation job.

        Args:
            job_id: Job ID to check

        Returns:
            Job result or None if not found
        """
        return self.active_jobs.get(job_id)

    async def cancel_job(self, job_id: str) -> bool:
        """
        Cancel a running generation job.

        Args:
            job_id: Job ID to cancel

        Returns:
            True if cancelled successfully
        """
        try:
            if job_id in self.active_jobs:
                job = self.active_jobs[job_id]
                if job.status in [GenerationStatus.PENDING, GenerationStatus.PROCESSING]:
                    job.status = GenerationStatus.CANCELLED
                    job.completed_at = datetime.utcnow()
                    logger.info(f"Cancelled job {job_id}")
                    return True

            return False

        except Exception as e:
            logger.error(f"Job cancellation failed: {str(e)}")
            return False

    async def optimize_for_laser_cutting(
        self,
        image_path: str,
        output_path: str,
        params: LaserOptimizationParams
    ) -> ImageMetadata:
        """
        Apply laser-specific optimizations to an image.

        Args:
            image_path: Path to input image
            output_path: Path for optimized output
            params: Optimization parameters

        Returns:
            Metadata of optimized image
        """
        try:
            logger.info(f"Optimizing image for laser cutting: {image_path}")

            # Load image
            with Image.open(image_path) as img:
                # Convert to RGB for processing
                if img.mode != 'RGB':
                    img = img.convert('RGB')

                optimized_img = img.copy()

                # 1. Contrast enhancement for better laser definition
                if params.contrast_boost > 1.0:
                    enhancer = ImageEnhance.Contrast(optimized_img)
                    optimized_img = enhancer.enhance(params.contrast_boost)

                # 2. Edge enhancement for cleaner cuts
                if params.edge_enhancement:
                    optimized_img = optimized_img.filter(ImageFilter.EDGE_ENHANCE_MORE)

                # 3. Remove gradients (convert to pure black/white areas)
                if params.gradient_removal:
                    optimized_img = await self._remove_gradients(optimized_img)

                # 4. Detail simplification
                optimized_img = await self._simplify_details(optimized_img, params.detail_threshold)

                # 5. Size optimization for laser bed
                if params.size_optimization:
                    optimized_img = await self._optimize_size_for_laser(optimized_img)

                # 6. Line weight optimization
                optimized_img = await self._optimize_line_weights(optimized_img, params.line_weight_min)

                # Save optimized image
                optimized_img.save(output_path, 'PNG', optimize=True)

                # Generate metadata
                return await self.image_processor.get_image_metadata(output_path)

        except Exception as e:
            logger.error(f"Laser optimization failed: {str(e)}")
            raise ProcessingError(f"Laser optimization failed: {str(e)}")

    async def _remove_gradients(self, img: Image.Image, threshold: int = 128) -> Image.Image:
        """Remove gradients by converting to pure black/white."""
        try:
            # Convert to grayscale
            gray = img.convert('L')

            # Apply threshold to create pure black/white
            binary = gray.point(lambda x: 255 if x > threshold else 0, mode='1')

            # Convert back to RGB
            return binary.convert('RGB')

        except Exception as e:
            logger.error(f"Gradient removal failed: {str(e)}")
            return img

    async def _simplify_details(self, img: Image.Image, threshold: float) -> Image.Image:
        """Simplify fine details that would be problematic for laser cutting."""
        try:
            # Convert to OpenCV format
            cv_img = cv2.cvtColor(np.array(img), cv2.COLOR_RGB2BGR)

            # Apply bilateral filter to reduce noise while preserving edges
            filtered = cv2.bilateralFilter(cv_img, 9, 75, 75)

            # Apply morphological operations to clean up small details
            kernel = np.ones((3, 3), np.uint8)
            cleaned = cv2.morphologyEx(filtered, cv2.MORPH_CLOSE, kernel)
            cleaned = cv2.morphologyEx(cleaned, cv2.MORPH_OPEN, kernel)

            # Convert back to PIL Image
            result = cv2.cvtColor(cleaned, cv2.COLOR_BGR2RGB)
            return Image.fromarray(result)

        except Exception as e:
            logger.error(f"Detail simplification failed: {str(e)}")
            return img

    async def _optimize_size_for_laser(self, img: Image.Image) -> Image.Image:
        """Optimize image size for laser cutting efficiency."""
        try:
            # Standard laser bed sizes (adjust based on equipment)
            max_width = 600  # pixels (representing ~300mm at 2 DPI)
            max_height = 400  # pixels (representing ~200mm at 2 DPI)

            width, height = img.size

            # Calculate scaling factor to fit within laser bed
            scale_x = max_width / width if width > max_width else 1.0
            scale_y = max_height / height if height > max_height else 1.0
            scale = min(scale_x, scale_y)

            if scale < 1.0:
                new_width = int(width * scale)
                new_height = int(height * scale)
                return img.resize((new_width, new_height), Image.Resampling.LANCZOS)

            return img

        except Exception as e:
            logger.error(f"Size optimization failed: {str(e)}")
            return img

    async def _optimize_line_weights(self, img: Image.Image, min_weight: float) -> Image.Image:
        """Ensure minimum line weights for reliable laser cutting."""
        try:
            # Convert to grayscale for edge detection
            gray = cv2.cvtColor(np.array(img), cv2.COLOR_RGB2GRAY)

            # Detect edges
            edges = cv2.Canny(gray, 50, 150)

            # Dilate edges to ensure minimum line weight
            kernel_size = max(1, int(min_weight * 2))  # Convert mm to pixels approximately
            kernel = np.ones((kernel_size, kernel_size), np.uint8)
            dilated = cv2.dilate(edges, kernel, iterations=1)

            # Create mask from dilated edges
            mask = cv2.cvtColor(dilated, cv2.COLOR_GRAY2RGB)

            # Apply mask to original image to emphasize edges
            cv_img = np.array(img)
            result = cv2.bitwise_or(cv_img, mask)

            return Image.fromarray(result)

        except Exception as e:
            logger.error(f"Line weight optimization failed: {str(e)}")
            return img

    async def create_batch_job(
        self,
        prompts: List[str],
        base_request: GenerationRequest,
        user_id: Optional[str] = None
    ) -> List[str]:
        """
        Create multiple generation jobs for batch processing.

        Args:
            prompts: List of prompts to generate
            base_request: Base generation parameters
            user_id: Optional user ID

        Returns:
            List of job IDs
        """
        try:
            job_ids = []

            for prompt in prompts:
                # Create individual request
                request = GenerationRequest(
                    prompt=prompt,
                    negative_prompt=base_request.negative_prompt,
                    width=base_request.width,
                    height=base_request.height,
                    num_inference_steps=base_request.num_inference_steps,
                    guidance_scale=base_request.guidance_scale,
                    seed=base_request.seed,
                    model=base_request.model,
                    laser_type=base_request.laser_type,
                    material_type=base_request.material_type,
                    optimize_for_laser=base_request.optimize_for_laser,
                    batch_size=1,  # Individual jobs in batch
                    num_variations=base_request.num_variations
                )

                job_id = await self.create_generation_job(request, user_id)
                job_ids.append(job_id)

            logger.info(f"Created batch of {len(job_ids)} generation jobs")
            return job_ids

        except Exception as e:
            logger.error(f"Batch job creation failed: {str(e)}")
            raise ProcessingError(f"Failed to create batch jobs: {str(e)}")

    async def get_batch_status(self, job_ids: List[str]) -> Dict[str, GenerationResult]:
        """
        Get status of multiple jobs.

        Args:
            job_ids: List of job IDs to check

        Returns:
            Dictionary mapping job IDs to results
        """
        results = {}
        for job_id in job_ids:
            if job_id in self.active_jobs:
                results[job_id] = self.active_jobs[job_id]
        return results

    def get_available_models(self) -> List[Dict[str, Any]]:
        """Get list of available AI models with their capabilities."""
        return [
            {
                "id": AIModel.STABLE_DIFFUSION_1_5,
                "name": "Stable Diffusion 1.5",
                "description": "General purpose model, good for varied content",
                "max_resolution": "512x512",
                "recommended_for": ["general", "artistic"]
            },
            {
                "id": AIModel.STABLE_DIFFUSION_2_1,
                "name": "Stable Diffusion 2.1",
                "description": "Improved version with better text understanding",
                "max_resolution": "768x768",
                "recommended_for": ["text", "logos", "detailed"]
            },
            {
                "id": AIModel.OPENJOURNEY,
                "name": "Open Journey",
                "description": "Artistic style model with dreamlike outputs",
                "max_resolution": "512x512",
                "recommended_for": ["artistic", "fantasy", "creative"]
            }
        ]

    def get_prompt_templates(self) -> Dict[str, Dict[str, Any]]:
        """Get available prompt templates organized by category."""
        templates_by_category = {}

        for template_name, template in self.prompt_templates.items():
            category = template.category
            if category not in templates_by_category:
                templates_by_category[category] = {}

            templates_by_category[category][template_name] = {
                "name": template.name,
                "base_prompt": template.base_prompt,
                "recommended_settings": template.recommended_settings
            }

        return templates_by_category

    async def cleanup_old_jobs(self, max_age_hours: int = 24) -> int:
        """
        Clean up old completed jobs to manage memory.

        Args:
            max_age_hours: Maximum age of jobs to keep

        Returns:
            Number of jobs cleaned up
        """
        try:
            cutoff_time = datetime.utcnow() - timedelta(hours=max_age_hours)
            cleanup_count = 0

            jobs_to_remove = []
            for job_id, job in self.active_jobs.items():
                if (job.status in [GenerationStatus.COMPLETED, GenerationStatus.FAILED, GenerationStatus.CANCELLED]
                    and job.created_at < cutoff_time):
                    jobs_to_remove.append(job_id)

            for job_id in jobs_to_remove:
                del self.active_jobs[job_id]
                cleanup_count += 1

            logger.info(f"Cleaned up {cleanup_count} old jobs")
            return cleanup_count

        except Exception as e:
            logger.error(f"Job cleanup failed: {str(e)}")
            return 0


# Global instance
ai_processor = AIProcessorService()