"""
Box template service for managing predefined box designs and templates.
"""
from typing import Dict, List, Optional, Any
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, and_, or_
from sqlalchemy.orm import selectinload

from ..models.box import BoxTemplate, BoxDesign, JointType, BoxUnit
from ..schemas.box import (
    BoxTemplateCreate,
    BoxTemplateUpdate,
    BoxTemplateResponse,
)


class BoxTemplateService:
    """
    Service for managing box templates and common designs.
    """

    def __init__(self, db: AsyncSession):
        self.db = db

    async def create_template(self, template_data: BoxTemplateCreate, created_by_id: Optional[int] = None) -> BoxTemplate:
        """Create a new box template."""
        template = BoxTemplate(
            name=template_data.name,
            description=template_data.description,
            category=template_data.category,
            parameters=template_data.parameters,
            joint_config=template_data.joint_config,
            is_public=template_data.is_public,
            created_by_id=created_by_id,
        )

        self.db.add(template)
        await self.db.commit()
        await self.db.refresh(template)
        return template

    async def get_template(self, template_id: int) -> Optional[BoxTemplate]:
        """Get a template by ID."""
        result = await self.db.execute(
            select(BoxTemplate)
            .options(selectinload(BoxTemplate.created_by))
            .where(BoxTemplate.id == template_id)
        )
        return result.scalar_one_or_none()

    async def get_public_templates(
        self,
        category: Optional[str] = None,
        search: Optional[str] = None,
        limit: int = 50,
        offset: int = 0,
    ) -> List[BoxTemplate]:
        """Get public templates with optional filtering."""
        query = select(BoxTemplate).where(BoxTemplate.is_public == True)

        if category:
            query = query.where(BoxTemplate.category == category)

        if search:
            search_pattern = f"%{search}%"
            query = query.where(
                or_(
                    BoxTemplate.name.ilike(search_pattern),
                    BoxTemplate.description.ilike(search_pattern),
                )
            )

        query = query.offset(offset).limit(limit).order_by(BoxTemplate.created_at.desc())
        result = await self.db.execute(query)
        return result.scalars().all()

    async def get_user_templates(
        self,
        user_id: int,
        include_public: bool = True,
        limit: int = 50,
        offset: int = 0,
    ) -> List[BoxTemplate]:
        """Get templates created by a specific user."""
        conditions = [BoxTemplate.created_by_id == user_id]

        if include_public:
            conditions.append(BoxTemplate.is_public == True)

        query = select(BoxTemplate).where(or_(*conditions))
        query = query.offset(offset).limit(limit).order_by(BoxTemplate.created_at.desc())

        result = await self.db.execute(query)
        return result.scalars().all()

    async def update_template(
        self,
        template_id: int,
        template_data: BoxTemplateUpdate,
        user_id: Optional[int] = None,
    ) -> Optional[BoxTemplate]:
        """Update an existing template."""
        # Get template and verify ownership
        template = await self.get_template(template_id)
        if not template:
            return None

        # Only creator can modify private templates
        if not template.is_public and template.created_by_id != user_id:
            return None

        # Apply updates
        update_data = template_data.model_dump(exclude_unset=True)
        for field, value in update_data.items():
            setattr(template, field, value)

        await self.db.commit()
        await self.db.refresh(template)
        return template

    async def delete_template(self, template_id: int, user_id: Optional[int] = None) -> bool:
        """Delete a template."""
        template = await self.get_template(template_id)
        if not template:
            return False

        # Only creator can delete
        if template.created_by_id != user_id:
            return False

        await self.db.delete(template)
        await self.db.commit()
        return True

    async def get_template_categories(self) -> List[Dict[str, Any]]:
        """Get all available template categories with counts."""
        # This would normally be a more complex query
        # For now, return hardcoded categories
        categories = [
            {"name": "basic", "display_name": "Basic Boxes", "count": 0},
            {"name": "storage", "display_name": "Storage & Organization", "count": 0},
            {"name": "display", "display_name": "Display Cases", "count": 0},
            {"name": "furniture", "display_name": "Small Furniture", "count": 0},
            {"name": "custom", "display_name": "Custom Designs", "count": 0},
        ]

        # Count templates in each category
        for category in categories:
            result = await self.db.execute(
                select(BoxTemplate)
                .where(
                    and_(
                        BoxTemplate.category == category["name"],
                        BoxTemplate.is_public == True,
                    )
                )
            )
            category["count"] = len(result.scalars().all())

        return categories

    async def create_default_templates(self) -> List[BoxTemplate]:
        """Create default templates for the system."""
        default_templates = [
            {
                "name": "Simple Box",
                "description": "Basic rectangular box with finger joints",
                "category": "basic",
                "parameters": {
                    "length": {"default": 100, "min": 20, "max": 500, "unit": "mm"},
                    "width": {"default": 80, "min": 20, "max": 500, "unit": "mm"},
                    "height": {"default": 60, "min": 10, "max": 300, "unit": "mm"},
                    "thickness": {"default": 3, "min": 1, "max": 20, "unit": "mm"},
                },
                "joint_config": {
                    "type": "finger",
                    "finger_width": "auto",
                    "kerf_width": 0.1,
                    "margin": 5,
                },
            },
            {
                "name": "Small Storage Box",
                "description": "Compact storage box for small items",
                "category": "storage",
                "parameters": {
                    "length": {"default": 150, "min": 50, "max": 300, "unit": "mm"},
                    "width": {"default": 100, "min": 50, "max": 200, "unit": "mm"},
                    "height": {"default": 80, "min": 20, "max": 150, "unit": "mm"},
                    "thickness": {"default": 4, "min": 2, "max": 10, "unit": "mm"},
                },
                "joint_config": {
                    "type": "finger",
                    "finger_width": 8,
                    "kerf_width": 0.15,
                    "margin": 10,
                },
            },
            {
                "name": "Display Case",
                "description": "Clear front display case for collectibles",
                "category": "display",
                "parameters": {
                    "length": {"default": 200, "min": 100, "max": 400, "unit": "mm"},
                    "width": {"default": 150, "min": 100, "max": 300, "unit": "mm"},
                    "height": {"default": 120, "min": 50, "max": 250, "unit": "mm"},
                    "thickness": {"default": 3, "min": 2, "max": 8, "unit": "mm"},
                    "has_front_panel": False,  # Open front
                },
                "joint_config": {
                    "type": "finger",
                    "finger_width": 10,
                    "kerf_width": 0.1,
                    "margin": 5,
                },
            },
            {
                "name": "Jewelry Box",
                "description": "Multi-compartment jewelry storage",
                "category": "storage",
                "parameters": {
                    "length": {"default": 180, "min": 120, "max": 250, "unit": "mm"},
                    "width": {"default": 120, "min": 80, "max": 180, "unit": "mm"},
                    "height": {"default": 40, "min": 20, "max": 80, "unit": "mm"},
                    "thickness": {"default": 3, "min": 2, "max": 6, "unit": "mm"},
                    "has_dividers": True,
                    "divider_count": 4,
                },
                "joint_config": {
                    "type": "finger",
                    "finger_width": 6,
                    "kerf_width": 0.1,
                    "margin": 5,
                },
            },
            {
                "name": "Book Holder",
                "description": "Angled book display stand",
                "category": "display",
                "parameters": {
                    "length": {"default": 160, "min": 100, "max": 250, "unit": "mm"},
                    "width": {"default": 120, "min": 80, "max": 200, "unit": "mm"},
                    "height": {"default": 100, "min": 50, "max": 150, "unit": "mm"},
                    "thickness": {"default": 4, "min": 2, "max": 8, "unit": "mm"},
                    "angle": {"default": 15, "min": 5, "max": 30, "unit": "degrees"},
                },
                "joint_config": {
                    "type": "dado",
                    "dado_depth": 2,
                    "kerf_width": 0.15,
                    "margin": 8,
                },
            },
        ]

        created_templates = []
        for template_data in default_templates:
            # Check if template already exists
            result = await self.db.execute(
                select(BoxTemplate).where(BoxTemplate.name == template_data["name"])
            )
            existing = result.scalar_one_or_none()

            if not existing:
                template = BoxTemplate(
                    name=template_data["name"],
                    description=template_data["description"],
                    category=template_data["category"],
                    parameters=template_data["parameters"],
                    joint_config=template_data["joint_config"],
                    is_public=True,
                    created_by_id=None,  # System template
                )
                self.db.add(template)
                created_templates.append(template)

        if created_templates:
            await self.db.commit()

        return created_templates

    async def apply_template_to_design(
        self,
        template_id: int,
        custom_parameters: Optional[Dict[str, Any]] = None,
    ) -> Dict[str, Any]:
        """
        Apply a template to create design parameters.
        Returns the merged parameters ready for box generation.
        """
        template = await self.get_template(template_id)
        if not template:
            raise ValueError(f"Template {template_id} not found")

        # Start with template defaults
        parameters = {}
        for param_name, param_config in template.parameters.items():
            parameters[param_name] = param_config.get("default")

        # Apply custom overrides
        if custom_parameters:
            for param_name, value in custom_parameters.items():
                if param_name in template.parameters:
                    param_config = template.parameters[param_name]
                    # Validate range if specified
                    if "min" in param_config and value < param_config["min"]:
                        raise ValueError(f"{param_name} below minimum: {param_config['min']}")
                    if "max" in param_config and value > param_config["max"]:
                        raise ValueError(f"{param_name} above maximum: {param_config['max']}")
                    parameters[param_name] = value

        # Merge with joint configuration
        joint_config = template.joint_config.copy()

        return {
            "template_id": template_id,
            "template_name": template.name,
            "parameters": parameters,
            "joint_config": joint_config,
        }

    async def export_template(self, template_id: int) -> Dict[str, Any]:
        """Export template as JSON for sharing."""
        template = await self.get_template(template_id)
        if not template or not template.is_public:
            raise ValueError("Template not found or not public")

        return {
            "name": template.name,
            "description": template.description,
            "category": template.category,
            "parameters": template.parameters,
            "joint_config": template.joint_config,
            "version": "1.0",
            "exported_at": template.updated_at.isoformat(),
        }

    async def import_template(
        self,
        template_data: Dict[str, Any],
        user_id: Optional[int] = None,
    ) -> BoxTemplate:
        """Import a template from JSON data."""
        # Validate required fields
        required_fields = ["name", "parameters", "joint_config"]
        for field in required_fields:
            if field not in template_data:
                raise ValueError(f"Missing required field: {field}")

        # Create template
        template = BoxTemplate(
            name=template_data["name"],
            description=template_data.get("description", ""),
            category=template_data.get("category", "custom"),
            parameters=template_data["parameters"],
            joint_config=template_data["joint_config"],
            is_public=False,  # Imported templates are private by default
            created_by_id=user_id,
        )

        self.db.add(template)
        await self.db.commit()
        await self.db.refresh(template)
        return template