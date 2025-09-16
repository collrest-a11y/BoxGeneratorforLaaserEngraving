"""
Halftone and dithering algorithms for laser engraving applications.
"""

import time
from typing import Any, Dict, Optional
import numpy as np
import cv2
from scipy import ndimage

from .base import BaseTransform, TransformParams, TransformResult, TransformType


class HalftoneParams(TransformParams):
    """Parameters for halftone and dithering transformations."""

    def __init__(
        self,
        dot_size: int = 4,
        angle: float = 45.0,
        threshold: float = 127.5,
        density: float = 1.0,
        invert: bool = False,
        dither_method: str = "floyd_steinberg",
        levels: int = 2,
        noise_reduction: bool = True,
        edge_enhancement: bool = False,
        **kwargs
    ):
        super().__init__(**kwargs)
        self.dot_size = dot_size
        self.angle = angle
        self.threshold = threshold
        self.density = density
        self.invert = invert
        self.dither_method = dither_method
        self.levels = levels
        self.noise_reduction = noise_reduction
        self.edge_enhancement = edge_enhancement

    def validate(self):
        """Validate halftone parameters."""
        if self.dot_size < 2 or self.dot_size > 20:
            raise ValueError("dot_size must be between 2 and 20")

        if self.angle < 0 or self.angle >= 360:
            raise ValueError("angle must be between 0 and 360 degrees")

        if self.threshold < 0 or self.threshold > 255:
            raise ValueError("threshold must be between 0 and 255")

        if self.density <= 0 or self.density > 2.0:
            raise ValueError("density must be between 0 and 2.0")

        if self.dither_method not in ["floyd_steinberg", "atkinson", "jarvis", "stucki", "burkes", "sierra"]:
            raise ValueError("Invalid dither_method")

        if self.levels < 2 or self.levels > 16:
            raise ValueError("levels must be between 2 and 16")


class HalftoneTransform(BaseTransform):
    """Base class for halftone transformations."""

    def __init__(self):
        super().__init__(TransformType.HALFTONE)

    def get_parameter_schema(self) -> Dict[str, Any]:
        """Get parameter schema for halftone conversion."""
        return {
            "type": "object",
            "properties": {
                "dot_size": {
                    "type": "integer",
                    "minimum": 2,
                    "maximum": 20,
                    "default": 4,
                    "description": "Size of halftone dots"
                },
                "angle": {
                    "type": "number",
                    "minimum": 0,
                    "maximum": 360,
                    "default": 45,
                    "description": "Halftone angle in degrees"
                },
                "threshold": {
                    "type": "number",
                    "minimum": 0,
                    "maximum": 255,
                    "default": 127.5,
                    "description": "Threshold for halftone conversion"
                },
                "density": {
                    "type": "number",
                    "minimum": 0.1,
                    "maximum": 2.0,
                    "default": 1.0,
                    "description": "Halftone density multiplier"
                },
                "invert": {
                    "type": "boolean",
                    "default": False,
                    "description": "Invert the output"
                },
                "dither_method": {
                    "type": "string",
                    "enum": ["floyd_steinberg", "atkinson", "jarvis", "stucki", "burkes", "sierra"],
                    "default": "floyd_steinberg",
                    "description": "Dithering algorithm to use"
                },
                "levels": {
                    "type": "integer",
                    "minimum": 2,
                    "maximum": 16,
                    "default": 2,
                    "description": "Number of levels for dithering"
                },
                "noise_reduction": {
                    "type": "boolean",
                    "default": True,
                    "description": "Apply noise reduction"
                },
                "edge_enhancement": {
                    "type": "boolean",
                    "default": False,
                    "description": "Enhance edges before halftoning"
                }
            },
            "required": []
        }


class FloydSteinbergDither(HalftoneTransform):
    """Floyd-Steinberg dithering algorithm."""

    def __init__(self):
        super().__init__()
        self.name = "FloydSteinbergDither"

    def apply(self, image: np.ndarray, params: TransformParams) -> TransformResult:
        """Apply Floyd-Steinberg dithering."""
        start_time = time.time()

        if not isinstance(params, HalftoneParams):
            params = HalftoneParams(**params.additional_params)

        try:
            params.validate()

            if not self.validate_image(image):
                raise ValueError("Invalid input image")

            self._set_status("processing")

            # Preprocess image
            processed_image = self.preprocess_image(image)

            # Convert to grayscale if needed
            if len(processed_image.shape) == 3:
                gray = cv2.cvtColor(processed_image, cv2.COLOR_BGR2GRAY)
            else:
                gray = processed_image.copy()

            # Apply noise reduction if requested
            if params.noise_reduction:
                gray = cv2.medianBlur(gray, 3)

            # Apply edge enhancement if requested
            if params.edge_enhancement:
                edges = cv2.Canny(gray, 50, 150)
                gray = cv2.addWeighted(gray, 0.8, edges, 0.2, 0)

            # Apply Floyd-Steinberg dithering
            dithered = self._floyd_steinberg_dither(gray, params)

            # Invert if requested
            if params.invert:
                dithered = cv2.bitwise_not(dithered)

            # Convert back to 3-channel for consistency
            if len(image.shape) == 3:
                output_image = cv2.cvtColor(dithered, cv2.COLOR_GRAY2BGR)
            else:
                output_image = dithered

            # Apply postprocessing
            output_image = self.postprocess_image(output_image, params)

            # Create preview
            preview_image = self.create_preview(output_image)

            processing_time = time.time() - start_time

            self._set_status("completed")

            return TransformResult(
                success=True,
                transform_type=self.transform_type,
                input_image_path="",
                output_image=output_image,
                processing_time=processing_time,
                preview_image=preview_image,
                metadata={
                    "algorithm": "floyd_steinberg",
                    "levels": params.levels,
                    "noise_reduction": params.noise_reduction,
                    "edge_enhancement": params.edge_enhancement,
                    "invert": params.invert,
                    "black_pixels": int(np.sum(dithered == 0)),
                    "white_pixels": int(np.sum(dithered == 255)),
                    "dither_ratio": float(np.sum(dithered == 0) / dithered.size)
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

    def _floyd_steinberg_dither(self, gray: np.ndarray, params: HalftoneParams) -> np.ndarray:
        """Apply Floyd-Steinberg error diffusion dithering."""
        # Convert to float for processing
        img = gray.astype(np.float32)
        h, w = img.shape

        # Calculate quantization levels
        levels = params.levels
        factor = 255.0 / (levels - 1)

        # Error diffusion matrix for Floyd-Steinberg
        # [current]  [7/16]
        # [3/16] [5/16] [1/16]
        error_matrix = np.array([
            [0, 0, 7/16],
            [3/16, 5/16, 1/16]
        ])

        # Create output image
        output = np.zeros_like(img)

        for y in range(h):
            for x in range(w):
                old_pixel = img[y, x]

                # Quantize pixel
                new_pixel = np.round(old_pixel / factor) * factor
                output[y, x] = new_pixel

                # Calculate error
                error = old_pixel - new_pixel

                # Distribute error to neighboring pixels
                for dy in range(error_matrix.shape[0]):
                    for dx in range(error_matrix.shape[1]):
                        if error_matrix[dy, dx] == 0:
                            continue

                        ny, nx = y + dy, x + dx - 1

                        if 0 <= ny < h and 0 <= nx < w:
                            img[ny, nx] += error * error_matrix[dy, dx]

        return np.clip(output, 0, 255).astype(np.uint8)

    def preview(self, image: np.ndarray, params: TransformParams) -> np.ndarray:
        """Generate preview of Floyd-Steinberg dithering."""
        result = self.apply(image, params)
        return result.preview_image if result.success else image


class AtkinsonDither(HalftoneTransform):
    """Atkinson dithering algorithm."""

    def __init__(self):
        super().__init__()
        self.name = "AtkinsonDither"

    def apply(self, image: np.ndarray, params: TransformParams) -> TransformResult:
        """Apply Atkinson dithering."""
        start_time = time.time()

        if not isinstance(params, HalftoneParams):
            params = HalftoneParams(**params.additional_params)

        try:
            params.validate()

            if not self.validate_image(image):
                raise ValueError("Invalid input image")

            self._set_status("processing")

            # Preprocess image
            processed_image = self.preprocess_image(image)

            # Convert to grayscale if needed
            if len(processed_image.shape) == 3:
                gray = cv2.cvtColor(processed_image, cv2.COLOR_BGR2GRAY)
            else:
                gray = processed_image.copy()

            # Apply noise reduction if requested
            if params.noise_reduction:
                gray = cv2.medianBlur(gray, 3)

            # Apply edge enhancement if requested
            if params.edge_enhancement:
                edges = cv2.Canny(gray, 50, 150)
                gray = cv2.addWeighted(gray, 0.8, edges, 0.2, 0)

            # Apply Atkinson dithering
            dithered = self._atkinson_dither(gray, params)

            # Invert if requested
            if params.invert:
                dithered = cv2.bitwise_not(dithered)

            # Convert back to 3-channel for consistency
            if len(image.shape) == 3:
                output_image = cv2.cvtColor(dithered, cv2.COLOR_GRAY2BGR)
            else:
                output_image = dithered

            # Apply postprocessing
            output_image = self.postprocess_image(output_image, params)

            # Create preview
            preview_image = self.create_preview(output_image)

            processing_time = time.time() - start_time

            self._set_status("completed")

            return TransformResult(
                success=True,
                transform_type=self.transform_type,
                input_image_path="",
                output_image=output_image,
                processing_time=processing_time,
                preview_image=preview_image,
                metadata={
                    "algorithm": "atkinson",
                    "levels": params.levels,
                    "noise_reduction": params.noise_reduction,
                    "edge_enhancement": params.edge_enhancement,
                    "invert": params.invert,
                    "black_pixels": int(np.sum(dithered == 0)),
                    "white_pixels": int(np.sum(dithered == 255)),
                    "dither_ratio": float(np.sum(dithered == 0) / dithered.size)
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

    def _atkinson_dither(self, gray: np.ndarray, params: HalftoneParams) -> np.ndarray:
        """Apply Atkinson error diffusion dithering."""
        # Convert to float for processing
        img = gray.astype(np.float32)
        h, w = img.shape

        # Calculate quantization levels
        levels = params.levels
        factor = 255.0 / (levels - 1)

        # Error diffusion matrix for Atkinson
        # [current]  [1/8]  [1/8]
        # [1/8] [1/8] [1/8]
        #       [1/8]
        error_positions = [
            (0, 1, 1/8), (0, 2, 1/8),
            (1, -1, 1/8), (1, 0, 1/8), (1, 1, 1/8),
            (2, 0, 1/8)
        ]

        # Create output image
        output = np.zeros_like(img)

        for y in range(h):
            for x in range(w):
                old_pixel = img[y, x]

                # Quantize pixel
                new_pixel = np.round(old_pixel / factor) * factor
                output[y, x] = new_pixel

                # Calculate error
                error = old_pixel - new_pixel

                # Distribute error to neighboring pixels
                for dy, dx, weight in error_positions:
                    ny, nx = y + dy, x + dx

                    if 0 <= ny < h and 0 <= nx < w:
                        img[ny, nx] += error * weight

        return np.clip(output, 0, 255).astype(np.uint8)

    def preview(self, image: np.ndarray, params: TransformParams) -> np.ndarray:
        """Generate preview of Atkinson dithering."""
        result = self.apply(image, params)
        return result.preview_image if result.success else image


class ClassicHalftone(HalftoneTransform):
    """Classic halftone dot pattern generation."""

    def __init__(self):
        super().__init__()
        self.name = "ClassicHalftone"

    def apply(self, image: np.ndarray, params: TransformParams) -> TransformResult:
        """Apply classic halftone pattern."""
        start_time = time.time()

        if not isinstance(params, HalftoneParams):
            params = HalftoneParams(**params.additional_params)

        try:
            params.validate()

            if not self.validate_image(image):
                raise ValueError("Invalid input image")

            self._set_status("processing")

            # Preprocess image
            processed_image = self.preprocess_image(image)

            # Convert to grayscale if needed
            if len(processed_image.shape) == 3:
                gray = cv2.cvtColor(processed_image, cv2.COLOR_BGR2GRAY)
            else:
                gray = processed_image.copy()

            # Apply noise reduction if requested
            if params.noise_reduction:
                gray = cv2.medianBlur(gray, 3)

            # Apply edge enhancement if requested
            if params.edge_enhancement:
                edges = cv2.Canny(gray, 50, 150)
                gray = cv2.addWeighted(gray, 0.8, edges, 0.2, 0)

            # Generate halftone pattern
            halftone = self._generate_halftone_pattern(gray, params)

            # Invert if requested
            if params.invert:
                halftone = cv2.bitwise_not(halftone)

            # Convert back to 3-channel for consistency
            if len(image.shape) == 3:
                output_image = cv2.cvtColor(halftone, cv2.COLOR_GRAY2BGR)
            else:
                output_image = halftone

            # Apply postprocessing
            output_image = self.postprocess_image(output_image, params)

            # Create preview
            preview_image = self.create_preview(output_image)

            processing_time = time.time() - start_time

            self._set_status("completed")

            return TransformResult(
                success=True,
                transform_type=self.transform_type,
                input_image_path="",
                output_image=output_image,
                processing_time=processing_time,
                preview_image=preview_image,
                metadata={
                    "algorithm": "classic_halftone",
                    "dot_size": params.dot_size,
                    "angle": params.angle,
                    "density": params.density,
                    "threshold": params.threshold,
                    "invert": params.invert,
                    "black_pixels": int(np.sum(halftone == 0)),
                    "white_pixels": int(np.sum(halftone == 255)),
                    "coverage": float(np.sum(halftone == 0) / halftone.size)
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

    def _generate_halftone_pattern(self, gray: np.ndarray, params: HalftoneParams) -> np.ndarray:
        """Generate classic halftone dot pattern."""
        h, w = gray.shape
        output = np.ones((h, w), dtype=np.uint8) * 255

        # Calculate dot spacing based on dot size and density
        spacing = int(params.dot_size * params.density)
        if spacing < 2:
            spacing = 2

        # Convert angle to radians
        angle_rad = np.radians(params.angle)

        # Generate halftone dots
        for y in range(0, h, spacing):
            for x in range(0, w, spacing):
                # Calculate average intensity in the region
                y_end = min(y + spacing, h)
                x_end = min(x + spacing, w)
                region = gray[y:y_end, x:x_end]
                avg_intensity = np.mean(region)

                # Calculate dot size based on intensity
                # Darker areas get larger dots
                intensity_factor = 1.0 - (avg_intensity / 255.0)
                dot_radius = int((params.dot_size / 2) * intensity_factor)

                if dot_radius > 0:
                    # Calculate dot center with angle offset
                    center_x = x + spacing // 2
                    center_y = y + spacing // 2

                    # Apply rotation
                    offset_x = int(spacing * 0.1 * np.cos(angle_rad))
                    offset_y = int(spacing * 0.1 * np.sin(angle_rad))

                    center_x += offset_x
                    center_y += offset_y

                    # Ensure center is within bounds
                    center_x = max(dot_radius, min(w - dot_radius - 1, center_x))
                    center_y = max(dot_radius, min(h - dot_radius - 1, center_y))

                    # Draw circular dot
                    cv2.circle(output, (center_x, center_y), dot_radius, 0, -1)

        return output

    def preview(self, image: np.ndarray, params: TransformParams) -> np.ndarray:
        """Generate preview of classic halftone."""
        result = self.apply(image, params)
        return result.preview_image if result.success else image


class StochasticHalftone(HalftoneTransform):
    """Stochastic (random) halftone pattern generation."""

    def __init__(self):
        super().__init__()
        self.name = "StochasticHalftone"

    def apply(self, image: np.ndarray, params: TransformParams) -> TransformResult:
        """Apply stochastic halftone pattern."""
        start_time = time.time()

        if not isinstance(params, HalftoneParams):
            params = HalftoneParams(**params.additional_params)

        try:
            params.validate()

            if not self.validate_image(image):
                raise ValueError("Invalid input image")

            self._set_status("processing")

            # Preprocess image
            processed_image = self.preprocess_image(image)

            # Convert to grayscale if needed
            if len(processed_image.shape) == 3:
                gray = cv2.cvtColor(processed_image, cv2.COLOR_BGR2GRAY)
            else:
                gray = processed_image.copy()

            # Apply noise reduction if requested
            if params.noise_reduction:
                gray = cv2.medianBlur(gray, 3)

            # Generate stochastic halftone
            halftone = self._generate_stochastic_pattern(gray, params)

            # Invert if requested
            if params.invert:
                halftone = cv2.bitwise_not(halftone)

            # Convert back to 3-channel for consistency
            if len(image.shape) == 3:
                output_image = cv2.cvtColor(halftone, cv2.COLOR_GRAY2BGR)
            else:
                output_image = halftone

            # Apply postprocessing
            output_image = self.postprocess_image(output_image, params)

            # Create preview
            preview_image = self.create_preview(output_image)

            processing_time = time.time() - start_time

            self._set_status("completed")

            return TransformResult(
                success=True,
                transform_type=self.transform_type,
                input_image_path="",
                output_image=output_image,
                processing_time=processing_time,
                preview_image=preview_image,
                metadata={
                    "algorithm": "stochastic_halftone",
                    "dot_size": params.dot_size,
                    "density": params.density,
                    "threshold": params.threshold,
                    "invert": params.invert,
                    "black_pixels": int(np.sum(halftone == 0)),
                    "white_pixels": int(np.sum(halftone == 255)),
                    "coverage": float(np.sum(halftone == 0) / halftone.size)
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

    def _generate_stochastic_pattern(self, gray: np.ndarray, params: HalftoneParams) -> np.ndarray:
        """Generate stochastic (random) halftone pattern."""
        h, w = gray.shape

        # Normalize image to 0-1 range
        normalized = gray.astype(np.float32) / 255.0

        # Generate random noise
        np.random.seed(42)  # For reproducible results
        noise = np.random.random((h, w))

        # Adjust noise based on dot size (smaller dots = finer noise)
        noise_scale = params.dot_size / 10.0
        if noise_scale < 1.0:
            # Apply slight smoothing for finer patterns
            kernel_size = max(3, int(noise_scale * 5))
            if kernel_size % 2 == 0:
                kernel_size += 1
            noise = cv2.GaussianBlur(noise, (kernel_size, kernel_size), noise_scale)

        # Apply density adjustment
        noise *= params.density

        # Create threshold based on image intensity and noise
        threshold_map = normalized + (noise - 0.5) * 0.2

        # Apply global threshold adjustment
        threshold_normalized = params.threshold / 255.0
        output = (threshold_map > threshold_normalized).astype(np.uint8) * 255

        return output

    def preview(self, image: np.ndarray, params: TransformParams) -> np.ndarray:
        """Generate preview of stochastic halftone."""
        result = self.apply(image, params)
        return result.preview_image if result.success else image