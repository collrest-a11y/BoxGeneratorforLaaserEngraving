"""
Box generation and management API endpoints.
"""
from typing import Annotated, List, Optional
from fastapi import APIRouter, Depends, HTTPException, status, Query, Response
from fastapi.responses import StreamingResponse
from sqlalchemy.ext.asyncio import AsyncSession
import io

from ...db.database import get_db
from ...auth.dependencies import CurrentUser
from ...services.box_generator import BoxGeneratorService
from ...services.box_template import BoxTemplateService
from ...models.box import BoxDesign, BoxTemplate
from ...schemas.box import (
    # Box design schemas
    BoxDesignCreate,
    BoxDesignUpdate,
    BoxDesignResponse,
    # Box generation schemas
    BoxGenerationRequest,
    BoxGenerationResponse,
    BoxValidationRequest,
    BoxValidationResponse,
    BoxPreviewRequest,
    BoxPreviewResponse,
    # Template schemas
    BoxTemplateCreate,
    BoxTemplateUpdate,
    BoxTemplateResponse,
    # Panel schemas
    BoxPanelCreate,
    BoxPanelResponse,
    BoxFileResponse,
)
from ...schemas.base import MessageResponse, PaginatedResponse


router = APIRouter(prefix="/boxes", tags=["Box Generation"])


# Box Design Management Endpoints

@router.post("/designs", response_model=BoxDesignResponse, status_code=status.HTTP_201_CREATED)
async def create_box_design(
    design_data: BoxDesignCreate,
    current_user: CurrentUser,
    db: Annotated[AsyncSession, Depends(get_db)]
) -> BoxDesignResponse:
    """
    Create a new box design.

    Creates a new box design with the specified parameters.
    Can be based on an existing template or created from scratch.
    """
    # Validate template if specified
    if design_data.template_id:
        template_service = BoxTemplateService(db)
        template = await template_service.get_template(design_data.template_id)
        if not template or (not template.is_public and template.created_by_id != current_user.id):
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Template not found or not accessible"
            )

    # Create the design
    design = BoxDesign(
        name=design_data.name,
        description=design_data.description,
        created_by_id=current_user.id,
        project_id=design_data.project_id,
        template_id=design_data.template_id,
        length=design_data.length,
        width=design_data.width,
        height=design_data.height,
        thickness=design_data.thickness,
        unit=design_data.unit,
        joint_type=design_data.joint_type,
        finger_width=design_data.finger_width,
        kerf_width=design_data.kerf_width,
        margin=design_data.margin,
        custom_parameters=design_data.custom_parameters,
    )

    db.add(design)
    await db.commit()
    await db.refresh(design)

    return BoxDesignResponse.model_validate(design)


@router.get("/designs", response_model=PaginatedResponse)
async def list_box_designs(
    current_user: CurrentUser,
    db: Annotated[AsyncSession, Depends(get_db)],
    project_id: Optional[int] = Query(None, description="Filter by project ID"),
    template_id: Optional[int] = Query(None, description="Filter by template ID"),
    page: int = Query(1, ge=1, description="Page number"),
    page_size: int = Query(20, ge=1, le=100, description="Items per page"),
) -> PaginatedResponse:
    """
    List user's box designs with optional filtering.

    Returns a paginated list of box designs created by the current user.
    """
    from sqlalchemy import select, and_

    # Build query with filters
    conditions = [BoxDesign.created_by_id == current_user.id]

    if project_id:
        conditions.append(BoxDesign.project_id == project_id)
    if template_id:
        conditions.append(BoxDesign.template_id == template_id)

    # Get total count
    count_query = select(BoxDesign).where(and_(*conditions))
    count_result = await db.execute(count_query)
    total = len(count_result.scalars().all())

    # Get paginated results
    query = select(BoxDesign).where(and_(*conditions))
    query = query.offset((page - 1) * page_size).limit(page_size)
    query = query.order_by(BoxDesign.updated_at.desc())

    result = await db.execute(query)
    designs = result.scalars().all()

    return PaginatedResponse.create(
        items=[BoxDesignResponse.model_validate(design) for design in designs],
        total=total,
        page=page,
        page_size=page_size
    )


@router.get("/designs/{design_id}", response_model=BoxDesignResponse)
async def get_box_design(
    design_id: int,
    current_user: CurrentUser,
    db: Annotated[AsyncSession, Depends(get_db)]
) -> BoxDesignResponse:
    """Get a specific box design by ID."""
    from sqlalchemy import select

    result = await db.execute(
        select(BoxDesign).where(
            BoxDesign.id == design_id,
            BoxDesign.created_by_id == current_user.id
        )
    )
    design = result.scalar_one_or_none()

    if not design:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Box design not found"
        )

    return BoxDesignResponse.model_validate(design)


@router.put("/designs/{design_id}", response_model=BoxDesignResponse)
async def update_box_design(
    design_id: int,
    design_data: BoxDesignUpdate,
    current_user: CurrentUser,
    db: Annotated[AsyncSession, Depends(get_db)]
) -> BoxDesignResponse:
    """Update an existing box design."""
    from sqlalchemy import select

    result = await db.execute(
        select(BoxDesign).where(
            BoxDesign.id == design_id,
            BoxDesign.created_by_id == current_user.id
        )
    )
    design = result.scalar_one_or_none()

    if not design:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Box design not found"
        )

    # Apply updates
    update_data = design_data.model_dump(exclude_unset=True)
    for field, value in update_data.items():
        setattr(design, field, value)

    await db.commit()
    await db.refresh(design)

    return BoxDesignResponse.model_validate(design)


@router.delete("/designs/{design_id}", response_model=MessageResponse)
async def delete_box_design(
    design_id: int,
    current_user: CurrentUser,
    db: Annotated[AsyncSession, Depends(get_db)]
) -> MessageResponse:
    """Delete a box design."""
    from sqlalchemy import select

    result = await db.execute(
        select(BoxDesign).where(
            BoxDesign.id == design_id,
            BoxDesign.created_by_id == current_user.id
        )
    )
    design = result.scalar_one_or_none()

    if not design:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Box design not found"
        )

    await db.delete(design)
    await db.commit()

    return MessageResponse(message="Box design deleted successfully")


# Box Generation Endpoints

@router.post("/generate", response_model=BoxGenerationResponse)
async def generate_box(
    generation_request: BoxGenerationRequest,
    current_user: CurrentUser,
) -> BoxGenerationResponse:
    """
    Generate a box design without saving it.

    Creates SVG and other output files based on the provided parameters.
    This is useful for quick previews and testing different configurations.
    """
    generator = BoxGeneratorService()

    try:
        result = generator.generate_box(generation_request)
        return BoxGenerationResponse(**result)
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Box generation failed: {str(e)}"
        )


@router.post("/validate", response_model=BoxValidationResponse)
async def validate_box_parameters(
    validation_request: BoxValidationRequest,
    current_user: CurrentUser,
) -> BoxValidationResponse:
    """
    Validate box parameters without generating the design.

    Checks for geometric constraints, material compatibility,
    and provides warnings about potential issues.
    """
    generator = BoxGeneratorService()

    try:
        result = generator.validate_parameters(validation_request)
        return BoxValidationResponse(**result)
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Validation failed: {str(e)}"
        )


@router.post("/preview", response_model=BoxPreviewResponse)
async def generate_box_preview(
    preview_request: BoxPreviewRequest,
    current_user: CurrentUser,
) -> BoxPreviewResponse:
    """
    Generate preview data for real-time visualization.

    Returns lightweight preview data including 2D SVG and 3D mesh data
    for immediate rendering in the frontend.
    """
    generator = BoxGeneratorService()

    try:
        result = generator.generate_preview(preview_request)
        return BoxPreviewResponse(**result)
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Preview generation failed: {str(e)}"
        )


@router.post("/designs/{design_id}/generate", response_model=BoxGenerationResponse)
async def generate_from_design(
    design_id: int,
    current_user: CurrentUser,
    db: Annotated[AsyncSession, Depends(get_db)],
    export_formats: List[str] = Query(["svg"], description="Export formats"),
    optimization_level: int = Query(1, ge=0, le=3, description="Optimization level"),
) -> BoxGenerationResponse:
    """
    Generate box files from a saved design.

    Uses the parameters from a saved design to generate output files.
    Results can be saved to the design for future reference.
    """
    from sqlalchemy import select

    # Get the design
    result = await db.execute(
        select(BoxDesign).where(
            BoxDesign.id == design_id,
            BoxDesign.created_by_id == current_user.id
        )
    )
    design = result.scalar_one_or_none()

    if not design:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Box design not found"
        )

    # Convert design to generation request
    generation_request = BoxGenerationRequest(
        length=design.length,
        width=design.width,
        height=design.height,
        thickness=design.thickness,
        unit=design.unit,
        joint_type=design.joint_type,
        finger_width=design.finger_width,
        kerf_width=design.kerf_width,
        margin=design.margin,
        custom_parameters=design.custom_parameters or {},
        export_format=export_formats,
        optimization_level=optimization_level,
    )

    generator = BoxGeneratorService()

    try:
        result = generator.generate_box(generation_request)

        # Update design to mark as having SVG output
        design.has_svg_output = True
        design.cut_optimization_data = result.get("cut_stats", {})
        await db.commit()

        return BoxGenerationResponse(**result)
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Box generation failed: {str(e)}"
        )


@router.get("/designs/{design_id}/svg")
async def download_design_svg(
    design_id: int,
    current_user: CurrentUser,
    db: Annotated[AsyncSession, Depends(get_db)],
) -> StreamingResponse:
    """
    Download SVG file for a box design.

    Generates and downloads the SVG file for laser cutting.
    """
    from sqlalchemy import select

    # Get the design
    result = await db.execute(
        select(BoxDesign).where(
            BoxDesign.id == design_id,
            BoxDesign.created_by_id == current_user.id
        )
    )
    design = result.scalar_one_or_none()

    if not design:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Box design not found"
        )

    # Generate the SVG
    generation_request = BoxGenerationRequest(
        length=design.length,
        width=design.width,
        height=design.height,
        thickness=design.thickness,
        unit=design.unit,
        joint_type=design.joint_type,
        finger_width=design.finger_width,
        kerf_width=design.kerf_width,
        margin=design.margin,
        custom_parameters=design.custom_parameters or {},
    )

    generator = BoxGeneratorService()
    result = generator.generate_box(generation_request)

    if not result["success"]:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Failed to generate SVG"
        )

    # Create file stream
    svg_content = result["svg_content"]
    svg_stream = io.StringIO(svg_content)

    filename = f"{design.name.replace(' ', '_')}_box.svg"

    return StreamingResponse(
        io.BytesIO(svg_content.encode('utf-8')),
        media_type="image/svg+xml",
        headers={"Content-Disposition": f"attachment; filename={filename}"}
    )


# Template Management Endpoints

@router.post("/templates", response_model=BoxTemplateResponse, status_code=status.HTTP_201_CREATED)
async def create_box_template(
    template_data: BoxTemplateCreate,
    current_user: CurrentUser,
    db: Annotated[AsyncSession, Depends(get_db)]
) -> BoxTemplateResponse:
    """Create a new box template."""
    template_service = BoxTemplateService(db)
    template = await template_service.create_template(template_data, current_user.id)
    return BoxTemplateResponse.model_validate(template)


@router.get("/templates", response_model=List[BoxTemplateResponse])
async def list_box_templates(
    db: Annotated[AsyncSession, Depends(get_db)],
    category: Optional[str] = Query(None, description="Filter by category"),
    search: Optional[str] = Query(None, description="Search in name and description"),
    my_templates: bool = Query(False, description="Show only user's templates"),
    current_user: Optional[CurrentUser] = None,
    limit: int = Query(50, ge=1, le=100, description="Maximum number of templates"),
    offset: int = Query(0, ge=0, description="Number of templates to skip"),
) -> List[BoxTemplateResponse]:
    """
    List available box templates.

    Returns public templates by default, or user's templates if my_templates=true.
    """
    template_service = BoxTemplateService(db)

    if my_templates and current_user:
        templates = await template_service.get_user_templates(
            current_user.id, include_public=True, limit=limit, offset=offset
        )
    else:
        templates = await template_service.get_public_templates(
            category=category, search=search, limit=limit, offset=offset
        )

    return [BoxTemplateResponse.model_validate(template) for template in templates]


@router.get("/templates/{template_id}", response_model=BoxTemplateResponse)
async def get_box_template(
    template_id: int,
    db: Annotated[AsyncSession, Depends(get_db)]
) -> BoxTemplateResponse:
    """Get a specific box template by ID."""
    template_service = BoxTemplateService(db)
    template = await template_service.get_template(template_id)

    if not template:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Template not found"
        )

    return BoxTemplateResponse.model_validate(template)


@router.put("/templates/{template_id}", response_model=BoxTemplateResponse)
async def update_box_template(
    template_id: int,
    template_data: BoxTemplateUpdate,
    current_user: CurrentUser,
    db: Annotated[AsyncSession, Depends(get_db)]
) -> BoxTemplateResponse:
    """Update an existing box template."""
    template_service = BoxTemplateService(db)
    template = await template_service.update_template(template_id, template_data, current_user.id)

    if not template:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Template not found or not authorized"
        )

    return BoxTemplateResponse.model_validate(template)


@router.delete("/templates/{template_id}", response_model=MessageResponse)
async def delete_box_template(
    template_id: int,
    current_user: CurrentUser,
    db: Annotated[AsyncSession, Depends(get_db)]
) -> MessageResponse:
    """Delete a box template."""
    template_service = BoxTemplateService(db)
    success = await template_service.delete_template(template_id, current_user.id)

    if not success:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Template not found or not authorized"
        )

    return MessageResponse(message="Template deleted successfully")


@router.get("/templates/categories")
async def get_template_categories(
    db: Annotated[AsyncSession, Depends(get_db)]
) -> List[dict]:
    """Get all available template categories."""
    template_service = BoxTemplateService(db)
    return await template_service.get_template_categories()


@router.post("/templates/{template_id}/apply")
async def apply_template(
    template_id: int,
    custom_parameters: Optional[dict] = None,
    db: Annotated[AsyncSession, Depends(get_db)]
) -> dict:
    """
    Apply a template with optional parameter overrides.

    Returns the merged parameters ready for box generation.
    """
    template_service = BoxTemplateService(db)

    try:
        result = await template_service.apply_template_to_design(
            template_id, custom_parameters
        )
        return result
    except ValueError as e:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(e)
        )


@router.post("/templates/import", response_model=BoxTemplateResponse)
async def import_box_template(
    template_data: dict,
    current_user: CurrentUser,
    db: Annotated[AsyncSession, Depends(get_db)]
) -> BoxTemplateResponse:
    """Import a box template from JSON data."""
    template_service = BoxTemplateService(db)

    try:
        template = await template_service.import_template(template_data, current_user.id)
        return BoxTemplateResponse.model_validate(template)
    except ValueError as e:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(e)
        )


@router.get("/templates/{template_id}/export")
async def export_box_template(
    template_id: int,
    db: Annotated[AsyncSession, Depends(get_db)]
) -> dict:
    """Export a box template as JSON."""
    template_service = BoxTemplateService(db)

    try:
        return await template_service.export_template(template_id)
    except ValueError as e:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=str(e)
        )