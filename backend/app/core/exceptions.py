"""
Custom exceptions and exception handlers.
"""
from typing import Any, Dict, Optional
from fastapi import HTTPException, Request, status
from fastapi.responses import JSONResponse
from fastapi.exceptions import RequestValidationError
from pydantic import ValidationError
from sqlalchemy.exc import IntegrityError
from loguru import logger


class LaserEngravingException(Exception):
    """Base exception for laser engraving application."""

    def __init__(
        self,
        message: str,
        code: Optional[str] = None,
        details: Optional[Dict[str, Any]] = None
    ):
        self.message = message
        self.code = code
        self.details = details or {}
        super().__init__(self.message)


class ValidationException(LaserEngravingException):
    """Exception for validation errors."""
    pass


class AuthenticationException(LaserEngravingException):
    """Exception for authentication errors."""
    pass


class AuthorizationException(LaserEngravingException):
    """Exception for authorization errors."""
    pass


class ResourceNotFoundException(LaserEngravingException):
    """Exception for resource not found errors."""
    pass


class ResourceConflictException(LaserEngravingException):
    """Exception for resource conflict errors."""
    pass


class FileProcessingException(LaserEngravingException):
    """Exception for file processing errors."""
    pass


class ProcessingError(LaserEngravingException):
    """Exception for image processing errors."""
    pass


class StorageError(LaserEngravingException):
    """Exception for file storage errors."""
    pass


class SecurityError(LaserEngravingException):
    """Exception for security-related errors (virus detection, etc.)."""
    pass


class ValidationError(LaserEngravingException):
    """Exception for validation errors."""
    pass


async def validation_exception_handler(
    request: Request, exc: RequestValidationError
) -> JSONResponse:
    """Handle validation errors."""
    request_id = getattr(request.state, "request_id", "unknown")

    logger.warning(
        f"Validation error in request {request_id}: {exc.errors()}",
        extra={
            "request_id": request_id,
            "errors": exc.errors(),
            "body": exc.body if hasattr(exc, 'body') else None,
        }
    )

    # Format validation errors
    errors = []
    for error in exc.errors():
        field_path = " -> ".join(str(loc) for loc in error["loc"])
        errors.append({
            "field": field_path,
            "message": error["msg"],
            "type": error["type"],
        })

    return JSONResponse(
        status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
        content={
            "error": "Validation error",
            "detail": "Invalid input data",
            "code": "VALIDATION_ERROR",
            "errors": errors,
            "request_id": request_id,
        }
    )


async def integrity_error_handler(
    request: Request, exc: IntegrityError
) -> JSONResponse:
    """Handle database integrity errors."""
    request_id = getattr(request.state, "request_id", "unknown")

    logger.error(
        f"Database integrity error in request {request_id}: {str(exc)}",
        extra={
            "request_id": request_id,
            "error": str(exc),
        }
    )

    # Parse common integrity constraint violations
    error_message = "Database constraint violation"
    code = "INTEGRITY_ERROR"

    if "unique constraint" in str(exc).lower():
        error_message = "Resource already exists"
        code = "DUPLICATE_RESOURCE"
    elif "foreign key constraint" in str(exc).lower():
        error_message = "Referenced resource does not exist"
        code = "INVALID_REFERENCE"
    elif "not null constraint" in str(exc).lower():
        error_message = "Required field is missing"
        code = "REQUIRED_FIELD_MISSING"

    return JSONResponse(
        status_code=status.HTTP_400_BAD_REQUEST,
        content={
            "error": error_message,
            "detail": "Database operation failed",
            "code": code,
            "request_id": request_id,
        }
    )


async def laser_engraving_exception_handler(
    request: Request, exc: LaserEngravingException
) -> JSONResponse:
    """Handle custom application exceptions."""
    request_id = getattr(request.state, "request_id", "unknown")

    logger.warning(
        f"Application error in request {request_id}: {exc.message}",
        extra={
            "request_id": request_id,
            "error": exc.message,
            "code": exc.code,
            "details": exc.details,
        }
    )

    # Map exception types to HTTP status codes
    status_code_map = {
        ValidationException: status.HTTP_400_BAD_REQUEST,
        AuthenticationException: status.HTTP_401_UNAUTHORIZED,
        AuthorizationException: status.HTTP_403_FORBIDDEN,
        ResourceNotFoundException: status.HTTP_404_NOT_FOUND,
        ResourceConflictException: status.HTTP_409_CONFLICT,
        FileProcessingException: status.HTTP_422_UNPROCESSABLE_ENTITY,
        ProcessingError: status.HTTP_422_UNPROCESSABLE_ENTITY,
        StorageError: status.HTTP_500_INTERNAL_SERVER_ERROR,
        SecurityError: status.HTTP_400_BAD_REQUEST,
        ValidationError: status.HTTP_400_BAD_REQUEST,
    }

    status_code = status_code_map.get(type(exc), status.HTTP_500_INTERNAL_SERVER_ERROR)

    return JSONResponse(
        status_code=status_code,
        content={
            "error": exc.message,
            "detail": exc.details.get("detail") if exc.details else None,
            "code": exc.code,
            "request_id": request_id,
        }
    )


async def http_exception_handler(
    request: Request, exc: HTTPException
) -> JSONResponse:
    """Handle HTTP exceptions with consistent format."""
    request_id = getattr(request.state, "request_id", "unknown")

    return JSONResponse(
        status_code=exc.status_code,
        content={
            "error": exc.detail,
            "detail": None,
            "code": f"HTTP_{exc.status_code}",
            "request_id": request_id,
        }
    )


def setup_exception_handlers(app):
    """Set up all exception handlers."""
    app.add_exception_handler(RequestValidationError, validation_exception_handler)
    app.add_exception_handler(IntegrityError, integrity_error_handler)
    app.add_exception_handler(LaserEngravingException, laser_engraving_exception_handler)
    app.add_exception_handler(HTTPException, http_exception_handler)