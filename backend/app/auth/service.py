"""
Authentication service for user management and authentication.
"""
import uuid
from typing import Optional
from datetime import datetime, timedelta
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from fastapi import HTTPException, status

from ..core.security import (
    verify_password,
    get_password_hash,
    create_token_response,
    verify_token,
)
from ..models.user import User, UserStatus, UserRole
from ..schemas.user import (
    UserCreate,
    UserLogin,
    TokenResponse,
    UserResponse,
)


class AuthService:
    """Service class for authentication operations."""

    def __init__(self, db: AsyncSession):
        self.db = db

    async def register_user(self, user_data: UserCreate) -> User:
        """Register a new user."""
        # Check if user already exists
        result = await self.db.execute(
            select(User).where(User.email == user_data.email.lower())
        )
        existing_user = result.scalar_one_or_none()

        if existing_user:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Email already registered"
            )

        # Create new user
        hashed_password = get_password_hash(user_data.password)
        new_user = User(
            email=user_data.email.lower(),
            hashed_password=hashed_password,
            first_name=user_data.first_name,
            last_name=user_data.last_name,
            display_name=user_data.display_name,
            bio=user_data.bio,
            timezone=user_data.timezone,
            language=user_data.language,
            status=UserStatus.PENDING_VERIFICATION,
            role=UserRole.USER,
        )

        self.db.add(new_user)
        await self.db.commit()
        await self.db.refresh(new_user)

        return new_user

    async def authenticate_user(self, login_data: UserLogin) -> Optional[User]:
        """Authenticate a user with email and password."""
        # Get user by email
        result = await self.db.execute(
            select(User).where(User.email == login_data.email.lower())
        )
        user = result.scalar_one_or_none()

        if not user:
            return None

        # Verify password
        if not verify_password(login_data.password, user.hashed_password):
            return None

        # Check if user is active
        if not user.is_active:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Account is inactive"
            )

        return user

    async def login_user(self, login_data: UserLogin) -> TokenResponse:
        """Login a user and return tokens."""
        user = await self.authenticate_user(login_data)

        if not user:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Incorrect email or password"
            )

        # Create tokens
        token_data = create_token_response(str(user.id))

        # Create response
        return TokenResponse(
            **token_data,
            user=UserResponse.model_validate(user)
        )

    async def refresh_token(self, refresh_token: str) -> TokenResponse:
        """Refresh access token using refresh token."""
        user_id = verify_token(refresh_token, "refresh")
        if not user_id:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid refresh token"
            )

        # Get user
        result = await self.db.execute(
            select(User).where(User.id == uuid.UUID(user_id))
        )
        user = result.scalar_one_or_none()

        if not user or not user.is_active:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="User not found or inactive"
            )

        # Create new tokens
        token_data = create_token_response(str(user.id))

        return TokenResponse(
            **token_data,
            user=UserResponse.model_validate(user)
        )

    async def get_user_by_id(self, user_id: uuid.UUID) -> Optional[User]:
        """Get user by ID."""
        result = await self.db.execute(
            select(User).where(User.id == user_id)
        )
        return result.scalar_one_or_none()

    async def get_user_by_email(self, email: str) -> Optional[User]:
        """Get user by email."""
        result = await self.db.execute(
            select(User).where(User.email == email.lower())
        )
        return result.scalar_one_or_none()

    async def verify_email(self, token: str) -> User:
        """Verify user email with token."""
        # In a real implementation, you would:
        # 1. Verify the token format and signature
        # 2. Check token expiration
        # 3. Find user by verification token
        # 4. Update user status

        # For now, simple implementation
        result = await self.db.execute(
            select(User).where(User.email_verification_token == token)
        )
        user = result.scalar_one_or_none()

        if not user:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Invalid verification token"
            )

        # Update user status
        user.is_verified = True
        user.status = UserStatus.ACTIVE
        user.email_verification_token = None

        await self.db.commit()
        await self.db.refresh(user)

        return user

    async def initiate_password_reset(self, email: str) -> bool:
        """Initiate password reset process."""
        user = await self.get_user_by_email(email)
        if not user:
            # Don't reveal whether email exists or not
            return True

        # Generate reset token (in real implementation, should be secure)
        reset_token = str(uuid.uuid4())
        user.password_reset_token = reset_token

        await self.db.commit()

        # In real implementation, send email with reset token
        # send_password_reset_email(user.email, reset_token)

        return True

    async def reset_password(self, token: str, new_password: str) -> User:
        """Reset user password with token."""
        result = await self.db.execute(
            select(User).where(User.password_reset_token == token)
        )
        user = result.scalar_one_or_none()

        if not user:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Invalid reset token"
            )

        # Update password
        user.hashed_password = get_password_hash(new_password)
        user.password_reset_token = None

        await self.db.commit()
        await self.db.refresh(user)

        return user

    async def change_password(
        self,
        user: User,
        current_password: str,
        new_password: str
    ) -> User:
        """Change user password."""
        if not verify_password(current_password, user.hashed_password):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Incorrect current password"
            )

        # Update password
        user.hashed_password = get_password_hash(new_password)

        await self.db.commit()
        await self.db.refresh(user)

        return user