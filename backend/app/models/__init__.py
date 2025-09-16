"""
Database models package.
"""
from sqlalchemy.orm import relationship
from .base import BaseModel
from .user import User, UserRole, UserStatus
from .project import Project, ProjectStatus, ProjectVisibility
from .file import ProjectFile, FileType, FileStatus
from .box import BoxTemplate, BoxDesign, BoxFile, BoxPanel, JointType, BoxUnit
from .material import Material, CuttingParameter, EngravingParameter, LaserMachine, MaterialCalibration

# Add the relationship back to User model
User.projects = relationship(
    "Project", back_populates="owner", cascade="all, delete-orphan"
)

# Add box-related relationships to User model
User.box_templates = relationship(
    "BoxTemplate", back_populates="created_by", cascade="all, delete-orphan"
)
User.box_designs = relationship(
    "BoxDesign", back_populates="created_by", cascade="all, delete-orphan"
)

# Add box designs relationship to Project model
Project.box_designs = relationship(
    "BoxDesign", back_populates="project", cascade="all, delete-orphan"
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
    "BoxTemplate",
    "BoxDesign",
    "BoxFile",
    "BoxPanel",
    "JointType",
    "BoxUnit",
    "Material",
    "CuttingParameter",
    "EngravingParameter",
    "LaserMachine",
    "MaterialCalibration",
]