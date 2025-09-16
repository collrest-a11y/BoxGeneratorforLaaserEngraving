"""
User-related Pydantic schemas.
"""
import uuid
from typing import Optional
from pydantic import EmailStr, field_validator, Field
from ..models.user import UserRole, UserStatus
from .base import BaseSchema, TimestampSchema


class UserBase(BaseSchema):
    """Base user schema with common fields."""

    email: EmailStr
    first_name: Optional[str] = Field(None, max_length=100)
    last_name: Optional[str] = Field(None, max_length=100)
    display_name: Optional[str] = Field(None, max_length=100)
    bio: Optional[str] = Field(None, max_length=1000)
    timezone: Optional[str] = Field(None, max_length=50)
    language: str = Field("en", max_length=10)


class UserCreate(UserBase):
    """Schema for creating a new user."""

    password: str = Field(..., min_length=8, max_length=100)
    confirm_password: str = Field(..., min_length=8, max_length=100)

    @field_validator('confirm_password')
    @classmethod
    def passwords_match(cls, v, info):
        if 'password' in info.data and v != info.data['password']:
            raise ValueError('Passwords do not match')
        return v

    class Config:
        json_schema_extra = {
            "example": {
                "email": "user@example.com",
                "password": "securepassword123",
                "confirm_password": "securepassword123",
                "first_name": "John",
                "last_name": "Doe",
                "display_name": "johndoe",
                "timezone": "UTC"
            }
        }


class UserUpdate(BaseSchema):
    """Schema for updating user information."""

    first_name: Optional[str] = Field(None, max_length=100)
    last_name: Optional[str] = Field(None, max_length=100)
    display_name: Optional[str] = Field(None, max_length=100)
    bio: Optional[str] = Field(None, max_length=1000)
    timezone: Optional[str] = Field(None, max_length=50)
    language: Optional[str] = Field(None, max_length=10)
    avatar_url: Optional[str] = Field(None, max_length=500)


class UserPasswordUpdate(BaseSchema):
    """Schema for updating user password."""

    current_password: str = Field(..., min_length=1)
    new_password: str = Field(..., min_length=8, max_length=100)
    confirm_new_password: str = Field(..., min_length=8, max_length=100)

    @field_validator('confirm_new_password')
    @classmethod
    def passwords_match(cls, v, info):
        if 'new_password' in info.data and v != info.data['new_password']:
            raise ValueError('New passwords do not match')
        return v


class UserResponse(UserBase, TimestampSchema):
    """Schema for user response."""

    id: uuid.UUID
    is_active: bool
    is_verified: bool
    role: UserRole
    status: UserStatus
    avatar_url: Optional[str] = None
    full_name: str

    class Config:
        json_schema_extra = {
            "example": {
                "id": "123e4567-e89b-12d3-a456-426614174000",
                "email": "user@example.com",
                "first_name": "John",
                "last_name": "Doe",
                "display_name": "johndoe",
                "full_name": "John Doe",
                "bio": "Software developer",
                "timezone": "UTC",
                "language": "en",
                "is_active": True,
                "is_verified": True,
                "role": "user",
                "status": "active",
                "avatar_url": "https://example.com/avatar.jpg",
                "created_at": "2024-01-01T00:00:00Z",
                "updated_at": "2024-01-01T00:00:00Z"
            }
        }


class UserSummary(BaseSchema):
    """Minimal user schema for references."""

    id: uuid.UUID
    email: EmailStr
    display_name: Optional[str] = None
    full_name: str
    avatar_url: Optional[str] = None


class UserLogin(BaseSchema):
    """Schema for user login."""

    email: EmailStr
    password: str = Field(..., min_length=1)
    remember_me: bool = False

    class Config:
        json_schema_extra = {
            "example": {
                "email": "user@example.com",
                "password": "securepassword123",
                "remember_me": False
            }
        }


class UserRegister(UserCreate):
    """Schema for user registration (extends UserCreate)."""

    accept_terms: bool = Field(..., description="Must accept terms of service")

    @field_validator('accept_terms')
    @classmethod
    def terms_accepted(cls, v):
        if not v:
            raise ValueError('Terms of service must be accepted')
        return v


class TokenResponse(BaseSchema):
    """Schema for authentication token response."""

    access_token: str
    refresh_token: str
    token_type: str = "bearer"
    expires_in: int
    user: UserResponse

    class Config:
        json_schema_extra = {
            "example": {
                "access_token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
                "refresh_token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
                "token_type": "bearer",
                "expires_in": 43200,
                "user": {
                    "id": "123e4567-e89b-12d3-a456-426614174000",
                    "email": "user@example.com",
                    "full_name": "John Doe"
                }
            }
        }


class RefreshTokenRequest(BaseSchema):
    """Schema for refresh token request."""

    refresh_token: str = Field(..., description="Valid refresh token")


class PasswordResetRequest(BaseSchema):
    """Schema for password reset request."""

    email: EmailStr

    class Config:
        json_schema_extra = {
            "example": {
                "email": "user@example.com"
            }
        }


class PasswordResetConfirm(BaseSchema):
    """Schema for password reset confirmation."""

    token: str = Field(..., description="Password reset token")
    new_password: str = Field(..., min_length=8, max_length=100)
    confirm_new_password: str = Field(..., min_length=8, max_length=100)

    @field_validator('confirm_new_password')
    @classmethod
    def passwords_match(cls, v, info):
        if 'new_password' in info.data and v != info.data['new_password']:
            raise ValueError('Passwords do not match')
        return v


class EmailVerificationRequest(BaseSchema):
    """Schema for email verification request."""

    token: str = Field(..., description="Email verification token")