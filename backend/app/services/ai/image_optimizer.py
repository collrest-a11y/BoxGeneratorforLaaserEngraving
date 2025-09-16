"""
AI Image Optimizer for laser engraving applications.
Applies post-processing to AI-generated images to optimize them for laser cutting.
"""

import logging
import numpy as np
from typing import Optional, Dict, Any, Tuple
from pathlib import Path
from PIL import Image, ImageFilter, ImageEnhance, ImageOps
import cv2
from dataclasses import dataclass
from enum import Enum

from ...core.exceptions import AIProcessingError

logger = logging.getLogger(__name__)


class OptimizationType(Enum):
    """Types of laser optimization."""
    LINE_ART = "line_art"
    SILHOUETTE = "silhouette"
    HALFTONE = "halftone"
    ENGRAVING = "engraving"
    CUTTING = "cutting"
    AUTO = "auto"


@dataclass
class OptimizationParams:
    """Parameters for laser optimization."""
    optimization_type: OptimizationType = OptimizationType.AUTO
    contrast_boost: float = 1.2
    brightness_adjustment: float = 0.0
    threshold: int = 127
    line_thickness: int = 2
    edge_enhancement: bool = True
    noise_reduction: bool = True
    size_optimization: bool = True
    target_width: Optional[int] = None
    target_height: Optional[int] = None
    dpi: int = 300
    preserve_aspect_ratio: bool = True


@dataclass
class OptimizationResult:
    """Result of optimization process."""
    input_path: str
    output_path: str
    optimization_type: OptimizationType
    metadata: Dict[str, Any]
    processing_time: float
    quality_score: float


class ImageOptimizer:
    """
    Optimizes AI-generated images for laser engraving and cutting applications.
    """

    def __init__(self):
        self.supported_formats = ['.png', '.jpg', '.jpeg', '.bmp', '.tiff']
        logger.info("ImageOptimizer initialized")

    def optimize_for_laser(
        self,
        input_path: str,
        output_path: str,
        params: OptimizationParams
    ) -> OptimizationResult:
        """
        Optimize image for laser processing.

        Args:
            input_path: Path to input image
            output_path: Path for output image
            params: Optimization parameters

        Returns:
            OptimizationResult with processing details
        """
        import time
        start_time = time.time()

        try:
            # Validate input
            if not Path(input_path).exists():
                raise AIProcessingError(f"Input image not found: {input_path}")

            # Load image
            with Image.open(input_path) as img:
                # Convert to RGB if necessary
                if img.mode != 'RGB':
                    img = img.convert('RGB')

                # Auto-detect optimization type if needed
                if params.optimization_type == OptimizationType.AUTO:
                    params.optimization_type = self._detect_optimization_type(img)

                # Apply optimization based on type
                optimized_img = self._apply_optimization(img, params)

                # Apply size optimization if requested
                if params.size_optimization:
                    optimized_img = self._optimize_size(optimized_img, params)

                # Final quality adjustments
                optimized_img = self._apply_final_adjustments(optimized_img, params)

                # Save optimized image
                self._save_optimized_image(optimized_img, output_path, params)

            # Calculate quality score
            quality_score = self._calculate_quality_score(output_path, params.optimization_type)

            processing_time = time.time() - start_time

            # Generate metadata
            metadata = self._generate_metadata(input_path, output_path, params)

            result = OptimizationResult(
                input_path=input_path,
                output_path=output_path,
                optimization_type=params.optimization_type,
                metadata=metadata,
                processing_time=processing_time,
                quality_score=quality_score
            )

            logger.info(f"Image optimization completed in {processing_time:.2f}s with quality score {quality_score:.2f}")
            return result

        except Exception as e:
            logger.error(f"Image optimization failed: {e}")
            raise AIProcessingError(f"Optimization failed: {str(e)}")

    def _detect_optimization_type(self, img: Image.Image) -> OptimizationType:
        """Auto-detect the best optimization type for the image."""
        # Convert to numpy array for analysis
        img_array = np.array(img.convert('L'))

        # Calculate image statistics
        mean_brightness = np.mean(img_array)
        std_brightness = np.std(img_array)
        edge_density = self._calculate_edge_density(img_array)

        # Decision logic based on image characteristics
        if mean_brightness < 50 and std_brightness < 30:
            # Very dark with low variation - likely silhouette
            return OptimizationType.SILHOUETTE
        elif edge_density > 0.3 and std_brightness > 60:
            # High edge density and variation - line art
            return OptimizationType.LINE_ART
        elif std_brightness > 80:
            # High variation - detailed engraving
            return OptimizationType.ENGRAVING
        else:
            # Default to line art for general optimization
            return OptimizationType.LINE_ART

    def _calculate_edge_density(self, img_array: np.ndarray) -> float:
        """Calculate edge density using Canny edge detection."""
        edges = cv2.Canny(img_array, 50, 150)
        return np.sum(edges > 0) / edges.size

    def _apply_optimization(self, img: Image.Image, params: OptimizationParams) -> Image.Image:
        """Apply optimization based on type."""
        if params.optimization_type == OptimizationType.LINE_ART:
            return self._optimize_line_art(img, params)
        elif params.optimization_type == OptimizationType.SILHOUETTE:
            return self._optimize_silhouette(img, params)
        elif params.optimization_type == OptimizationType.HALFTONE:
            return self._optimize_halftone(img, params)
        elif params.optimization_type == OptimizationType.ENGRAVING:
            return self._optimize_engraving(img, params)
        elif params.optimization_type == OptimizationType.CUTTING:
            return self._optimize_cutting(img, params)
        else:
            return self._optimize_line_art(img, params)

    def _optimize_line_art(self, img: Image.Image, params: OptimizationParams) -> Image.Image:
        """Optimize for line art laser engraving."""
        # Convert to grayscale
        gray = img.convert('L')

        # Enhance contrast
        enhancer = ImageEnhance.Contrast(gray)
        gray = enhancer.enhance(params.contrast_boost)

        # Apply edge enhancement
        if params.edge_enhancement:
            gray = gray.filter(ImageFilter.EDGE_ENHANCE_MORE)

        # Reduce noise
        if params.noise_reduction:
            gray = gray.filter(ImageFilter.SMOOTH)

        # Apply threshold to create clean lines
        threshold_img = gray.point(lambda x: 255 if x > params.threshold else 0, mode='1')

        # Convert back to RGB for consistency
        return threshold_img.convert('RGB')

    def _optimize_silhouette(self, img: Image.Image, params: OptimizationParams) -> Image.Image:
        """Optimize for silhouette cutting."""
        # Convert to grayscale
        gray = img.convert('L')

        # Apply strong threshold to create solid shapes
        threshold = params.threshold
        silhouette = gray.point(lambda x: 0 if x < threshold else 255, mode='L')

        # Fill holes and smooth edges
        img_array = np.array(silhouette)

        # Morphological operations to clean up silhouette
        kernel = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (5, 5))
        img_array = cv2.morphologyEx(img_array, cv2.MORPH_CLOSE, kernel)
        img_array = cv2.morphologyEx(img_array, cv2.MORPH_OPEN, kernel)

        cleaned = Image.fromarray(img_array)
        return cleaned.convert('RGB')

    def _optimize_halftone(self, img: Image.Image, params: OptimizationParams) -> Image.Image:
        """Optimize for halftone pattern engraving."""
        # Convert to grayscale
        gray = img.convert('L')

        # Enhance contrast for better halftone
        enhancer = ImageEnhance.Contrast(gray)
        gray = enhancer.enhance(params.contrast_boost * 1.5)

        # Apply halftone effect (simplified version)
        img_array = np.array(gray)
        rows, cols = img_array.shape

        # Create dot pattern based on brightness
        dot_size = 8
        halftone = np.ones_like(img_array) * 255

        for i in range(0, rows, dot_size):
            for j in range(0, cols, dot_size):
                region = img_array[i:i+dot_size, j:j+dot_size]
                avg_brightness = np.mean(region)

                # Create dot size based on brightness
                dot_radius = int((255 - avg_brightness) / 255 * dot_size // 2)

                if dot_radius > 0:
                    center_i = i + dot_size // 2
                    center_j = j + dot_size // 2

                    y, x = np.ogrid[:rows, :cols]
                    mask = (x - center_j)**2 + (y - center_i)**2 <= dot_radius**2
                    halftone[mask] = 0

        halftone_img = Image.fromarray(halftone.astype(np.uint8))
        return halftone_img.convert('RGB')

    def _optimize_engraving(self, img: Image.Image, params: OptimizationParams) -> Image.Image:
        """Optimize for detailed laser engraving."""
        # Convert to grayscale
        gray = img.convert('L')

        # Enhance details
        enhancer = ImageEnhance.Sharpness(gray)
        gray = enhancer.enhance(1.5)

        # Adjust contrast for engraving
        enhancer = ImageEnhance.Contrast(gray)
        gray = enhancer.enhance(params.contrast_boost)

        # Apply brightness adjustment
        if params.brightness_adjustment != 0:
            enhancer = ImageEnhance.Brightness(gray)
            gray = enhancer.enhance(1.0 + params.brightness_adjustment)

        # Reduce noise while preserving detail
        if params.noise_reduction:
            img_array = np.array(gray)
            denoised = cv2.bilateralFilter(img_array, 9, 75, 75)
            gray = Image.fromarray(denoised)

        return gray.convert('RGB')

    def _optimize_cutting(self, img: Image.Image, params: OptimizationParams) -> Image.Image:
        """Optimize for laser cutting (outline detection)."""
        # Convert to grayscale
        gray = img.convert('L')

        # Apply edge detection to find cutting lines
        img_array = np.array(gray)
        edges = cv2.Canny(img_array, 50, 150)

        # Dilate edges to make them thicker for cutting
        if params.line_thickness > 1:
            kernel = np.ones((params.line_thickness, params.line_thickness), np.uint8)
            edges = cv2.dilate(edges, kernel, iterations=1)

        # Invert so cutting lines are black
        edges = 255 - edges

        cutting_img = Image.fromarray(edges)
        return cutting_img.convert('RGB')

    def _optimize_size(self, img: Image.Image, params: OptimizationParams) -> Image.Image:
        """Optimize image size for laser processing."""
        current_width, current_height = img.size

        # Determine target dimensions
        if params.target_width and params.target_height:
            if params.preserve_aspect_ratio:
                # Calculate aspect ratio
                aspect_ratio = current_width / current_height
                target_aspect = params.target_width / params.target_height

                if aspect_ratio > target_aspect:
                    # Image is wider, fit to width
                    new_width = params.target_width
                    new_height = int(params.target_width / aspect_ratio)
                else:
                    # Image is taller, fit to height
                    new_height = params.target_height
                    new_width = int(params.target_height * aspect_ratio)
            else:
                new_width = params.target_width
                new_height = params.target_height
        else:
            # No specific target, just return original
            return img

        # Resize with high-quality resampling
        resized = img.resize((new_width, new_height), Image.Resampling.LANCZOS)
        return resized

    def _apply_final_adjustments(self, img: Image.Image, params: OptimizationParams) -> Image.Image:
        """Apply final quality adjustments."""
        # Apply any final brightness adjustment
        if params.brightness_adjustment != 0:
            enhancer = ImageEnhance.Brightness(img)
            img = enhancer.enhance(1.0 + params.brightness_adjustment)

        # Ensure image has proper contrast for laser processing
        enhancer = ImageEnhance.Contrast(img)
        img = enhancer.enhance(1.1)

        return img

    def _save_optimized_image(self, img: Image.Image, output_path: str, params: OptimizationParams) -> None:
        """Save optimized image with proper settings."""
        output_path = Path(output_path)
        output_path.parent.mkdir(parents=True, exist_ok=True)

        # Save with high quality settings
        if output_path.suffix.lower() in ['.jpg', '.jpeg']:
            img.save(output_path, 'JPEG', quality=95, optimize=True, dpi=(params.dpi, params.dpi))
        else:
            img.save(output_path, 'PNG', optimize=True, dpi=(params.dpi, params.dpi))

    def _calculate_quality_score(self, image_path: str, optimization_type: OptimizationType) -> float:
        """Calculate a quality score for the optimized image."""
        try:
            with Image.open(image_path) as img:
                img_array = np.array(img.convert('L'))

                # Calculate various quality metrics
                contrast = np.std(img_array) / 255.0
                edge_density = self._calculate_edge_density(img_array)

                # Adjust score based on optimization type
                if optimization_type == OptimizationType.LINE_ART:
                    score = (contrast * 0.4) + (edge_density * 0.6)
                elif optimization_type == OptimizationType.SILHOUETTE:
                    # For silhouettes, we want high contrast, low noise
                    binary_ratio = np.sum((img_array == 0) | (img_array == 255)) / img_array.size
                    score = binary_ratio * contrast
                elif optimization_type == OptimizationType.ENGRAVING:
                    # For engraving, detail preservation is key
                    detail_score = np.mean(np.abs(np.gradient(img_array.astype(float))))
                    score = (contrast * 0.3) + (detail_score / 255.0 * 0.7)
                else:
                    score = (contrast * 0.5) + (edge_density * 0.5)

                return min(1.0, max(0.0, score))  # Clamp to [0, 1]

        except Exception as e:
            logger.warning(f"Could not calculate quality score: {e}")
            return 0.5  # Default score

    def _generate_metadata(
        self,
        input_path: str,
        output_path: str,
        params: OptimizationParams
    ) -> Dict[str, Any]:
        """Generate metadata about the optimization process."""
        input_path = Path(input_path)
        output_path = Path(output_path)

        metadata = {
            'optimization_type': params.optimization_type.value,
            'input_file': {
                'name': input_path.name,
                'size': input_path.stat().st_size if input_path.exists() else 0
            },
            'output_file': {
                'name': output_path.name,
                'size': output_path.stat().st_size if output_path.exists() else 0
            },
            'parameters': {
                'contrast_boost': params.contrast_boost,
                'brightness_adjustment': params.brightness_adjustment,
                'threshold': params.threshold,
                'line_thickness': params.line_thickness,
                'edge_enhancement': params.edge_enhancement,
                'noise_reduction': params.noise_reduction,
                'dpi': params.dpi
            }
        }

        # Add image dimensions if available
        try:
            with Image.open(output_path) as img:
                metadata['dimensions'] = {
                    'width': img.width,
                    'height': img.height,
                    'mode': img.mode
                }
        except Exception:
            pass

        return metadata

    def get_supported_formats(self) -> list:
        """Get list of supported image formats."""
        return self.supported_formats.copy()

    def validate_image(self, image_path: str) -> bool:
        """Validate that image can be processed."""
        try:
            path = Path(image_path)
            if not path.exists():
                return False

            if path.suffix.lower() not in self.supported_formats:
                return False

            # Try to open image
            with Image.open(path) as img:
                img.verify()

            return True

        except Exception as e:
            logger.warning(f"Image validation failed for {image_path}: {e}")
            return False
    # Advanced laser-specific image processing algorithms

    def _apply_circular_halftone(self, img_array: np.ndarray, dot_size: int = 8) -> np.ndarray:
        """Apply circular halftone pattern optimized for laser engraving."""
        rows, cols = img_array.shape
        halftone = np.ones_like(img_array) * 255

        for i in range(0, rows, dot_size):
            for j in range(0, cols, dot_size):
                region = img_array[i:i+dot_size, j:j+dot_size]
                avg_brightness = np.mean(region)

                # Create dot size based on brightness
                dot_radius = int((255 - avg_brightness) / 255 * dot_size // 2)

                if dot_radius > 0:
                    center_i = i + dot_size // 2
                    center_j = j + dot_size // 2

                    y, x = np.ogrid[:rows, :cols]
                    mask = (x - center_j)**2 + (y - center_i)**2 <= dot_radius**2
                    halftone[mask] = 0

        return halftone

    def apply_artistic_style_transfer(self, img: Image.Image, style: str) -> Image.Image:
        """Apply artistic style transfer for creative laser designs."""
        img_array = np.array(img.convert('L'))

        if style == 'sketch':
            # Pencil sketch effect
            edges = cv2.Canny(img_array, 50, 150)
            sketch = 255 - edges

        elif style == 'woodcut':
            # Woodcut print effect
            thresh = cv2.adaptiveThreshold(img_array, 255, cv2.ADAPTIVE_THRESH_MEAN_C, cv2.THRESH_BINARY, 9, 10)
            sketch = cv2.bitwise_not(thresh)

        elif style == 'crosshatch':
            # Cross-hatching effect for engraving
            sketch = self._apply_crosshatch_pattern(img_array)

        else:
            # Default to line art
            edges = cv2.Canny(img_array, 100, 200)
            sketch = 255 - edges

        result_img = Image.fromarray(sketch)
        return result_img.convert('RGB')

    def _apply_crosshatch_pattern(self, img_array: np.ndarray) -> np.ndarray:
        """Create crosshatch pattern for artistic engraving."""
        rows, cols = img_array.shape
        crosshatch = np.ones_like(img_array) * 255

        line_spacing = 8
        for i in range(0, rows, line_spacing):
            for j in range(cols):
                if img_array[i, j] < 128:  # Dark areas get crosshatch
                    if i < rows:
                        crosshatch[i, j] = 0
                    # Add perpendicular lines
                    if j % line_spacing == 0 and img_array[i, j] < 64:  # Very dark areas
                        for k in range(max(0, i-2), min(rows, i+3)):
                            if k < rows:
                                crosshatch[k, j] = 0

        return crosshatch
