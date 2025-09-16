"""
Contrast and brightness optimization algorithms for laser engraving applications.
"""

import time
from typing import Any, Dict, Optional, Tuple
import numpy as np
import cv2
from scipy import ndimage
from skimage import exposure, filters

from .base import BaseTransform, TransformParams, TransformResult, TransformType


class ContrastParams(TransformParams):
    """Parameters for contrast and brightness optimization transformations."""

    def __init__(
        self,
        method: str = "clahe",
        alpha: float = 1.0,
        beta: float = 0.0,
        clip_limit: float = 2.0,
        tile_grid_size: Tuple[int, int] = (8, 8),
        gamma: float = 1.0,
        auto_levels: bool = False,
        preserve_colors: bool = True,
        target_mean: Optional[float] = None,
        target_std: Optional[float] = None,
        **kwargs
    ):
        super().__init__(**kwargs)
        self.method = method
        self.alpha = alpha
        self.beta = beta
        self.clip_limit = clip_limit
        self.tile_grid_size = tile_grid_size
        self.gamma = gamma
        self.auto_levels = auto_levels
        self.preserve_colors = preserve_colors
        self.target_mean = target_mean
        self.target_std = target_std

    def validate(self):
        """Validate contrast parameters."""
        if self.method not in ["linear", "clahe", "histogram_eq", "gamma", "auto_contrast", "adaptive"]:
            raise ValueError("method must be one of: linear, clahe, histogram_eq, gamma, auto_contrast, adaptive")

        if self.alpha < 0.1 or self.alpha > 5.0:
            raise ValueError("alpha must be between 0.1 and 5.0")

        if self.beta < -127 or self.beta > 127:
            raise ValueError("beta must be between -127 and 127")

        if self.clip_limit < 0.1 or self.clip_limit > 10.0:
            raise ValueError("clip_limit must be between 0.1 and 10.0")

        if self.gamma < 0.1 or self.gamma > 5.0:
            raise ValueError("gamma must be between 0.1 and 5.0")

        if len(self.tile_grid_size) != 2 or any(x < 2 or x > 64 for x in self.tile_grid_size):
            raise ValueError("tile_grid_size must be tuple of integers between 2 and 64")

        if self.target_mean is not None and (self.target_mean < 0 or self.target_mean > 255):
            raise ValueError("target_mean must be between 0 and 255")

        if self.target_std is not None and (self.target_std < 0 or self.target_std > 128):
            raise ValueError("target_std must be between 0 and 128")


class ContrastTransform(BaseTransform):
    """Base class for contrast and brightness transformations."""

    def __init__(self):
        super().__init__(TransformType.CONTRAST)

    def get_parameter_schema(self) -> Dict[str, Any]:
        """Get parameter schema for contrast optimization."""
        return {
            "type": "object",
            "properties": {
                "method": {
                    "type": "string",
                    "enum": ["linear", "clahe", "histogram_eq", "gamma", "auto_contrast", "adaptive"],
                    "default": "clahe",
                    "description": "Contrast enhancement method"
                },
                "alpha": {
                    "type": "number",
                    "minimum": 0.1,
                    "maximum": 5.0,
                    "default": 1.0,
                    "description": "Contrast scaling factor (linear method)"
                },
                "beta": {
                    "type": "number",
                    "minimum": -127,
                    "maximum": 127,
                    "default": 0,
                    "description": "Brightness offset (linear method)"
                },
                "clip_limit": {
                    "type": "number",
                    "minimum": 0.1,
                    "maximum": 10.0,
                    "default": 2.0,
                    "description": "Clipping limit for CLAHE"
                },
                "tile_grid_size": {
                    "type": "array",
                    "items": {"type": "integer", "minimum": 2, "maximum": 64},
                    "minItems": 2,
                    "maxItems": 2,
                    "default": [8, 8],
                    "description": "Grid size for CLAHE tiles"
                },
                "gamma": {
                    "type": "number",
                    "minimum": 0.1,
                    "maximum": 5.0,
                    "default": 1.0,
                    "description": "Gamma correction value"
                },
                "auto_levels": {
                    "type": "boolean",
                    "default": False,
                    "description": "Automatically adjust levels"
                },
                "preserve_colors": {
                    "type": "boolean",
                    "default": True,
                    "description": "Preserve color relationships"
                },
                "target_mean": {
                    "type": "number",
                    "minimum": 0,
                    "maximum": 255,
                    "description": "Target mean brightness (optional)"
                },
                "target_std": {
                    "type": "number",
                    "minimum": 0,
                    "maximum": 128,
                    "description": "Target standard deviation (optional)"
                }
            },
            "required": []
        }


class HistogramEqualization(ContrastTransform):
    """Histogram equalization for contrast enhancement."""

    def __init__(self):
        super().__init__()
        self.name = "HistogramEqualization"

    def apply(self, image: np.ndarray, params: TransformParams) -> TransformResult:
        """Apply histogram equalization."""
        start_time = time.time()

        if not isinstance(params, ContrastParams):
            params = ContrastParams(**params.additional_params)

        try:
            params.validate()

            if not self.validate_image(image):
                raise ValueError("Invalid input image")

            self._set_status("processing")

            # Preprocess image
            processed_image = self.preprocess_image(image)

            # Apply histogram equalization
            if len(processed_image.shape) == 3:
                if params.preserve_colors:
                    # Convert to LAB color space and equalize only L channel
                    lab = cv2.cvtColor(processed_image, cv2.COLOR_BGR2LAB)
                    l_channel = lab[:, :, 0]

                    # Apply histogram equalization to L channel
                    l_eq = cv2.equalizeHist(l_channel)

                    # Recombine channels
                    lab[:, :, 0] = l_eq
                    output_image = cv2.cvtColor(lab, cv2.COLOR_LAB2BGR)
                else:
                    # Apply to each channel separately
                    channels = cv2.split(processed_image)
                    eq_channels = [cv2.equalizeHist(ch) for ch in channels]
                    output_image = cv2.merge(eq_channels)
            else:
                # Grayscale image
                output_image = cv2.equalizeHist(processed_image)

            # Apply postprocessing
            output_image = self.postprocess_image(output_image, params)

            # Create preview
            preview_image = self.create_preview(output_image)

            processing_time = time.time() - start_time

            self._set_status("completed")

            # Calculate statistics
            orig_mean = float(np.mean(processed_image))
            orig_std = float(np.std(processed_image))
            new_mean = float(np.mean(output_image))
            new_std = float(np.std(output_image))

            return TransformResult(
                success=True,
                transform_type=self.transform_type,
                input_image_path="",
                output_image=output_image,
                processing_time=processing_time,
                preview_image=preview_image,
                metadata={
                    "algorithm": "histogram_equalization",
                    "preserve_colors": params.preserve_colors,
                    "original_mean": orig_mean,
                    "original_std": orig_std,
                    "enhanced_mean": new_mean,
                    "enhanced_std": new_std,
                    "contrast_improvement": new_std / max(orig_std, 1.0)
                }
            )

        except Exception as e:
            self._set_status("failed")
            return TransformResult(
                success=False,
                transform_type=self.transform_type,
                input_image_path="",
                processing_time=time.time() - start_time,
                error_message=str(e)
            )

    def preview(self, image: np.ndarray, params: TransformParams) -> np.ndarray:
        """Generate preview of histogram equalization."""
        result = self.apply(image, params)
        return result.preview_image if result.success else image


class CLAHE(ContrastTransform):
    """Contrast Limited Adaptive Histogram Equalization."""

    def __init__(self):
        super().__init__()
        self.name = "CLAHE"

    def apply(self, image: np.ndarray, params: TransformParams) -> TransformResult:
        """Apply CLAHE contrast enhancement."""
        start_time = time.time()

        if not isinstance(params, ContrastParams):
            params = ContrastParams(**params.additional_params)

        try:
            params.validate()

            if not self.validate_image(image):
                raise ValueError("Invalid input image")

            self._set_status("processing")

            # Preprocess image
            processed_image = self.preprocess_image(image)

            # Create CLAHE object
            clahe = cv2.createCLAHE(
                clipLimit=params.clip_limit,
                tileGridSize=params.tile_grid_size
            )

            # Apply CLAHE
            if len(processed_image.shape) == 3:
                if params.preserve_colors:
                    # Convert to LAB color space and apply CLAHE only to L channel
                    lab = cv2.cvtColor(processed_image, cv2.COLOR_BGR2LAB)
                    l_channel = lab[:, :, 0]

                    # Apply CLAHE to L channel
                    l_clahe = clahe.apply(l_channel)

                    # Recombine channels
                    lab[:, :, 0] = l_clahe
                    output_image = cv2.cvtColor(lab, cv2.COLOR_LAB2BGR)
                else:
                    # Apply to each channel separately
                    channels = cv2.split(processed_image)
                    clahe_channels = [clahe.apply(ch) for ch in channels]
                    output_image = cv2.merge(clahe_channels)
            else:
                # Grayscale image
                output_image = clahe.apply(processed_image)

            # Apply postprocessing
            output_image = self.postprocess_image(output_image, params)

            # Create preview
            preview_image = self.create_preview(output_image)

            processing_time = time.time() - start_time

            self._set_status("completed")

            # Calculate statistics
            orig_mean = float(np.mean(processed_image))
            orig_std = float(np.std(processed_image))
            new_mean = float(np.mean(output_image))
            new_std = float(np.std(output_image))

            return TransformResult(
                success=True,
                transform_type=self.transform_type,
                input_image_path="",
                output_image=output_image,
                processing_time=processing_time,
                preview_image=preview_image,
                metadata={
                    "algorithm": "clahe",
                    "clip_limit": params.clip_limit,
                    "tile_grid_size": params.tile_grid_size,
                    "preserve_colors": params.preserve_colors,
                    "original_mean": orig_mean,
                    "original_std": orig_std,
                    "enhanced_mean": new_mean,
                    "enhanced_std": new_std,
                    "contrast_improvement": new_std / max(orig_std, 1.0)
                }
            )

        except Exception as e:
            self._set_status("failed")
            return TransformResult(
                success=False,
                transform_type=self.transform_type,
                input_image_path="",
                processing_time=time.time() - start_time,
                error_message=str(e)
            )

    def preview(self, image: np.ndarray, params: TransformParams) -> np.ndarray:
        """Generate preview of CLAHE enhancement."""
        result = self.apply(image, params)
        return result.preview_image if result.success else image


class GammaCorrection(ContrastTransform):
    """Gamma correction for brightness and contrast adjustment."""

    def __init__(self):
        super().__init__()
        self.name = "GammaCorrection"

    def apply(self, image: np.ndarray, params: TransformParams) -> TransformResult:
        """Apply gamma correction."""
        start_time = time.time()

        if not isinstance(params, ContrastParams):
            params = ContrastParams(**params.additional_params)

        try:
            params.validate()

            if not self.validate_image(image):
                raise ValueError("Invalid input image")

            self._set_status("processing")

            # Preprocess image
            processed_image = self.preprocess_image(image)

            # Apply gamma correction
            output_image = self._apply_gamma_correction(processed_image, params)

            # Apply postprocessing
            output_image = self.postprocess_image(output_image, params)

            # Create preview
            preview_image = self.create_preview(output_image)

            processing_time = time.time() - start_time

            self._set_status("completed")

            # Calculate statistics
            orig_mean = float(np.mean(processed_image))
            orig_std = float(np.std(processed_image))
            new_mean = float(np.mean(output_image))
            new_std = float(np.std(output_image))

            return TransformResult(
                success=True,
                transform_type=self.transform_type,
                input_image_path="",
                output_image=output_image,
                processing_time=processing_time,
                preview_image=preview_image,
                metadata={
                    "algorithm": "gamma_correction",
                    "gamma": params.gamma,
                    "original_mean": orig_mean,
                    "original_std": orig_std,
                    "enhanced_mean": new_mean,
                    "enhanced_std": new_std,
                    "brightness_change": new_mean - orig_mean
                }
            )

        except Exception as e:
            self._set_status("failed")
            return TransformResult(
                success=False,
                transform_type=self.transform_type,
                input_image_path="",
                processing_time=time.time() - start_time,
                error_message=str(e)
            )

    def _apply_gamma_correction(self, image: np.ndarray, params: ContrastParams) -> np.ndarray:
        """Apply gamma correction to image."""
        # Build lookup table for gamma correction
        inv_gamma = 1.0 / params.gamma
        table = np.array([((i / 255.0) ** inv_gamma) * 255 for i in np.arange(0, 256)]).astype("uint8")

        # Apply gamma correction using lookup table
        return cv2.LUT(image, table)

    def preview(self, image: np.ndarray, params: TransformParams) -> np.ndarray:
        """Generate preview of gamma correction."""
        result = self.apply(image, params)
        return result.preview_image if result.success else image


class AutoContrastAdjustment(ContrastTransform):
    """Automatic contrast adjustment based on image statistics."""

    def __init__(self):
        super().__init__()
        self.name = "AutoContrastAdjustment"

    def apply(self, image: np.ndarray, params: TransformParams) -> TransformResult:
        """Apply automatic contrast adjustment."""
        start_time = time.time()

        if not isinstance(params, ContrastParams):
            params = ContrastParams(**params.additional_params)

        try:
            params.validate()

            if not self.validate_image(image):
                raise ValueError("Invalid input image")

            self._set_status("processing")

            # Preprocess image
            processed_image = self.preprocess_image(image)

            # Apply automatic contrast adjustment
            output_image = self._auto_adjust_contrast(processed_image, params)

            # Apply postprocessing
            output_image = self.postprocess_image(output_image, params)

            # Create preview
            preview_image = self.create_preview(output_image)

            processing_time = time.time() - start_time

            self._set_status("completed")

            # Calculate statistics
            orig_mean = float(np.mean(processed_image))
            orig_std = float(np.std(processed_image))
            new_mean = float(np.mean(output_image))
            new_std = float(np.std(output_image))

            return TransformResult(
                success=True,
                transform_type=self.transform_type,
                input_image_path="",
                output_image=output_image,
                processing_time=processing_time,
                preview_image=preview_image,
                metadata={
                    "algorithm": "auto_contrast",
                    "auto_levels": params.auto_levels,
                    "target_mean": params.target_mean,
                    "target_std": params.target_std,
                    "original_mean": orig_mean,
                    "original_std": orig_std,
                    "enhanced_mean": new_mean,
                    "enhanced_std": new_std,
                    "auto_alpha": getattr(self, '_calculated_alpha', None),
                    "auto_beta": getattr(self, '_calculated_beta', None)
                }
            )

        except Exception as e:
            self._set_status("failed")
            return TransformResult(
                success=False,
                transform_type=self.transform_type,
                input_image_path="",
                processing_time=time.time() - start_time,
                error_message=str(e)
            )

    def _auto_adjust_contrast(self, image: np.ndarray, params: ContrastParams) -> np.ndarray:
        """Automatically adjust contrast based on image statistics."""

        if len(image.shape) == 3:
            # For color images, work with luminance
            gray = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY)
        else:
            gray = image.copy()

        # Calculate current statistics
        current_mean = np.mean(gray)
        current_std = np.std(gray)

        # Determine target values
        target_mean = params.target_mean if params.target_mean is not None else 127.5
        target_std = params.target_std if params.target_std is not None else min(50.0, current_std * 1.5)

        # Calculate optimal alpha (contrast) and beta (brightness)
        if current_std > 1.0:  # Avoid division by zero
            alpha = target_std / current_std
        else:
            alpha = 1.0

        beta = target_mean - alpha * current_mean

        # Clamp values to reasonable ranges
        alpha = np.clip(alpha, 0.5, 3.0)
        beta = np.clip(beta, -100, 100)

        # Store calculated values for metadata
        self._calculated_alpha = float(alpha)
        self._calculated_beta = float(beta)

        # Apply linear transformation
        if params.auto_levels:
            # Apply levels adjustment (stretch to full range)
            min_val = np.percentile(gray, 1)
            max_val = np.percentile(gray, 99)

            if max_val > min_val:
                if len(image.shape) == 3:
                    output_image = np.zeros_like(image)
                    for i in range(3):
                        channel = image[:, :, i].astype(np.float32)
                        channel = (channel - min_val) * (255.0 / (max_val - min_val))
                        output_image[:, :, i] = np.clip(channel, 0, 255).astype(np.uint8)
                else:
                    output_image = image.astype(np.float32)
                    output_image = (output_image - min_val) * (255.0 / (max_val - min_val))
                    output_image = np.clip(output_image, 0, 255).astype(np.uint8)
            else:
                output_image = image.copy()
        else:
            # Apply calculated alpha and beta
            output_image = cv2.convertScaleAbs(image, alpha=alpha, beta=beta)

        return output_image

    def preview(self, image: np.ndarray, params: TransformParams) -> np.ndarray:
        """Generate preview of auto contrast adjustment."""
        result = self.apply(image, params)
        return result.preview_image if result.success else image


class AdaptiveContrastEnhancement(ContrastTransform):
    """Adaptive contrast enhancement using local statistics."""

    def __init__(self):
        super().__init__()
        self.name = "AdaptiveContrastEnhancement"

    def apply(self, image: np.ndarray, params: TransformParams) -> TransformResult:
        """Apply adaptive contrast enhancement."""
        start_time = time.time()

        if not isinstance(params, ContrastParams):
            params = ContrastParams(**params.additional_params)

        try:
            params.validate()

            if not self.validate_image(image):
                raise ValueError("Invalid input image")

            self._set_status("processing")

            # Preprocess image
            processed_image = self.preprocess_image(image)

            # Apply adaptive contrast enhancement
            output_image = self._adaptive_enhancement(processed_image, params)

            # Apply postprocessing
            output_image = self.postprocess_image(output_image, params)

            # Create preview
            preview_image = self.create_preview(output_image)

            processing_time = time.time() - start_time

            self._set_status("completed")

            # Calculate statistics
            orig_mean = float(np.mean(processed_image))
            orig_std = float(np.std(processed_image))
            new_mean = float(np.mean(output_image))
            new_std = float(np.std(output_image))

            return TransformResult(
                success=True,
                transform_type=self.transform_type,
                input_image_path="",
                output_image=output_image,
                processing_time=processing_time,
                preview_image=preview_image,
                metadata={
                    "algorithm": "adaptive_contrast",
                    "tile_grid_size": params.tile_grid_size,
                    "alpha": params.alpha,
                    "original_mean": orig_mean,
                    "original_std": orig_std,
                    "enhanced_mean": new_mean,
                    "enhanced_std": new_std,
                    "local_enhancement": True
                }
            )

        except Exception as e:
            self._set_status("failed")
            return TransformResult(
                success=False,
                transform_type=self.transform_type,
                input_image_path="",
                processing_time=time.time() - start_time,
                error_message=str(e)
            )

    def _adaptive_enhancement(self, image: np.ndarray, params: ContrastParams) -> np.ndarray:
        """Apply adaptive contrast enhancement using local statistics."""

        if len(image.shape) == 3:
            # Convert to grayscale for processing
            gray = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY)
            is_color = True
        else:
            gray = image.copy()
            is_color = False

        h, w = gray.shape
        tile_h = h // params.tile_grid_size[0]
        tile_w = w // params.tile_grid_size[1]

        # Create output image
        enhanced = np.zeros_like(gray, dtype=np.float32)

        # Process each tile
        for i in range(params.tile_grid_size[0]):
            for j in range(params.tile_grid_size[1]):
                # Define tile boundaries
                y1 = i * tile_h
                y2 = min((i + 1) * tile_h, h)
                x1 = j * tile_w
                x2 = min((j + 1) * tile_w, w)

                # Extract tile
                tile = gray[y1:y2, x1:x2].astype(np.float32)

                # Calculate local statistics
                local_mean = np.mean(tile)
                local_std = np.std(tile)

                # Apply local enhancement
                if local_std > 1.0:
                    # Normalize tile to have better contrast
                    enhanced_tile = (tile - local_mean) * params.alpha + local_mean
                    enhanced_tile = np.clip(enhanced_tile, 0, 255)
                else:
                    enhanced_tile = tile

                enhanced[y1:y2, x1:x2] = enhanced_tile

        # Convert back to uint8
        enhanced = enhanced.astype(np.uint8)

        if is_color:
            # Apply enhancement to original color image
            # Use enhanced grayscale as a guide for color enhancement
            output_image = np.zeros_like(image)
            for c in range(3):
                channel = image[:, :, c].astype(np.float32)
                # Apply similar enhancement based on luminance changes
                enhancement_factor = enhanced.astype(np.float32) / (gray.astype(np.float32) + 1e-6)
                enhancement_factor = np.clip(enhancement_factor, 0.5, 2.0)
                enhanced_channel = channel * enhancement_factor
                output_image[:, :, c] = np.clip(enhanced_channel, 0, 255).astype(np.uint8)
        else:
            output_image = enhanced

        return output_image

    def preview(self, image: np.ndarray, params: TransformParams) -> np.ndarray:
        """Generate preview of adaptive contrast enhancement."""
        result = self.apply(image, params)
        return result.preview_image if result.success else image