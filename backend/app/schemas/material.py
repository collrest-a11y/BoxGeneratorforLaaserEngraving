"""
Pydantic schemas for material and laser parameter validation.
"""
from datetime import datetime
from typing import Optional, List
from pydantic import BaseModel, Field, validator
from enum import Enum


class MaterialCategory(str, Enum):
    """Material category enumeration."""
    WOOD = "wood"
    ACRYLIC = "acrylic"
    METAL = "metal"
    FABRIC = "fabric"
    LEATHER = "leather"
    PAPER = "paper"
    CARDBOARD = "cardboard"
    RUBBER = "rubber"
    FOAM = "foam"
    GLASS = "glass"
    STONE = "stone"
    COMPOSITE = "composite"
    OTHER = "other"


class EdgeQuality(str, Enum):
    """Edge quality enumeration."""
    POOR = "poor"
    FAIR = "fair"
    GOOD = "good"
    EXCELLENT = "excellent"


class SurfaceFinish(str, Enum):
    """Surface finish enumeration."""
    ROUGH = "rough"
    SMOOTH = "smooth"
    POLISHED = "polished"


class OptimizationTarget(str, Enum):
    """Optimization target enumeration."""
    SPEED = "speed"
    QUALITY = "quality"
    BALANCED = "balanced"


class FireRisk(str, Enum):
    """Fire risk enumeration."""
    LOW = "low"
    MEDIUM = "medium"
    HIGH = "high"


class ContrastLevel(str, Enum):
    """Contrast level enumeration."""
    LOW = "low"
    MEDIUM = "medium"
    HIGH = "high"


# Base schemas
class MaterialBase(BaseModel):
    """Base material schema."""
    name: str = Field(..., min_length=1, max_length=100)
    category: MaterialCategory
    description: Optional[str] = Field(None, max_length=1000)

    # Physical properties
    density: Optional[float] = Field(None, ge=0, description="Density in kg/m³")
    melting_point: Optional[float] = Field(None, description="Melting point in °C")
    thermal_conductivity: Optional[float] = Field(None, ge=0, description="Thermal conductivity in W/m·K")
    specific_heat: Optional[float] = Field(None, ge=0, description="Specific heat in J/kg·K")

    # Laser cutting properties
    absorption_coefficient: Optional[float] = Field(None, ge=0, le=1, description="Absorption coefficient (0-1)")
    reflectivity: Optional[float] = Field(None, ge=0, le=1, description="Reflectivity (0-1)")
    vaporization_temperature: Optional[float] = Field(None, description="Vaporization temperature in °C")

    # Material handling
    thickness_min: Optional[float] = Field(None, ge=0, description="Minimum thickness in mm")
    thickness_max: Optional[float] = Field(None, ge=0, description="Maximum thickness in mm")

    # Material metadata
    color: Optional[str] = Field(None, max_length=50)
    supplier: Optional[str] = Field(None, max_length=100)
    cost_per_unit: Optional[float] = Field(None, ge=0, description="Cost per sheet/board")

    # Safety and handling
    toxic_fumes: bool = False
    requires_ventilation: bool = True
    fire_risk: FireRisk = FireRisk.MEDIUM

    @validator('thickness_max')
    def validate_thickness_range(cls, v, values):
        """Validate that max thickness is greater than min thickness."""
        if v is not None and 'thickness_min' in values and values['thickness_min'] is not None:
            if v <= values['thickness_min']:
                raise ValueError('thickness_max must be greater than thickness_min')
        return v

    @validator('absorption_coefficient', 'reflectivity')
    def validate_optical_properties(cls, v, values, field):
        """Validate optical properties sum."""
        if v is not None:
            # Check if both absorption and reflectivity are provided
            other_field = 'reflectivity' if field.name == 'absorption_coefficient' else 'absorption_coefficient'
            if other_field in values and values[other_field] is not None:
                if v + values[other_field] > 1.0:
                    raise ValueError('Sum of absorption coefficient and reflectivity cannot exceed 1.0')
        return v


class MaterialCreate(MaterialBase):
    """Schema for creating a material."""
    is_custom: bool = False
    created_by: Optional[int] = None


class MaterialUpdate(BaseModel):
    """Schema for updating a material."""
    name: Optional[str] = Field(None, min_length=1, max_length=100)
    category: Optional[MaterialCategory] = None
    description: Optional[str] = Field(None, max_length=1000)
    density: Optional[float] = Field(None, ge=0)
    melting_point: Optional[float] = None
    thermal_conductivity: Optional[float] = Field(None, ge=0)
    specific_heat: Optional[float] = Field(None, ge=0)
    absorption_coefficient: Optional[float] = Field(None, ge=0, le=1)
    reflectivity: Optional[float] = Field(None, ge=0, le=1)
    vaporization_temperature: Optional[float] = None
    thickness_min: Optional[float] = Field(None, ge=0)
    thickness_max: Optional[float] = Field(None, ge=0)
    color: Optional[str] = Field(None, max_length=50)
    supplier: Optional[str] = Field(None, max_length=100)
    cost_per_unit: Optional[float] = Field(None, ge=0)
    toxic_fumes: Optional[bool] = None
    requires_ventilation: Optional[bool] = None
    fire_risk: Optional[FireRisk] = None
    is_active: Optional[bool] = None


class Material(MaterialBase):
    """Schema for material response."""
    id: int
    is_custom: bool
    created_by: Optional[int]
    is_active: bool
    created_at: datetime
    updated_at: datetime

    class Config:
        from_attributes = True


# Cutting parameter schemas
class CuttingParameterBase(BaseModel):
    """Base cutting parameter schema."""
    thickness_min: float = Field(..., ge=0, description="Minimum thickness in mm")
    thickness_max: float = Field(..., ge=0, description="Maximum thickness in mm")
    power_percent: float = Field(..., ge=0, le=100, description="Laser power percentage (0-100)")
    speed_mm_min: float = Field(..., gt=0, description="Cutting speed in mm/min")
    passes: int = Field(1, ge=1, description="Number of passes")
    pulse_frequency: Optional[float] = Field(None, gt=0, description="Pulse frequency in Hz")
    duty_cycle: Optional[float] = Field(None, ge=0, le=100, description="Duty cycle percentage (0-100)")
    air_assist: bool = True
    kerf_width: float = Field(..., ge=0, description="Kerf width in mm")
    kerf_compensation: float = Field(0.0, description="Kerf compensation in mm")
    edge_quality: EdgeQuality = EdgeQuality.GOOD
    cut_speed_rating: int = Field(5, ge=1, le=10, description="Cut speed rating (1-10)")
    optimized_for: OptimizationTarget = OptimizationTarget.BALANCED
    test_notes: Optional[str] = Field(None, max_length=1000)

    @validator('thickness_max')
    def validate_thickness_range(cls, v, values):
        """Validate that max thickness is greater than min thickness."""
        if 'thickness_min' in values and v <= values['thickness_min']:
            raise ValueError('thickness_max must be greater than thickness_min')
        return v


class CuttingParameterCreate(CuttingParameterBase):
    """Schema for creating cutting parameters."""
    material_id: int
    tested_by: Optional[int] = None


class CuttingParameterUpdate(BaseModel):
    """Schema for updating cutting parameters."""
    thickness_min: Optional[float] = Field(None, ge=0)
    thickness_max: Optional[float] = Field(None, ge=0)
    power_percent: Optional[float] = Field(None, ge=0, le=100)
    speed_mm_min: Optional[float] = Field(None, gt=0)
    passes: Optional[int] = Field(None, ge=1)
    pulse_frequency: Optional[float] = Field(None, gt=0)
    duty_cycle: Optional[float] = Field(None, ge=0, le=100)
    air_assist: Optional[bool] = None
    kerf_width: Optional[float] = Field(None, ge=0)
    kerf_compensation: Optional[float] = None
    edge_quality: Optional[EdgeQuality] = None
    cut_speed_rating: Optional[int] = Field(None, ge=1, le=10)
    optimized_for: Optional[OptimizationTarget] = None
    test_notes: Optional[str] = Field(None, max_length=1000)


class CuttingParameter(CuttingParameterBase):
    """Schema for cutting parameter response."""
    id: int
    material_id: int
    test_date: Optional[datetime]
    tested_by: Optional[int]
    created_at: datetime
    updated_at: datetime

    class Config:
        from_attributes = True


# Engraving parameter schemas
class EngravingParameterBase(BaseModel):
    """Base engraving parameter schema."""
    depth_target: float = Field(..., gt=0, description="Target engraving depth in mm")
    depth_tolerance: float = Field(0.1, gt=0, description="Depth tolerance in mm")
    power_percent: float = Field(..., ge=0, le=100, description="Laser power percentage (0-100)")
    speed_mm_min: float = Field(..., gt=0, description="Engraving speed in mm/min")
    passes: int = Field(1, ge=1, description="Number of passes")
    line_spacing: float = Field(..., gt=0, description="Line spacing in mm")
    overlap_percent: float = Field(10.0, ge=0, le=100, description="Overlap percentage (0-100)")
    pulse_frequency: Optional[float] = Field(None, gt=0, description="Pulse frequency in Hz")
    duty_cycle: Optional[float] = Field(None, ge=0, le=100, description="Duty cycle percentage (0-100)")
    surface_finish: SurfaceFinish = SurfaceFinish.SMOOTH
    contrast_level: ContrastLevel = ContrastLevel.MEDIUM
    raster_angle: float = Field(0.0, ge=-180, le=180, description="Raster angle in degrees")
    bidirectional: bool = True
    test_notes: Optional[str] = Field(None, max_length=1000)


class EngravingParameterCreate(EngravingParameterBase):
    """Schema for creating engraving parameters."""
    material_id: int
    tested_by: Optional[int] = None


class EngravingParameterUpdate(BaseModel):
    """Schema for updating engraving parameters."""
    depth_target: Optional[float] = Field(None, gt=0)
    depth_tolerance: Optional[float] = Field(None, gt=0)
    power_percent: Optional[float] = Field(None, ge=0, le=100)
    speed_mm_min: Optional[float] = Field(None, gt=0)
    passes: Optional[int] = Field(None, ge=1)
    line_spacing: Optional[float] = Field(None, gt=0)
    overlap_percent: Optional[float] = Field(None, ge=0, le=100)
    pulse_frequency: Optional[float] = Field(None, gt=0)
    duty_cycle: Optional[float] = Field(None, ge=0, le=100)
    surface_finish: Optional[SurfaceFinish] = None
    contrast_level: Optional[ContrastLevel] = None
    raster_angle: Optional[float] = Field(None, ge=-180, le=180)
    bidirectional: Optional[bool] = None
    test_notes: Optional[str] = Field(None, max_length=1000)


class EngravingParameter(EngravingParameterBase):
    """Schema for engraving parameter response."""
    id: int
    material_id: int
    test_date: Optional[datetime]
    tested_by: Optional[int]
    created_at: datetime
    updated_at: datetime

    class Config:
        from_attributes = True


# Laser machine schemas
class LaserMachineBase(BaseModel):
    """Base laser machine schema."""
    name: str = Field(..., min_length=1, max_length=100)
    manufacturer: str = Field(..., min_length=1, max_length=100)
    model: str = Field(..., min_length=1, max_length=100)
    wavelength: float = Field(..., gt=0, description="Wavelength in nm")
    max_power: float = Field(..., gt=0, description="Maximum power in watts")
    beam_diameter: float = Field(..., gt=0, description="Beam diameter in mm")
    bed_width: float = Field(..., gt=0, description="Bed width in mm")
    bed_height: float = Field(..., gt=0, description="Bed height in mm")
    z_axis_travel: Optional[float] = Field(None, gt=0, description="Z-axis travel in mm")
    max_speed: float = Field(..., gt=0, description="Maximum speed in mm/min")
    acceleration: Optional[float] = Field(None, gt=0, description="Acceleration in mm/s²")
    positioning_accuracy: Optional[float] = Field(None, gt=0, description="Positioning accuracy in mm")
    air_assist: bool = True
    auto_focus: bool = False
    rotary_attachment: bool = False


class LaserMachineCreate(LaserMachineBase):
    """Schema for creating a laser machine."""
    user_id: Optional[int] = None
    is_default: bool = False


class LaserMachineUpdate(BaseModel):
    """Schema for updating a laser machine."""
    name: Optional[str] = Field(None, min_length=1, max_length=100)
    manufacturer: Optional[str] = Field(None, min_length=1, max_length=100)
    model: Optional[str] = Field(None, min_length=1, max_length=100)
    wavelength: Optional[float] = Field(None, gt=0)
    max_power: Optional[float] = Field(None, gt=0)
    beam_diameter: Optional[float] = Field(None, gt=0)
    bed_width: Optional[float] = Field(None, gt=0)
    bed_height: Optional[float] = Field(None, gt=0)
    z_axis_travel: Optional[float] = Field(None, gt=0)
    max_speed: Optional[float] = Field(None, gt=0)
    acceleration: Optional[float] = Field(None, gt=0)
    positioning_accuracy: Optional[float] = Field(None, gt=0)
    air_assist: Optional[bool] = None
    auto_focus: Optional[bool] = None
    rotary_attachment: Optional[bool] = None
    is_default: Optional[bool] = None
    is_active: Optional[bool] = None


class LaserMachine(LaserMachineBase):
    """Schema for laser machine response."""
    id: int
    user_id: Optional[int]
    is_default: bool
    is_active: bool
    created_at: datetime
    updated_at: datetime

    class Config:
        from_attributes = True


# Material calibration schemas
class MaterialCalibrationBase(BaseModel):
    """Base material calibration schema."""
    thickness_tested: float = Field(..., gt=0, description="Tested thickness in mm")
    power_tested: float = Field(..., ge=0, le=100, description="Tested power percentage")
    speed_tested: float = Field(..., gt=0, description="Tested speed in mm/min")
    passes_tested: int = Field(..., ge=1, description="Number of passes tested")
    cut_quality: EdgeQuality
    kerf_measured: Optional[float] = Field(None, ge=0, description="Measured kerf width in mm")
    depth_achieved: Optional[float] = Field(None, ge=0, description="Achieved depth in mm")
    ambient_temperature: Optional[float] = Field(None, description="Ambient temperature in °C")
    humidity: Optional[float] = Field(None, ge=0, le=100, description="Humidity percentage")
    notes: Optional[str] = Field(None, max_length=1000)
    recommended_adjustment: Optional[str] = Field(None, max_length=1000)


class MaterialCalibrationCreate(MaterialCalibrationBase):
    """Schema for creating material calibration."""
    material_id: int
    user_id: int


class MaterialCalibrationUpdate(BaseModel):
    """Schema for updating material calibration."""
    cut_quality: Optional[EdgeQuality] = None
    kerf_measured: Optional[float] = Field(None, ge=0)
    depth_achieved: Optional[float] = Field(None, ge=0)
    notes: Optional[str] = Field(None, max_length=1000)
    recommended_adjustment: Optional[str] = Field(None, max_length=1000)
    verified_by_admin: Optional[bool] = None


class MaterialCalibration(MaterialCalibrationBase):
    """Schema for material calibration response."""
    id: int
    material_id: int
    user_id: int
    verified_by_admin: bool
    verification_date: Optional[datetime]
    created_at: datetime
    updated_at: datetime

    class Config:
        from_attributes = True


# Calculation request/response schemas
class CalculationRequest(BaseModel):
    """Schema for laser parameter calculation requests."""
    material_id: int
    thickness: float = Field(..., gt=0, description="Material thickness in mm")
    operation_type: str = Field(..., description="Operation type: 'cutting' or 'engraving'")
    target_depth: Optional[float] = Field(None, gt=0, description="Target depth for engraving in mm")
    quality_priority: OptimizationTarget = OptimizationTarget.BALANCED
    machine_id: Optional[int] = Field(None, description="Laser machine ID for optimization")


class CalculationResponse(BaseModel):
    """Schema for laser parameter calculation responses."""
    material_name: str
    thickness: float
    operation_type: str

    # Recommended parameters
    power_percent: float
    speed_mm_min: float
    passes: int
    kerf_width: Optional[float] = None
    kerf_compensation: Optional[float] = None

    # For engraving
    line_spacing: Optional[float] = None
    overlap_percent: Optional[float] = None

    # Quality predictions
    estimated_time: float = Field(..., description="Estimated cutting/engraving time in minutes")
    quality_score: float = Field(..., ge=0, le=10, description="Predicted quality score (0-10)")
    confidence: float = Field(..., ge=0, le=1, description="Confidence in recommendations (0-1)")

    # Additional information
    warnings: List[str] = []
    recommendations: List[str] = []
    cost_estimate: Optional[float] = Field(None, description="Estimated material cost")


class MaterialWithParameters(Material):
    """Material with associated cutting and engraving parameters."""
    cutting_parameters: List[CuttingParameter] = []
    engraving_parameters: List[EngravingParameter] = []

    class Config:
        from_attributes = True