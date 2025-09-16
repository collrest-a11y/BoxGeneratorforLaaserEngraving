"""
Project model for managing user workspaces and designs.
"""
from typing import Optional, List
from sqlalchemy import String, Text, Boolean, ForeignKey, Enum as SQLEnum
from sqlalchemy.orm import Mapped, mapped_column, relationship
from sqlalchemy.dialects.postgresql import UUID
import uuid
import enum
from .base import BaseModel


class ProjectStatus(str, enum.Enum):
    """Project status enum."""
    DRAFT = "draft"
    ACTIVE = "active"
    COMPLETED = "completed"
    ARCHIVED = "archived"


class ProjectVisibility(str, enum.Enum):
    """Project visibility enum."""
    PRIVATE = "private"
    PUBLIC = "public"
    SHARED = "shared"


class Project(BaseModel):
    """Project model for user workspaces."""

    __tablename__ = "projects"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        primary_key=True,
        default=uuid.uuid4,
        nullable=False
    )

    # Basic project information
    name: Mapped[str] = mapped_column(String(255), nullable=False)
    description: Mapped[Optional[str]] = mapped_column(Text)

    # Project settings
    status: Mapped[ProjectStatus] = mapped_column(
        SQLEnum(ProjectStatus),
        default=ProjectStatus.DRAFT,
        nullable=False
    )
    visibility: Mapped[ProjectVisibility] = mapped_column(
        SQLEnum(ProjectVisibility),
        default=ProjectVisibility.PRIVATE,
        nullable=False
    )

    # Metadata
    tags: Mapped[Optional[str]] = mapped_column(Text)  # JSON array as string
    thumbnail_url: Mapped[Optional[str]] = mapped_column(String(500))

    # Project settings for laser engraving
    material_type: Mapped[Optional[str]] = mapped_column(String(100))
    material_thickness: Mapped[Optional[str]] = mapped_column(String(50))
    laser_settings: Mapped[Optional[str]] = mapped_column(Text)  # JSON as string

    # Ownership
    owner_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False
    )

    # Relationships
    owner: Mapped["User"] = relationship("User", back_populates="projects")
    files: Mapped[List["ProjectFile"]] = relationship(
        "ProjectFile", back_populates="project", cascade="all, delete-orphan"
    )

    def __repr__(self) -> str:
        return f"<Project(id={self.id}, name={self.name}, owner_id={self.owner_id})>"

    @property
    def is_public(self) -> bool:
        """Check if project is publicly visible."""
        return self.visibility == ProjectVisibility.PUBLIC

    @property
    def is_active(self) -> bool:
        """Check if project is in active status."""
        return self.status == ProjectStatus.ACTIVE