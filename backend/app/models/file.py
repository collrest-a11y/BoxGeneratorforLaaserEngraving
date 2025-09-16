"""
File model for managing uploaded files and project assets.
"""
from typing import Optional
from sqlalchemy import String, Integer, Boolean, ForeignKey, Enum as SQLEnum
from sqlalchemy.orm import Mapped, mapped_column, relationship
from sqlalchemy.dialects.postgresql import UUID
import uuid
import enum
from .base import BaseModel


class FileType(str, enum.Enum):
    """File type enum."""
    DESIGN = "design"  # SVG, DXF files
    IMAGE = "image"    # PNG, JPG, JPEG
    DOCUMENT = "document"  # PDF files
    GCODE = "gcode"    # Generated G-code files
    OTHER = "other"


class FileStatus(str, enum.Enum):
    """File processing status enum."""
    UPLOADING = "uploading"
    PROCESSING = "processing"
    READY = "ready"
    ERROR = "error"
    DELETED = "deleted"


class ProjectFile(BaseModel):
    """File model for project assets."""

    __tablename__ = "project_files"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        primary_key=True,
        default=uuid.uuid4,
        nullable=False
    )

    # File information
    filename: Mapped[str] = mapped_column(String(255), nullable=False)
    original_filename: Mapped[str] = mapped_column(String(255), nullable=False)
    file_path: Mapped[str] = mapped_column(String(500), nullable=False)
    file_size: Mapped[int] = mapped_column(Integer, nullable=False)  # bytes
    mime_type: Mapped[str] = mapped_column(String(100), nullable=False)
    file_hash: Mapped[str] = mapped_column(String(64), nullable=False)  # SHA-256

    # File categorization
    file_type: Mapped[FileType] = mapped_column(
        SQLEnum(FileType),
        nullable=False
    )
    status: Mapped[FileStatus] = mapped_column(
        SQLEnum(FileStatus),
        default=FileStatus.UPLOADING,
        nullable=False
    )

    # File metadata
    dimensions: Mapped[Optional[str]] = mapped_column(String(100))  # e.g., "800x600"
    resolution: Mapped[Optional[str]] = mapped_column(String(50))   # DPI or units
    thumbnail_path: Mapped[Optional[str]] = mapped_column(String(500))

    # Processing information
    processing_error: Mapped[Optional[str]] = mapped_column(String(1000))
    processed_at: Mapped[Optional[str]] = mapped_column(String(50))

    # Relationships
    project_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("projects.id", ondelete="CASCADE"),
        nullable=False
    )
    uploaded_by_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False
    )

    project: Mapped["Project"] = relationship("Project", back_populates="files")
    uploaded_by: Mapped["User"] = relationship("User")

    def __repr__(self) -> str:
        return f"<ProjectFile(id={self.id}, filename={self.filename}, type={self.file_type})>"

    @property
    def file_extension(self) -> str:
        """Get file extension."""
        return self.filename.split('.')[-1].lower() if '.' in self.filename else ''

    @property
    def is_image(self) -> bool:
        """Check if file is an image."""
        return self.file_type == FileType.IMAGE

    @property
    def is_design(self) -> bool:
        """Check if file is a design file."""
        return self.file_type == FileType.DESIGN

    @property
    def is_ready(self) -> bool:
        """Check if file is ready for use."""
        return self.status == FileStatus.READY

    @property
    def size_mb(self) -> float:
        """Get file size in megabytes."""
        return round(self.file_size / (1024 * 1024), 2)