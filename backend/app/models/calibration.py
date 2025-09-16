"""
Calibration and testing models for laser parameter validation.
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


class TestPattern(BaseModel):
    """Standardized test patterns for material calibration."""

    __tablename__ = "test_patterns"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    name: Mapped[str] = mapped_column(String(100), nullable=False, unique=True)
    pattern_type: Mapped[str] = mapped_column(String(20), nullable=False)  # cutting, engraving, kerf, combo
    description: Mapped[str] = mapped_column(Text, nullable=False)

    # Pattern specifications
    svg_template: Mapped[str] = mapped_column(Text, nullable=False)  # SVG with placeholders
    dimensions_mm: Mapped[dict] = mapped_column(JSON, nullable=False)  # {width, height, features}

    # Test objectives and measurement points
    test_objectives: Mapped[List[str]] = mapped_column(JSON, nullable=False)  # what this pattern tests
    measurement_points: Mapped[List[dict]] = mapped_column(JSON)  # where to measure results

    # Usage parameters
    material_categories: Mapped[List[str]] = mapped_column(JSON)  # applicable material types
    thickness_range_min: Mapped[Optional[float]] = mapped_column(Float)  # mm
    thickness_range_max: Mapped[Optional[float]] = mapped_column(Float)  # mm

    # Metadata
    version: Mapped[str] = mapped_column(String(20), default="1.0")
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    created_by: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)  # user_id

    # Usage statistics
    times_used: Mapped[int] = mapped_column(Integer, default=0)
    success_rate: Mapped[Optional[float]] = mapped_column(Float)  # 0-1 based on test results

    __table_args__ = (
        CheckConstraint("thickness_range_min IS NULL OR thickness_range_min > 0", name="positive_min_thickness"),
        CheckConstraint("thickness_range_max IS NULL OR thickness_range_max > 0", name="positive_max_thickness"),
        CheckConstraint(
            "thickness_range_min IS NULL OR thickness_range_max IS NULL OR thickness_range_min <= thickness_range_max",
            name="valid_thickness_range"
        ),
    )

    def __repr__(self) -> str:
        return f"<TestPattern(name='{self.name}', type='{self.pattern_type}')>"


class CalibrationTest(BaseModel):
    """Test results for material calibration and validation."""

    __tablename__ = "calibration_tests"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    material_id: Mapped[int] = mapped_column(ForeignKey("materials.id"), nullable=False)
    test_pattern_id: Mapped[Optional[int]] = mapped_column(ForeignKey("test_patterns.id"))
    user_id: Mapped[int] = mapped_column(Integer, nullable=False)

    # Test identification
    test_name: Mapped[str] = mapped_column(String(100), nullable=False)
    test_type: Mapped[str] = mapped_column(String(20), nullable=False)  # cutting, engraving, kerf
    status: Mapped[str] = mapped_column(String(20), default=TestStatus.PENDING.value)

    # Test parameters used
    thickness_tested: Mapped[float] = mapped_column(Float, nullable=False)  # mm
    power_used: Mapped[float] = mapped_column(Float, nullable=False)  # %
    speed_used: Mapped[float] = mapped_column(Float, nullable=False)  # mm/min
    passes_used: Mapped[int] = mapped_column(Integer, default=1)

    # Advanced parameters tested
    pulse_frequency: Mapped[Optional[float]] = mapped_column(Float)  # Hz
    air_assist_used: Mapped[bool] = mapped_column(Boolean, default=True)
    focus_offset: Mapped[Optional[float]] = mapped_column(Float)  # mm

    # Measured results
    actual_kerf_width: Mapped[Optional[float]] = mapped_column(Float)  # mm
    actual_depth: Mapped[Optional[float]] = mapped_column(Float)  # mm
    edge_quality_score: Mapped[Optional[float]] = mapped_column(Float)  # 0-10
    cutting_time_actual: Mapped[Optional[float]] = mapped_column(Float)  # seconds
    surface_finish_score: Mapped[Optional[float]] = mapped_column(Float)  # 0-10

    # Quality assessment
    overall_success_rating: Mapped[Optional[float]] = mapped_column(Float)  # 0-10
    cut_through_success: Mapped[bool] = mapped_column(Boolean, default=False)
    charring_level: Mapped[Optional[str]] = mapped_column(String(20))  # none, minimal, moderate, excessive
    warping_observed: Mapped[bool] = mapped_column(Boolean, default=False)

    # Issues and recommendations
    issues_encountered: Mapped[Optional[str]] = mapped_column(Text)
    parameter_recommendations: Mapped[Optional[str]] = mapped_column(Text)
    next_test_suggestions: Mapped[Optional[str]] = mapped_column(Text)

    # Test conditions and environment
    test_date: Mapped[datetime] = mapped_column(nullable=False)
    ambient_temperature: Mapped[Optional[float]] = mapped_column(Float)  # °C
    humidity: Mapped[Optional[float]] = mapped_column(Float)  # %
    laser_model: Mapped[Optional[str]] = mapped_column(String(100))
    laser_serial: Mapped[Optional[str]] = mapped_column(String(100))

    # Detailed measurement data (JSON for flexibility)
    measurement_data: Mapped[Optional[dict]] = mapped_column(JSON)
    test_images: Mapped[Optional[List[str]]] = mapped_column(JSON)  # image file paths
    microscopy_data: Mapped[Optional[dict]] = mapped_column(JSON)  # detailed measurements

    # Validation and approval
    reviewed_by: Mapped[Optional[int]] = mapped_column(Integer)  # admin user_id
    review_date: Mapped[Optional[datetime]] = mapped_column()
    approved_for_database: Mapped[bool] = mapped_column(Boolean, default=False)

    # Relationships
    material: Mapped["Material"] = relationship("Material", foreign_keys=[material_id])
    test_pattern: Mapped[Optional["TestPattern"]] = relationship("TestPattern")

    # Indexes for performance
    __table_args__ = (
        Index("idx_test_material_status", "material_id", "status"),
        Index("idx_test_date_user", "test_date", "user_id"),
        Index("idx_test_type_thickness", "test_type", "thickness_tested"),
        CheckConstraint("thickness_tested > 0", name="positive_thickness"),
        CheckConstraint("power_used >= 0 AND power_used <= 100", name="valid_power"),
        CheckConstraint("speed_used > 0", name="positive_speed"),
        CheckConstraint("passes_used > 0", name="positive_passes"),
        CheckConstraint("overall_success_rating IS NULL OR (overall_success_rating >= 0 AND overall_success_rating <= 10)", name="valid_rating"),
    )

    def __repr__(self) -> str:
        return f"<CalibrationTest(id={self.id}, material_id={self.material_id}, type='{self.test_type}', status='{self.status}')>"


class QualityPrediction(BaseModel):
    """Quality prediction model for laser cutting/engraving parameters."""

    __tablename__ = "quality_predictions"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    material_id: Mapped[int] = mapped_column(ForeignKey("materials.id"), nullable=False)

    # Input parameters
    thickness: Mapped[float] = mapped_column(Float, nullable=False)
    power_percent: Mapped[float] = mapped_column(Float, nullable=False)
    speed_mm_min: Mapped[float] = mapped_column(Float, nullable=False)
    passes: Mapped[int] = mapped_column(Integer, nullable=False)

    # Predicted outcomes
    predicted_kerf_width: Mapped[Optional[float]] = mapped_column(Float)  # mm
    predicted_cut_quality: Mapped[Optional[float]] = mapped_column(Float)  # 0-10
    predicted_edge_smoothness: Mapped[Optional[float]] = mapped_column(Float)  # 0-10
    predicted_cut_time: Mapped[Optional[float]] = mapped_column(Float)  # seconds

    # Risk assessments
    fire_risk_score: Mapped[Optional[float]] = mapped_column(Float)  # 0-10
    warping_risk_score: Mapped[Optional[float]] = mapped_column(Float)  # 0-10
    incomplete_cut_risk: Mapped[Optional[float]] = mapped_column(Float)  # 0-10

    # Model metadata
    prediction_model_version: Mapped[str] = mapped_column(String(20), default="1.0")
    confidence_score: Mapped[Optional[float]] = mapped_column(Float)  # 0-1
    training_data_points: Mapped[Optional[int]] = mapped_column(Integer)  # number of tests used

    # Actual vs predicted tracking
    actual_kerf_width: Mapped[Optional[float]] = mapped_column(Float)
    actual_quality_score: Mapped[Optional[float]] = mapped_column(Float)
    prediction_accuracy: Mapped[Optional[float]] = mapped_column(Float)  # 0-1

    # Relationships
    material: Mapped["Material"] = relationship("Material", foreign_keys=[material_id])

    # Indexes
    __table_args__ = (
        Index("idx_prediction_material_params", "material_id", "thickness", "power_percent", "speed_mm_min"),
        Index("idx_prediction_accuracy", "material_id", "prediction_accuracy"),
    )

    def __repr__(self) -> str:
        return f"<QualityPrediction(material_id={self.material_id}, thickness={self.thickness}mm, confidence={self.confidence_score})>"