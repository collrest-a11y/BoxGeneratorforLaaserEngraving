"""
Stable Diffusion service for local AI image generation.
Supports CUDA acceleration and CPU fallback with intelligent memory management.
"""

import logging
import gc
import torch
from typing import Optional, List, Dict, Any, Tuple
from pathlib import Path
from PIL import Image
import numpy as np

from diffusers import (
    StableDiffusionPipeline,
    DPMSolverMultistepScheduler,
    EulerAncestralDiscreteScheduler,
    DDIMScheduler
)
from diffusers.utils import load_image
from transformers import CLIPTokenizer

from ...core.config import settings
from ...core.exceptions import AIProcessingError, ResourceExhaustionError

logger = logging.getLogger(__name__)


class StableDiffusionService:
    """
    Stable Diffusion service with CUDA support and GPU memory management.
    Handles model loading, generation, and resource optimization.
    """

    def __init__(self):
        self.pipeline: Optional[StableDiffusionPipeline] = None
        self.device = self._detect_device()
        self.dtype = torch.float16 if self.device.type == "cuda" else torch.float32
        self.current_model_id: Optional[str] = None
        self.max_memory_usage = 0.9  # Use max 90% of available GPU memory

        logger.info(f"Initialized StableDiffusionService on device: {self.device}")

    def _detect_device(self) -> torch.device:
        """Detect best available device for inference."""
        if torch.cuda.is_available():
            device = torch.device("cuda")
            total_memory = torch.cuda.get_device_properties(0).total_memory
            logger.info(f"CUDA detected with {total_memory / 1024**3:.1f}GB VRAM")
            return device
        else:
            logger.info("CUDA not available, using CPU")
            return torch.device("cpu")

    def _clear_memory(self):
        """Clear GPU memory cache."""
        if self.device.type == "cuda":
            torch.cuda.empty_cache()
        gc.collect()

    def _check_memory_usage(self) -> float:
        """Check current GPU memory usage ratio."""
        if self.device.type == "cuda":
            allocated = torch.cuda.memory_allocated()
            cached = torch.cuda.memory_reserved()
            total = torch.cuda.get_device_properties(0).total_memory
            return (allocated + cached) / total
        return 0.0

    async def load_model(self, model_id: str = "stabilityai/stable-diffusion-2-1") -> bool:
        """
        Load Stable Diffusion model with optimizations.

        Args:
            model_id: HuggingFace model identifier

        Returns:
            Success status
        """
        try:
            if self.current_model_id == model_id and self.pipeline is not None:
                logger.info(f"Model {model_id} already loaded")
                return True

            # Clear existing model
            if self.pipeline is not None:
                del self.pipeline
                self._clear_memory()

            logger.info(f"Loading Stable Diffusion model: {model_id}")

            # Load pipeline with optimizations
            self.pipeline = StableDiffusionPipeline.from_pretrained(
                model_id,
                torch_dtype=self.dtype,
                safety_checker=None,  # Disabled for performance
                requires_safety_checker=False,
                use_safetensors=True
            )

            # Move to device
            self.pipeline = self.pipeline.to(self.device)

            # Enable memory efficient attention if available
            if hasattr(self.pipeline.unet, "set_use_memory_efficient_attention_xformers"):
                try:
                    self.pipeline.enable_xformers_memory_efficient_attention()
                    logger.info("Enabled xformers memory efficient attention")
                except Exception as e:
                    logger.warning(f"Could not enable xformers: {e}")

            # Enable attention slicing for lower memory usage
            self.pipeline.enable_attention_slicing()

            # Enable CPU offload if using CUDA
            if self.device.type == "cuda":
                self.pipeline.enable_model_cpu_offload()

            self.current_model_id = model_id

            # Check memory usage after loading
            memory_usage = self._check_memory_usage()
            logger.info(f"Model loaded successfully. Memory usage: {memory_usage:.1%}")

            return True

        except Exception as e:
            logger.error(f"Failed to load model {model_id}: {e}")
            raise AIProcessingError(f"Model loading failed: {str(e)}")

    async def generate_image(
        self,
        prompt: str,
        negative_prompt: Optional[str] = None,
        width: int = 512,
        height: int = 512,
        num_inference_steps: int = 20,
        guidance_scale: float = 7.5,
        seed: Optional[int] = None,
        scheduler: str = "DPMSolverMultistep"
    ) -> Image.Image:
        """
        Generate image using Stable Diffusion.

        Args:
            prompt: Text prompt for generation
            negative_prompt: Negative prompt to avoid
            width: Image width
            height: Image height
            num_inference_steps: Number of denoising steps
            guidance_scale: Guidance scale for prompt adherence
            seed: Random seed for reproducibility
            scheduler: Scheduler type

        Returns:
            Generated PIL Image
        """
        if self.pipeline is None:
            await self.load_model()

        try:
            # Check memory before generation
            memory_usage = self._check_memory_usage()
            if memory_usage > self.max_memory_usage:
                self._clear_memory()
                logger.warning(f"High memory usage ({memory_usage:.1%}), cleared cache")

            # Set scheduler
            self._set_scheduler(scheduler)

            # Set seed for reproducibility
            generator = None
            if seed is not None:
                generator = torch.Generator(device=self.device).manual_seed(seed)

            # Generate image
            logger.info(f"Generating image: {prompt[:100]}...")

            with torch.autocast(self.device.type):
                result = self.pipeline(
                    prompt=prompt,
                    negative_prompt=negative_prompt,
                    width=width,
                    height=height,
                    num_inference_steps=num_inference_steps,
                    guidance_scale=guidance_scale,
                    generator=generator,
                    return_dict=False
                )

            image = result[0]

            # Clear cache after generation
            self._clear_memory()

            logger.info("Image generated successfully")
            return image

        except torch.cuda.OutOfMemoryError:
            self._clear_memory()
            raise ResourceExhaustionError("GPU out of memory during generation")
        except Exception as e:
            logger.error(f"Generation failed: {e}")
            raise AIProcessingError(f"Image generation failed: {str(e)}")

    def _set_scheduler(self, scheduler_name: str):
        """Set the diffusion scheduler."""
        schedulers = {
            "DPMSolverMultistep": DPMSolverMultistepScheduler,
            "EulerAncestral": EulerAncestralDiscreteScheduler,
            "DDIM": DDIMScheduler
        }

        if scheduler_name in schedulers:
            scheduler_class = schedulers[scheduler_name]
            self.pipeline.scheduler = scheduler_class.from_config(
                self.pipeline.scheduler.config
            )

    async def generate_batch(
        self,
        prompts: List[str],
        **kwargs
    ) -> List[Image.Image]:
        """
        Generate multiple images efficiently.

        Args:
            prompts: List of text prompts
            **kwargs: Generation parameters

        Returns:
            List of generated images
        """
        images = []

        for i, prompt in enumerate(prompts):
            try:
                logger.info(f"Generating batch image {i+1}/{len(prompts)}")
                image = await self.generate_image(prompt, **kwargs)
                images.append(image)

                # Clear cache between generations
                if i < len(prompts) - 1:
                    self._clear_memory()

            except Exception as e:
                logger.error(f"Failed to generate image {i+1}: {e}")
                # Continue with other images
                continue

        return images

    def get_memory_info(self) -> Dict[str, Any]:
        """Get current memory usage information."""
        info = {
            "device": str(self.device),
            "model_loaded": self.pipeline is not None,
            "current_model": self.current_model_id
        }

        if self.device.type == "cuda":
            allocated = torch.cuda.memory_allocated()
            cached = torch.cuda.memory_reserved()
            total = torch.cuda.get_device_properties(0).total_memory

            info.update({
                "gpu_memory_allocated_mb": allocated / 1024**2,
                "gpu_memory_cached_mb": cached / 1024**2,
                "gpu_memory_total_mb": total / 1024**2,
                "gpu_memory_usage_percent": (allocated + cached) / total * 100
            })

        return info

    def unload_model(self):
        """Unload model and free memory."""
        if self.pipeline is not None:
            del self.pipeline
            self.pipeline = None
            self.current_model_id = None
            self._clear_memory()
            logger.info("Model unloaded and memory cleared")

    def is_model_loaded(self) -> bool:
        """Check if model is currently loaded."""
        return self.pipeline is not None