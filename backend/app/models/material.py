"""
Material and laser parameter models for database storage.
"""
from datetime import datetime
from typing import Optional, List
from sqlalchemy import String, Float, Integer, Boolean, Text, ForeignKey, Index, JSON, CheckConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship
from enum import Enum as PyEnum
from .base import BaseModel


class TestStatus(PyEnum):
    """Calibration test status enumeration."""
    PENDING = "pending"
    IN_PROGRESS = "in_progress"
    COMPLETED = "completed"
    FAILED = "failed"
    NEEDS_REVIEW = "needs_review"


class TestPatternType(PyEnum):
    """Test pattern type enumeration."""
    CUTTING = "cutting"
    ENGRAVING = "engraving"
    KERF = "kerf"
    COMBO = "combo"
    SPEED = "speed"
    QUALITY = "quality"


class Material(BaseModel):
    """Material model storing physical and thermal properties."""

    __tablename__ = "materials"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    name: Mapped[str] = mapped_column(String(100), nullable=False, unique=True)
    category: Mapped[str] = mapped_column(String(50), nullable=False)
    description: Mapped[Optional[str]] = mapped_column(Text, nullable=True)

    # Physical properties
    density: Mapped[Optional[float]] = mapped_column(Float, nullable=True)  # kg/m³
    melting_point: Mapped[Optional[float]] = mapped_column(Float, nullable=True)  # °C
    thermal_conductivity: Mapped[Optional[float]] = mapped_column(Float, nullable=True)  # W/m·K
    specific_heat: Mapped[Optional[float]] = mapped_column(Float, nullable=True)  # J/kg·K

    # Laser cutting properties
    absorption_coefficient: Mapped[Optional[float]] = mapped_column(Float, nullable=True)  # 0-1
    reflectivity: Mapped[Optional[float]] = mapped_column(Float, nullable=True)  # 0-1
    vaporization_temperature: Mapped[Optional[float]] = mapped_column(Float, nullable=True)  # °C

    # Material handling
    thickness_min: Mapped[Optional[float]] = mapped_column(Float, nullable=True)  # mm
    thickness_max: Mapped[Optional[float]] = mapped_column(Float, nullable=True)  # mm

    # Material metadata
    color: Mapped[Optional[str]] = mapped_column(String(50), nullable=True)
    supplier: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)
    cost_per_unit: Mapped[Optional[float]] = mapped_column(Float, nullable=True)  # per sheet/board

    # Safety and handling
    toxic_fumes: Mapped[bool] = mapped_column(Boolean, default=False)
    requires_ventilation: Mapped[bool] = mapped_column(Boolean, default=True)
    fire_risk: Mapped[str] = mapped_column(String(20), default="medium")  # low, medium, high

    # User management
    is_custom: Mapped[bool] = mapped_column(Boolean, default=False)
    created_by: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)  # user_id
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)

    # Relationships
    cutting_parameters: Mapped[List["CuttingParameter"]] = relationship(
        "CuttingParameter",
        back_populates="material",
        cascade="all, delete-orphan"
    )
    engraving_parameters: Mapped[List["EngravingParameter"]] = relationship(
        "EngravingParameter",
        back_populates="material",
        cascade="all, delete-orphan"
    )

    def __repr__(self) -> str:
        return f"<Material(name='{self.name}', category='{self.category}')>"


class CuttingParameter(BaseModel):
    """Cutting parameters for specific material and thickness combinations."""

    __tablename__ = "cutting_parameters"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    material_id: Mapped[int] = mapped_column(ForeignKey("materials.id"), nullable=False)

    # Thickness range this parameter set applies to
    thickness_min: Mapped[float] = mapped_column(Float, nullable=False)  # mm
    thickness_max: Mapped[float] = mapped_column(Float, nullable=False)  # mm

    # Laser parameters
    power_percent: Mapped[float] = mapped_column(Float, nullable=False)  # 0-100
    speed_mm_min: Mapped[float] = mapped_column(Float, nullable=False)  # mm/min
    passes: Mapped[int] = mapped_column(Integer, default=1)

    # Advanced parameters
    pulse_frequency: Mapped[Optional[float]] = mapped_column(Float, nullable=True)  # Hz
    duty_cycle: Mapped[Optional[float]] = mapped_column(Float, nullable=True)  # 0-100
    air_assist: Mapped[bool] = mapped_column(Boolean, default=True)

    # Kerf and compensation
    kerf_width: Mapped[float] = mapped_column(Float, nullable=False)  # mm
    kerf_compensation: Mapped[float] = mapped_column(Float, default=0.0)  # mm

    # Quality and performance
    edge_quality: Mapped[str] = mapped_column(String(20), default="good")  # poor, fair, good, excellent
    cut_speed_rating: Mapped[int] = mapped_column(Integer, default=5)  # 1-10 scale

    # Optimization flags
    optimized_for: Mapped[str] = mapped_column(String(20), default="balanced")  # speed, quality, balanced

    # Calibration data
    test_date: Mapped[Optional[datetime]] = mapped_column(nullable=True)
    tested_by: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)  # user_id
    test_notes: Mapped[Optional[str]] = mapped_column(Text, nullable=True)

    # Relationships
    material: Mapped["Material"] = relationship("Material", back_populates="cutting_parameters")

    # Indexes for performance
    __table_args__ = (
        Index("idx_material_thickness", "material_id", "thickness_min", "thickness_max"),
        Index("idx_cutting_performance", "material_id", "optimized_for"),
    )

    def __repr__(self) -> str:
        return f"<CuttingParameter(material_id={self.material_id}, thickness={self.thickness_min}-{self.thickness_max}mm)>"


class EngravingParameter(BaseModel):
    """Engraving parameters for depth control and surface quality."""

    __tablename__ = "engraving_parameters"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    material_id: Mapped[int] = mapped_column(ForeignKey("materials.id"), nullable=False)

    # Target engraving depth
    depth_target: Mapped[float] = mapped_column(Float, nullable=False)  # mm
    depth_tolerance: Mapped[float] = mapped_column(Float, default=0.1)  # mm

    # Laser parameters
    power_percent: Mapped[float] = mapped_column(Float, nullable=False)  # 0-100
    speed_mm_min: Mapped[float] = mapped_column(Float, nullable=False)  # mm/min
    passes: Mapped[int] = mapped_column(Integer, default=1)

    # Line spacing and overlap
    line_spacing: Mapped[float] = mapped_column(Float, nullable=False)  # mm
    overlap_percent: Mapped[float] = mapped_column(Float, default=10.0)  # 0-100

    # Advanced parameters
    pulse_frequency: Mapped[Optional[float]] = mapped_column(Float, nullable=True)  # Hz
    duty_cycle: Mapped[Optional[float]] = mapped_column(Float, nullable=True)  # 0-100

    # Surface quality
    surface_finish: Mapped[str] = mapped_column(String(20), default="smooth")  # rough, smooth, polished
    contrast_level: Mapped[str] = mapped_column(String(20), default="medium")  # low, medium, high

    # Pattern optimization
    raster_angle: Mapped[float] = mapped_column(Float, default=0.0)  # degrees
    bidirectional: Mapped[bool] = mapped_column(Boolean, default=True)

    # Calibration data
    test_date: Mapped[Optional[datetime]] = mapped_column(nullable=True)
    tested_by: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)  # user_id
    test_notes: Mapped[Optional[str]] = mapped_column(Text, nullable=True)

    # Relationships
    material: Mapped["Material"] = relationship("Material", back_populates="engraving_parameters")

    # Indexes for performance
    __table_args__ = (
        Index("idx_material_depth", "material_id", "depth_target"),
        Index("idx_engraving_quality", "material_id", "surface_finish"),
    )

    def __repr__(self) -> str:
        return f"<EngravingParameter(material_id={self.material_id}, depth={self.depth_target}mm)>"


class LaserMachine(BaseModel):
    """Laser machine specifications for parameter optimization."""

    __tablename__ = "laser_machines"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    name: Mapped[str] = mapped_column(String(100), nullable=False)
    manufacturer: Mapped[str] = mapped_column(String(100), nullable=False)
    model: Mapped[str] = mapped_column(String(100), nullable=False)

    # Laser specifications
    wavelength: Mapped[float] = mapped_column(Float, nullable=False)  # nm
    max_power: Mapped[float] = mapped_column(Float, nullable=False)  # watts
    beam_diameter: Mapped[float] = mapped_column(Float, nullable=False)  # mm

    # Working area
    bed_width: Mapped[float] = mapped_column(Float, nullable=False)  # mm
    bed_height: Mapped[float] = mapped_column(Float, nullable=False)  # mm
    z_axis_travel: Mapped[Optional[float]] = mapped_column(Float, nullable=True)  # mm

    # Performance characteristics
    max_speed: Mapped[float] = mapped_column(Float, nullable=False)  # mm/min
    acceleration: Mapped[Optional[float]] = mapped_column(Float, nullable=True)  # mm/s²
    positioning_accuracy: Mapped[Optional[float]] = mapped_column(Float, nullable=True)  # mm

    # Features
    air_assist: Mapped[bool] = mapped_column(Boolean, default=True)
    auto_focus: Mapped[bool] = mapped_column(Boolean, default=False)
    rotary_attachment: Mapped[bool] = mapped_column(Boolean, default=False)

    # User association
    user_id: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    is_default: Mapped[bool] = mapped_column(Boolean, default=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)

    def __repr__(self) -> str:
        return f"<LaserMachine(name='{self.name}', power={self.max_power}W)>"


class MaterialCalibration(BaseModel):
    """User calibration data for custom materials or parameter adjustment."""

    __tablename__ = "material_calibrations"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    material_id: Mapped[int] = mapped_column(ForeignKey("materials.id"), nullable=False)
    user_id: Mapped[int] = mapped_column(Integer, nullable=False)

    # Test parameters
    thickness_tested: Mapped[float] = mapped_column(Float, nullable=False)  # mm
    power_tested: Mapped[float] = mapped_column(Float, nullable=False)  # %
    speed_tested: Mapped[float] = mapped_column(Float, nullable=False)  # mm/min
    passes_tested: Mapped[int] = mapped_column(Integer, nullable=False)

    # Results
    cut_quality: Mapped[str] = mapped_column(String(20), nullable=False)  # poor, fair, good, excellent
    kerf_measured: Mapped[Optional[float]] = mapped_column(Float, nullable=True)  # mm
    depth_achieved: Mapped[Optional[float]] = mapped_column(Float, nullable=True)  # mm

    # Test conditions
    ambient_temperature: Mapped[Optional[float]] = mapped_column(Float, nullable=True)  # °C
    humidity: Mapped[Optional[float]] = mapped_column(Float, nullable=True)  # %

    # Notes and feedback
    notes: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    recommended_adjustment: Mapped[Optional[str]] = mapped_column(Text, nullable=True)

    # Validation
    verified_by_admin: Mapped[bool] = mapped_column(Boolean, default=False)
    verification_date: Mapped[Optional[datetime]] = mapped_column(nullable=True)

    # Relationships
    material: Mapped["Material"] = relationship("Material")

    # Indexes
    __table_args__ = (
        Index("idx_user_material", "user_id", "material_id"),
        Index("idx_calibration_quality", "material_id", "cut_quality"),
    )

    def __repr__(self) -> str:
        return f"<MaterialCalibration(material_id={self.material_id}, user_id={self.user_id}, quality='{self.cut_quality}')>"