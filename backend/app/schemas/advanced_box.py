"""
Pydantic schemas for advanced box generation features.
Assembly instructions, manufacturing sequences, and quality control.
"""
from typing import Optional, Dict, Any, List, Union
from pydantic import BaseModel, Field, ConfigDict, validator
from enum import Enum
from .base import BaseSchema, TimestampSchema
from .box import (
    BoxGenerationRequest, BoxGenerationResponse,
    HingeType, DividerPattern, LivingHingePattern, ManufacturingStage
)


# Advanced box feature schemas

class HingeConfigurationSchema(BaseSchema):
    """Schema for hinge configuration."""
    hinge_type: HingeType = Field(..., description="Type of hinge to create")
    position_x: float = Field(..., description="X position of hinge placement")
    position_y: float = Field(..., description="Y position of hinge placement")
    length: float = Field(..., gt=0, description="Length of the hinge")
    pin_diameter: Optional[float] = Field(None, gt=0, description="Pin diameter for mechanical hinges")
    flex_pattern: Optional[LivingHingePattern] = Field(None, description="Pattern for living hinges")
    material_compensation: float = Field(default=0.1, ge=0, description="Material compensation factor")
    stress_limits: Optional[Dict[str, float]] = Field(None, description="Stress analysis parameters")


class DividerConfigurationSchema(BaseSchema):
    """Schema for divider system configuration."""
    pattern: DividerPattern = Field(..., description="Divider pattern type")
    cell_width: float = Field(..., gt=0, description="Width of individual cells")
    cell_height: float = Field(..., gt=0, description="Height of individual cells")
    wall_thickness: float = Field(..., gt=0, description="Thickness of divider walls")
    grid_rows: int = Field(..., gt=0, description="Number of rows in grid")
    grid_cols: int = Field(..., gt=0, description="Number of columns in grid")
    custom_layout: Optional[Dict[str, Any]] = Field(None, description="Custom layout definition")
    press_fit_tolerance: float = Field(default=0.05, ge=0, description="Press-fit tolerance")
    material_optimization: bool = Field(default=True, description="Enable material usage optimization")


class AssemblyStepSchema(BaseSchema):
    """Schema for individual assembly step."""
    step_number: int = Field(..., gt=0, description="Step sequence number")
    description: str = Field(..., min_length=1, description="Step description")
    parts: List[str] = Field(..., description="Parts required for this step")
    tools_required: List[str] = Field(default=[], description="Tools required for this step")
    estimated_time: float = Field(..., gt=0, description="Estimated time in minutes")
    difficulty: int = Field(..., ge=1, le=5, description="Difficulty level 1-5")
    warnings: List[str] = Field(default=[], description="Safety warnings and cautions")
    visual_guide: Optional[str] = Field(None, description="SVG visual guide content")


class ManufacturingStageSchema(BaseSchema):
    """Schema for manufacturing stage details."""
    stage: ManufacturingStage = Field(..., description="Manufacturing stage")
    description: str = Field(..., description="Stage description")
    tasks: List[str] = Field(..., description="Tasks to complete in this stage")
    estimated_time: float = Field(..., gt=0, description="Estimated time in minutes")
    quality_checks: List[str] = Field(default=[], description="Quality control checks")
    tools_required: List[str] = Field(default=[], description="Tools and equipment required")
    safety_requirements: List[str] = Field(default=[], description="Safety requirements")


class QualityControlPointSchema(BaseSchema):
    """Schema for quality control checkpoint."""
    checkpoint_id: str = Field(..., description="Unique checkpoint identifier")
    stage: ManufacturingStage = Field(..., description="Manufacturing stage")
    measurement_type: str = Field(..., description="Type of measurement or inspection")
    tolerance: float = Field(..., gt=0, description="Tolerance specification")
    test_procedure: str = Field(..., description="Testing procedure description")
    pass_criteria: Dict[str, Any] = Field(..., description="Criteria for passing the test")
    failure_actions: List[str] = Field(..., description="Actions to take if test fails")


class CostAnalysisSchema(BaseSchema):
    """Schema for manufacturing cost analysis."""
    material_cost: float = Field(..., ge=0, description="Material cost in USD")
    labor_cost: float = Field(..., ge=0, description="Labor cost in USD")
    machine_cost: float = Field(..., ge=0, description="Machine operation cost in USD")
    setup_cost: float = Field(..., ge=0, description="Setup cost in USD")
    total_cost: float = Field(..., ge=0, description="Total manufacturing cost in USD")
    estimated_completion_time: float = Field(..., gt=0, description="Total time estimate in minutes")
    cost_breakdown: Dict[str, float] = Field(..., description="Percentage breakdown of costs")


class ManufacturingSequenceSchema(BaseSchema):
    """Schema for complete manufacturing sequence."""
    stages: List[ManufacturingStage] = Field(..., description="Manufacturing stages in order")
    stage_instructions: Dict[str, ManufacturingStageSchema] = Field(
        ..., description="Detailed instructions for each stage"
    )
    total_time_estimate: float = Field(..., gt=0, description="Total manufacturing time in minutes")
    material_requirements: Dict[str, Any] = Field(..., description="Material requirements")
    quality_checkpoints: List[Dict[str, Any]] = Field(..., description="Quality control checkpoints")
    setup_time: float = Field(default=10.0, ge=0, description="Setup time in minutes")


class ProductionScheduleSchema(BaseSchema):
    """Schema for production planning and scheduling."""
    production_id: str = Field(..., description="Unique production identifier")
    estimated_start_time: str = Field(..., description="ISO format start time")
    estimated_completion_time: str = Field(..., description="ISO format completion time")
    priority: int = Field(default=3, ge=1, le=5, description="Production priority 1-5")
    batch_size: int = Field(default=1, gt=0, description="Number of units to produce")
    resource_requirements: Dict[str, Any] = Field(..., description="Required resources")
    dependencies: List[str] = Field(default=[], description="Dependency production IDs")
    status: str = Field(default="scheduled", description="Production status")


# Advanced box generation schemas

class AdvancedBoxGenerationRequest(BoxGenerationRequest):
    """Schema for advanced box generation with sophisticated features."""
    hinge_configurations: Optional[List[HingeConfigurationSchema]] = Field(
        None, description="Hinge system configurations"
    )
    divider_configuration: Optional[DividerConfigurationSchema] = Field(
        None, description="Divider system configuration"
    )
    assembly_instructions_required: bool = Field(
        default=True, description="Generate detailed assembly instructions"
    )
    manufacturing_sequence_required: bool = Field(
        default=True, description="Generate manufacturing sequence"
    )
    quality_control_required: bool = Field(
        default=True, description="Generate quality control procedures"
    )
    cost_analysis_required: bool = Field(
        default=True, description="Generate cost analysis"
    )
    production_planning_required: bool = Field(
        default=False, description="Generate production schedule"
    )
    batch_size: int = Field(default=1, gt=0, description="Production batch size")


class AdvancedBoxGenerationResponse(BoxGenerationResponse):
    """Schema for advanced box generation results."""
    advanced_features: Optional[Dict[str, Any]] = Field(
        None, description="Summary of advanced features included"
    )
    assembly_instructions: Optional[List[AssemblyStepSchema]] = Field(
        None, description="Step-by-step assembly instructions"
    )
    manufacturing_sequence: Optional[ManufacturingSequenceSchema] = Field(
        None, description="Optimized manufacturing sequence"
    )
    quality_control: Optional[List[QualityControlPointSchema]] = Field(
        None, description="Quality control procedures"
    )
    enhanced_svg: Optional[str] = Field(
        None, description="Enhanced SVG with assembly marks and annotations"
    )
    cost_analysis: Optional[CostAnalysisSchema] = Field(
        None, description="Manufacturing cost analysis"
    )
    production_schedule: Optional[ProductionScheduleSchema] = Field(
        None, description="Production planning and scheduling"
    )
    production_ready: bool = Field(
        default=False, description="Whether design is production ready"
    )


# Validation schemas

class AdvancedBoxValidationRequest(BaseSchema):
    """Schema for validating advanced box parameters."""
    basic_parameters: Dict[str, Any] = Field(..., description="Basic box parameters")
    hinge_configurations: Optional[List[HingeConfigurationSchema]] = Field(
        None, description="Hinge configurations to validate"
    )
    divider_configuration: Optional[DividerConfigurationSchema] = Field(
        None, description="Divider configuration to validate"
    )
    stress_analysis_required: bool = Field(
        default=True, description="Perform stress analysis on advanced features"
    )


class AdvancedBoxValidationResponse(BaseSchema):
    """Schema for advanced box validation results."""
    is_valid: bool = Field(..., description="Whether all parameters are valid")
    basic_validation: Dict[str, Any] = Field(..., description="Basic box validation results")
    hinge_validation: Optional[Dict[str, Any]] = Field(
        None, description="Hinge system validation results"
    )
    divider_validation: Optional[Dict[str, Any]] = Field(
        None, description="Divider system validation results"
    )
    stress_analysis: Optional[Dict[str, Any]] = Field(
        None, description="Stress analysis results"
    )
    manufacturing_feasibility: Dict[str, Any] = Field(
        ..., description="Manufacturing feasibility assessment"
    )
    errors: List[str] = Field(default=[], description="Validation errors")
    warnings: List[str] = Field(default=[], description="Validation warnings")
    recommendations: List[str] = Field(default=[], description="Design improvement recommendations")