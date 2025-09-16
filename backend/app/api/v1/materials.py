"""
API endpoints for material management and laser calculations.
"""
from typing import List, Optional, Dict, Any
from fastapi import APIRouter, Depends, HTTPException, Query, Path, BackgroundTasks
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, and_, or_, func
from sqlalchemy.orm import selectinload

from ...core.exceptions import ValidationError, NotFoundError
from ...db.database import get_db
from ...auth.dependencies import get_current_user
from ...models.user import User
from ...models.material import (
    Material, CuttingParameter, EngravingParameter,
    LaserMachine, MaterialCalibration
)
from ...schemas.material import (
    MaterialCreate, MaterialUpdate, Material as MaterialSchema,
    MaterialWithParameters, CuttingParameterCreate, CuttingParameterUpdate,
    CuttingParameter as CuttingParameterSchema, EngravingParameterCreate,
    EngravingParameterUpdate, EngravingParameter as EngravingParameterSchema,
    LaserMachineCreate, LaserMachineUpdate, LaserMachine as LaserMachineSchema,
    MaterialCalibrationCreate, MaterialCalibrationUpdate,
    MaterialCalibration as MaterialCalibrationSchema, CalculationRequest,
    CalculationResponse, MaterialCategory, OptimizationTarget
)
from ...schemas.base import PaginatedResponse, MessageResponse
from ...services.laser_calculator import LaserCalculatorService
from ...services.material_database_seeder import seed_material_database
from ...services.material_calibration_service import MaterialCalibrationService

router = APIRouter(prefix="/materials", tags=["Materials"])


# Material CRUD endpoints
@router.get("/", response_model=PaginatedResponse[MaterialSchema])
async def list_materials(
    skip: int = Query(0, ge=0, description="Number of materials to skip"),
    limit: int = Query(20, ge=1, le=100, description="Number of materials to return"),
    category: Optional[MaterialCategory] = Query(None, description="Filter by material category"),
    search: Optional[str] = Query(None, description="Search materials by name"),
    include_custom: bool = Query(True, description="Include custom user materials"),
    db: AsyncSession = Depends(get_db),
    current_user: Optional[User] = Depends(get_current_user)
) -> PaginatedResponse[MaterialSchema]:
    """
    Retrieve a paginated list of materials.

    - **skip**: Number of materials to skip (for pagination)
    - **limit**: Maximum number of materials to return
    - **category**: Filter by material category
    - **search**: Search materials by name (case-insensitive)
    - **include_custom**: Whether to include custom user materials
    """
    query = select(Material).where(Material.is_active == True)

    # Apply filters
    if category:
        query = query.where(Material.category == category)

    if search:
        query = query.where(Material.name.ilike(f"%{search}%"))

    if not include_custom:
        query = query.where(Material.is_custom == False)
    elif current_user:
        # Include public materials and user's custom materials
        query = query.where(
            or_(
                Material.is_custom == False,
                Material.created_by == current_user.id
            )
        )

    # Get total count
    count_query = select(func.count()).select_from(query.subquery())
    total = await db.scalar(count_query)

    # Apply pagination and execute
    query = query.offset(skip).limit(limit).order_by(Material.name)
    result = await db.execute(query)
    materials = result.scalars().all()

    return PaginatedResponse(
        items=[MaterialSchema.model_validate(material) for material in materials],
        total=total,
        page=skip // limit + 1,
        size=limit,
        pages=(total + limit - 1) // limit
    )


@router.get("/{material_id}", response_model=MaterialWithParameters)
async def get_material(
    material_id: int = Path(..., description="Material ID"),
    db: AsyncSession = Depends(get_db),
    current_user: Optional[User] = Depends(get_current_user)
) -> MaterialWithParameters:
    """
    Get a specific material with its cutting and engraving parameters.

    - **material_id**: The ID of the material to retrieve
    """
    query = select(Material).options(
        selectinload(Material.cutting_parameters),
        selectinload(Material.engraving_parameters)
    ).where(Material.id == material_id, Material.is_active == True)

    result = await db.execute(query)
    material = result.scalar_one_or_none()

    if not material:
        raise NotFoundError("Material not found")

    # Check access for custom materials
    if material.is_custom and current_user:
        if material.created_by != current_user.id:
            raise HTTPException(status_code=403, detail="Access denied to custom material")

    return MaterialWithParameters.model_validate(material)


@router.post("/", response_model=MaterialSchema)
async def create_material(
    material_data: MaterialCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user)
) -> MaterialSchema:
    """
    Create a new custom material.

    Requires authentication. The material will be marked as custom and
    associated with the current user.
    """
    # Check for duplicate names
    existing = await db.scalar(
        select(Material).where(Material.name == material_data.name)
    )
    if existing:
        raise ValidationError("Material with this name already exists")

    material = Material(
        **material_data.model_dump(exclude={"is_custom", "created_by"}),
        is_custom=True,
        created_by=current_user.id
    )

    db.add(material)
    await db.commit()
    await db.refresh(material)

    return MaterialSchema.model_validate(material)


@router.put("/{material_id}", response_model=MaterialSchema)
async def update_material(
    material_id: int,
    material_data: MaterialUpdate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user)
) -> MaterialSchema:
    """
    Update a custom material.

    Only the creator of a custom material can update it.
    Built-in materials cannot be updated.
    """
    material = await db.scalar(
        select(Material).where(Material.id == material_id, Material.is_active == True)
    )

    if not material:
        raise NotFoundError("Material not found")

    if not material.is_custom:
        raise ValidationError("Cannot update built-in materials")

    if material.created_by != current_user.id:
        raise HTTPException(status_code=403, detail="Can only update your own materials")

    # Update fields
    update_data = material_data.model_dump(exclude_unset=True)
    for field, value in update_data.items():
        setattr(material, field, value)

    await db.commit()
    await db.refresh(material)

    return MaterialSchema.model_validate(material)


@router.delete("/{material_id}")
async def delete_material(
    material_id: int,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user)
) -> MessageResponse:
    """
    Delete a custom material.

    Only the creator of a custom material can delete it.
    Built-in materials cannot be deleted.
    """
    material = await db.scalar(
        select(Material).where(Material.id == material_id, Material.is_active == True)
    )

    if not material:
        raise NotFoundError("Material not found")

    if not material.is_custom:
        raise ValidationError("Cannot delete built-in materials")

    if material.created_by != current_user.id:
        raise HTTPException(status_code=403, detail="Can only delete your own materials")

    material.is_active = False
    await db.commit()

    return MessageResponse(message="Material deleted successfully")


# Cutting parameter endpoints
@router.get("/{material_id}/cutting-parameters", response_model=List[CuttingParameterSchema])
async def get_cutting_parameters(
    material_id: int,
    db: AsyncSession = Depends(get_db)
) -> List[CuttingParameterSchema]:
    """Get all cutting parameters for a material."""
    query = select(CuttingParameter).where(
        CuttingParameter.material_id == material_id
    ).order_by(CuttingParameter.thickness_min)

    result = await db.execute(query)
    parameters = result.scalars().all()

    return [CuttingParameterSchema.model_validate(param) for param in parameters]


@router.post("/{material_id}/cutting-parameters", response_model=CuttingParameterSchema)
async def create_cutting_parameter(
    material_id: int,
    parameter_data: CuttingParameterCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user)
) -> CuttingParameterSchema:
    """Create a new cutting parameter for a material."""
    # Verify material exists and user has access
    material = await db.scalar(
        select(Material).where(Material.id == material_id, Material.is_active == True)
    )

    if not material:
        raise NotFoundError("Material not found")

    if material.is_custom and material.created_by != current_user.id:
        raise HTTPException(status_code=403, detail="Access denied")

    parameter = CuttingParameter(
        **parameter_data.model_dump(exclude={"material_id"}),
        material_id=material_id,
        tested_by=current_user.id
    )

    db.add(parameter)
    await db.commit()
    await db.refresh(parameter)

    return CuttingParameterSchema.model_validate(parameter)


# Engraving parameter endpoints
@router.get("/{material_id}/engraving-parameters", response_model=List[EngravingParameterSchema])
async def get_engraving_parameters(
    material_id: int,
    db: AsyncSession = Depends(get_db)
) -> List[EngravingParameterSchema]:
    """Get all engraving parameters for a material."""
    query = select(EngravingParameter).where(
        EngravingParameter.material_id == material_id
    ).order_by(EngravingParameter.depth_target)

    result = await db.execute(query)
    parameters = result.scalars().all()

    return [EngravingParameterSchema.model_validate(param) for param in parameters]


@router.post("/{material_id}/engraving-parameters", response_model=EngravingParameterSchema)
async def create_engraving_parameter(
    material_id: int,
    parameter_data: EngravingParameterCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user)
) -> EngravingParameterSchema:
    """Create a new engraving parameter for a material."""
    # Verify material exists and user has access
    material = await db.scalar(
        select(Material).where(Material.id == material_id, Material.is_active == True)
    )

    if not material:
        raise NotFoundError("Material not found")

    if material.is_custom and material.created_by != current_user.id:
        raise HTTPException(status_code=403, detail="Access denied")

    parameter = EngravingParameter(
        **parameter_data.model_dump(exclude={"material_id"}),
        material_id=material_id,
        tested_by=current_user.id
    )

    db.add(parameter)
    await db.commit()
    await db.refresh(parameter)

    return EngravingParameterSchema.model_validate(parameter)


# Laser calculation endpoints
@router.post("/calculate", response_model=CalculationResponse)
async def calculate_laser_parameters(
    request: CalculationRequest,
    db: AsyncSession = Depends(get_db),
    current_user: Optional[User] = Depends(get_current_user)
) -> CalculationResponse:
    """
    Calculate optimal laser parameters for cutting or engraving.

    This endpoint provides scientifically-based laser parameter recommendations
    based on material properties, thickness, and optimization preferences.

    - **material_id**: ID of the material to use
    - **thickness**: Material thickness in millimeters
    - **operation_type**: Either 'cutting' or 'engraving'
    - **target_depth**: Required for engraving operations (depth in mm)
    - **quality_priority**: Optimization target (speed, quality, or balanced)
    - **machine_id**: Optional laser machine ID for machine-specific optimization
    """
    calculator = LaserCalculatorService(db)

    try:
        user_id = current_user.id if current_user else None
        result = await calculator.calculate_parameters(request, user_id)
        return result
    except ValueError as e:
        raise ValidationError(str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Calculation error: {str(e)}")


@router.post("/calculate/multi-pass", response_model=Dict[str, Any])
async def calculate_multi_pass_strategy(
    material_id: int,
    thickness: float = Query(..., gt=0, description="Material thickness in mm"),
    max_single_pass: float = Query(6.0, gt=0, description="Maximum single pass thickness"),
    db: AsyncSession = Depends(get_db)
) -> Dict[str, Any]:
    """
    Calculate optimal multi-pass cutting strategy for thick materials.

    Provides recommendations for cutting thick materials using multiple passes
    with appropriate cooling times and power distribution.
    """
    calculator = LaserCalculatorService(db)

    try:
        strategy = await calculator.calculate_multi_pass_strategy(
            material_id, thickness, max_single_pass
        )
        return strategy
    except ValueError as e:
        raise ValidationError(str(e))


@router.post("/calculate/sequence", response_model=List[Dict[str, Any]])
async def optimize_cutting_sequence(
    material_id: int,
    cut_paths: List[Dict[str, Any]],
    db: AsyncSession = Depends(get_db)
) -> List[Dict[str, Any]]:
    """
    Optimize cutting sequence for heat management and quality.

    Takes a list of cutting paths and reorders them to minimize thermal
    effects and improve overall cutting quality.
    """
    calculator = LaserCalculatorService(db)

    try:
        optimized_sequence = await calculator.optimize_cutting_sequence(
            cut_paths, material_id
        )
        return optimized_sequence
    except ValueError as e:
        raise ValidationError(str(e))


@router.get("/calculate/cost", response_model=Dict[str, Any])
async def estimate_material_cost(
    material_id: int,
    area_used: float = Query(..., gt=0, description="Area used in mm²"),
    waste_factor: float = Query(1.2, gt=1.0, le=3.0, description="Waste factor"),
    db: AsyncSession = Depends(get_db)
) -> Dict[str, Any]:
    """
    Estimate material cost for a cutting job.

    Calculates the estimated cost based on material area usage,
    waste factor, and material pricing.
    """
    calculator = LaserCalculatorService(db)

    try:
        cost = await calculator.estimate_material_cost(
            material_id, area_used, waste_factor
        )

        if cost is None:
            return {
                "cost_available": False,
                "message": "Cost data not available for this material"
            }

        return {
            "cost_available": True,
            "estimated_cost": cost,
            "area_used": area_used,
            "waste_factor": waste_factor,
            "currency": "USD"  # Could be configurable
        }
    except ValueError as e:
        raise ValidationError(str(e))


# Laser machine endpoints
@router.get("/machines", response_model=List[LaserMachineSchema])
async def list_laser_machines(
    db: AsyncSession = Depends(get_db),
    current_user: Optional[User] = Depends(get_current_user)
) -> List[LaserMachineSchema]:
    """List available laser machines."""
    query = select(LaserMachine).where(LaserMachine.is_active == True)

    if current_user:
        # Include public machines and user's machines
        query = query.where(
            or_(
                LaserMachine.user_id.is_(None),
                LaserMachine.user_id == current_user.id
            )
        )
    else:
        # Only public machines for anonymous users
        query = query.where(LaserMachine.user_id.is_(None))

    result = await db.execute(query)
    machines = result.scalars().all()

    return [LaserMachineSchema.model_validate(machine) for machine in machines]


@router.post("/machines", response_model=LaserMachineSchema)
async def create_laser_machine(
    machine_data: LaserMachineCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user)
) -> LaserMachineSchema:
    """Create a new laser machine profile."""
    machine = LaserMachine(
        **machine_data.model_dump(exclude={"user_id"}),
        user_id=current_user.id
    )

    db.add(machine)
    await db.commit()
    await db.refresh(machine)

    return LaserMachineSchema.model_validate(machine)


# Material calibration endpoints
@router.get("/{material_id}/calibrations", response_model=List[MaterialCalibrationSchema])
async def get_material_calibrations(
    material_id: int,
    db: AsyncSession = Depends(get_db),
    current_user: Optional[User] = Depends(get_current_user)
) -> List[MaterialCalibrationSchema]:
    """Get calibration data for a material."""
    query = select(MaterialCalibration).where(
        MaterialCalibration.material_id == material_id
    )

    if current_user:
        # Include verified calibrations and user's own calibrations
        query = query.where(
            or_(
                MaterialCalibration.verified_by_admin == True,
                MaterialCalibration.user_id == current_user.id
            )
        )
    else:
        # Only verified calibrations for anonymous users
        query = query.where(MaterialCalibration.verified_by_admin == True)

    query = query.order_by(MaterialCalibration.created_at.desc())

    result = await db.execute(query)
    calibrations = result.scalars().all()

    return [MaterialCalibrationSchema.model_validate(cal) for cal in calibrations]


@router.post("/{material_id}/calibrations", response_model=MaterialCalibrationSchema)
async def create_material_calibration(
    material_id: int,
    calibration_data: MaterialCalibrationCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user)
) -> MaterialCalibrationSchema:
    """Submit calibration data for a material."""
    # Verify material exists
    material = await db.scalar(
        select(Material).where(Material.id == material_id, Material.is_active == True)
    )

    if not material:
        raise NotFoundError("Material not found")

    calibration = MaterialCalibration(
        **calibration_data.model_dump(exclude={"material_id", "user_id"}),
        material_id=material_id,
        user_id=current_user.id
    )

    db.add(calibration)
    await db.commit()
    await db.refresh(calibration)

    return MaterialCalibrationSchema.model_validate(calibration)


# Database seeding endpoint (admin only)
@router.post("/seed-database")
async def seed_material_database_endpoint(
    background_tasks: BackgroundTasks,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user)
) -> MessageResponse:
    """
    Seed the material database with comprehensive material data.

    This endpoint should only be used during initial setup or when
    adding new material categories. It requires admin privileges.
    """
    # TODO: Add admin check when admin system is implemented
    # For now, any authenticated user can seed (development only)

    try:
        result = await seed_material_database(db)
        return MessageResponse(
            message=f"Database seeded successfully. Added {result['total_materials']} materials."
        )
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Seeding failed: {str(e)}")


@router.get("/categories", response_model=List[str])
async def get_material_categories() -> List[str]:
    """Get list of available material categories."""
    return [category.value for category in MaterialCategory]


@router.get("/optimization-targets", response_model=List[str])
async def get_optimization_targets() -> List[str]:
    """Get list of available optimization targets."""
    return [target.value for target in OptimizationTarget]