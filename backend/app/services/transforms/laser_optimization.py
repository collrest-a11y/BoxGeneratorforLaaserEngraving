"""
Laser-specific image optimization algorithms for engraving applications.
"""

import time
from typing import Any, Dict, Optional, Tuple, List
import numpy as np
import cv2
from scipy import ndimage, signal
from skimage import morphology, filters, measure

from .base import BaseTransform, TransformParams, TransformResult, TransformType


class LaserOptimizationParams(TransformParams):
    """Parameters for laser optimization transformations."""

    def __init__(
        self,
        laser_type: str = "co2",
        material: str = "wood",
        dpi: int = 300,
        power_levels: int = 255,
        speed_optimization: bool = True,
        minimize_travel: bool = True,
        line_optimization: bool = True,
        dot_size_compensation: bool = True,
        kerf_compensation: float = 0.0,
        burn_compensation: bool = False,
        raster_angle: float = 0.0,
        optimization_mode: str = "quality",
        **kwargs
    ):
        super().__init__(**kwargs)
        self.laser_type = laser_type
        self.material = material
        self.dpi = dpi
        self.power_levels = power_levels
        self.speed_optimization = speed_optimization
        self.minimize_travel = minimize_travel
        self.line_optimization = line_optimization
        self.dot_size_compensation = dot_size_compensation
        self.kerf_compensation = kerf_compensation
        self.burn_compensation = burn_compensation
        self.raster_angle = raster_angle
        self.optimization_mode = optimization_mode

    def validate(self):
        """Validate laser optimization parameters."""
        if self.laser_type not in ["co2", "diode", "fiber", "uv"]:
            raise ValueError("laser_type must be one of: co2, diode, fiber, uv")

        if self.material not in ["wood", "acrylic", "leather", "cardboard", "fabric", "metal", "glass"]:
            raise ValueError("material must be one of: wood, acrylic, leather, cardboard, fabric, metal, glass")

        if self.dpi < 100 or self.dpi > 2400:
            raise ValueError("dpi must be between 100 and 2400")

        if self.power_levels < 2 or self.power_levels > 1000:
            raise ValueError("power_levels must be between 2 and 1000")

        if self.kerf_compensation < 0 or self.kerf_compensation > 5.0:
            raise ValueError("kerf_compensation must be between 0 and 5.0")

        if self.raster_angle < 0 or self.raster_angle >= 360:
            raise ValueError("raster_angle must be between 0 and 360 degrees")

        if self.optimization_mode not in ["speed", "quality", "balanced"]:
            raise ValueError("optimization_mode must be one of: speed, quality, balanced")


class LaserOptimization(BaseTransform):
    """Base class for laser optimization transformations."""

    def __init__(self):
        super().__init__(TransformType.LASER_OPTIMIZATION)

    def get_parameter_schema(self) -> Dict[str, Any]:
        """Get parameter schema for laser optimization."""
        return {
            "type": "object",
            "properties": {
                "laser_type": {
                    "type": "string",
                    "enum": ["co2", "diode", "fiber", "uv"],
                    "default": "co2",
                    "description": "Type of laser being used"
                },
                "material": {
                    "type": "string",
                    "enum": ["wood", "acrylic", "leather", "cardboard", "fabric", "metal", "glass"],
                    "default": "wood",
                    "description": "Material being engraved"
                },
                "dpi": {
                    "type": "integer",
                    "minimum": 100,
                    "maximum": 2400,
                    "default": 300,
                    "description": "Dots per inch resolution"
                },
                "power_levels": {
                    "type": "integer",
                    "minimum": 2,
                    "maximum": 1000,
                    "default": 255,
                    "description": "Number of power levels available"
                },
                "speed_optimization": {
                    "type": "boolean",
                    "default": True,
                    "description": "Optimize for engraving speed"
                },
                "minimize_travel": {
                    "type": "boolean",
                    "default": True,
                    "description": "Minimize laser head travel time"
                },
                "line_optimization": {
                    "type": "boolean",
                    "default": True,
                    "description": "Optimize line continuity"
                },
                "dot_size_compensation": {
                    "type": "boolean",
                    "default": True,
                    "description": "Compensate for laser dot size"
                },
                "kerf_compensation": {
                    "type": "number",
                    "minimum": 0,
                    "maximum": 5.0,
                    "default": 0.0,
                    "description": "Kerf width compensation in pixels"
                },
                "burn_compensation": {
                    "type": "boolean",
                    "default": False,
                    "description": "Compensate for material burn characteristics"
                },
                "raster_angle": {
                    "type": "number",
                    "minimum": 0,
                    "maximum": 360,
                    "default": 0,
                    "description": "Raster pattern angle in degrees"
                },
                "optimization_mode": {
                    "type": "string",
                    "enum": ["speed", "quality", "balanced"],
                    "default": "quality",
                    "description": "Optimization priority"
                }
            },
            "required": []
        }


class PowerLevelOptimization(LaserOptimization):
    """Optimize image for specific laser power levels and material characteristics."""

    def __init__(self):
        super().__init__()
        self.name = "PowerLevelOptimization"

    def apply(self, image: np.ndarray, params: TransformParams) -> TransformResult:
        """Apply power level optimization."""
        start_time = time.time()

        if not isinstance(params, LaserOptimizationParams):
            params = LaserOptimizationParams(**params.additional_params)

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

            # Apply material-specific adjustments
            adjusted = self._apply_material_compensation(gray, params)

            # Optimize power levels
            power_optimized = self._optimize_power_levels(adjusted, params)

            # Apply laser-specific optimizations
            laser_optimized = self._apply_laser_optimizations(power_optimized, params)

            # Apply dot size compensation if requested
            if params.dot_size_compensation:
                laser_optimized = self._apply_dot_compensation(laser_optimized, params)

            # Apply kerf compensation if requested
            if params.kerf_compensation > 0:
                laser_optimized = self._apply_kerf_compensation(laser_optimized, params)

            # Convert back to 3-channel for consistency
            if len(image.shape) == 3:
                output_image = cv2.cvtColor(laser_optimized, cv2.COLOR_GRAY2BGR)
            else:
                output_image = laser_optimized

            # Apply postprocessing
            output_image = self.postprocess_image(output_image, params)

            # Create preview
            preview_image = self.create_preview(output_image)

            processing_time = time.time() - start_time

            self._set_status("completed")

            # Calculate optimization statistics
            power_distribution = self._calculate_power_distribution(laser_optimized, params)

            return TransformResult(
                success=True,
                transform_type=self.transform_type,
                input_image_path="",
                output_image=output_image,
                processing_time=processing_time,
                preview_image=preview_image,
                metadata={
                    "algorithm": "power_level_optimization",
                    "laser_type": params.laser_type,
                    "material": params.material,
                    "dpi": params.dpi,
                    "power_levels": params.power_levels,
                    "optimization_mode": params.optimization_mode,
                    "kerf_compensation": params.kerf_compensation,
                    "dot_size_compensation": params.dot_size_compensation,
                    "power_distribution": power_distribution,
                    "estimated_engrave_time": self._estimate_engrave_time(laser_optimized, params)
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

    def _apply_material_compensation(self, gray: np.ndarray, params: LaserOptimizationParams) -> np.ndarray:
        """Apply material-specific adjustments."""
        # Material characteristics for different materials
        material_curves = {
            "wood": {"gamma": 0.8, "contrast": 1.2, "brightness": 10},
            "acrylic": {"gamma": 1.0, "contrast": 1.0, "brightness": 0},
            "leather": {"gamma": 0.9, "contrast": 1.1, "brightness": 5},
            "cardboard": {"gamma": 0.7, "contrast": 1.3, "brightness": 15},
            "fabric": {"gamma": 0.85, "contrast": 1.15, "brightness": 8},
            "metal": {"gamma": 1.2, "contrast": 0.9, "brightness": -10},
            "glass": {"gamma": 1.1, "contrast": 0.95, "brightness": -5}
        }

        material_props = material_curves.get(params.material, material_curves["wood"])

        # Apply gamma correction
        gamma = material_props["gamma"]
        inv_gamma = 1.0 / gamma
        table = np.array([((i / 255.0) ** inv_gamma) * 255 for i in np.arange(0, 256)]).astype("uint8")
        adjusted = cv2.LUT(gray, table)

        # Apply contrast and brightness
        adjusted = cv2.convertScaleAbs(
            adjusted,
            alpha=material_props["contrast"],
            beta=material_props["brightness"]
        )

        return adjusted

    def _optimize_power_levels(self, gray: np.ndarray, params: LaserOptimizationParams) -> np.ndarray:
        """Optimize image for specific number of power levels."""
        # Calculate step size for quantization
        step_size = 255.0 / (params.power_levels - 1)

        # Quantize to specific power levels
        quantized = np.round(gray / step_size) * step_size
        quantized = np.clip(quantized, 0, 255).astype(np.uint8)

        # Apply dithering to maintain detail
        if params.optimization_mode == "quality":
            quantized = self._apply_error_diffusion(gray, quantized, params)

        return quantized

    def _apply_error_diffusion(self, original: np.ndarray, quantized: np.ndarray, params: LaserOptimizationParams) -> np.ndarray:
        """Apply error diffusion to maintain detail when quantizing."""
        # Simple Floyd-Steinberg dithering
        img = original.astype(np.float32).copy()
        h, w = img.shape
        step_size = 255.0 / (params.power_levels - 1)

        output = np.zeros_like(img)

        for y in range(h):
            for x in range(w):
                old_pixel = img[y, x]
                new_pixel = np.round(old_pixel / step_size) * step_size
                output[y, x] = new_pixel

                error = old_pixel - new_pixel

                # Distribute error to neighboring pixels
                if x + 1 < w:
                    img[y, x + 1] += error * 7 / 16
                if y + 1 < h:
                    if x > 0:
                        img[y + 1, x - 1] += error * 3 / 16
                    img[y + 1, x] += error * 5 / 16
                    if x + 1 < w:
                        img[y + 1, x + 1] += error * 1 / 16

        return np.clip(output, 0, 255).astype(np.uint8)

    def _apply_laser_optimizations(self, gray: np.ndarray, params: LaserOptimizationParams) -> np.ndarray:
        """Apply laser-type specific optimizations."""
        if params.laser_type == "diode":
            # Diode lasers often benefit from contrast enhancement
            gray = cv2.convertScaleAbs(gray, alpha=1.1, beta=5)

        elif params.laser_type == "co2":
            # CO2 lasers are more linear
            pass  # No special adjustment needed

        elif params.laser_type == "fiber":
            # Fiber lasers work well with high contrast
            gray = cv2.convertScaleAbs(gray, alpha=1.2, beta=-10)

        elif params.laser_type == "uv":
            # UV lasers are very precise
            gray = cv2.convertScaleAbs(gray, alpha=0.95, beta=2)

        return gray

    def _apply_dot_compensation(self, gray: np.ndarray, params: LaserOptimizationParams) -> np.ndarray:
        """Apply compensation for laser dot size effects."""
        # Calculate dot size based on DPI
        dot_size_pixels = max(1, int(25.4 / params.dpi))  # Approximate dot size in pixels

        if dot_size_pixels > 1:
            # Apply slight erosion to compensate for dot spread
            kernel = np.ones((dot_size_pixels, dot_size_pixels), np.uint8)
            # Only erode dark areas (high laser power)
            mask = gray < 128
            eroded = cv2.erode(gray, kernel, iterations=1)
            gray = np.where(mask, eroded, gray)

        return gray

    def _apply_kerf_compensation(self, gray: np.ndarray, params: LaserOptimizationParams) -> np.ndarray:
        """Apply kerf width compensation."""
        if params.kerf_compensation > 0:
            # Apply slight dilation to compensate for kerf
            kernel_size = int(params.kerf_compensation * 2) + 1
            kernel = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (kernel_size, kernel_size))

            # Only apply to edges (areas with gradients)
            edges = cv2.Canny(gray, 50, 150)
            dilated_edges = cv2.dilate(edges, kernel, iterations=1)

            # Blend with original
            gray = cv2.addWeighted(gray, 0.8, dilated_edges, 0.2, 0)

        return gray

    def _calculate_power_distribution(self, gray: np.ndarray, params: LaserOptimizationParams) -> Dict[str, float]:
        """Calculate power level distribution statistics."""
        histogram = cv2.calcHist([gray], [0], None, [params.power_levels], [0, 256])
        total_pixels = gray.shape[0] * gray.shape[1]

        distribution = {}
        for i, count in enumerate(histogram):
            power_level = int((i / (params.power_levels - 1)) * 100)
            distribution[f"power_{power_level}%"] = float(count[0] / total_pixels)

        return distribution

    def _estimate_engrave_time(self, gray: np.ndarray, params: LaserOptimizationParams) -> float:
        """Estimate engraving time based on image characteristics."""
        # This is a simplified estimation
        total_pixels = gray.shape[0] * gray.shape[1]
        active_pixels = np.sum(gray < 255)  # Non-white pixels

        # Base time per pixel (in seconds)
        if params.optimization_mode == "speed":
            base_time = 0.0001
        elif params.optimization_mode == "quality":
            base_time = 0.0003
        else:  # balanced
            base_time = 0.0002

        # Adjust for material
        material_factors = {
            "wood": 1.0,
            "acrylic": 1.2,
            "leather": 0.8,
            "cardboard": 0.6,
            "fabric": 0.7,
            "metal": 2.0,
            "glass": 1.5
        }

        material_factor = material_factors.get(params.material, 1.0)

        estimated_time = active_pixels * base_time * material_factor

        return float(estimated_time)

    def preview(self, image: np.ndarray, params: TransformParams) -> np.ndarray:
        """Generate preview of power level optimization."""
        result = self.apply(image, params)
        return result.preview_image if result.success else image


class RasterPatternOptimization(LaserOptimization):
    """Optimize image for efficient raster engraving patterns."""

    def __init__(self):
        super().__init__()
        self.name = "RasterPatternOptimization"

    def apply(self, image: np.ndarray, params: TransformParams) -> TransformResult:
        """Apply raster pattern optimization."""
        start_time = time.time()

        if not isinstance(params, LaserOptimizationParams):
            params = LaserOptimizationParams(**params.additional_params)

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

            # Apply raster angle rotation if specified
            if params.raster_angle != 0:
                gray = self._rotate_for_raster(gray, params.raster_angle)

            # Optimize for line continuity
            if params.line_optimization:
                gray = self._optimize_line_continuity(gray, params)

            # Minimize travel time
            if params.minimize_travel:
                gray = self._minimize_travel_time(gray, params)

            # Apply speed optimizations
            if params.speed_optimization:
                gray = self._apply_speed_optimizations(gray, params)

            # Convert back to 3-channel for consistency
            if len(image.shape) == 3:
                output_image = cv2.cvtColor(gray, cv2.COLOR_GRAY2BGR)
            else:
                output_image = gray

            # Apply postprocessing
            output_image = self.postprocess_image(output_image, params)

            # Create preview
            preview_image = self.create_preview(output_image)

            processing_time = time.time() - start_time

            self._set_status("completed")

            # Calculate optimization statistics
            travel_distance = self._calculate_travel_distance(gray)
            line_segments = self._count_line_segments(gray)

            return TransformResult(
                success=True,
                transform_type=self.transform_type,
                input_image_path="",
                output_image=output_image,
                processing_time=processing_time,
                preview_image=preview_image,
                metadata={
                    "algorithm": "raster_pattern_optimization",
                    "raster_angle": params.raster_angle,
                    "line_optimization": params.line_optimization,
                    "minimize_travel": params.minimize_travel,
                    "speed_optimization": params.speed_optimization,
                    "estimated_travel_distance": float(travel_distance),
                    "line_segments": int(line_segments),
                    "optimization_mode": params.optimization_mode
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

    def _rotate_for_raster(self, gray: np.ndarray, angle: float) -> np.ndarray:
        """Rotate image for optimal raster angle."""
        h, w = gray.shape
        center = (w // 2, h // 2)

        # Calculate rotation matrix
        rotation_matrix = cv2.getRotationMatrix2D(center, angle, 1.0)

        # Rotate image
        rotated = cv2.warpAffine(gray, rotation_matrix, (w, h), borderMode=cv2.BORDER_CONSTANT, borderValue=255)

        return rotated

    def _optimize_line_continuity(self, gray: np.ndarray, params: LaserOptimizationParams) -> np.ndarray:
        """Optimize for continuous line segments."""
        # Apply morphological operations to connect nearby pixels
        kernel_h = np.ones((1, 3), np.uint8)  # Horizontal connectivity
        kernel_v = np.ones((3, 1), np.uint8)  # Vertical connectivity

        # Create binary mask for active areas
        _, binary = cv2.threshold(gray, 240, 255, cv2.THRESH_BINARY_INV)

        # Connect horizontal lines
        connected_h = cv2.morphologyEx(binary, cv2.MORPH_CLOSE, kernel_h)

        # Connect vertical lines
        connected_v = cv2.morphologyEx(binary, cv2.MORPH_CLOSE, kernel_v)

        # Combine both directions
        connected = cv2.bitwise_or(connected_h, connected_v)

        # Apply back to original image
        optimized = gray.copy()
        optimized[connected > 0] = gray[connected > 0]

        return optimized

    def _minimize_travel_time(self, gray: np.ndarray, params: LaserOptimizationParams) -> np.ndarray:
        """Organize raster pattern to minimize travel time."""
        # This is a simplified approach - in reality, this would involve
        # path planning algorithms

        h, w = gray.shape
        optimized = gray.copy()

        # For speed mode, reduce isolated pixels
        if params.optimization_mode == "speed":
            # Remove isolated pixels that would require long travel
            kernel = np.ones((3, 3), np.uint8)
            _, binary = cv2.threshold(gray, 240, 255, cv2.THRESH_BINARY_INV)

            # Remove small isolated components
            cleaned = cv2.morphologyEx(binary, cv2.MORPH_OPEN, kernel)

            # Apply cleaning back to image
            mask = cleaned == 0
            optimized[mask] = 255

        return optimized

    def _apply_speed_optimizations(self, gray: np.ndarray, params: LaserOptimizationParams) -> np.ndarray:
        """Apply optimizations specifically for speed."""
        if params.optimization_mode != "speed":
            return gray

        # Reduce detail in favor of speed
        # Apply slight Gaussian blur to merge nearby pixels
        blurred = cv2.GaussianBlur(gray, (3, 3), 0.5)

        # Re-quantize to reduce power variations
        step_size = 255.0 / min(params.power_levels, 64)  # Limit power levels for speed
        quantized = np.round(blurred / step_size) * step_size
        quantized = np.clip(quantized, 0, 255).astype(np.uint8)

        return quantized

    def _calculate_travel_distance(self, gray: np.ndarray) -> float:
        """Estimate laser head travel distance."""
        # Simple estimation based on active pixels
        _, binary = cv2.threshold(gray, 240, 255, cv2.THRESH_BINARY_INV)

        # Find contours to estimate path length
        contours, _ = cv2.findContours(binary, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)

        total_distance = 0.0
        for contour in contours:
            # Approximate contour perimeter
            perimeter = cv2.arcLength(contour, closed=True)
            total_distance += perimeter

        return total_distance

    def _count_line_segments(self, gray: np.ndarray) -> int:
        """Count the number of distinct line segments."""
        _, binary = cv2.threshold(gray, 240, 255, cv2.THRESH_BINARY_INV)

        # Find connected components
        num_labels, labels = cv2.connectedComponents(binary)

        # Return number of segments (excluding background)
        return max(0, num_labels - 1)

    def preview(self, image: np.ndarray, params: TransformParams) -> np.ndarray:
        """Generate preview of raster pattern optimization."""
        result = self.apply(image, params)
        return result.preview_image if result.success else image