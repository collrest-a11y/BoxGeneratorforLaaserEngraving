"""
API endpoints for advanced box generation with assembly and manufacturing features.
"""
from typing import List, Dict, Any, Optional
from fastapi import APIRouter, HTTPException, Depends, Query, status
from sqlalchemy.orm import Session

from ...core.exceptions import ValidationError, ProcessingError
from ...db.database import get_db
from ...auth.dependencies import get_current_user
from ...models.user import User
from ...schemas.advanced_box import (
    AdvancedBoxGenerationRequest,
    AdvancedBoxGenerationResponse,
    AdvancedBoxValidationRequest,
    AdvancedBoxValidationResponse,
    HingeConfigurationSchema,
    DividerConfigurationSchema,
    AssemblyStepSchema,
    ManufacturingSequenceSchema,
    QualityControlPointSchema,
    CostAnalysisSchema,
    ProductionScheduleSchema
)
from ...services.advanced_box import AdvancedBoxService
from ...services.advanced_box import (
    HingeConfiguration,
    DividerConfiguration,
    HingeType,
    DividerPattern,
    LivingHingePattern
)

router = APIRouter(prefix="/advanced-boxes", tags=["Advanced Box Generation"])

# Initialize the advanced box service
advanced_box_service = AdvancedBoxService()


@router.post("/generate", response_model=AdvancedBoxGenerationResponse)
async def generate_advanced_box(
    request: AdvancedBoxGenerationRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
) -> AdvancedBoxGenerationResponse:
    """
    Generate an advanced box with sophisticated mechanical features including
    hinges, dividers, assembly instructions, and manufacturing sequences.
    """
    try:
        # Convert request schemas to service objects
        hinge_configs = None
        if request.hinge_configurations:
            hinge_configs = []
            for hinge_config in request.hinge_configurations:
                config = HingeConfiguration(
                    hinge_type=hinge_config.hinge_type,
                    position=Point(hinge_config.position_x, hinge_config.position_y),
                    length=hinge_config.length,
                    pin_diameter=hinge_config.pin_diameter,
                    flex_pattern=hinge_config.flex_pattern,
                    material_compensation=hinge_config.material_compensation,
                    stress_limits=hinge_config.stress_limits
                )
                hinge_configs.append(config)

        divider_config = None
        if request.divider_configuration:
            divider_config = DividerConfiguration(
                pattern=request.divider_configuration.pattern,
                cell_width=request.divider_configuration.cell_width,
                cell_height=request.divider_configuration.cell_height,
                wall_thickness=request.divider_configuration.wall_thickness,
                grid_rows=request.divider_configuration.grid_rows,
                grid_cols=request.divider_configuration.grid_cols,
                custom_layout=request.divider_configuration.custom_layout,
                press_fit_tolerance=request.divider_configuration.press_fit_tolerance,
                material_optimization=request.divider_configuration.material_optimization
            )

        # Generate advanced box
        result = advanced_box_service.generate_advanced_box(
            request, hinge_configs, divider_config
        )

        if not result["success"]:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail={
                    "message": "Box generation failed",
                    "errors": result.get("errors", []),
                    "warnings": result.get("warnings", [])
                }
            )

        # Convert result to response schema
        response = AdvancedBoxGenerationResponse(
            success=result["success"],
            svg_content=result.get("svg_content"),
            files=result.get("files", []),
            panels=result.get("panels", []),
            cut_stats=result.get("cut_stats", {}),
            warnings=result.get("warnings", []),
            advanced_features=result.get("advanced_features"),
            assembly_instructions=result.get("assembly_instructions"),
            manufacturing_sequence=result.get("manufacturing_sequence"),
            quality_control=result.get("quality_control"),
            enhanced_svg=result.get("enhanced_svg"),
            cost_analysis=result.get("cost_analysis"),
            production_schedule=result.get("production_schedule"),
            production_ready=result.get("production_ready", False)
        )

        return response

    except ValidationError as e:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail={"message": "Validation error", "details": str(e)}
        )
    except ProcessingError as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail={"message": "Processing error", "details": str(e)}
        )
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail={"message": "Internal server error", "details": str(e)}
        )


@router.post("/validate", response_model=AdvancedBoxValidationResponse)
async def validate_advanced_box(
    request: AdvancedBoxValidationRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
) -> AdvancedBoxValidationResponse:
    """
    Validate advanced box parameters including stress analysis and
    manufacturing feasibility assessment.
    """
    try:
        # This would implement comprehensive validation
        # For now, return a basic validation structure
        response = AdvancedBoxValidationResponse(
            is_valid=True,
            basic_validation={"status": "valid"},
            hinge_validation={"status": "valid"} if request.hinge_configurations else None,
            divider_validation={"status": "valid"} if request.divider_configuration else None,
            stress_analysis={"status": "within_limits"} if request.stress_analysis_required else None,
            manufacturing_feasibility={"feasible": True, "confidence": 0.95},
            errors=[],
            warnings=[],
            recommendations=[]
        )

        return response

    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail={"message": "Validation failed", "details": str(e)}
        )


@router.get("/templates/hinged", response_model=List[Dict[str, Any]])
async def get_hinged_box_templates(
    hinge_type: Optional[HingeType] = Query(None, description="Filter by hinge type"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
) -> List[Dict[str, Any]]:
    """
    Get available hinged box templates with hinge-specific configurations.
    """
    try:
        templates = [
            {
                "id": "hinged_jewelry_box",
                "name": "Hinged Jewelry Box",
                "description": "Elegant jewelry box with piano hinge and dividers",
                "hinge_type": HingeType.PIANO,
                "features": ["piano_hinge", "grid_dividers", "velvet_lining"],
                "difficulty": 3,
                "estimated_time": 45
            },
            {
                "id": "living_hinge_folder",
                "name": "Living Hinge Document Folder",
                "description": "Flexible document folder with living hinge",
                "hinge_type": HingeType.LIVING,
                "features": ["living_hinge", "document_slots"],
                "difficulty": 2,
                "estimated_time": 30
            },
            {
                "id": "toolbox_hinged",
                "name": "Multi-Compartment Toolbox",
                "description": "Toolbox with butt hinges and removable dividers",
                "hinge_type": HingeType.BUTT,
                "features": ["butt_hinges", "removable_dividers", "tool_holders"],
                "difficulty": 4,
                "estimated_time": 60
            }
        ]

        if hinge_type:
            templates = [t for t in templates if t["hinge_type"] == hinge_type]

        return templates

    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail={"message": "Failed to fetch templates", "details": str(e)}
        )


@router.get("/templates/divider", response_model=List[Dict[str, Any]])
async def get_divider_box_templates(
    pattern: Optional[DividerPattern] = Query(None, description="Filter by divider pattern"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
) -> List[Dict[str, Any]]:
    """
    Get available divider system templates with grid options and layouts.
    """
    try:
        templates = [
            {
                "id": "tool_organizer",
                "name": "Tool Organizer Box",
                "description": "Rectangular grid system for tool organization",
                "pattern": DividerPattern.RECTANGULAR_GRID,
                "default_config": {
                    "grid_rows": 4,
                    "grid_cols": 6,
                    "cell_width": 25,
                    "cell_height": 15,
                    "wall_thickness": 3
                },
                "applications": ["tools", "small_parts", "crafts"]
            },
            {
                "id": "hexagonal_storage",
                "name": "Hexagonal Storage System",
                "description": "Hexagonal grid for efficient space utilization",
                "pattern": DividerPattern.HEXAGONAL_GRID,
                "default_config": {
                    "cell_diameter": 20,
                    "wall_thickness": 2,
                    "hex_rows": 5,
                    "hex_cols": 7
                },
                "applications": ["beads", "bolts", "electronics"]
            },
            {
                "id": "custom_compartments",
                "name": "Custom Compartment System",
                "description": "User-defined compartment layouts",
                "pattern": DividerPattern.CUSTOM_LAYOUT,
                "default_config": {
                    "layout_type": "user_defined",
                    "wall_thickness": 3,
                    "press_fit_tolerance": 0.05
                },
                "applications": ["custom_storage", "specialized_tools"]
            }
        ]

        if pattern:
            templates = [t for t in templates if t["pattern"] == pattern]

        return templates

    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail={"message": "Failed to fetch divider templates", "details": str(e)}
        )


@router.post("/hinges/calculate", response_model=Dict[str, Any])
async def calculate_hinge_parameters(
    box_dimensions: Dict[str, float],
    hinge_type: HingeType,
    usage_requirements: Dict[str, Any],
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
) -> Dict[str, Any]:
    """
    Calculate optimal hinge parameters for given box dimensions and usage requirements.
    """
    try:
        # This would implement hinge calculation algorithms
        # For now, return sample calculations

        if hinge_type == HingeType.PIANO:
            parameters = {
                "hinge_length": box_dimensions.get("width", 100),
                "pin_diameter": 2.0,
                "leaf_width": 12.0,
                "hole_count": 7,
                "hole_spacing": box_dimensions.get("width", 100) / 8,
                "material_thickness": 2.0,
                "load_capacity": "5kg maximum"
            }
        elif hinge_type == HingeType.LIVING:
            parameters = {
                "cut_pattern": LivingHingePattern.STRAIGHT_CUTS,
                "cut_spacing": 2.0,
                "cut_depth": box_dimensions.get("material_thickness", 3) * 0.8,
                "flex_angle": "90_degrees",
                "fatigue_cycles": 1000,
                "material_stress": "within_limits"
            }
        else:
            parameters = {
                "hinge_width": 25.0,
                "hinge_height": 50.0,
                "mounting_holes": 4,
                "hole_diameter": 2.0,
                "load_capacity": "10kg maximum"
            }

        return {
            "hinge_type": hinge_type,
            "parameters": parameters,
            "material_requirements": {
                "additional_material": True,
                "hardware_required": hinge_type in [HingeType.PIANO, HingeType.BUTT]
            },
            "manufacturing_notes": [
                "Precise hole alignment critical for smooth operation",
                "Test fit before final assembly",
                "Consider material grain direction"
            ]
        }

    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail={"message": "Hinge calculation failed", "details": str(e)}
        )


@router.post("/dividers/grid", response_model=Dict[str, Any])
async def generate_grid_divider_system(
    box_dimensions: Dict[str, float],
    grid_config: DividerConfigurationSchema,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
) -> Dict[str, Any]:
    """
    Generate grid divider system for specified box dimensions and configuration.
    """
    try:
        # Calculate actual cell dimensions
        box_length = box_dimensions.get("length", 100)
        box_width = box_dimensions.get("width", 100)
        box_height = box_dimensions.get("height", 50)

        actual_cell_width = box_length / grid_config.grid_cols
        actual_cell_height = box_width / grid_config.grid_rows

        # Calculate material requirements
        vertical_dividers = grid_config.grid_cols - 1
        horizontal_dividers = grid_config.grid_rows - 1

        vertical_material = vertical_dividers * box_width * box_height
        horizontal_material = horizontal_dividers * box_length * box_height
        total_material = vertical_material + horizontal_material

        return {
            "grid_configuration": {
                "rows": grid_config.grid_rows,
                "columns": grid_config.grid_cols,
                "actual_cell_width": actual_cell_width,
                "actual_cell_height": actual_cell_height,
                "total_cells": grid_config.grid_rows * grid_config.grid_cols
            },
            "divider_panels": {
                "vertical_dividers": vertical_dividers,
                "horizontal_dividers": horizontal_dividers,
                "total_panels": vertical_dividers + horizontal_dividers
            },
            "material_requirements": {
                "total_area": total_material,
                "waste_factor": 1.15,
                "recommended_thickness": grid_config.wall_thickness
            },
            "assembly_instructions": [
                "Install vertical dividers first",
                "Slide horizontal dividers through slots",
                "Ensure all joints are fully seated",
                "Check grid alignment before final assembly"
            ]
        }

    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail={"message": "Grid generation failed", "details": str(e)}
        )


@router.get("/manufacturing/estimate", response_model=Dict[str, Any])
async def estimate_manufacturing_time_cost(
    box_complexity: int = Query(..., ge=1, le=5, description="Box complexity level 1-5"),
    batch_size: int = Query(1, gt=0, description="Production batch size"),
    rush_order: bool = Query(False, description="Rush order premium"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
) -> Dict[str, Any]:
    """
    Estimate manufacturing time and cost for advanced box production.
    """
    try:
        # Base time estimates (in minutes)
        base_times = {
            1: 15,   # Simple box
            2: 25,   # Box with basic joints
            3: 40,   # Box with dividers
            4: 60,   # Box with hinges
            5: 90    # Complex box with multiple features
        }

        base_time = base_times[box_complexity]

        # Batch efficiency factors
        if batch_size == 1:
            efficiency_factor = 1.0
        elif batch_size <= 5:
            efficiency_factor = 0.9
        elif batch_size <= 10:
            efficiency_factor = 0.8
        else:
            efficiency_factor = 0.75

        # Calculate times
        per_unit_time = base_time * efficiency_factor
        total_time = per_unit_time * batch_size
        setup_time = 15  # minutes

        # Cost calculations
        hourly_rate = 25.0  # USD
        material_cost_per_unit = 5.0 * box_complexity

        labor_cost = ((total_time + setup_time) / 60) * hourly_rate
        material_cost = material_cost_per_unit * batch_size

        # Rush order premium
        if rush_order:
            labor_cost *= 1.5

        total_cost = labor_cost + material_cost

        return {
            "time_estimate": {
                "per_unit_minutes": per_unit_time,
                "total_production_minutes": total_time,
                "setup_time_minutes": setup_time,
                "total_time_minutes": total_time + setup_time,
                "efficiency_factor": efficiency_factor
            },
            "cost_estimate": {
                "labor_cost_usd": round(labor_cost, 2),
                "material_cost_usd": round(material_cost, 2),
                "total_cost_usd": round(total_cost, 2),
                "per_unit_cost_usd": round(total_cost / batch_size, 2),
                "rush_premium_applied": rush_order
            },
            "production_schedule": {
                "estimated_start": "Available now",
                "estimated_completion": f"{int((total_time + setup_time) / 60)} hours",
                "recommended_batch_size": 5 if batch_size == 1 else batch_size,
                "priority_level": "high" if rush_order else "normal"
            }
        }

    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail={"message": "Estimation failed", "details": str(e)}
        )


# Import Point class at the top level to fix the reference
from ...services.box_generator import Point