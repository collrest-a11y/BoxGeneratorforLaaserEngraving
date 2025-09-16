"""
Edge detection algorithms for laser engraving applications.
"""

import time
from typing import Any, Dict, Optional
import numpy as np
import cv2
from scipy import ndimage
from skimage import feature, filters

from .base import BaseTransform, TransformParams, TransformResult, TransformType


class EdgeDetectionParams(TransformParams):
    """Parameters for edge detection transformations."""

    def __init__(
        self,
        threshold_low: float = 50.0,
        threshold_high: float = 150.0,
        kernel_size: int = 3,
        sigma: float = 1.0,
        invert: bool = False,
        line_thickness: int = 1,
        **kwargs
    ):
        super().__init__(**kwargs)
        self.threshold_low = threshold_low
        self.threshold_high = threshold_high
        self.kernel_size = kernel_size
        self.sigma = sigma
        self.invert = invert
        self.line_thickness = line_thickness

    def validate(self):
        """Validate edge detection parameters."""
        if self.threshold_low < 0 or self.threshold_low > 255:
            raise ValueError("threshold_low must be between 0 and 255")

        if self.threshold_high < 0 or self.threshold_high > 255:
            raise ValueError("threshold_high must be between 0 and 255")

        if self.threshold_low >= self.threshold_high:
            raise ValueError("threshold_low must be less than threshold_high")

        if self.kernel_size < 3 or self.kernel_size % 2 == 0:
            raise ValueError("kernel_size must be an odd number >= 3")

        if self.sigma <= 0:
            raise ValueError("sigma must be positive")

        if self.line_thickness < 1:
            raise ValueError("line_thickness must be >= 1")


class EdgeDetectionTransform(BaseTransform):
    """Base class for edge detection transformations."""

    def __init__(self):
        super().__init__(TransformType.EDGE_DETECTION)

    def get_parameter_schema(self) -> Dict[str, Any]:
        """Get parameter schema for edge detection."""
        return {
            "type": "object",
            "properties": {
                "threshold_low": {
                    "type": "number",
                    "minimum": 0,
                    "maximum": 255,
                    "default": 50,
                    "description": "Lower threshold for edge detection"
                },
                "threshold_high": {
                    "type": "number",
                    "minimum": 0,
                    "maximum": 255,
                    "default": 150,
                    "description": "Upper threshold for edge detection"
                },
                "kernel_size": {
                    "type": "integer",
                    "minimum": 3,
                    "default": 3,
                    "description": "Kernel size for preprocessing (odd number)"
                },
                "sigma": {
                    "type": "number",
                    "minimum": 0.1,
                    "maximum": 10.0,
                    "default": 1.0,
                    "description": "Gaussian blur sigma for noise reduction"
                },
                "invert": {
                    "type": "boolean",
                    "default": False,
                    "description": "Invert the output image"
                },
                "line_thickness": {
                    "type": "integer",
                    "minimum": 1,
                    "maximum": 10,
                    "default": 1,
                    "description": "Thickness of detected edges"
                }
            },
            "required": []
        }


class CannyEdgeDetection(EdgeDetectionTransform):
    """Canny edge detection algorithm optimized for laser engraving."""

    def __init__(self):
        super().__init__()
        self.name = "CannyEdgeDetection"

    def apply(self, image: np.ndarray, params: TransformParams) -> TransformResult:
        """Apply Canny edge detection."""
        start_time = time.time()

        if not isinstance(params, EdgeDetectionParams):
            params = EdgeDetectionParams(**params.additional_params)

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

            # Apply Gaussian blur to reduce noise
            if params.sigma > 0:
                gray = cv2.GaussianBlur(gray, (params.kernel_size, params.kernel_size), params.sigma)

            # Apply Canny edge detection
            edges = cv2.Canny(
                gray,
                int(params.threshold_low),
                int(params.threshold_high),
                apertureSize=3,
                L2gradient=True
            )

            # Enhance edge thickness if requested
            if params.line_thickness > 1:
                kernel = np.ones((params.line_thickness, params.line_thickness), np.uint8)
                edges = cv2.dilate(edges, kernel, iterations=1)

            # Invert if requested (for laser engraving, we often want white lines on black)
            if params.invert:
                edges = cv2.bitwise_not(edges)

            # Convert back to 3-channel for consistency
            if len(image.shape) == 3:
                output_image = cv2.cvtColor(edges, cv2.COLOR_GRAY2BGR)
            else:
                output_image = edges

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
                    "algorithm": "canny",
                    "threshold_low": params.threshold_low,
                    "threshold_high": params.threshold_high,
                    "kernel_size": params.kernel_size,
                    "sigma": params.sigma,
                    "invert": params.invert,
                    "line_thickness": params.line_thickness,
                    "edge_pixels": int(np.sum(edges > 0)),
                    "edge_density": float(np.sum(edges > 0) / edges.size)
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
        """Generate preview of Canny edge detection."""
        result = self.apply(image, params)
        return result.preview_image if result.success else image


class SobelEdgeDetection(EdgeDetectionTransform):
    """Sobel edge detection algorithm for gradient-based edge detection."""

    def __init__(self):
        super().__init__()
        self.name = "SobelEdgeDetection"

    def apply(self, image: np.ndarray, params: TransformParams) -> TransformResult:
        """Apply Sobel edge detection."""
        start_time = time.time()

        if not isinstance(params, EdgeDetectionParams):
            params = EdgeDetectionParams(**params.additional_params)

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

            # Apply Gaussian blur to reduce noise
            if params.sigma > 0:
                gray = cv2.GaussianBlur(gray, (params.kernel_size, params.kernel_size), params.sigma)

            # Apply Sobel operators
            sobel_x = cv2.Sobel(gray, cv2.CV_64F, 1, 0, ksize=params.kernel_size)
            sobel_y = cv2.Sobel(gray, cv2.CV_64F, 0, 1, ksize=params.kernel_size)

            # Calculate magnitude
            magnitude = np.sqrt(sobel_x**2 + sobel_y**2)

            # Normalize to 0-255 range
            magnitude = np.clip(magnitude, 0, 255).astype(np.uint8)

            # Apply threshold
            _, edges = cv2.threshold(
                magnitude,
                int(params.threshold_low),
                255,
                cv2.THRESH_BINARY
            )

            # Enhance edge thickness if requested
            if params.line_thickness > 1:
                kernel = np.ones((params.line_thickness, params.line_thickness), np.uint8)
                edges = cv2.dilate(edges, kernel, iterations=1)

            # Invert if requested
            if params.invert:
                edges = cv2.bitwise_not(edges)

            # Convert back to 3-channel for consistency
            if len(image.shape) == 3:
                output_image = cv2.cvtColor(edges, cv2.COLOR_GRAY2BGR)
            else:
                output_image = edges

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
                    "algorithm": "sobel",
                    "threshold": params.threshold_low,
                    "kernel_size": params.kernel_size,
                    "sigma": params.sigma,
                    "invert": params.invert,
                    "line_thickness": params.line_thickness,
                    "edge_pixels": int(np.sum(edges > 0)),
                    "edge_density": float(np.sum(edges > 0) / edges.size),
                    "gradient_magnitude_mean": float(np.mean(magnitude))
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
        """Generate preview of Sobel edge detection."""
        result = self.apply(image, params)
        return result.preview_image if result.success else image


class RobertsEdgeDetection(EdgeDetectionTransform):
    """Roberts cross-gradient edge detection algorithm."""

    def __init__(self):
        super().__init__()
        self.name = "RobertsEdgeDetection"

    def apply(self, image: np.ndarray, params: TransformParams) -> TransformResult:
        """Apply Roberts edge detection."""
        start_time = time.time()

        if not isinstance(params, EdgeDetectionParams):
            params = EdgeDetectionParams(**params.additional_params)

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

            # Apply Gaussian blur to reduce noise
            if params.sigma > 0:
                gray = cv2.GaussianBlur(gray, (params.kernel_size, params.kernel_size), params.sigma)

            # Convert to float for processing
            gray_float = gray.astype(np.float64)

            # Apply Roberts cross-gradient operator using scipy
            edges = filters.roberts(gray_float)

            # Normalize to 0-255 range
            edges = ((edges / edges.max()) * 255).astype(np.uint8)

            # Apply threshold
            _, edges = cv2.threshold(
                edges,
                int(params.threshold_low),
                255,
                cv2.THRESH_BINARY
            )

            # Enhance edge thickness if requested
            if params.line_thickness > 1:
                kernel = np.ones((params.line_thickness, params.line_thickness), np.uint8)
                edges = cv2.dilate(edges, kernel, iterations=1)

            # Invert if requested
            if params.invert:
                edges = cv2.bitwise_not(edges)

            # Convert back to 3-channel for consistency
            if len(image.shape) == 3:
                output_image = cv2.cvtColor(edges, cv2.COLOR_GRAY2BGR)
            else:
                output_image = edges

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
                    "algorithm": "roberts",
                    "threshold": params.threshold_low,
                    "kernel_size": params.kernel_size,
                    "sigma": params.sigma,
                    "invert": params.invert,
                    "line_thickness": params.line_thickness,
                    "edge_pixels": int(np.sum(edges > 0)),
                    "edge_density": float(np.sum(edges > 0) / edges.size)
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
        """Generate preview of Roberts edge detection."""
        result = self.apply(image, params)
        return result.preview_image if result.success else image


class LaplacianEdgeDetection(EdgeDetectionTransform):
    """Laplacian edge detection algorithm for detecting zero-crossings."""

    def __init__(self):
        super().__init__()
        self.name = "LaplacianEdgeDetection"

    def apply(self, image: np.ndarray, params: TransformParams) -> TransformResult:
        """Apply Laplacian edge detection."""
        start_time = time.time()

        if not isinstance(params, EdgeDetectionParams):
            params = EdgeDetectionParams(**params.additional_params)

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

            # Apply Gaussian blur to reduce noise
            if params.sigma > 0:
                gray = cv2.GaussianBlur(gray, (params.kernel_size, params.kernel_size), params.sigma)

            # Apply Laplacian operator
            laplacian = cv2.Laplacian(gray, cv2.CV_64F, ksize=params.kernel_size)

            # Take absolute value and normalize
            laplacian = np.absolute(laplacian)
            laplacian = np.clip(laplacian, 0, 255).astype(np.uint8)

            # Apply threshold
            _, edges = cv2.threshold(
                laplacian,
                int(params.threshold_low),
                255,
                cv2.THRESH_BINARY
            )

            # Enhance edge thickness if requested
            if params.line_thickness > 1:
                kernel = np.ones((params.line_thickness, params.line_thickness), np.uint8)
                edges = cv2.dilate(edges, kernel, iterations=1)

            # Invert if requested
            if params.invert:
                edges = cv2.bitwise_not(edges)

            # Convert back to 3-channel for consistency
            if len(image.shape) == 3:
                output_image = cv2.cvtColor(edges, cv2.COLOR_GRAY2BGR)
            else:
                output_image = edges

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
                    "algorithm": "laplacian",
                    "threshold": params.threshold_low,
                    "kernel_size": params.kernel_size,
                    "sigma": params.sigma,
                    "invert": params.invert,
                    "line_thickness": params.line_thickness,
                    "edge_pixels": int(np.sum(edges > 0)),
                    "edge_density": float(np.sum(edges > 0) / edges.size)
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
        """Generate preview of Laplacian edge detection."""
        result = self.apply(image, params)
        return result.preview_image if result.success else image