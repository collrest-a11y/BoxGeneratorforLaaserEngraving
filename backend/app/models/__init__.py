"""
Database models package.
"""
from sqlalchemy.orm import relationship
from .base import BaseModel
from .user import User, UserRole, UserStatus
from .project import Project, ProjectStatus, ProjectVisibility
from .file import ProjectFile, FileType, FileStatus

# Add the relationship back to User model
User.projects = relationship(
    "Project", back_populates="owner", cascade="all, delete-orphan"
)

__all__ = [
    "BaseModel",
    "User",
    "UserRole",
    "UserStatus",
    "Project",
    "ProjectStatus",
    "ProjectVisibility",
    "ProjectFile",
    "FileType",
    "FileStatus",
]