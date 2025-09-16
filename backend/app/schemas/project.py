"""
Project-related Pydantic schemas.
"""
import uuid
from typing import Optional, List
from pydantic import Field, field_validator
from ..models.project import ProjectStatus, ProjectVisibility
from .base import BaseSchema, TimestampSchema
from .user import UserSummary


class ProjectBase(BaseSchema):
    """Base project schema with common fields."""

    name: str = Field(..., min_length=1, max_length=255)
    description: Optional[str] = Field(None, max_length=2000)
    tags: Optional[List[str]] = Field(None, description="Project tags")
    material_type: Optional[str] = Field(None, max_length=100)
    material_thickness: Optional[str] = Field(None, max_length=50)
    visibility: ProjectVisibility = ProjectVisibility.PRIVATE


class ProjectCreate(ProjectBase):
    """Schema for creating a new project."""

    status: ProjectStatus = ProjectStatus.DRAFT

    class Config:
        json_schema_extra = {
            "example": {
                "name": "My Laser Project",
                "description": "A custom laser engraving design",
                "tags": ["laser", "engraving", "custom"],
                "material_type": "wood",
                "material_thickness": "3mm",
                "visibility": "private",
                "status": "draft"
            }
        }


class ProjectUpdate(BaseSchema):
    """Schema for updating project information."""

    name: Optional[str] = Field(None, min_length=1, max_length=255)
    description: Optional[str] = Field(None, max_length=2000)
    tags: Optional[List[str]] = Field(None)
    material_type: Optional[str] = Field(None, max_length=100)
    material_thickness: Optional[str] = Field(None, max_length=50)
    status: Optional[ProjectStatus] = None
    visibility: Optional[ProjectVisibility] = None
    thumbnail_url: Optional[str] = Field(None, max_length=500)


class LaserSettings(BaseSchema):
    """Schema for laser settings."""

    power: float = Field(..., ge=0, le=100, description="Laser power percentage")
    speed: float = Field(..., ge=0, description="Speed in mm/min")
    passes: int = Field(1, ge=1, description="Number of passes")
    cut_depth: Optional[float] = Field(None, ge=0, description="Cut depth in mm")
    engrave_depth: Optional[float] = Field(None, ge=0, description="Engrave depth in mm")

    class Config:
        json_schema_extra = {
            "example": {
                "power": 75.0,
                "speed": 1500.0,
                "passes": 1,
                "cut_depth": 3.0,
                "engrave_depth": 0.5
            }
        }


class ProjectLaserSettingsUpdate(BaseSchema):
    """Schema for updating project laser settings."""

    laser_settings: LaserSettings


class ProjectResponse(ProjectBase, TimestampSchema):
    """Schema for project response."""

    id: uuid.UUID
    status: ProjectStatus
    thumbnail_url: Optional[str] = None
    owner_id: uuid.UUID
    owner: UserSummary
    file_count: int = 0

    class Config:
        json_schema_extra = {
            "example": {
                "id": "123e4567-e89b-12d3-a456-426614174000",
                "name": "My Laser Project",
                "description": "A custom laser engraving design",
                "tags": ["laser", "engraving", "custom"],
                "material_type": "wood",
                "material_thickness": "3mm",
                "status": "active",
                "visibility": "private",
                "thumbnail_url": "https://example.com/thumbnail.jpg",
                "owner_id": "456e7890-e89b-12d3-a456-426614174000",
                "owner": {
                    "id": "456e7890-e89b-12d3-a456-426614174000",
                    "email": "owner@example.com",
                    "full_name": "Project Owner"
                },
                "file_count": 5,
                "created_at": "2024-01-01T00:00:00Z",
                "updated_at": "2024-01-01T00:00:00Z"
            }
        }


class ProjectSummary(BaseSchema):
    """Minimal project schema for references."""

    id: uuid.UUID
    name: str
    status: ProjectStatus
    visibility: ProjectVisibility
    thumbnail_url: Optional[str] = None
    owner: UserSummary
    file_count: int = 0
    created_at: str
    updated_at: str


class ProjectListResponse(BaseSchema):
    """Schema for project list response with filtering options."""

    projects: List[ProjectSummary]
    total: int
    page: int
    page_size: int
    filters: dict = {}


class ProjectStats(BaseSchema):
    """Schema for project statistics."""

    total_projects: int
    active_projects: int
    completed_projects: int
    draft_projects: int
    total_files: int
    storage_used_mb: float

    class Config:
        json_schema_extra = {
            "example": {
                "total_projects": 15,
                "active_projects": 5,
                "completed_projects": 8,
                "draft_projects": 2,
                "total_files": 47,
                "storage_used_mb": 125.6
            }
        }


class ProjectFilters(BaseSchema):
    """Schema for project filtering options."""

    status: Optional[ProjectStatus] = None
    visibility: Optional[ProjectVisibility] = None
    material_type: Optional[str] = None
    owner_id: Optional[uuid.UUID] = None
    tags: Optional[List[str]] = None
    search: Optional[str] = Field(None, max_length=255)

    class Config:
        json_schema_extra = {
            "example": {
                "status": "active",
                "visibility": "public",
                "material_type": "wood",
                "tags": ["laser", "custom"],
                "search": "laser project"
            }
        }