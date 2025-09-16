"""
Authentication endpoints.
"""
from typing import Annotated
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession

from ...db.database import get_db
from ...auth import AuthService, CurrentUser
from ...schemas.user import (
    UserCreate,
    UserLogin,
    UserRegister,
    UserResponse,
    TokenResponse,
    RefreshTokenRequest,
    PasswordResetRequest,
    PasswordResetConfirm,
    EmailVerificationRequest,
    UserPasswordUpdate,
)
from ...schemas.base import MessageResponse

router = APIRouter(prefix="/auth", tags=["Authentication"])


@router.post("/register", response_model=UserResponse, status_code=status.HTTP_201_CREATED)
async def register(
    user_data: UserRegister,
    db: Annotated[AsyncSession, Depends(get_db)]
) -> UserResponse:
    """Register a new user."""
    auth_service = AuthService(db)
    user = await auth_service.register_user(user_data)
    return UserResponse.model_validate(user)


@router.post("/login", response_model=TokenResponse)
async def login(
    login_data: UserLogin,
    db: Annotated[AsyncSession, Depends(get_db)]
) -> TokenResponse:
    """Login user and return access token."""
    auth_service = AuthService(db)
    return await auth_service.login_user(login_data)


@router.post("/refresh", response_model=TokenResponse)
async def refresh_token(
    token_data: RefreshTokenRequest,
    db: Annotated[AsyncSession, Depends(get_db)]
) -> TokenResponse:
    """Refresh access token using refresh token."""
    auth_service = AuthService(db)
    return await auth_service.refresh_token(token_data.refresh_token)


@router.get("/me", response_model=UserResponse)
async def get_current_user_info(
    current_user: CurrentUser
) -> UserResponse:
    """Get current user information."""
    return UserResponse.model_validate(current_user)


@router.put("/me", response_model=UserResponse)
async def update_current_user(
    update_data: dict,  # Will be replaced with proper UserUpdate schema
    current_user: CurrentUser,
    db: Annotated[AsyncSession, Depends(get_db)]
) -> UserResponse:
    """Update current user information."""
    # Update user fields
    for field, value in update_data.items():
        if hasattr(current_user, field) and value is not None:
            setattr(current_user, field, value)

    await db.commit()
    await db.refresh(current_user)

    return UserResponse.model_validate(current_user)


@router.put("/me/password", response_model=MessageResponse)
async def change_password(
    password_data: UserPasswordUpdate,
    current_user: CurrentUser,
    db: Annotated[AsyncSession, Depends(get_db)]
) -> MessageResponse:
    """Change user password."""
    auth_service = AuthService(db)
    await auth_service.change_password(
        current_user,
        password_data.current_password,
        password_data.new_password
    )
    return MessageResponse(message="Password updated successfully")


@router.post("/verify-email", response_model=MessageResponse)
async def verify_email(
    verification_data: EmailVerificationRequest,
    db: Annotated[AsyncSession, Depends(get_db)]
) -> MessageResponse:
    """Verify user email address."""
    auth_service = AuthService(db)
    await auth_service.verify_email(verification_data.token)
    return MessageResponse(message="Email verified successfully")


@router.post("/forgot-password", response_model=MessageResponse)
async def forgot_password(
    reset_data: PasswordResetRequest,
    db: Annotated[AsyncSession, Depends(get_db)]
) -> MessageResponse:
    """Initiate password reset process."""
    auth_service = AuthService(db)
    await auth_service.initiate_password_reset(reset_data.email)
    return MessageResponse(
        message="If the email exists, a reset link has been sent"
    )


@router.post("/reset-password", response_model=MessageResponse)
async def reset_password(
    reset_data: PasswordResetConfirm,
    db: Annotated[AsyncSession, Depends(get_db)]
) -> MessageResponse:
    """Reset password using reset token."""
    auth_service = AuthService(db)
    await auth_service.reset_password(
        reset_data.token,
        reset_data.new_password
    )
    return MessageResponse(message="Password reset successfully")


@router.post("/logout", response_model=MessageResponse)
async def logout(
    current_user: CurrentUser
) -> MessageResponse:
    """Logout user (client-side token removal)."""
    # In a real implementation, you might want to:
    # 1. Add token to a blacklist
    # 2. Log the logout event
    # 3. Clear server-side sessions if any

    return MessageResponse(message="Logged out successfully")