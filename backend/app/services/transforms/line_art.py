"""
Photo to line art conversion algorithms for laser engraving applications.
"""

import time
from typing import Any, Dict, Optional
import numpy as np
import cv2
from scipy import ndimage
from skimage import morphology, filters

from .base import BaseTransform, TransformParams, TransformResult, TransformType


class LineArtParams(TransformParams):
    """Parameters for line art conversion transformations."""

    def __init__(
        self,
        line_thickness: int = 1,
        detail_level: float = 0.5,
        contrast_boost: float = 1.5,
        smoothing: float = 1.0,
        remove_noise: bool = True,
        invert: bool = False,
        edge_algorithm: str = "canny",
        min_line_length: int = 10,
        max_line_gap: int = 5,
        **kwargs
    ):
        super().__init__(**kwargs)
        self.line_thickness = line_thickness
        self.detail_level = detail_level
        self.contrast_boost = contrast_boost
        self.smoothing = smoothing
        self.remove_noise = remove_noise
        self.invert = invert
        self.edge_algorithm = edge_algorithm
        self.min_line_length = min_line_length
        self.max_line_gap = max_line_gap

    def validate(self):
        """Validate line art parameters."""
        if self.line_thickness < 1 or self.line_thickness > 10:
            raise ValueError("line_thickness must be between 1 and 10")

        if self.detail_level < 0.1 or self.detail_level > 1.0:
            raise ValueError("detail_level must be between 0.1 and 1.0")

        if self.contrast_boost < 0.5 or self.contrast_boost > 3.0:
            raise ValueError("contrast_boost must be between 0.5 and 3.0")

        if self.smoothing < 0.1 or self.smoothing > 5.0:
            raise ValueError("smoothing must be between 0.1 and 5.0")

        if self.edge_algorithm not in ["canny", "sobel", "laplacian", "roberts"]:
            raise ValueError("edge_algorithm must be one of: canny, sobel, laplacian, roberts")

        if self.min_line_length < 5 or self.min_line_length > 100:
            raise ValueError("min_line_length must be between 5 and 100")

        if self.max_line_gap < 1 or self.max_line_gap > 20:
            raise ValueError("max_line_gap must be between 1 and 20")


class LineArtTransform(BaseTransform):
    """Base class for line art transformations."""

    def __init__(self):
        super().__init__(TransformType.LINE_ART)

    def get_parameter_schema(self) -> Dict[str, Any]:
        """Get parameter schema for line art conversion."""
        return {
            "type": "object",
            "properties": {
                "line_thickness": {
                    "type": "integer",
                    "minimum": 1,
                    "maximum": 10,
                    "default": 1,
                    "description": "Thickness of the line art strokes"
                },
                "detail_level": {
                    "type": "number",
                    "minimum": 0.1,
                    "maximum": 1.0,
                    "default": 0.5,
                    "description": "Level of detail to preserve (0.1=simple, 1.0=detailed)"
                },
                "contrast_boost": {
                    "type": "number",
                    "minimum": 0.5,
                    "maximum": 3.0,
                    "default": 1.5,
                    "description": "Contrast enhancement factor"
                },
                "smoothing": {
                    "type": "number",
                    "minimum": 0.1,
                    "maximum": 5.0,
                    "default": 1.0,
                    "description": "Amount of smoothing to apply"
                },
                "remove_noise": {
                    "type": "boolean",
                    "default": True,
                    "description": "Remove small noise artifacts"
                },
                "invert": {
                    "type": "boolean",
                    "default": False,
                    "description": "Invert the output (white lines on black)"
                },
                "edge_algorithm": {
                    "type": "string",
                    "enum": ["canny", "sobel", "laplacian", "roberts"],
                    "default": "canny",
                    "description": "Edge detection algorithm to use"
                },
                "min_line_length": {
                    "type": "integer",
                    "minimum": 5,
                    "maximum": 100,
                    "default": 10,
                    "description": "Minimum line length to preserve"
                },
                "max_line_gap": {
                    "type": "integer",
                    "minimum": 1,
                    "maximum": 20,
                    "default": 5,
                    "description": "Maximum gap to bridge in lines"
                }
            },
            "required": []
        }


class PhotoToLineArt(LineArtTransform):
    """Convert photo to line art using advanced edge detection and processing."""

    def __init__(self):
        super().__init__()
        self.name = "PhotoToLineArt"

    def apply(self, image: np.ndarray, params: TransformParams) -> TransformResult:
        """Apply photo to line art conversion."""
        start_time = time.time()

        if not isinstance(params, LineArtParams):
            params = LineArtParams(**params.additional_params)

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

            # Apply contrast enhancement
            if params.contrast_boost != 1.0:
                gray = cv2.convertScaleAbs(gray, alpha=params.contrast_boost, beta=0)

            # Apply smoothing to reduce noise
            if params.smoothing > 0:
                kernel_size = max(3, int(params.smoothing * 3))
                if kernel_size % 2 == 0:
                    kernel_size += 1
                gray = cv2.GaussianBlur(gray, (kernel_size, kernel_size), params.smoothing)

            # Apply edge detection based on selected algorithm
            edges = self._apply_edge_detection(gray, params)

            # Clean up the edges
            edges = self._clean_edges(edges, params)

            # Apply morphological operations to enhance lines
            edges = self._enhance_lines(edges, params)

            # Remove noise if requested
            if params.remove_noise:
                edges = self._remove_noise(edges, params)

            # Enhance line thickness if requested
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
                    "algorithm": "photo_to_line_art",
                    "edge_algorithm": params.edge_algorithm,
                    "line_thickness": params.line_thickness,
                    "detail_level": params.detail_level,
                    "contrast_boost": params.contrast_boost,
                    "smoothing": params.smoothing,
                    "remove_noise": params.remove_noise,
                    "invert": params.invert,
                    "line_pixels": int(np.sum(edges > 0)),
                    "line_density": float(np.sum(edges > 0) / edges.size)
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

    def _apply_edge_detection(self, gray: np.ndarray, params: LineArtParams) -> np.ndarray:
        """Apply the specified edge detection algorithm."""
        # Calculate dynamic thresholds based on detail level
        mean_intensity = np.mean(gray)
        std_intensity = np.std(gray)

        if params.edge_algorithm == "canny":
            # Adaptive thresholds for Canny
            low_threshold = max(50, mean_intensity - std_intensity * params.detail_level)
            high_threshold = min(200, mean_intensity + std_intensity * params.detail_level)
            return cv2.Canny(gray, int(low_threshold), int(high_threshold))

        elif params.edge_algorithm == "sobel":
            # Sobel edge detection
            sobel_x = cv2.Sobel(gray, cv2.CV_64F, 1, 0, ksize=3)
            sobel_y = cv2.Sobel(gray, cv2.CV_64F, 0, 1, ksize=3)
            magnitude = np.sqrt(sobel_x**2 + sobel_y**2)
            magnitude = np.clip(magnitude, 0, 255).astype(np.uint8)

            # Apply threshold based on detail level
            threshold = int(255 * (1.0 - params.detail_level))
            _, edges = cv2.threshold(magnitude, threshold, 255, cv2.THRESH_BINARY)
            return edges

        elif params.edge_algorithm == "laplacian":
            # Laplacian edge detection
            laplacian = cv2.Laplacian(gray, cv2.CV_64F, ksize=3)
            laplacian = np.absolute(laplacian)
            laplacian = np.clip(laplacian, 0, 255).astype(np.uint8)

            # Apply threshold based on detail level
            threshold = int(255 * (1.0 - params.detail_level))
            _, edges = cv2.threshold(laplacian, threshold, 255, cv2.THRESH_BINARY)
            return edges

        elif params.edge_algorithm == "roberts":
            # Roberts cross-gradient operator
            gray_float = gray.astype(np.float64)
            edges = filters.roberts(gray_float)
            edges = ((edges / edges.max()) * 255).astype(np.uint8)

            # Apply threshold based on detail level
            threshold = int(255 * (1.0 - params.detail_level))
            _, edges = cv2.threshold(edges, threshold, 255, cv2.THRESH_BINARY)
            return edges

        else:
            raise ValueError(f"Unknown edge algorithm: {params.edge_algorithm}")

    def _clean_edges(self, edges: np.ndarray, params: LineArtParams) -> np.ndarray:
        """Clean up edge detection artifacts."""
        # Close small gaps
        kernel = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (3, 3))
        edges = cv2.morphologyEx(edges, cv2.MORPH_CLOSE, kernel)

        # Apply Hough line transform to connect broken lines
        lines = cv2.HoughLinesP(
            edges,
            rho=1,
            theta=np.pi/180,
            threshold=int(30 * params.detail_level),
            minLineLength=params.min_line_length,
            maxLineGap=params.max_line_gap
        )

        # Draw detected lines back onto the image
        if lines is not None:
            line_image = np.zeros_like(edges)
            for line in lines:
                x1, y1, x2, y2 = line[0]
                cv2.line(line_image, (x1, y1), (x2, y2), 255, 1)

            # Combine original edges with line-enhanced version
            edges = cv2.bitwise_or(edges, line_image)

        return edges

    def _enhance_lines(self, edges: np.ndarray, params: LineArtParams) -> np.ndarray:
        """Enhance line continuity and quality."""
        # Apply morphological operations to enhance line structure

        # Skeletonize to get thin lines
        skeleton = morphology.skeletonize(edges > 0)
        edges = (skeleton * 255).astype(np.uint8)

        # Dilate slightly to ensure visibility
        kernel = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2, 2))
        edges = cv2.dilate(edges, kernel, iterations=1)

        return edges

    def _remove_noise(self, edges: np.ndarray, params: LineArtParams) -> np.ndarray:
        """Remove small noise artifacts."""
        # Find connected components
        num_labels, labels, stats, centroids = cv2.connectedComponentsWithStats(edges, connectivity=8)

        # Create output image
        cleaned_edges = np.zeros_like(edges)

        # Calculate minimum area based on detail level
        total_area = edges.shape[0] * edges.shape[1]
        min_area = int(total_area * 0.0001 * params.detail_level)

        # Keep only components larger than minimum area
        for i in range(1, num_labels):  # Skip background (label 0)
            area = stats[i, cv2.CC_STAT_AREA]
            if area >= min_area:
                cleaned_edges[labels == i] = 255

        return cleaned_edges

    def preview(self, image: np.ndarray, params: TransformParams) -> np.ndarray:
        """Generate preview of photo to line art conversion."""
        result = self.apply(image, params)
        return result.preview_image if result.success else image


class PencilSketchTransform(LineArtTransform):
    """Create pencil sketch effect from photos."""

    def __init__(self):
        super().__init__()
        self.name = "PencilSketchTransform"

    def apply(self, image: np.ndarray, params: TransformParams) -> TransformResult:
        """Apply pencil sketch transformation."""
        start_time = time.time()

        if not isinstance(params, LineArtParams):
            params = LineArtParams(**params.additional_params)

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

            # Create inverted image
            inverted = cv2.bitwise_not(gray)

            # Apply Gaussian blur to the inverted image
            blur_value = int(params.smoothing * 20)
            blur_value = max(21, blur_value)  # Minimum blur for pencil effect
            if blur_value % 2 == 0:
                blur_value += 1

            blurred = cv2.GaussianBlur(inverted, (blur_value, blur_value), 0)

            # Create pencil sketch by dividing gray by inverted blurred
            sketch = cv2.divide(gray, 255 - blurred, scale=256.0)

            # Enhance contrast
            sketch = cv2.convertScaleAbs(sketch, alpha=params.contrast_boost, beta=0)

            # Apply detail enhancement based on detail level
            if params.detail_level > 0.5:
                # Add some edge details back
                edges = cv2.Canny(gray, 50, 150)
                edges = cv2.dilate(edges, np.ones((2,2), np.uint8), iterations=1)
                sketch = cv2.addWeighted(sketch, 0.8, edges, 0.2 * (params.detail_level - 0.5) * 2, 0)

            # Ensure values are in valid range
            sketch = np.clip(sketch, 0, 255).astype(np.uint8)

            # Apply line thickness if requested
            if params.line_thickness > 1:
                kernel = np.ones((params.line_thickness, params.line_thickness), np.uint8)
                # Erode for thicker lines (since we want darker areas to be thicker)
                sketch = cv2.erode(sketch, kernel, iterations=1)

            # Invert if requested
            if params.invert:
                sketch = cv2.bitwise_not(sketch)

            # Convert back to 3-channel for consistency
            if len(image.shape) == 3:
                output_image = cv2.cvtColor(sketch, cv2.COLOR_GRAY2BGR)
            else:
                output_image = sketch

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
                    "algorithm": "pencil_sketch",
                    "line_thickness": params.line_thickness,
                    "detail_level": params.detail_level,
                    "contrast_boost": params.contrast_boost,
                    "smoothing": params.smoothing,
                    "invert": params.invert,
                    "blur_value": blur_value,
                    "sketch_intensity_mean": float(np.mean(sketch)),
                    "sketch_intensity_std": float(np.std(sketch))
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
        """Generate preview of pencil sketch transformation."""
        result = self.apply(image, params)
        return result.preview_image if result.success else image