"""
Base classes and interfaces for image transformations.
"""

import uuid
from abc import ABC, abstractmethod
from dataclasses import dataclass, field
from typing import Any, Dict, List, Optional, Union, Tuple
from enum import Enum
import numpy as np
from PIL import Image
import cv2


class TransformType(str, Enum):
    """Types of image transformations."""
    EDGE_DETECTION = "edge_detection"
    LINE_ART = "line_art"
    HALFTONE = "halftone"
    SILHOUETTE = "silhouette"
    CONTRAST = "contrast"
    LASER_OPTIMIZATION = "laser_optimization"


class ProcessingStatus(str, Enum):
    """Processing status for transformations."""
    PENDING = "pending"
    PROCESSING = "processing"
    COMPLETED = "completed"
    FAILED = "failed"


@dataclass
class TransformParams:
    """Base parameters for transformations."""
    quality: float = 1.0  # Quality factor 0.1-1.0
    preserve_aspect_ratio: bool = True
    output_format: str = "PNG"
    additional_params: Dict[str, Any] = field(default_factory=dict)

    def __post_init__(self):
        """Validate parameters after initialization."""
        if not 0.1 <= self.quality <= 1.0:
            raise ValueError("Quality must be between 0.1 and 1.0")

        if self.output_format.upper() not in ["PNG", "JPG", "JPEG", "SVG", "BMP"]:
            raise ValueError(f"Unsupported output format: {self.output_format}")


@dataclass
class TransformResult:
    """Result of an image transformation."""
    success: bool
    transform_id: str
    transform_type: TransformType
    input_image_path: str
    output_image: Optional[np.ndarray] = None
    output_image_path: Optional[str] = None
    processing_time: float = 0.0
    error_message: Optional[str] = None
    metadata: Dict[str, Any] = field(default_factory=dict)
    preview_image: Optional[np.ndarray] = None

    def __post_init__(self):
        """Generate transform ID if not provided."""
        if not hasattr(self, 'transform_id') or not self.transform_id:
            self.transform_id = str(uuid.uuid4())


class BaseTransform(ABC):
    """Abstract base class for all image transformations."""

    def __init__(self, transform_type: TransformType):
        self.transform_type = transform_type
        self.name = self.__class__.__name__
        self.version = "1.0.0"
        self._status = ProcessingStatus.PENDING

    @abstractmethod
    def apply(self, image: np.ndarray, params: TransformParams) -> TransformResult:
        """
        Apply the transformation to an image.

        Args:
            image: Input image as numpy array
            params: Transformation parameters

        Returns:
            TransformResult containing the processed image and metadata
        """
        pass

    @abstractmethod
    def preview(self, image: np.ndarray, params: TransformParams) -> np.ndarray:
        """
        Generate a preview of the transformation.

        Args:
            image: Input image as numpy array
            params: Transformation parameters

        Returns:
            Preview image as numpy array
        """
        pass

    @abstractmethod
    def get_parameter_schema(self) -> Dict[str, Any]:
        """
        Get the parameter schema for this transformation.

        Returns:
            JSON schema describing the parameters
        """
        pass

    def validate_image(self, image: np.ndarray) -> bool:
        """
        Validate input image.

        Args:
            image: Input image to validate

        Returns:
            True if image is valid, False otherwise
        """
        if image is None:
            return False

        if not isinstance(image, np.ndarray):
            return False

        if len(image.shape) not in [2, 3]:
            return False

        if len(image.shape) == 3 and image.shape[2] not in [1, 3, 4]:
            return False

        return True

    def preprocess_image(self, image: np.ndarray) -> np.ndarray:
        """
        Preprocess image before transformation.

        Args:
            image: Input image

        Returns:
            Preprocessed image
        """
        # Ensure image is in the correct format
        if len(image.shape) == 3 and image.shape[2] == 4:
            # Convert RGBA to RGB
            image = cv2.cvtColor(image, cv2.COLOR_BGRA2BGR)

        # Ensure image values are in correct range
        if image.dtype != np.uint8:
            if image.max() <= 1.0:
                image = (image * 255).astype(np.uint8)
            else:
                image = image.astype(np.uint8)

        return image

    def postprocess_image(self, image: np.ndarray, params: TransformParams) -> np.ndarray:
        """
        Postprocess image after transformation.

        Args:
            image: Processed image
            params: Transformation parameters

        Returns:
            Postprocessed image
        """
        # Apply quality adjustment if needed
        if params.quality < 1.0:
            # Reduce image quality by downsampling and upsampling
            h, w = image.shape[:2]
            new_h, new_w = int(h * params.quality), int(w * params.quality)

            # Downsample
            small_image = cv2.resize(image, (new_w, new_h), interpolation=cv2.INTER_AREA)

            # Upsample back
            image = cv2.resize(small_image, (w, h), interpolation=cv2.INTER_CUBIC)

        return image

    def create_preview(self, image: np.ndarray, max_size: Tuple[int, int] = (512, 512)) -> np.ndarray:
        """
        Create a smaller preview version of the image.

        Args:
            image: Input image
            max_size: Maximum dimensions for preview

        Returns:
            Preview image
        """
        h, w = image.shape[:2]
        max_h, max_w = max_size

        # Calculate scaling factor
        scale_h = max_h / h
        scale_w = max_w / w
        scale = min(scale_h, scale_w, 1.0)  # Don't upscale

        if scale < 1.0:
            new_h, new_w = int(h * scale), int(w * scale)
            preview = cv2.resize(image, (new_w, new_h), interpolation=cv2.INTER_AREA)
        else:
            preview = image.copy()

        return preview

    @property
    def status(self) -> ProcessingStatus:
        """Get current processing status."""
        return self._status

    def _set_status(self, status: ProcessingStatus):
        """Set processing status."""
        self._status = status

    def get_transform_info(self) -> Dict[str, Any]:
        """Get information about this transformation."""
        return {
            "name": self.name,
            "type": self.transform_type.value,
            "version": self.version,
            "status": self.status.value,
            "parameter_schema": self.get_parameter_schema()
        }


class TransformPipeline:
    """Pipeline for applying multiple transformations in sequence."""

    def __init__(self):
        self.transforms: List[Tuple[BaseTransform, TransformParams]] = []
        self.results: List[TransformResult] = []

    def add_transform(self, transform: BaseTransform, params: TransformParams):
        """Add a transformation to the pipeline."""
        self.transforms.append((transform, params))

    def apply_pipeline(self, image: np.ndarray, stop_at_index: Optional[int] = None) -> List[TransformResult]:
        """
        Apply all transformations in the pipeline.

        Args:
            image: Input image
            stop_at_index: Stop at this transform index (for preview)

        Returns:
            List of transformation results
        """
        current_image = image.copy()
        results = []

        end_index = stop_at_index if stop_at_index is not None else len(self.transforms)

        for i, (transform, params) in enumerate(self.transforms[:end_index]):
            try:
                result = transform.apply(current_image, params)
                results.append(result)

                if result.success and result.output_image is not None:
                    current_image = result.output_image
                else:
                    # Stop pipeline on failure
                    break

            except Exception as e:
                # Create failed result
                failed_result = TransformResult(
                    success=False,
                    transform_id=str(uuid.uuid4()),
                    transform_type=transform.transform_type,
                    input_image_path="",
                    error_message=str(e)
                )
                results.append(failed_result)
                break

        self.results = results
        return results

    def get_preview(self, image: np.ndarray, transform_index: int) -> Optional[np.ndarray]:
        """Get preview at specific transform index."""
        if transform_index >= len(self.transforms):
            return None

        results = self.apply_pipeline(image, stop_at_index=transform_index + 1)
        if results and results[-1].success:
            return results[-1].preview_image or results[-1].output_image

        return None

    def clear(self):
        """Clear the pipeline."""
        self.transforms.clear()
        self.results.clear()


def load_image_from_path(image_path: str) -> np.ndarray:
    """
    Load image from file path.

    Args:
        image_path: Path to image file

    Returns:
        Image as numpy array

    Raises:
        ValueError: If image cannot be loaded
    """
    try:
        # Try loading with OpenCV first
        image = cv2.imread(image_path)
        if image is not None:
            return image

        # Fall back to PIL
        pil_image = Image.open(image_path)
        image = np.array(pil_image)

        # Convert RGB to BGR for OpenCV compatibility
        if len(image.shape) == 3 and image.shape[2] == 3:
            image = cv2.cvtColor(image, cv2.COLOR_RGB2BGR)

        return image

    except Exception as e:
        raise ValueError(f"Cannot load image from {image_path}: {str(e)}")


def save_image_to_path(image: np.ndarray, output_path: str) -> bool:
    """
    Save image to file path.

    Args:
        image: Image as numpy array
        output_path: Output file path

    Returns:
        True if successful, False otherwise
    """
    try:
        return cv2.imwrite(output_path, image)
    except Exception:
        return False


def convert_image_format(image: np.ndarray, target_format: str) -> np.ndarray:
    """
    Convert image to target format.

    Args:
        image: Input image
        target_format: Target format (RGB, GRAY, BGR, etc.)

    Returns:
        Converted image
    """
    current_channels = len(image.shape)
    if current_channels == 2:
        current_format = "GRAY"
    elif image.shape[2] == 3:
        current_format = "BGR"  # Assume BGR for OpenCV
    elif image.shape[2] == 4:
        current_format = "BGRA"
    else:
        raise ValueError(f"Unsupported image format with {image.shape[2]} channels")

    if current_format == target_format:
        return image

    # Define conversion mappings
    conversions = {
        ("BGR", "RGB"): cv2.COLOR_BGR2RGB,
        ("RGB", "BGR"): cv2.COLOR_RGB2BGR,
        ("BGR", "GRAY"): cv2.COLOR_BGR2GRAY,
        ("RGB", "GRAY"): cv2.COLOR_RGB2GRAY,
        ("GRAY", "BGR"): cv2.COLOR_GRAY2BGR,
        ("GRAY", "RGB"): cv2.COLOR_GRAY2RGB,
        ("BGRA", "BGR"): cv2.COLOR_BGRA2BGR,
        ("BGRA", "RGB"): cv2.COLOR_BGRA2RGB,
        ("BGR", "BGRA"): cv2.COLOR_BGR2BGRA,
        ("RGB", "RGBA"): cv2.COLOR_RGB2RGBA,
    }

    conversion_code = conversions.get((current_format, target_format))
    if conversion_code is None:
        raise ValueError(f"Cannot convert from {current_format} to {target_format}")

    return cv2.cvtColor(image, conversion_code)