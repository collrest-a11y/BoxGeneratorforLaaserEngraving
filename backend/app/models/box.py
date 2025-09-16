"""
Box generation models for parametric design and templates.
"""
from typing import Optional, Dict, Any
from enum import Enum
from sqlalchemy import String, Float, Integer, JSON, ForeignKey, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship
from .base import BaseModel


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


class BoxTemplate(BaseModel):
    """
    Predefined box templates with default parameters.
    Supports inheritance and customization.
    """
    __tablename__ = "box_templates"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    name: Mapped[str] = mapped_column(String(100), nullable=False)
    description: Mapped[Optional[str]] = mapped_column(Text)
    category: Mapped[str] = mapped_column(String(50), nullable=False)

    # Template configuration as JSON
    parameters: Mapped[Dict[str, Any]] = mapped_column(JSON, nullable=False)
    joint_config: Mapped[Dict[str, Any]] = mapped_column(JSON, nullable=False)

    # Template metadata
    is_public: Mapped[bool] = mapped_column(default=True)
    created_by_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("users.id"), nullable=True
    )

    # Relationships
    created_by: Mapped[Optional["User"]] = relationship("User", back_populates="box_templates")
    box_designs: Mapped[list["BoxDesign"]] = relationship("BoxDesign", back_populates="template")


class BoxDesign(BaseModel):
    """
    User-created box designs with specific parameters.
    Can be based on templates or created from scratch.
    """
    __tablename__ = "box_designs"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    name: Mapped[str] = mapped_column(String(100), nullable=False)
    description: Mapped[Optional[str]] = mapped_column(Text)

    # Design ownership
    created_by_id: Mapped[int] = mapped_column(ForeignKey("users.id"), nullable=False)
    project_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("projects.id"), nullable=True
    )
    template_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("box_templates.id"), nullable=True
    )

    # Box dimensions
    length: Mapped[float] = mapped_column(Float, nullable=False)
    width: Mapped[float] = mapped_column(Float, nullable=False)
    height: Mapped[float] = mapped_column(Float, nullable=False)
    thickness: Mapped[float] = mapped_column(Float, nullable=False)
    unit: Mapped[BoxUnit] = mapped_column(String(10), nullable=False, default=BoxUnit.MM)

    # Joint configuration
    joint_type: Mapped[JointType] = mapped_column(String(20), nullable=False, default=JointType.FINGER)
    finger_width: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    kerf_width: Mapped[float] = mapped_column(Float, nullable=False, default=0.1)

    # Advanced options
    margin: Mapped[float] = mapped_column(Float, nullable=False, default=5.0)
    custom_parameters: Mapped[Optional[Dict[str, Any]]] = mapped_column(JSON)

    # Generated content metadata
    has_svg_output: Mapped[bool] = mapped_column(default=False)
    cut_optimization_data: Mapped[Optional[Dict[str, Any]]] = mapped_column(JSON)

    # Relationships
    created_by: Mapped["User"] = relationship("User", back_populates="box_designs")
    project: Mapped[Optional["Project"]] = relationship("Project", back_populates="box_designs")
    template: Mapped[Optional["BoxTemplate"]] = relationship("BoxTemplate", back_populates="box_designs")
    generated_files: Mapped[list["BoxFile"]] = relationship("BoxFile", back_populates="box_design")


class BoxFile(BaseModel):
    """
    Generated files from box designs (SVG, DXF, etc.).
    """
    __tablename__ = "box_files"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    box_design_id: Mapped[int] = mapped_column(ForeignKey("box_designs.id"), nullable=False)

    # File information
    filename: Mapped[str] = mapped_column(String(255), nullable=False)
    file_type: Mapped[str] = mapped_column(String(10), nullable=False)  # svg, dxf, pdf
    file_path: Mapped[str] = mapped_column(String(500), nullable=False)
    file_size: Mapped[int] = mapped_column(Integer, nullable=False)

    # Generation metadata
    generated_with_params: Mapped[Dict[str, Any]] = mapped_column(JSON, nullable=False)
    cut_layers: Mapped[Optional[Dict[str, Any]]] = mapped_column(JSON)

    # Relationships
    box_design: Mapped["BoxDesign"] = relationship("BoxDesign", back_populates="generated_files")


class BoxPanel(BaseModel):
    """
    Individual panel data for complex box designs.
    Used for advanced designs with custom panel configurations.
    """
    __tablename__ = "box_panels"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    box_design_id: Mapped[int] = mapped_column(ForeignKey("box_designs.id"), nullable=False)

    # Panel identification
    panel_name: Mapped[str] = mapped_column(String(50), nullable=False)  # top, bottom, front, back, left, right
    panel_type: Mapped[str] = mapped_column(String(20), nullable=False)  # main, divider, custom

    # Panel dimensions (before joint compensation)
    width: Mapped[float] = mapped_column(Float, nullable=False)
    height: Mapped[float] = mapped_column(Float, nullable=False)

    # Panel-specific joint configuration
    joint_edges: Mapped[Dict[str, Any]] = mapped_column(JSON, nullable=False)  # top, bottom, left, right edge types
    custom_cuts: Mapped[Optional[Dict[str, Any]]] = mapped_column(JSON)  # Custom holes, slots, etc.

    # Panel positioning and orientation
    rotation: Mapped[float] = mapped_column(Float, default=0.0)
    flip_horizontal: Mapped[bool] = mapped_column(default=False)
    flip_vertical: Mapped[bool] = mapped_column(default=False)

    # Relationships
    box_design: Mapped["BoxDesign"] = relationship("BoxDesign")