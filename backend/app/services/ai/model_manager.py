"""
AI Model management system for downloading, updating, and versioning models.
"""

import asyncio
import logging
import json
import hashlib
from typing import Dict, List, Optional, Any, Callable
from pathlib import Path
from dataclasses import dataclass, asdict
from datetime import datetime
import aiofiles
import httpx
from huggingface_hub import snapshot_download, model_info, login
from huggingface_hub.utils import HfHubHTTPError

from ...core.config import settings
from ...core.exceptions import AIProcessingError, ConfigurationError

logger = logging.getLogger(__name__)


@dataclass
class ModelInfo:
    """Information about an AI model."""
    id: str
    name: str
    description: str
    model_type: str  # "stable-diffusion", "controlnet", etc.
    huggingface_id: str
    size_gb: float
    requirements: Dict[str, str]  # Hardware requirements
    status: str  # "available", "downloading", "installed", "error"
    local_path: Optional[str] = None
    download_progress: float = 0.0
    installed_at: Optional[datetime] = None
    last_used: Optional[datetime] = None
    download_url: Optional[str] = None
    checksum: Optional[str] = None


class ModelManager:
    """
    Manages AI model lifecycle including download, installation, and updates.
    """

    def __init__(self):
        self.models_dir = Path(settings.AI_MODELS_DIR if hasattr(settings, 'AI_MODELS_DIR') else "models")
        self.models_dir.mkdir(exist_ok=True, parents=True)

        self.registry_file = self.models_dir / "model_registry.json"
        self.models: Dict[str, ModelInfo] = {}
        self.download_callbacks: Dict[str, List[Callable]] = {}

        # Default model catalog
        self.default_models = {
            "sd-2-1": ModelInfo(
                id="sd-2-1",
                name="Stable Diffusion 2.1",
                description="High-quality general purpose image generation",
                model_type="stable-diffusion",
                huggingface_id="stabilityai/stable-diffusion-2-1",
                size_gb=5.2,
                requirements={"gpu_memory_gb": 6, "cuda": True},
                status="available"
            ),
            "sd-1-5": ModelInfo(
                id="sd-1-5",
                name="Stable Diffusion 1.5",
                description="Classic stable diffusion model, lower memory usage",
                model_type="stable-diffusion",
                huggingface_id="runwayml/stable-diffusion-v1-5",
                size_gb=4.2,
                requirements={"gpu_memory_gb": 4, "cuda": False},
                status="available"
            ),
            "sd-xl-base": ModelInfo(
                id="sd-xl-base",
                name="Stable Diffusion XL Base",
                description="Latest SDXL model with improved quality and composition",
                model_type="stable-diffusion",
                huggingface_id="stabilityai/stable-diffusion-xl-base-1.0",
                size_gb=6.9,
                requirements={"gpu_memory_gb": 8, "cuda": True},
                status="available"
            )
        }

        asyncio.create_task(self._load_registry())

    async def _load_registry(self):
        """Load model registry from disk."""
        try:
            if self.registry_file.exists():
                async with aiofiles.open(self.registry_file, 'r') as f:
                    data = json.loads(await f.read())

                self.models = {}
                for model_id, model_data in data.items():
                    # Convert datetime strings back to datetime objects
                    if model_data.get('installed_at'):
                        model_data['installed_at'] = datetime.fromisoformat(model_data['installed_at'])
                    if model_data.get('last_used'):
                        model_data['last_used'] = datetime.fromisoformat(model_data['last_used'])

                    self.models[model_id] = ModelInfo(**model_data)

                logger.info(f"Loaded {len(self.models)} models from registry")
            else:
                # Initialize with default models
                self.models = self.default_models.copy()
                await self._save_registry()
                logger.info("Initialized model registry with default models")

        except Exception as e:
            logger.error(f"Failed to load model registry: {e}")
            self.models = self.default_models.copy()

    async def _save_registry(self):
        """Save model registry to disk."""
        try:
            # Convert datetime objects to strings for JSON serialization
            serializable_data = {}
            for model_id, model_info in self.models.items():
                model_dict = asdict(model_info)
                if model_dict.get('installed_at'):
                    model_dict['installed_at'] = model_dict['installed_at'].isoformat()
                if model_dict.get('last_used'):
                    model_dict['last_used'] = model_dict['last_used'].isoformat()
                serializable_data[model_id] = model_dict

            async with aiofiles.open(self.registry_file, 'w') as f:
                await f.write(json.dumps(serializable_data, indent=2))

        except Exception as e:
            logger.error(f"Failed to save model registry: {e}")

    def list_models(self) -> List[ModelInfo]:
        """Get list of all available models."""
        return list(self.models.values())

    def get_model(self, model_id: str) -> Optional[ModelInfo]:
        """Get model information by ID."""
        return self.models.get(model_id)

    def get_installed_models(self) -> List[ModelInfo]:
        """Get list of installed models."""
        return [model for model in self.models.values() if model.status == "installed"]

    async def download_model(
        self,
        model_id: str,
        progress_callback: Optional[Callable[[float], None]] = None
    ) -> bool:
        """
        Download and install a model.

        Args:
            model_id: Model identifier
            progress_callback: Optional callback for download progress

        Returns:
            Success status
        """
        model_info = self.models.get(model_id)
        if not model_info:
            raise AIProcessingError(f"Model {model_id} not found in registry")

        if model_info.status == "installed":
            logger.info(f"Model {model_id} already installed")
            return True

        try:
            model_info.status = "downloading"
            model_info.download_progress = 0.0
            await self._save_registry()

            # Create model directory
            model_path = self.models_dir / model_id
            model_path.mkdir(exist_ok=True, parents=True)

            logger.info(f"Downloading model {model_id} from {model_info.huggingface_id}")

            # Download with progress tracking
            def hf_progress_callback(downloaded: int, total: int):
                if total > 0:
                    progress = downloaded / total
                    model_info.download_progress = progress
                    if progress_callback:
                        progress_callback(progress)

            # Use snapshot_download for complete model download
            local_dir = await asyncio.get_event_loop().run_in_executor(
                None,
                lambda: snapshot_download(
                    repo_id=model_info.huggingface_id,
                    local_dir=str(model_path),
                    local_dir_use_symlinks=False,
                    cache_dir=None  # Don't use cache, download directly
                )
            )

            # Verify download
            if not Path(local_dir).exists():
                raise AIProcessingError(f"Download failed: {local_dir} not found")

            # Update model info
            model_info.status = "installed"
            model_info.local_path = str(model_path)
            model_info.installed_at = datetime.now()
            model_info.download_progress = 1.0

            await self._save_registry()

            logger.info(f"Model {model_id} downloaded successfully to {model_path}")
            return True

        except HfHubHTTPError as e:
            logger.error(f"HuggingFace Hub error downloading {model_id}: {e}")
            model_info.status = "error"
            await self._save_registry()
            raise AIProcessingError(f"Failed to download model: {str(e)}")

        except Exception as e:
            logger.error(f"Failed to download model {model_id}: {e}")
            model_info.status = "error"
            await self._save_registry()
            raise AIProcessingError(f"Model download failed: {str(e)}")

    async def delete_model(self, model_id: str) -> bool:
        """
        Delete a downloaded model.

        Args:
            model_id: Model identifier

        Returns:
            Success status
        """
        model_info = self.models.get(model_id)
        if not model_info:
            raise AIProcessingError(f"Model {model_id} not found")

        if model_info.status != "installed":
            logger.info(f"Model {model_id} not installed, nothing to delete")
            return True

        try:
            if model_info.local_path and Path(model_info.local_path).exists():
                import shutil
                shutil.rmtree(model_info.local_path)
                logger.info(f"Deleted model files at {model_info.local_path}")

            # Reset model status
            model_info.status = "available"
            model_info.local_path = None
            model_info.installed_at = None
            model_info.download_progress = 0.0

            await self._save_registry()
            return True

        except Exception as e:
            logger.error(f"Failed to delete model {model_id}: {e}")
            raise AIProcessingError(f"Model deletion failed: {str(e)}")

    async def update_model(self, model_id: str) -> bool:
        """
        Update an installed model to the latest version.

        Args:
            model_id: Model identifier

        Returns:
            Success status
        """
        model_info = self.models.get(model_id)
        if not model_info or model_info.status != "installed":
            raise AIProcessingError(f"Model {model_id} not installed")

        try:
            # Check if update is available
            hub_info = await asyncio.get_event_loop().run_in_executor(
                None, lambda: model_info(model_info.huggingface_id)
            )

            # For now, simply re-download
            # In future, could implement smarter update detection
            await self.delete_model(model_id)
            return await self.download_model(model_id)

        except Exception as e:
            logger.error(f"Failed to update model {model_id}: {e}")
            raise AIProcessingError(f"Model update failed: {str(e)}")

    def get_model_requirements(self, model_id: str) -> Dict[str, Any]:
        """Get hardware requirements for a model."""
        model_info = self.models.get(model_id)
        if not model_info:
            raise AIProcessingError(f"Model {model_id} not found")

        return model_info.requirements

    async def mark_model_used(self, model_id: str):
        """Mark model as recently used."""
        model_info = self.models.get(model_id)
        if model_info:
            model_info.last_used = datetime.now()
            await self._save_registry()

    def get_storage_usage(self) -> Dict[str, float]:
        """Get storage usage information."""
        total_size = 0.0
        installed_size = 0.0

        for model in self.models.values():
            total_size += model.size_gb
            if model.status == "installed":
                installed_size += model.size_gb

        return {
            "total_available_gb": total_size,
            "installed_gb": installed_size,
            "free_space_gb": total_size - installed_size
        }

    async def cleanup_unused_models(self, days_unused: int = 30) -> List[str]:
        """
        Clean up models not used for specified days.

        Args:
            days_unused: Days since last use

        Returns:
            List of cleaned up model IDs
        """
        from datetime import timedelta

        cutoff_date = datetime.now() - timedelta(days=days_unused)
        cleaned_models = []

        for model_id, model_info in self.models.items():
            if (model_info.status == "installed" and
                model_info.last_used and
                model_info.last_used < cutoff_date):

                try:
                    await self.delete_model(model_id)
                    cleaned_models.append(model_id)
                    logger.info(f"Cleaned up unused model: {model_id}")
                except Exception as e:
                    logger.error(f"Failed to cleanup model {model_id}: {e}")

        return cleaned_models