"""
Authentication package.
"""
from .dependencies import (
    get_current_user,
    get_current_user_optional,
    get_current_verified_user,
    get_current_admin_user,
    require_roles,
    CurrentUser,
    CurrentUserOptional,
    CurrentVerifiedUser,
    CurrentAdminUser,
)
from .service import AuthService

__all__ = [
    "get_current_user",
    "get_current_user_optional",
    "get_current_verified_user",
    "get_current_admin_user",
    "require_roles",
    "CurrentUser",
    "CurrentUserOptional",
    "CurrentVerifiedUser",
    "CurrentAdminUser",
    "AuthService",
]