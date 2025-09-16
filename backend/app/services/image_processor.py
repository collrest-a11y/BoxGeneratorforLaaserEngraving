"""
Core image processing service with format conversion and transformations.
"""
import asyncio
import logging
import hashlib
import tempfile
import os
from typing import Optional, Dict, Any, Tuple, List
from pathlib import Path
import uuid

import cv2
import numpy as np
from PIL import Image, ImageEnhance, ImageFilter, ImageOps, ExifTags
from PIL.PngImagePlugin import PngInfo
import filetype

from ..core.config import get_settings
from ..core.exceptions import ProcessingError, ValidationError
from ..models.file import ProjectFile
from ..schemas.image import (
    ImageMetadata,
    ImageDimensions,
    ImageProcessingParams,
    FormatConversionParams,
    ResizeParams,
    BackgroundRemovalParams,
    ColorAdjustmentParams,
    CropParams,
    RotationParams,
    ImageFormat,
    ResizeMode,
    BackgroundRemovalMethod
)

logger = logging.getLogger(__name__)
settings = get_settings()


class ImageProcessorService:
    """Service for processing images with various transformations."""

    def __init__(self):
        """Initialize the image processor service."""
        self.supported_formats = {
            'JPEG': ['.jpg', '.jpeg'],
            'PNG': ['.png'],
            'GIF': ['.gif'],
            'BMP': ['.bmp'],
            'TIFF': ['.tiff', '.tif'],
            'WEBP': ['.webp']
        }

        # Optimize Pillow for large images
        Image.MAX_IMAGE_PIXELS = 178956970  # Slightly larger than default

    async def validate_image_file(self, file_path: str) -> bool:
        """
        Validate that the file is a supported image format.

        Args:
            file_path: Path to the image file

        Returns:
            True if valid image, False otherwise

        Raises:
            ValidationError: If file is invalid or corrupted
        """
        try:
            # Check file type using python-magic
            detected_type = filetype.guess(file_path)
            if not detected_type or not detected_type.mime.startswith('image/'):
                raise ValidationError(f"File is not a valid image: {detected_type.mime if detected_type else 'unknown'}")

            # Try to open with Pillow to verify it's not corrupted
            with Image.open(file_path) as img:
                img.verify()

            return True

        except Exception as e:
            logger.error(f"Image validation failed for {file_path}: {str(e)}")
            raise ValidationError(f"Invalid or corrupted image file: {str(e)}")

    async def get_image_metadata(self, file_path: str) -> ImageMetadata:
        """
        Extract comprehensive metadata from an image file.

        Args:
            file_path: Path to the image file

        Returns:
            ImageMetadata object with detailed information
        """
        try:
            with Image.open(file_path) as img:
                # Basic image information
                width, height = img.size
                dimensions = ImageDimensions(width=width, height=height)

                # Get DPI information
                dpi = img.info.get('dpi', (72, 72))

                # Check for transparency
                has_transparency = (
                    img.mode in ('RGBA', 'LA') or
                    (img.mode == 'P' and 'transparency' in img.info)
                )

                # Extract EXIF data
                exif_data = {}
                if hasattr(img, '_getexif') and img._getexif() is not None:
                    exif = img._getexif()
                    for tag, value in exif.items():
                        decoded = ExifTags.TAGS.get(tag, tag)
                        exif_data[decoded] = value

                # Get file size
                file_size = os.path.getsize(file_path)

                return ImageMetadata(
                    format=img.format,
                    mode=img.mode,
                    dimensions=dimensions,
                    dpi=dpi,
                    color_space=img.mode,
                    has_transparency=has_transparency,
                    file_size=file_size,
                    exif_data=exif_data if exif_data else None
                )

        except Exception as e:
            logger.error(f"Failed to extract metadata from {file_path}: {str(e)}")
            raise ProcessingError(f"Could not read image metadata: {str(e)}")

    async def process_image(
        self,
        input_path: str,
        output_path: str,
        params: ImageProcessingParams
    ) -> ImageMetadata:
        """
        Process an image with the specified parameters.

        Args:
            input_path: Path to input image
            output_path: Path for output image
            params: Processing parameters

        Returns:
            Metadata of the processed image
        """
        try:
            logger.info(f"Processing image: {input_path} -> {output_path}")

            # Load the image
            with Image.open(input_path) as img:
                # Convert to RGB if necessary for processing
                if img.mode not in ('RGB', 'RGBA'):
                    if params.format_conversion and params.format_conversion.target_format in [ImageFormat.JPEG]:
                        img = img.convert('RGB')
                    else:
                        img = img.convert('RGBA')

                # Apply transformations in order
                processed_img = img.copy()

                # 1. Crop (if specified)
                if params.crop:
                    processed_img = await self._apply_crop(processed_img, params.crop)

                # 2. Resize (if specified)
                if params.resize:
                    processed_img = await self._apply_resize(processed_img, params.resize)

                # 3. Rotation (if specified)
                if params.rotation:
                    processed_img = await self._apply_rotation(processed_img, params.rotation)

                # 4. Color adjustments (if specified)
                if params.color_adjustment:
                    processed_img = await self._apply_color_adjustments(processed_img, params.color_adjustment)

                # 5. Background removal (if specified)
                if params.background_removal:
                    processed_img = await self._apply_background_removal(processed_img, params.background_removal)

                # 6. Format conversion and save
                await self._save_processed_image(
                    processed_img,
                    output_path,
                    params.format_conversion,
                    params.preserve_metadata,
                    img.info if params.preserve_metadata else None
                )

                # Generate thumbnail if requested
                if params.generate_thumbnail:
                    await self._generate_thumbnail(processed_img, output_path)

                # Return metadata of processed image
                return await self.get_image_metadata(output_path)

        except Exception as e:
            logger.error(f"Image processing failed: {str(e)}")
            raise ProcessingError(f"Image processing failed: {str(e)}")

    async def convert_format(
        self,
        input_path: str,
        output_path: str,
        target_format: ImageFormat,
        quality: int = 85,
        optimize: bool = True
    ) -> None:
        """
        Convert image format.

        Args:
            input_path: Path to input image
            output_path: Path for output image
            target_format: Target format
            quality: JPEG quality (1-100)
            optimize: Whether to optimize the output
        """
        try:
            with Image.open(input_path) as img:
                # Handle format-specific conversions
                if target_format == ImageFormat.JPEG and img.mode in ('RGBA', 'LA'):
                    # Convert transparency to white background for JPEG
                    background = Image.new('RGB', img.size, (255, 255, 255))
                    if img.mode == 'RGBA':
                        background.paste(img, mask=img.split()[-1])  # Alpha channel as mask
                    else:
                        background.paste(img)
                    img = background
                elif target_format == ImageFormat.PNG and img.mode == 'RGB':
                    img = img.convert('RGBA')

                # Save with appropriate parameters
                save_kwargs = {'optimize': optimize}
                if target_format == ImageFormat.JPEG:
                    save_kwargs['quality'] = quality
                    save_kwargs['progressive'] = True
                elif target_format == ImageFormat.PNG:
                    save_kwargs['compress_level'] = 6

                img.save(output_path, format=target_format.value.upper(), **save_kwargs)

        except Exception as e:
            logger.error(f"Format conversion failed: {str(e)}")
            raise ProcessingError(f"Format conversion failed: {str(e)}")

    async def remove_background(
        self,
        input_path: str,
        output_path: str,
        method: BackgroundRemovalMethod = BackgroundRemovalMethod.AUTO,
        **kwargs
    ) -> None:
        """
        Remove background from an image.

        Args:
            input_path: Path to input image
            output_path: Path for output image
            method: Background removal method
            **kwargs: Additional method-specific parameters
        """
        try:
            if method == BackgroundRemovalMethod.AUTO:
                await self._remove_background_auto(input_path, output_path, **kwargs)
            elif method == BackgroundRemovalMethod.GRABCUT:
                await self._remove_background_grabcut(input_path, output_path, **kwargs)
            elif method == BackgroundRemovalMethod.WATERSHED:
                await self._remove_background_watershed(input_path, output_path, **kwargs)
            else:
                raise ValueError(f"Unsupported background removal method: {method}")

        except Exception as e:
            logger.error(f"Background removal failed: {str(e)}")
            raise ProcessingError(f"Background removal failed: {str(e)}")

    async def create_thumbnail(self, input_path: str, output_path: str, size: Tuple[int, int] = (150, 150)) -> None:
        """
        Create a thumbnail of an image.

        Args:
            input_path: Path to input image
            output_path: Path for thumbnail
            size: Thumbnail size (width, height)
        """
        try:
            with Image.open(input_path) as img:
                # Create thumbnail maintaining aspect ratio
                img.thumbnail(size, Image.Resampling.LANCZOS)

                # Save as PNG for better quality
                img.save(output_path, 'PNG', optimize=True)

        except Exception as e:
            logger.error(f"Thumbnail creation failed: {str(e)}")
            raise ProcessingError(f"Thumbnail creation failed: {str(e)}")

    # Private helper methods

    async def _apply_crop(self, img: Image.Image, crop_params: CropParams) -> Image.Image:
        """Apply cropping to an image."""
        try:
            box = (
                crop_params.x,
                crop_params.y,
                crop_params.x + crop_params.width,
                crop_params.y + crop_params.height
            )
            return img.crop(box)
        except Exception as e:
            raise ProcessingError(f"Crop operation failed: {str(e)}")

    async def _apply_resize(self, img: Image.Image, resize_params: ResizeParams) -> Image.Image:
        """Apply resizing to an image."""
        try:
            target_size = (resize_params.dimensions.width, resize_params.dimensions.height)

            if resize_params.mode == ResizeMode.STRETCH:
                return img.resize(target_size, Image.Resampling.LANCZOS)

            elif resize_params.mode == ResizeMode.FIT:
                img.thumbnail(target_size, Image.Resampling.LANCZOS)
                return img

            elif resize_params.mode == ResizeMode.FILL:
                img_ratio = img.width / img.height
                target_ratio = target_size[0] / target_size[1]

                if img_ratio > target_ratio:
                    # Image is wider, scale by height
                    new_height = target_size[1]
                    new_width = int(new_height * img_ratio)
                else:
                    # Image is taller, scale by width
                    new_width = target_size[0]
                    new_height = int(new_width / img_ratio)

                img = img.resize((new_width, new_height), Image.Resampling.LANCZOS)

                # Center crop to exact size
                left = (new_width - target_size[0]) // 2
                top = (new_height - target_size[1]) // 2
                right = left + target_size[0]
                bottom = top + target_size[1]

                return img.crop((left, top, right, bottom))

            elif resize_params.mode == ResizeMode.PAD:
                img.thumbnail(target_size, Image.Resampling.LANCZOS)

                # Create new image with padding
                new_img = Image.new(
                    img.mode,
                    target_size,
                    color=resize_params.background_color or '#FFFFFF'
                )

                # Paste the resized image in the center
                paste_x = (target_size[0] - img.width) // 2
                paste_y = (target_size[1] - img.height) // 2
                new_img.paste(img, (paste_x, paste_y))

                return new_img

            else:
                raise ValueError(f"Unsupported resize mode: {resize_params.mode}")

        except Exception as e:
            raise ProcessingError(f"Resize operation failed: {str(e)}")

    async def _apply_rotation(self, img: Image.Image, rotation_params: RotationParams) -> Image.Image:
        """Apply rotation to an image."""
        try:
            return img.rotate(
                rotation_params.angle,
                expand=rotation_params.expand,
                fillcolor=rotation_params.background_color
            )
        except Exception as e:
            raise ProcessingError(f"Rotation operation failed: {str(e)}")

    async def _apply_color_adjustments(self, img: Image.Image, color_params: ColorAdjustmentParams) -> Image.Image:
        """Apply color adjustments to an image."""
        try:
            # Brightness
            if color_params.brightness != 0:
                enhancer = ImageEnhance.Brightness(img)
                img = enhancer.enhance(1.0 + color_params.brightness)

            # Contrast
            if color_params.contrast != 0:
                enhancer = ImageEnhance.Contrast(img)
                img = enhancer.enhance(1.0 + color_params.contrast)

            # Saturation
            if color_params.saturation != 0:
                enhancer = ImageEnhance.Color(img)
                img = enhancer.enhance(1.0 + color_params.saturation)

            # Gamma correction (simplified implementation)
            if color_params.gamma != 1.0:
                gamma_table = [pow(i / 255.0, 1.0 / color_params.gamma) * 255 for i in range(256)]
                gamma_table = [int(round(x)) for x in gamma_table]
                img = img.point(gamma_table * len(img.getbands()))

            return img

        except Exception as e:
            raise ProcessingError(f"Color adjustment failed: {str(e)}")

    async def _apply_background_removal(self, img: Image.Image, bg_params: BackgroundRemovalParams) -> Image.Image:
        """Apply background removal to an image."""
        # Convert PIL Image to OpenCV format for processing
        cv_img = cv2.cvtColor(np.array(img), cv2.COLOR_RGB2BGR)

        if bg_params.method == BackgroundRemovalMethod.AUTO:
            result = await self._remove_background_auto_cv(cv_img, bg_params)
        elif bg_params.method == BackgroundRemovalMethod.GRABCUT:
            result = await self._remove_background_grabcut_cv(cv_img, bg_params)
        else:
            raise ValueError(f"Unsupported background removal method: {bg_params.method}")

        # Convert back to PIL Image
        result_rgb = cv2.cvtColor(result, cv2.COLOR_BGR2RGB)
        return Image.fromarray(result_rgb)

    async def _remove_background_auto_cv(self, img: np.ndarray, params: BackgroundRemovalParams) -> np.ndarray:
        """Remove background using automatic edge detection."""
        try:
            # Convert to grayscale
            gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)

            # Apply GaussianBlur to reduce noise
            blurred = cv2.GaussianBlur(gray, (5, 5), 0)

            # Edge detection
            edges = cv2.Canny(blurred, 50, 150)

            # Find contours
            contours, _ = cv2.findContours(edges, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)

            # Create mask from largest contour (assuming it's the main object)
            if contours:
                largest_contour = max(contours, key=cv2.contourArea)
                mask = np.zeros(gray.shape, np.uint8)
                cv2.fillPoly(mask, [largest_contour], 255)

                # Apply morphological operations to smooth the mask
                kernel = np.ones((3, 3), np.uint8)
                mask = cv2.morphologyEx(mask, cv2.MORPH_CLOSE, kernel)
                mask = cv2.morphologyEx(mask, cv2.MORPH_OPEN, kernel)

                # Apply mask to original image
                result = cv2.bitwise_and(img, img, mask=mask)

                # Convert to RGBA to add transparency
                result_rgba = cv2.cvtColor(result, cv2.COLOR_BGR2BGRA)
                result_rgba[:, :, 3] = mask  # Set alpha channel

                return cv2.cvtColor(result_rgba, cv2.COLOR_BGRA2BGR)

            return img

        except Exception as e:
            logger.error(f"Auto background removal failed: {str(e)}")
            return img

    async def _remove_background_grabcut_cv(self, img: np.ndarray, params: BackgroundRemovalParams) -> np.ndarray:
        """Remove background using GrabCut algorithm."""
        try:
            height, width = img.shape[:2]

            # Create initial mask (assume center region is foreground)
            mask = np.zeros((height, width), np.uint8)

            # Define rectangle around the image center (80% of image)
            margin = 0.1
            rect = (
                int(width * margin),
                int(height * margin),
                int(width * (1 - 2 * margin)),
                int(height * (1 - 2 * margin))
            )

            # Initialize background and foreground models
            bgd_model = np.zeros((1, 65), np.float64)
            fgd_model = np.zeros((1, 65), np.float64)

            # Apply GrabCut
            cv2.grabCut(img, mask, rect, bgd_model, fgd_model, 5, cv2.GC_INIT_WITH_RECT)

            # Create binary mask
            mask2 = np.where((mask == 2) | (mask == 0), 0, 1).astype('uint8')

            # Apply mask to image
            result = img * mask2[:, :, np.newaxis]

            return result

        except Exception as e:
            logger.error(f"GrabCut background removal failed: {str(e)}")
            return img

    async def _save_processed_image(
        self,
        img: Image.Image,
        output_path: str,
        format_params: Optional[FormatConversionParams],
        preserve_metadata: bool,
        original_info: Optional[Dict[str, Any]]
    ) -> None:
        """Save the processed image with appropriate format and metadata."""
        try:
            save_kwargs = {}

            if format_params:
                # Format-specific settings
                if format_params.target_format == ImageFormat.JPEG:
                    save_kwargs.update({
                        'quality': format_params.quality,
                        'optimize': format_params.optimize,
                        'progressive': format_params.progressive
                    })
                elif format_params.target_format == ImageFormat.PNG:
                    save_kwargs.update({
                        'optimize': format_params.optimize,
                        'compress_level': 6
                    })

                # Save with specified format
                img.save(output_path, format=format_params.target_format.value.upper(), **save_kwargs)
            else:
                # Determine format from file extension
                ext = Path(output_path).suffix.lower()
                if ext in ['.jpg', '.jpeg']:
                    img.save(output_path, 'JPEG', quality=85, optimize=True)
                elif ext == '.png':
                    img.save(output_path, 'PNG', optimize=True)
                else:
                    img.save(output_path)

        except Exception as e:
            raise ProcessingError(f"Failed to save processed image: {str(e)}")

    async def _generate_thumbnail(self, img: Image.Image, original_path: str) -> None:
        """Generate thumbnail for the processed image."""
        try:
            thumbnail_path = original_path.rsplit('.', 1)[0] + '_thumb.png'
            thumb = img.copy()
            thumb.thumbnail((150, 150), Image.Resampling.LANCZOS)
            thumb.save(thumbnail_path, 'PNG', optimize=True)

        except Exception as e:
            logger.warning(f"Thumbnail generation failed: {str(e)}")
            # Don't raise error for thumbnail failures