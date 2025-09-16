"""
Pydantic schemas for box generation and templates.
"""
from typing import Optional, Dict, Any, List, Union
from pydantic import BaseModel, Field, ConfigDict, validator
from enum import Enum
from .base import BaseSchema, TimestampSchema


class JointType(str, Enum):
    """Available joint types for box construction."""
    FINGER = "finger"
    DADO = "dado"
    RABBET = "rabbet"
    BUTT = "butt"
    BOX_JOINT = "box_joint"


class BoxUnit(str, Enum):
    """Measurement units for box dimensions."""
    MM = "mm"
    CM = "cm"
    INCH = "inch"


class FileType(str, Enum):
    """Export file types."""
    SVG = "svg"
    DXF = "dxf"
    PDF = "pdf"


class HingeType(str, Enum):
    """Types of hinges for advanced box features."""
    PIANO = "piano"
    BUTT = "butt"
    LIVING = "living"
    INVISIBLE = "invisible"


class DividerPattern(str, Enum):
    """Patterns for divider systems."""
    RECTANGULAR_GRID = "rectangular_grid"
    HEXAGONAL_GRID = "hexagonal_grid"
    CUSTOM_LAYOUT = "custom_layout"
    REMOVABLE_INSERTS = "removable_inserts"


class LivingHingePattern(str, Enum):
    """Living hinge cutting patterns."""
    STRAIGHT_CUTS = "straight_cuts"
    CURVED_PATTERN = "curved_pattern"
    HONEYCOMB = "honeycomb"
    PARAMETRIC_WAVES = "parametric_waves"


class ManufacturingStage(str, Enum):
    """Manufacturing stages for production planning."""
    MATERIAL_PREP = "material_prep"
    ROUGH_CUTTING = "rough_cutting"
    PRECISION_CUTTING = "precision_cutting"
    SCORING = "scoring"
    ENGRAVING = "engraving"
    QUALITY_CHECK = "quality_check"
    ASSEMBLY_PREP = "assembly_prep"


# Base schemas for box parameters
class BoxDimensionsBase(BaseSchema):
    """Base dimensions for box creation."""
    length: float = Field(..., gt=0, description="Box length in specified units")
    width: float = Field(..., gt=0, description="Box width in specified units")
    height: float = Field(..., gt=0, description="Box height in specified units")
    thickness: float = Field(..., gt=0, description="Material thickness")
    unit: BoxUnit = Field(default=BoxUnit.MM, description="Measurement unit")

    @validator('length', 'width', 'height', 'thickness')
    def validate_positive_dimensions(cls, v):
        if v <= 0:
            raise ValueError('Dimensions must be positive')
        return v


class JointConfigBase(BaseSchema):
    """Joint configuration parameters."""
    joint_type: JointType = Field(default=JointType.FINGER, description="Type of joint to use")
    finger_width: Optional[float] = Field(None, gt=0, description="Width of finger joints (auto if None)")
    kerf_width: float = Field(default=0.1, ge=0, description="Laser kerf compensation width")
    margin: float = Field(default=5.0, ge=0, description="Margin around the box")

    @validator('finger_width')
    def validate_finger_width(cls, v):
        if v is not None and v <= 0:
            raise ValueError('Finger width must be positive')
        return v


class AdvancedOptionsBase(BaseSchema):
    """Advanced box generation options."""
    custom_parameters: Optional[Dict[str, Any]] = Field(None, description="Custom parameters for advanced features")
    cut_optimization: bool = Field(default=True, description="Enable cut path optimization")
    include_assembly_marks: bool = Field(default=True, description="Include assembly reference marks")
    score_fold_lines: bool = Field(default=False, description="Add score lines for folding")


# Template schemas
class BoxTemplateCreate(BaseSchema):
    """Schema for creating a new box template."""
    name: str = Field(..., min_length=1, max_length=100, description="Template name")
    description: Optional[str] = Field(None, max_length=1000, description="Template description")
    category: str = Field(..., min_length=1, max_length=50, description="Template category")
    parameters: Dict[str, Any] = Field(..., description="Default template parameters")
    joint_config: Dict[str, Any] = Field(..., description="Default joint configuration")
    is_public: bool = Field(default=True, description="Whether template is publicly available")


class BoxTemplateUpdate(BaseSchema):
    """Schema for updating a box template."""
    name: Optional[str] = Field(None, min_length=1, max_length=100)
    description: Optional[str] = Field(None, max_length=1000)
    category: Optional[str] = Field(None, min_length=1, max_length=50)
    parameters: Optional[Dict[str, Any]] = None
    joint_config: Optional[Dict[str, Any]] = None
    is_public: Optional[bool] = None


class BoxTemplateResponse(BaseSchema, TimestampSchema):
    """Schema for box template responses."""
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    description: Optional[str]
    category: str
    parameters: Dict[str, Any]
    joint_config: Dict[str, Any]
    is_public: bool
    created_by_id: Optional[int]


# Box design schemas
class BoxDesignCreate(BoxDimensionsBase, JointConfigBase, AdvancedOptionsBase):
    """Schema for creating a new box design."""
    name: str = Field(..., min_length=1, max_length=100, description="Design name")
    description: Optional[str] = Field(None, max_length=1000, description="Design description")
    template_id: Optional[int] = Field(None, description="Template to base design on")
    project_id: Optional[int] = Field(None, description="Project to associate with")


class BoxDesignUpdate(BaseSchema):
    """Schema for updating a box design."""
    name: Optional[str] = Field(None, min_length=1, max_length=100)
    description: Optional[str] = Field(None, max_length=1000)
    length: Optional[float] = Field(None, gt=0)
    width: Optional[float] = Field(None, gt=0)
    height: Optional[float] = Field(None, gt=0)
    thickness: Optional[float] = Field(None, gt=0)
    unit: Optional[BoxUnit] = None
    joint_type: Optional[JointType] = None
    finger_width: Optional[float] = Field(None, gt=0)
    kerf_width: Optional[float] = Field(None, ge=0)
    margin: Optional[float] = Field(None, ge=0)
    custom_parameters: Optional[Dict[str, Any]] = None


class BoxDesignResponse(BaseSchema, TimestampSchema):
    """Schema for box design responses."""
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    description: Optional[str]
    created_by_id: int
    project_id: Optional[int]
    template_id: Optional[int]

    # Dimensions
    length: float
    width: float
    height: float
    thickness: float
    unit: BoxUnit

    # Joint configuration
    joint_type: JointType
    finger_width: Optional[float]
    kerf_width: float
    margin: float

    # Advanced options
    custom_parameters: Optional[Dict[str, Any]]
    has_svg_output: bool
    cut_optimization_data: Optional[Dict[str, Any]]


# Generation request schemas
class BoxGenerationRequest(BoxDimensionsBase, JointConfigBase, AdvancedOptionsBase):
    """Schema for requesting box generation without saving."""
    export_format: List[FileType] = Field(default=[FileType.SVG], description="Output file formats")
    optimization_level: int = Field(default=1, ge=0, le=3, description="Cut optimization level (0-3)")


class BoxGenerationResponse(BaseSchema):
    """Schema for box generation results."""
    success: bool = Field(..., description="Whether generation was successful")
    svg_content: Optional[str] = Field(None, description="Generated SVG content")
    files: List[Dict[str, Any]] = Field(default=[], description="Generated file information")
    panels: List[Dict[str, Any]] = Field(default=[], description="Panel information")
    cut_stats: Dict[str, Any] = Field(default={}, description="Cutting statistics")
    warnings: List[str] = Field(default=[], description="Generation warnings")


# Panel schemas
class BoxPanelCreate(BaseSchema):
    """Schema for creating custom box panels."""
    panel_name: str = Field(..., max_length=50, description="Panel identifier")
    panel_type: str = Field(..., max_length=20, description="Panel type")
    width: float = Field(..., gt=0, description="Panel width")
    height: float = Field(..., gt=0, description="Panel height")
    joint_edges: Dict[str, Any] = Field(..., description="Edge joint configuration")
    custom_cuts: Optional[Dict[str, Any]] = Field(None, description="Custom cuts and holes")
    rotation: float = Field(default=0.0, description="Panel rotation in degrees")
    flip_horizontal: bool = Field(default=False, description="Flip horizontally")
    flip_vertical: bool = Field(default=False, description="Flip vertically")


class BoxPanelResponse(BaseSchema, TimestampSchema):
    """Schema for box panel responses."""
    model_config = ConfigDict(from_attributes=True)

    id: int
    box_design_id: int
    panel_name: str
    panel_type: str
    width: float
    height: float
    joint_edges: Dict[str, Any]
    custom_cuts: Optional[Dict[str, Any]]
    rotation: float
    flip_horizontal: bool
    flip_vertical: bool


# File schemas
class BoxFileResponse(BaseSchema, TimestampSchema):
    """Schema for generated box file responses."""
    model_config = ConfigDict(from_attributes=True)

    id: int
    box_design_id: int
    filename: str
    file_type: str
    file_path: str
    file_size: int
    generated_with_params: Dict[str, Any]
    cut_layers: Optional[Dict[str, Any]]


# Validation and preview schemas
class BoxValidationRequest(BoxDimensionsBase, JointConfigBase):
    """Schema for validating box parameters before generation."""
    pass


class BoxValidationResponse(BaseSchema):
    """Schema for box validation results."""
    is_valid: bool = Field(..., description="Whether parameters are valid")
    errors: List[str] = Field(default=[], description="Validation errors")
    warnings: List[str] = Field(default=[], description="Validation warnings")
    estimated_material: Optional[Dict[str, float]] = Field(None, description="Material usage estimate")
    estimated_cut_time: Optional[float] = Field(None, description="Estimated cutting time in minutes")


class BoxPreviewRequest(BoxDimensionsBase, JointConfigBase):
    """Schema for generating box preview data."""
    include_3d_data: bool = Field(default=True, description="Include 3D mesh data")
    preview_quality: int = Field(default=1, ge=0, le=3, description="Preview quality level")


class BoxPreviewResponse(BaseSchema):
    """Schema for box preview data."""
    preview_svg: str = Field(..., description="2D preview SVG")
    mesh_data: Optional[Dict[str, Any]] = Field(None, description="3D mesh data for rendering")
    dimensions_summary: Dict[str, float] = Field(..., description="Final dimensions after joint compensation")
    material_usage: Dict[str, float] = Field(..., description="Material usage statistics")