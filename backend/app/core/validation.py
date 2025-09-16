"""
Input validation middleware and schemas for API security.
"""
import re
from typing import Any, Dict, List, Optional, Union, Type, Callable
from fastapi import Request, Response, HTTPException, status
from fastapi.responses import JSONResponse
from starlette.middleware.base import BaseHTTPMiddleware
from pydantic import BaseModel, Field, validator, ValidationError
from loguru import logger
import json


class ValidationError(HTTPException):
    """Exception raised for validation errors."""

    def __init__(self, detail: str = "Validation failed", errors: List[Dict[str, Any]] = None):
        self.errors = errors or []
        super().__init__(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail={
                'error': detail,
                'validation_errors': self.errors
            }
        )


class BaseSecureModel(BaseModel):
    """Base Pydantic model with security validation."""

    class Config:
        # Strict validation
        str_strip_whitespace = True
        validate_assignment = True
        use_enum_values = True

    @validator('*', pre=True)
    def validate_string_length(cls, v, field):
        """Validate string lengths to prevent buffer overflow attacks."""
        if isinstance(v, str):
            # Default max length for string fields
            max_length = getattr(field.field_info, 'max_length', 10000)
            if len(v) > max_length:
                raise ValueError(f"String too long (max {max_length} characters)")

            # Check for null bytes (common in injection attacks)
            if '\x00' in v:
                raise ValueError("Null bytes not allowed in string input")

        return v

    @validator('*', pre=True)
    def validate_no_script_tags(cls, v, field):
        """Prevent script tags in string inputs."""
        if isinstance(v, str) and field.name not in getattr(cls, '_allow_html_fields', []):
            # Simple check for script tags
            if re.search(r'<script[^>]*>.*?</script>', v, re.IGNORECASE | re.DOTALL):
                raise ValueError("Script tags are not allowed")

            # Check for common XSS patterns
            xss_patterns = [
                r'javascript:', r'vbscript:', r'onload=', r'onerror=',
                r'eval\s*\(', r'document\.write'
            ]

            for pattern in xss_patterns:
                if re.search(pattern, v, re.IGNORECASE):
                    raise ValueError("Potentially malicious content detected")

        return v


# Common validation schemas
class EmailStr(str):
    """Email string validation."""

    @classmethod
    def __get_validators__(cls):
        yield cls.validate

    @classmethod
    def validate(cls, v):
        if not isinstance(v, str):
            raise TypeError('string required')

        # Simple email regex
        email_pattern = r'^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$'
        if not re.match(email_pattern, v):
            raise ValueError('invalid email format')

        # Check for dangerous characters
        dangerous_chars = ['<', '>', '"', "'", '&', '\n', '\r', '\t']
        if any(char in v for char in dangerous_chars):
            raise ValueError('email contains invalid characters')

        return v


class SecureString(str):
    """Secure string with validation."""

    def __init__(self, min_length: int = 0, max_length: int = 255,
                 allow_special_chars: bool = True, pattern: Optional[str] = None):
        self.min_length = min_length
        self.max_length = max_length
        self.allow_special_chars = allow_special_chars
        self.pattern = pattern

    @classmethod
    def __get_validators__(cls):
        yield cls.validate

    @classmethod
    def validate(cls, v, values=None, **kwargs):
        if not isinstance(v, str):
            raise TypeError('string required')

        # Length validation
        if hasattr(cls, 'min_length') and len(v) < cls.min_length:
            raise ValueError(f'string too short (min {cls.min_length} characters)')

        if hasattr(cls, 'max_length') and len(v) > cls.max_length:
            raise ValueError(f'string too long (max {cls.max_length} characters)')

        # Pattern validation
        if hasattr(cls, 'pattern') and cls.pattern:
            if not re.match(cls.pattern, v):
                raise ValueError('string does not match required pattern')

        # Check for null bytes
        if '\x00' in v:
            raise ValueError('null bytes not allowed')

        # Special character validation
        if hasattr(cls, 'allow_special_chars') and not cls.allow_special_chars:
            if re.search(r'[<>"\'\&\n\r\t]', v):
                raise ValueError('special characters not allowed')

        return v


class Username(SecureString):
    """Username validation."""
    min_length = 3
    max_length = 50
    pattern = r'^[a-zA-Z0-9_-]+$'


class SafeFilename(SecureString):
    """Safe filename validation."""
    max_length = 255
    pattern = r'^[a-zA-Z0-9._-]+$'


class UUID4String(str):
    """UUID4 string validation."""

    @classmethod
    def __get_validators__(cls):
        yield cls.validate

    @classmethod
    def validate(cls, v):
        if not isinstance(v, str):
            raise TypeError('string required')

        uuid_pattern = r'^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$'
        if not re.match(uuid_pattern, v, re.IGNORECASE):
            raise ValueError('invalid UUID4 format')

        return v.lower()


# Request validation schemas
class PaginationParams(BaseSecureModel):
    """Pagination parameters validation."""
    page: int = Field(1, ge=1, le=10000, description="Page number")
    size: int = Field(20, ge=1, le=100, description="Items per page")
    sort: Optional[str] = Field(None, max_length=100, regex=r'^[a-zA-Z0-9_.-]+:(asc|desc)$')


class SearchParams(BaseSecureModel):
    """Search parameters validation."""
    query: str = Field(..., min_length=1, max_length=200, description="Search query")
    filters: Optional[Dict[str, str]] = Field(None, description="Additional filters")

    @validator('query')
    def validate_search_query(cls, v):
        # Prevent SQL injection in search queries
        dangerous_patterns = ['--', ';', '/*', '*/', 'union', 'select', 'drop', 'delete']
        v_lower = v.lower()

        for pattern in dangerous_patterns:
            if pattern in v_lower:
                raise ValueError(f'Search query contains disallowed pattern: {pattern}')

        return v

    @validator('filters')
    def validate_filters(cls, v):
        if v is not None:
            # Limit number of filters
            if len(v) > 10:
                raise ValueError('Too many filters (max 10)')

            # Validate filter keys and values
            for key, value in v.items():
                if not re.match(r'^[a-zA-Z0-9_-]+$', key):
                    raise ValueError(f'Invalid filter key: {key}')

                if len(str(value)) > 100:
                    raise ValueError(f'Filter value too long for key: {key}')

        return v


class FileUploadParams(BaseSecureModel):
    """File upload parameters validation."""
    filename: SafeFilename = Field(..., description="Filename")
    file_type: str = Field(..., max_length=20, regex=r'^[a-zA-Z0-9/]+$')
    file_size: int = Field(..., gt=0, le=50*1024*1024)  # Max 50MB

    @validator('file_type')
    def validate_file_type(cls, v):
        allowed_types = {
            'image/png', 'image/jpeg', 'image/gif', 'image/webp',
            'image/svg+xml', 'application/pdf', 'text/plain',
            'application/json', 'text/csv'
        }

        if v not in allowed_types:
            raise ValueError(f'File type {v} not allowed')

        return v


class AuthenticationRequest(BaseSecureModel):
    """Authentication request validation."""
    email: EmailStr = Field(..., description="User email")
    password: str = Field(..., min_length=8, max_length=128, description="User password")

    @validator('password')
    def validate_password_strength(cls, v):
        # Basic password strength validation
        if len(v) < 8:
            raise ValueError('Password must be at least 8 characters long')

        # Check for at least one digit, one lowercase, one uppercase
        if not re.search(r'[0-9]', v):
            raise ValueError('Password must contain at least one digit')

        if not re.search(r'[a-z]', v):
            raise ValueError('Password must contain at least one lowercase letter')

        if not re.search(r'[A-Z]', v):
            raise ValueError('Password must contain at least one uppercase letter')

        # Check for common weak passwords
        weak_passwords = {
            'password', '12345678', 'password123', 'admin123',
            'qwerty123', 'letmein123', 'welcome123'
        }

        if v.lower() in weak_passwords:
            raise ValueError('Password is too common')

        return v


class ValidationMiddleware(BaseHTTPMiddleware):
    """Middleware for request validation."""

    def __init__(self, app, strict_validation: bool = True):
        """
        Initialize validation middleware.

        Args:
            app: FastAPI application
            strict_validation: If True, block invalid requests; if False, log only
        """
        super().__init__(app)
        self.strict_validation = strict_validation

        # Paths to exclude from validation
        self.excluded_paths = {
            '/docs', '/redoc', '/openapi.json',
            '/health', '/healthz', '/ready'
        }

        # Size limits
        self.max_request_size = 10 * 1024 * 1024  # 10MB
        self.max_query_params = 50
        self.max_headers_size = 8192

    async def dispatch(self, request: Request, call_next: Callable) -> Response:
        """Process request through validation."""

        # Skip validation for excluded paths
        if self._should_exclude_path(request.url.path):
            return await call_next(request)

        # Validate request size and structure
        validation_errors = []

        try:
            # Check request size
            content_length = request.headers.get('Content-Length')
            if content_length and int(content_length) > self.max_request_size:
                validation_errors.append({
                    'type': 'request_too_large',
                    'message': f'Request size exceeds {self.max_request_size} bytes'
                })

            # Check number of query parameters
            if len(request.query_params) > self.max_query_params:
                validation_errors.append({
                    'type': 'too_many_parameters',
                    'message': f'Too many query parameters (max {self.max_query_params})'
                })

            # Check header size
            headers_size = sum(len(k) + len(v) for k, v in request.headers.items())
            if headers_size > self.max_headers_size:
                validation_errors.append({
                    'type': 'headers_too_large',
                    'message': f'Headers size exceeds {self.max_headers_size} bytes'
                })

            # Validate common parameters
            if request.query_params:
                validation_errors.extend(self._validate_query_params(request.query_params))

            # Validate request body structure
            if request.method in ['POST', 'PUT', 'PATCH']:
                body_errors = await self._validate_request_body(request)
                validation_errors.extend(body_errors)

        except Exception as e:
            logger.error(f"Validation middleware error: {e}")
            validation_errors.append({
                'type': 'validation_error',
                'message': 'Request validation failed'
            })

        # Handle validation errors
        if validation_errors:
            logger.warning(
                f"Request validation failed: {request.method} {request.url.path}",
                extra={
                    'method': request.method,
                    'path': request.url.path,
                    'client_ip': request.client.host if request.client else None,
                    'validation_errors': validation_errors
                }
            )

            if self.strict_validation:
                return JSONResponse(
                    status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                    content={
                        'error': 'Request validation failed',
                        'validation_errors': validation_errors
                    }
                )

        # Process the request
        return await call_next(request)

    def _should_exclude_path(self, path: str) -> bool:
        """Check if path should be excluded from validation."""
        path = path.split('?')[0].rstrip('/')

        for excluded in self.excluded_paths:
            if path.startswith(excluded):
                return True

        return False

    def _validate_query_params(self, query_params) -> List[Dict[str, Any]]:
        """Validate query parameters."""
        errors = []

        for key, value in query_params.items():
            # Check parameter name
            if not re.match(r'^[a-zA-Z0-9_-]+$', key):
                errors.append({
                    'type': 'invalid_parameter_name',
                    'parameter': key,
                    'message': 'Parameter name contains invalid characters'
                })

            # Check parameter value length
            if len(str(value)) > 1000:
                errors.append({
                    'type': 'parameter_too_long',
                    'parameter': key,
                    'message': 'Parameter value too long (max 1000 characters)'
                })

            # Check for dangerous characters
            dangerous_chars = ['\x00', '\x01', '\x02', '\x03', '\x04']
            if any(char in str(value) for char in dangerous_chars):
                errors.append({
                    'type': 'dangerous_characters',
                    'parameter': key,
                    'message': 'Parameter contains dangerous characters'
                })

        return errors

    async def _validate_request_body(self, request: Request) -> List[Dict[str, Any]]:
        """Validate request body structure."""
        errors = []

        try:
            content_type = request.headers.get('Content-Type', '')

            if 'application/json' in content_type:
                body = await request.body()
                if body:
                    try:
                        # Try to parse JSON
                        json_data = json.loads(body)

                        # Check nesting depth (prevent deeply nested objects)
                        if self._get_json_depth(json_data) > 10:
                            errors.append({
                                'type': 'json_too_deep',
                                'message': 'JSON structure too deeply nested (max 10 levels)'
                            })

                        # Check for excessively large arrays
                        if self._has_large_arrays(json_data):
                            errors.append({
                                'type': 'array_too_large',
                                'message': 'JSON contains arrays that are too large (max 1000 items)'
                            })

                        # Reset body for downstream processing
                        async def receive():
                            return {"type": "http.request", "body": body}
                        request._receive = receive

                    except json.JSONDecodeError as e:
                        errors.append({
                            'type': 'invalid_json',
                            'message': f'Invalid JSON format: {str(e)}'
                        })

        except Exception as e:
            errors.append({
                'type': 'body_validation_error',
                'message': f'Request body validation failed: {str(e)}'
            })

        return errors

    def _get_json_depth(self, obj, depth=0):
        """Calculate the depth of a JSON object."""
        if depth > 10:  # Prevent excessive recursion
            return depth

        if isinstance(obj, dict):
            return max([self._get_json_depth(v, depth + 1) for v in obj.values()], default=depth)
        elif isinstance(obj, list):
            return max([self._get_json_depth(item, depth + 1) for item in obj], default=depth)
        else:
            return depth

    def _has_large_arrays(self, obj):
        """Check if JSON contains arrays that are too large."""
        if isinstance(obj, list):
            if len(obj) > 1000:
                return True
            return any(self._has_large_arrays(item) for item in obj)
        elif isinstance(obj, dict):
            return any(self._has_large_arrays(v) for v in obj.values())
        return False


# Validation helper functions
def validate_with_schema(data: Dict[str, Any], schema: Type[BaseModel]) -> BaseModel:
    """
    Validate data against a Pydantic schema.

    Args:
        data: Data to validate
        schema: Pydantic model schema

    Returns:
        Validated model instance

    Raises:
        ValidationError: If validation fails
    """
    try:
        return schema(**data)
    except ValidationError as e:
        errors = []
        for error in e.errors():
            errors.append({
                'field': '.'.join(str(x) for x in error['loc']),
                'message': error['msg'],
                'type': error['type']
            })
        raise ValidationError("Validation failed", errors)


def sanitize_string_input(value: str, max_length: int = 1000) -> str:
    """
    Sanitize string input by removing dangerous characters.

    Args:
        value: String to sanitize
        max_length: Maximum allowed length

    Returns:
        Sanitized string
    """
    if not isinstance(value, str):
        return str(value)

    # Remove null bytes and control characters
    sanitized = ''.join(char for char in value if ord(char) >= 32 or char in '\t\n\r')

    # Truncate if too long
    if len(sanitized) > max_length:
        sanitized = sanitized[:max_length]

    return sanitized.strip()


def setup_validation_middleware(app, strict_validation: bool = True):
    """Set up request validation middleware."""
    app.add_middleware(ValidationMiddleware, strict_validation=strict_validation)
    logger.info("Request validation middleware enabled")