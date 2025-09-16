"""
Pydantic schemas for image processing operations.
"""
from typing import Optional, List, Dict, Any, Union
from datetime import datetime
from pydantic import BaseModel, Field, validator
import uuid
from enum import Enum

from .base import BaseSchema


class ImageFormat(str, Enum):
    """Supported image formats for conversion."""
    JPEG = "jpeg"
    PNG = "png"
    GIF = "gif"
    BMP = "bmp"
    TIFF = "tiff"
    WEBP = "webp"
    SVG = "svg"


class ProcessingStatus(str, Enum):
    """Image processing job status."""
    QUEUED = "queued"
    PROCESSING = "processing"
    COMPLETED = "completed"
    FAILED = "failed"
    CANCELLED = "cancelled"


class BackgroundRemovalMethod(str, Enum):
    """Background removal algorithms."""
    AUTO = "auto"              # Automatic edge detection
    MANUAL = "manual"          # User-defined areas
    GRABCUT = "grabcut"        # GrabCut algorithm
    MOG2 = "mog2"             # Background subtraction
    WATERSHED = "watershed"    # Watershed algorithm


class ResizeMode(str, Enum):
    """Image resize modes."""
    FIT = "fit"               # Maintain aspect ratio, fit within bounds
    FILL = "fill"             # Maintain aspect ratio, fill bounds (may crop)
    STRETCH = "stretch"       # Ignore aspect ratio, stretch to exact size
    PAD = "pad"              # Maintain aspect ratio, pad with background


class ColorSpace(str, Enum):
    """Color space options."""
    RGB = "rgb"
    RGBA = "rgba"
    GRAYSCALE = "grayscale"
    CMYK = "cmyk"
    HSV = "hsv"
    LAB = "lab"


# Base schemas

class ImageDimensions(BaseModel):
    """Image dimensions representation."""
    width: int = Field(..., gt=0, description="Image width in pixels")
    height: int = Field(..., gt=0, description="Image height in pixels")

    @property
    def aspect_ratio(self) -> float:
        """Calculate aspect ratio."""
        return self.width / self.height

    def __str__(self) -> str:
        return f"{self.width}x{self.height}"


class ImageMetadata(BaseModel):
    """Image metadata information."""
    format: str = Field(..., description="Image format")
    mode: str = Field(..., description="Image mode (RGB, RGBA, etc.)")
    dimensions: ImageDimensions = Field(..., description="Image dimensions")
    dpi: Optional[tuple[int, int]] = Field(None, description="DPI (dots per inch)")
    color_space: Optional[str] = Field(None, description="Color space")
    has_transparency: bool = Field(False, description="Whether image has transparency")
    file_size: int = Field(..., description="File size in bytes")
    exif_data: Optional[Dict[str, Any]] = Field(None, description="EXIF metadata")


# Processing parameter schemas

class FormatConversionParams(BaseModel):
    """Parameters for format conversion."""
    target_format: ImageFormat = Field(..., description="Target image format")
    quality: int = Field(85, ge=1, le=100, description="JPEG quality (1-100)")
    optimize: bool = Field(True, description="Optimize file size")
    progressive: bool = Field(False, description="Use progressive JPEG")


class ResizeParams(BaseModel):
    """Parameters for image resizing."""
    dimensions: ImageDimensions = Field(..., description="Target dimensions")
    mode: ResizeMode = Field(ResizeMode.FIT, description="Resize mode")
    resample: str = Field("LANCZOS", description="Resampling filter")
    background_color: Optional[str] = Field("#FFFFFF", description="Background color for padding")


class BackgroundRemovalParams(BaseModel):
    """Parameters for background removal."""
    method: BackgroundRemovalMethod = Field(BackgroundRemovalMethod.AUTO, description="Removal method")
    tolerance: float = Field(0.1, ge=0.0, le=1.0, description="Color tolerance (0.0-1.0)")
    edge_smoothing: bool = Field(True, description="Apply edge smoothing")
    feather: int = Field(2, ge=0, le=10, description="Edge feathering in pixels")
    manual_points: Optional[List[Dict[str, int]]] = Field(None, description="Manual selection points")


class ColorAdjustmentParams(BaseModel):
    """Parameters for color adjustments."""
    brightness: float = Field(0.0, ge=-1.0, le=1.0, description="Brightness adjustment (-1.0 to 1.0)")
    contrast: float = Field(0.0, ge=-1.0, le=1.0, description="Contrast adjustment (-1.0 to 1.0)")
    saturation: float = Field(0.0, ge=-1.0, le=1.0, description="Saturation adjustment (-1.0 to 1.0)")
    hue: float = Field(0.0, ge=-180.0, le=180.0, description="Hue shift in degrees (-180 to 180)")
    gamma: float = Field(1.0, gt=0.1, le=3.0, description="Gamma correction (0.1-3.0)")


class CropParams(BaseModel):
    """Parameters for image cropping."""
    x: int = Field(..., ge=0, description="X coordinate of crop area")
    y: int = Field(..., ge=0, description="Y coordinate of crop area")
    width: int = Field(..., gt=0, description="Width of crop area")
    height: int = Field(..., gt=0, description="Height of crop area")

    @validator('width', 'height')
    def validate_positive(cls, v):
        if v <= 0:
            raise ValueError('Width and height must be positive')
        return v


class RotationParams(BaseModel):
    """Parameters for image rotation."""
    angle: float = Field(..., description="Rotation angle in degrees")
    expand: bool = Field(True, description="Expand canvas to fit rotated image")
    background_color: str = Field("#FFFFFF", description="Background color for empty areas")


# Main processing request schema

class ImageProcessingParams(BaseModel):
    """Complete image processing parameters."""
    format_conversion: Optional[FormatConversionParams] = Field(None, description="Format conversion settings")
    resize: Optional[ResizeParams] = Field(None, description="Resize settings")
    crop: Optional[CropParams] = Field(None, description="Crop settings")
    rotation: Optional[RotationParams] = Field(None, description="Rotation settings")
    background_removal: Optional[BackgroundRemovalParams] = Field(None, description="Background removal settings")
    color_adjustment: Optional[ColorAdjustmentParams] = Field(None, description="Color adjustment settings")

    # Output settings
    output_name: Optional[str] = Field(None, description="Custom output filename")
    preserve_metadata: bool = Field(False, description="Preserve original metadata")
    generate_thumbnail: bool = Field(True, description="Generate thumbnail")

    class Config:
        """Pydantic config."""
        json_encoders = {
            datetime: lambda v: v.isoformat()
        }


# Response schemas

class FileUploadResponse(BaseSchema):
    """Response for file upload."""
    id: uuid.UUID = Field(..., description="File ID")
    filename: str = Field(..., description="Original filename")
    file_size: int = Field(..., description="File size in bytes")
    mime_type: str = Field(..., description="MIME type")
    status: str = Field(..., description="Upload status")
    uploaded_at: datetime = Field(..., description="Upload timestamp")


class ProcessingJobResponse(BaseSchema):
    """Response for processing job creation."""
    job_id: str = Field(..., description="Processing job ID")
    status: ProcessingStatus = Field(..., description="Job status")
    message: str = Field(..., description="Status message")
    estimated_duration: Optional[int] = Field(None, description="Estimated processing time in seconds")


class ProcessingJobStatus(BaseSchema):
    """Processing job status information."""
    job_id: str = Field(..., description="Processing job ID")
    status: ProcessingStatus = Field(..., description="Current status")
    progress: float = Field(..., ge=0.0, le=100.0, description="Completion percentage")
    message: str = Field(..., description="Current status message")
    error: Optional[str] = Field(None, description="Error message if failed")
    started_at: Optional[datetime] = Field(None, description="Processing start time")
    completed_at: Optional[datetime] = Field(None, description="Processing completion time")
    result_file_id: Optional[uuid.UUID] = Field(None, description="Processed file ID")


class ImageProcessingResult(BaseSchema):
    """Result of image processing operation."""
    original_file_id: uuid.UUID = Field(..., description="Original file ID")
    processed_file_id: uuid.UUID = Field(..., description="Processed file ID")
    processing_params: ImageProcessingParams = Field(..., description="Parameters used")
    original_metadata: ImageMetadata = Field(..., description="Original image metadata")
    processed_metadata: ImageMetadata = Field(..., description="Processed image metadata")
    processing_time: float = Field(..., description="Processing time in seconds")
    file_size_reduction: Optional[float] = Field(None, description="File size reduction percentage")


class BatchProcessingRequest(BaseModel):
    """Request for batch image processing."""
    file_ids: List[uuid.UUID] = Field(..., min_items=1, max_items=10, description="File IDs to process")
    processing_params: ImageProcessingParams = Field(..., description="Processing parameters")
    output_format: Optional[ImageFormat] = Field(None, description="Common output format")


class BatchProcessingResponse(BaseSchema):
    """Response for batch processing request."""
    batch_id: str = Field(..., description="Batch processing ID")
    total_files: int = Field(..., description="Total number of files")
    job_ids: List[str] = Field(..., description="Individual job IDs")
    estimated_duration: Optional[int] = Field(None, description="Estimated total processing time")


# File listing and filtering schemas

class ImageListFilter(BaseModel):
    """Filters for listing images."""
    status: Optional[List[str]] = Field(None, description="Filter by status")
    format: Optional[List[ImageFormat]] = Field(None, description="Filter by format")
    min_size: Optional[int] = Field(None, description="Minimum file size in bytes")
    max_size: Optional[int] = Field(None, description="Maximum file size in bytes")
    uploaded_after: Optional[datetime] = Field(None, description="Uploaded after date")
    uploaded_before: Optional[datetime] = Field(None, description="Uploaded before date")


class ImageListResponse(BaseSchema):
    """Response for image listing."""
    images: List[Dict[str, Any]] = Field(..., description="List of images")
    total: int = Field(..., description="Total number of images")
    page: int = Field(..., description="Current page")
    size: int = Field(..., description="Page size")
    has_next: bool = Field(..., description="Has next page")
    has_previous: bool = Field(..., description="Has previous page")


# Thumbnail and preview schemas

class ThumbnailRequest(BaseModel):
    """Request for thumbnail generation."""
    size: ImageDimensions = Field(default=ImageDimensions(width=150, height=150), description="Thumbnail size")
    quality: int = Field(default=85, ge=1, le=100, description="Thumbnail quality")
    crop_to_fit: bool = Field(default=True, description="Crop to fit dimensions")


class PreviewRequest(BaseModel):
    """Request for processing preview."""
    processing_params: ImageProcessingParams = Field(..., description="Processing parameters")
    preview_size: Optional[ImageDimensions] = Field(None, description="Preview dimensions")
    fast_preview: bool = Field(True, description="Use fast preview mode")