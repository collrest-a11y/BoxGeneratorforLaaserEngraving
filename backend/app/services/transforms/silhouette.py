"""
Silhouette extraction and background removal algorithms for laser engraving.
"""

import time
from typing import Any, Dict, Optional, Tuple
import numpy as np
import cv2
from scipy import ndimage, signal
from skimage import segmentation, measure

from .base import BaseTransform, TransformParams, TransformResult, TransformType


class SilhouetteParams(TransformParams):
    """Parameters for silhouette extraction transformations."""

    def __init__(
        self,
        threshold_method: str = "adaptive",
        threshold_value: float = 127.0,
        morphology_operations: bool = True,
        fill_holes: bool = True,
        smooth_edges: bool = True,
        invert: bool = False,
        background_color: str = "white",
        edge_tolerance: float = 0.1,
        min_contour_area: int = 100,
        blur_kernel_size: int = 5,
        **kwargs
    ):
        super().__init__(**kwargs)
        self.threshold_method = threshold_method
        self.threshold_value = threshold_value
        self.morphology_operations = morphology_operations
        self.fill_holes = fill_holes
        self.smooth_edges = smooth_edges
        self.invert = invert
        self.background_color = background_color
        self.edge_tolerance = edge_tolerance
        self.min_contour_area = min_contour_area
        self.blur_kernel_size = blur_kernel_size

    def validate(self):
        """Validate silhouette parameters."""
        if self.threshold_method not in ["fixed", "adaptive", "otsu", "gradient"]:
            raise ValueError("threshold_method must be one of: fixed, adaptive, otsu, gradient")

        if self.threshold_value < 0 or self.threshold_value > 255:
            raise ValueError("threshold_value must be between 0 and 255")

        if self.background_color not in ["white", "black", "transparent"]:
            raise ValueError("background_color must be one of: white, black, transparent")

        if self.edge_tolerance < 0.01 or self.edge_tolerance > 1.0:
            raise ValueError("edge_tolerance must be between 0.01 and 1.0")

        if self.min_contour_area < 10:
            raise ValueError("min_contour_area must be at least 10")

        if self.blur_kernel_size < 3 or self.blur_kernel_size % 2 == 0:
            raise ValueError("blur_kernel_size must be an odd number >= 3")


class SilhouetteTransform(BaseTransform):
    """Base class for silhouette extraction transformations."""

    def __init__(self):
        super().__init__(TransformType.SILHOUETTE)

    def get_parameter_schema(self) -> Dict[str, Any]:
        """Get parameter schema for silhouette extraction."""
        return {
            "type": "object",
            "properties": {
                "threshold_method": {
                    "type": "string",
                    "enum": ["fixed", "adaptive", "otsu", "gradient"],
                    "default": "adaptive",
                    "description": "Method for threshold calculation"
                },
                "threshold_value": {
                    "type": "number",
                    "minimum": 0,
                    "maximum": 255,
                    "default": 127,
                    "description": "Threshold value for fixed method"
                },
                "morphology_operations": {
                    "type": "boolean",
                    "default": True,
                    "description": "Apply morphological operations to clean mask"
                },
                "fill_holes": {
                    "type": "boolean",
                    "default": True,
                    "description": "Fill holes in the silhouette"
                },
                "smooth_edges": {
                    "type": "boolean",
                    "default": True,
                    "description": "Smooth silhouette edges"
                },
                "invert": {
                    "type": "boolean",
                    "default": False,
                    "description": "Invert the silhouette mask"
                },
                "background_color": {
                    "type": "string",
                    "enum": ["white", "black", "transparent"],
                    "default": "white",
                    "description": "Background color for extracted silhouette"
                },
                "edge_tolerance": {
                    "type": "number",
                    "minimum": 0.01,
                    "maximum": 1.0,
                    "default": 0.1,
                    "description": "Edge smoothing tolerance"
                },
                "min_contour_area": {
                    "type": "integer",
                    "minimum": 10,
                    "default": 100,
                    "description": "Minimum contour area to keep"
                },
                "blur_kernel_size": {
                    "type": "integer",
                    "minimum": 3,
                    "default": 5,
                    "description": "Kernel size for edge smoothing (odd number)"
                }
            },
            "required": []
        }


class BackgroundRemoval(SilhouetteTransform):
    """Advanced background removal for creating clean silhouettes."""

    def __init__(self):
        super().__init__()
        self.name = "BackgroundRemoval"

    def apply(self, image: np.ndarray, params: TransformParams) -> TransformResult:
        """Apply background removal to create silhouette."""
        start_time = time.time()

        if not isinstance(params, SilhouetteParams):
            params = SilhouetteParams(**params.additional_params)

        try:
            params.validate()

            if not self.validate_image(image):
                raise ValueError("Invalid input image")

            self._set_status("processing")

            # Preprocess image
            processed_image = self.preprocess_image(image)

            # Convert to grayscale for processing
            if len(processed_image.shape) == 3:
                gray = cv2.cvtColor(processed_image, cv2.COLOR_BGR2GRAY)
            else:
                gray = processed_image.copy()

            # Generate mask using specified method
            mask = self._generate_mask(gray, params)

            # Apply morphological operations if requested
            if params.morphology_operations:
                mask = self._apply_morphology(mask, params)

            # Fill holes if requested
            if params.fill_holes:
                mask = self._fill_holes(mask)

            # Smooth edges if requested
            if params.smooth_edges:
                mask = self._smooth_edges(mask, params)

            # Remove small contours
            mask = self._remove_small_contours(mask, params)

            # Invert mask if requested
            if params.invert:
                mask = cv2.bitwise_not(mask)

            # Create output based on background color preference
            output_image = self._apply_background(processed_image, mask, params)

            # Apply postprocessing
            output_image = self.postprocess_image(output_image, params)

            # Create preview
            preview_image = self.create_preview(output_image)

            processing_time = time.time() - start_time

            self._set_status("completed")

            # Calculate statistics
            mask_area = np.sum(mask > 0)
            total_area = mask.shape[0] * mask.shape[1]
            coverage = mask_area / total_area

            return TransformResult(
                success=True,
                transform_type=self.transform_type,
                input_image_path="",
                output_image=output_image,
                processing_time=processing_time,
                preview_image=preview_image,
                metadata={
                    "algorithm": "background_removal",
                    "threshold_method": params.threshold_method,
                    "threshold_value": params.threshold_value,
                    "morphology_operations": params.morphology_operations,
                    "fill_holes": params.fill_holes,
                    "smooth_edges": params.smooth_edges,
                    "invert": params.invert,
                    "background_color": params.background_color,
                    "mask_coverage": float(coverage),
                    "foreground_pixels": int(mask_area),
                    "background_pixels": int(total_area - mask_area)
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

    def _generate_mask(self, gray: np.ndarray, params: SilhouetteParams) -> np.ndarray:
        """Generate initial mask using specified threshold method."""

        if params.threshold_method == "fixed":
            _, mask = cv2.threshold(gray, params.threshold_value, 255, cv2.THRESH_BINARY)

        elif params.threshold_method == "adaptive":
            mask = cv2.adaptiveThreshold(
                gray, 255, cv2.ADAPTIVE_THRESH_GAUSSIAN_C, cv2.THRESH_BINARY, 11, 2
            )

        elif params.threshold_method == "otsu":
            _, mask = cv2.threshold(gray, 0, 255, cv2.THRESH_BINARY + cv2.THRESH_OTSU)

        elif params.threshold_method == "gradient":
            # Use gradient-based segmentation
            mask = self._gradient_threshold(gray, params)

        else:
            raise ValueError(f"Unknown threshold method: {params.threshold_method}")

        return mask

    def _gradient_threshold(self, gray: np.ndarray, params: SilhouetteParams) -> np.ndarray:
        """Apply gradient-based threshold for better edge detection."""
        # Apply Gaussian blur
        blurred = cv2.GaussianBlur(gray, (params.blur_kernel_size, params.blur_kernel_size), 0)

        # Calculate gradient magnitude
        grad_x = cv2.Sobel(blurred, cv2.CV_64F, 1, 0, ksize=3)
        grad_y = cv2.Sobel(blurred, cv2.CV_64F, 0, 1, ksize=3)
        gradient = np.sqrt(grad_x**2 + grad_y**2)

        # Normalize gradient
        gradient = (gradient / gradient.max() * 255).astype(np.uint8)

        # Apply threshold
        _, mask = cv2.threshold(gradient, params.threshold_value * 0.5, 255, cv2.THRESH_BINARY)

        return mask

    def _apply_morphology(self, mask: np.ndarray, params: SilhouetteParams) -> np.ndarray:
        """Apply morphological operations to clean up the mask."""
        # Define kernels
        kernel_small = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (3, 3))
        kernel_medium = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (5, 5))

        # Close small gaps
        mask = cv2.morphologyEx(mask, cv2.MORPH_CLOSE, kernel_small)

        # Remove small noise
        mask = cv2.morphologyEx(mask, cv2.MORPH_OPEN, kernel_small)

        # Smooth boundaries
        mask = cv2.morphologyEx(mask, cv2.MORPH_CLOSE, kernel_medium)

        return mask

    def _fill_holes(self, mask: np.ndarray) -> np.ndarray:
        """Fill holes in the mask."""
        # Find contours
        contours, _ = cv2.findContours(mask, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)

        # Create filled mask
        filled_mask = np.zeros_like(mask)
        cv2.drawContours(filled_mask, contours, -1, 255, cv2.FILLED)

        return filled_mask

    def _smooth_edges(self, mask: np.ndarray, params: SilhouetteParams) -> np.ndarray:
        """Smooth the edges of the mask."""
        # Apply Gaussian blur to soften edges
        blurred = cv2.GaussianBlur(mask, (params.blur_kernel_size, params.blur_kernel_size), 0)

        # Re-threshold to maintain binary mask
        _, smoothed = cv2.threshold(blurred, 127, 255, cv2.THRESH_BINARY)

        return smoothed

    def _remove_small_contours(self, mask: np.ndarray, params: SilhouetteParams) -> np.ndarray:
        """Remove contours smaller than minimum area."""
        # Find contours
        contours, _ = cv2.findContours(mask, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)

        # Create new mask with only large contours
        cleaned_mask = np.zeros_like(mask)

        for contour in contours:
            area = cv2.contourArea(contour)
            if area >= params.min_contour_area:
                cv2.drawContours(cleaned_mask, [contour], -1, 255, cv2.FILLED)

        return cleaned_mask

    def _apply_background(self, image: np.ndarray, mask: np.ndarray, params: SilhouetteParams) -> np.ndarray:
        """Apply the specified background to the silhouette."""
        # Ensure mask is single channel
        if len(mask.shape) == 3:
            mask = cv2.cvtColor(mask, cv2.COLOR_BGR2GRAY)

        # Create output image
        if len(image.shape) == 3:
            h, w, c = image.shape
            if params.background_color == "transparent":
                # Create RGBA image
                output = np.zeros((h, w, 4), dtype=np.uint8)
                output[:, :, :3] = image
                output[:, :, 3] = mask  # Alpha channel
            else:
                output = np.zeros_like(image)
                if params.background_color == "white":
                    output.fill(255)
                # Apply mask
                mask_3d = np.stack([mask, mask, mask], axis=2)
                output = np.where(mask_3d > 0, image, output)
        else:
            output = np.zeros_like(image)
            if params.background_color == "white":
                output.fill(255)
            output = np.where(mask > 0, image, output)

        return output

    def preview(self, image: np.ndarray, params: TransformParams) -> np.ndarray:
        """Generate preview of background removal."""
        result = self.apply(image, params)
        return result.preview_image if result.success else image


class EdgeBasedSilhouette(SilhouetteTransform):
    """Edge-based silhouette extraction using advanced edge detection."""

    def __init__(self):
        super().__init__()
        self.name = "EdgeBasedSilhouette"

    def apply(self, image: np.ndarray, params: TransformParams) -> TransformResult:
        """Apply edge-based silhouette extraction."""
        start_time = time.time()

        if not isinstance(params, SilhouetteParams):
            params = SilhouetteParams(**params.additional_params)

        try:
            params.validate()

            if not self.validate_image(image):
                raise ValueError("Invalid input image")

            self._set_status("processing")

            # Preprocess image
            processed_image = self.preprocess_image(image)

            # Convert to grayscale for processing
            if len(processed_image.shape) == 3:
                gray = cv2.cvtColor(processed_image, cv2.COLOR_BGR2GRAY)
            else:
                gray = processed_image.copy()

            # Apply edge detection
            edges = self._detect_edges(gray, params)

            # Create closed contours from edges
            mask = self._close_contours(edges, params)

            # Fill enclosed areas
            mask = self._fill_enclosed_areas(mask)

            # Apply morphological operations if requested
            if params.morphology_operations:
                mask = self._apply_morphology(mask, params)

            # Remove small contours
            mask = self._remove_small_contours(mask, params)

            # Smooth edges if requested
            if params.smooth_edges:
                mask = self._smooth_edges(mask, params)

            # Invert mask if requested
            if params.invert:
                mask = cv2.bitwise_not(mask)

            # Create output based on background color preference
            output_image = self._apply_background(processed_image, mask, params)

            # Apply postprocessing
            output_image = self.postprocess_image(output_image, params)

            # Create preview
            preview_image = self.create_preview(output_image)

            processing_time = time.time() - start_time

            self._set_status("completed")

            # Calculate statistics
            edge_pixels = np.sum(edges > 0)
            mask_area = np.sum(mask > 0)
            total_area = mask.shape[0] * mask.shape[1]

            return TransformResult(
                success=True,
                transform_type=self.transform_type,
                input_image_path="",
                output_image=output_image,
                processing_time=processing_time,
                preview_image=preview_image,
                metadata={
                    "algorithm": "edge_based_silhouette",
                    "threshold_method": params.threshold_method,
                    "edge_pixels": int(edge_pixels),
                    "mask_coverage": float(mask_area / total_area),
                    "edge_density": float(edge_pixels / total_area),
                    "smooth_edges": params.smooth_edges,
                    "fill_holes": params.fill_holes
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

    def _detect_edges(self, gray: np.ndarray, params: SilhouetteParams) -> np.ndarray:
        """Detect edges using advanced methods."""
        # Apply Gaussian blur to reduce noise
        blurred = cv2.GaussianBlur(gray, (params.blur_kernel_size, params.blur_kernel_size), 0)

        # Use Canny edge detection
        low_threshold = params.threshold_value * 0.5
        high_threshold = params.threshold_value * 1.5

        edges = cv2.Canny(blurred, int(low_threshold), int(high_threshold))

        return edges

    def _close_contours(self, edges: np.ndarray, params: SilhouetteParams) -> np.ndarray:
        """Close open contours to create fillable regions."""
        # Apply morphological closing to connect nearby edges
        kernel = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (5, 5))
        closed = cv2.morphologyEx(edges, cv2.MORPH_CLOSE, kernel)

        # Apply dilation to ensure closed contours
        kernel_dilate = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (3, 3))
        closed = cv2.dilate(closed, kernel_dilate, iterations=1)

        return closed

    def _fill_enclosed_areas(self, edges: np.ndarray) -> np.ndarray:
        """Fill areas enclosed by edges."""
        # Use flood fill from corners to identify background
        h, w = edges.shape
        mask = np.zeros((h + 2, w + 2), np.uint8)
        filled = edges.copy()

        # Flood fill from corners
        cv2.floodFill(filled, mask, (0, 0), 255)
        cv2.floodFill(filled, mask, (w-1, 0), 255)
        cv2.floodFill(filled, mask, (0, h-1), 255)
        cv2.floodFill(filled, mask, (w-1, h-1), 255)

        # Invert to get foreground
        filled = cv2.bitwise_not(filled)

        # Combine with original edges
        result = cv2.bitwise_or(edges, filled)

        return result

    def preview(self, image: np.ndarray, params: TransformParams) -> np.ndarray:
        """Generate preview of edge-based silhouette extraction."""
        result = self.apply(image, params)
        return result.preview_image if result.success else image