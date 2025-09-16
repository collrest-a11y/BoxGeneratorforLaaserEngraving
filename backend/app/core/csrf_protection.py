"""
CSRF (Cross-Site Request Forgery) protection middleware and utilities.
"""
import secrets
import hmac
import hashlib
import time
from typing import Optional, Callable, List, Set
from urllib.parse import urlparse
from fastapi import Request, Response, HTTPException, status
from fastapi.responses import JSONResponse
from starlette.middleware.base import BaseHTTPMiddleware
import redis.asyncio as redis
from loguru import logger

from .config import settings


class CSRFError(HTTPException):
    """Exception raised for CSRF protection failures."""

    def __init__(self, detail: str = "CSRF token validation failed"):
        super().__init__(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=detail
        )


class CSRFProtection:
    """
    CSRF protection implementation with token generation, validation,
    and double-submit cookie pattern.
    """

    # Token configuration
    TOKEN_LENGTH = 32
    TOKEN_HEADER_NAME = 'X-CSRF-Token'
    TOKEN_FORM_FIELD = 'csrf_token'
    COOKIE_NAME = 'csrf_token'
    COOKIE_SECURE = True  # Set to False for development over HTTP
    COOKIE_HTTPONLY = False  # Must be False so JavaScript can read it
    COOKIE_SAMESITE = 'strict'
    TOKEN_LIFETIME = 3600  # 1 hour

    # Methods that require CSRF protection
    PROTECTED_METHODS = {'POST', 'PUT', 'PATCH', 'DELETE'}

    # Safe methods that don't require CSRF protection
    SAFE_METHODS = {'GET', 'HEAD', 'OPTIONS', 'TRACE'}

    def __init__(self, secret_key: str = None, redis_url: str = None):
        """
        Initialize CSRF protection.

        Args:
            secret_key: Secret key for HMAC signing
            redis_url: Redis URL for token storage (optional)
        """
        self.secret_key = secret_key or settings.SECRET_KEY
        self.redis_url = redis_url or settings.REDIS_URL
        self.redis_client: Optional[redis.Redis] = None
        self._use_redis = False

    async def init_redis(self) -> None:
        """Initialize Redis connection for token storage."""
        try:
            self.redis_client = redis.from_url(
                self.redis_url,
                encoding='utf-8',
                decode_responses=True,
                retry_on_timeout=True
            )
            await self.redis_client.ping()
            self._use_redis = True
            logger.info("CSRF protection using Redis for token storage")
        except Exception as e:
            logger.warning(f"Redis not available for CSRF tokens, using stateless mode: {e}")
            self._use_redis = False

    def generate_token(self) -> str:
        """Generate a new CSRF token."""
        return secrets.token_urlsafe(self.TOKEN_LENGTH)

    def _generate_token_signature(self, token: str, timestamp: int) -> str:
        """Generate HMAC signature for token validation."""
        message = f"{token}:{timestamp}"
        signature = hmac.new(
            self.secret_key.encode(),
            message.encode(),
            hashlib.sha256
        ).hexdigest()
        return signature

    def _create_signed_token(self, token: str) -> str:
        """Create a signed token with timestamp."""
        timestamp = int(time.time())
        signature = self._generate_token_signature(token, timestamp)
        return f"{token}:{timestamp}:{signature}"

    def _verify_signed_token(self, signed_token: str) -> bool:
        """Verify a signed token."""
        try:
            parts = signed_token.split(':')
            if len(parts) != 3:
                return False

            token, timestamp_str, signature = parts
            timestamp = int(timestamp_str)

            # Check if token has expired
            if time.time() - timestamp > self.TOKEN_LIFETIME:
                return False

            # Verify signature
            expected_signature = self._generate_token_signature(token, timestamp)
            return hmac.compare_digest(signature, expected_signature)

        except (ValueError, TypeError):
            return False

    async def store_token(self, session_id: str, token: str) -> None:
        """Store CSRF token in Redis (if available)."""
        if self._use_redis and self.redis_client:
            try:
                key = f"csrf_token:{session_id}"
                await self.redis_client.setex(key, self.TOKEN_LIFETIME, token)
            except Exception as e:
                logger.error(f"Failed to store CSRF token in Redis: {e}")

    async def get_stored_token(self, session_id: str) -> Optional[str]:
        """Retrieve stored CSRF token from Redis."""
        if self._use_redis and self.redis_client:
            try:
                key = f"csrf_token:{session_id}"
                return await self.redis_client.get(key)
            except Exception as e:
                logger.error(f"Failed to retrieve CSRF token from Redis: {e}")
        return None

    async def delete_stored_token(self, session_id: str) -> None:
        """Delete stored CSRF token from Redis."""
        if self._use_redis and self.redis_client:
            try:
                key = f"csrf_token:{session_id}"
                await self.redis_client.delete(key)
            except Exception as e:
                logger.error(f"Failed to delete CSRF token from Redis: {e}")

    def _get_session_id(self, request: Request) -> str:
        """Extract session ID from request."""
        # Try to get session ID from various sources
        session_id = None

        # 1. From session cookie
        session_id = request.cookies.get('session_id')

        # 2. From authorization header (JWT token)
        if not session_id:
            auth_header = request.headers.get('Authorization')
            if auth_header and auth_header.startswith('Bearer '):
                # Use hash of JWT token as session ID
                token = auth_header[7:]
                session_id = hashlib.md5(token.encode()).hexdigest()

        # 3. From user agent + IP as fallback
        if not session_id:
            user_agent = request.headers.get('User-Agent', '')
            client_ip = request.client.host if request.client else 'unknown'
            session_id = hashlib.md5(f"{user_agent}:{client_ip}".encode()).hexdigest()

        return session_id

    async def generate_csrf_token(self, request: Request) -> str:
        """Generate and store a new CSRF token for the session."""
        token = self.generate_token()
        session_id = self._get_session_id(request)

        # Store token in Redis if available
        await self.store_token(session_id, token)

        # Return signed token for stateless mode
        return self._create_signed_token(token)

    def _extract_token_from_request(self, request: Request) -> Optional[str]:
        """Extract CSRF token from request headers or form data."""
        # 1. Check X-CSRF-Token header
        token = request.headers.get(self.TOKEN_HEADER_NAME)
        if token:
            return token

        # 2. Check custom headers
        token = request.headers.get('X-CSRFToken')  # Django style
        if token:
            return token

        # 3. For form data, we'll need to check in the middleware
        # since we can't easily read form data here without consuming the body
        return None

    async def _extract_token_from_form(self, request: Request) -> Optional[str]:
        """Extract CSRF token from form data (if available)."""
        if request.headers.get('Content-Type', '').startswith('application/x-www-form-urlencoded'):
            try:
                # This is a simplified extraction - in practice, you might want
                # to use FastAPI's form parsing capabilities
                body = await request.body()
                body_str = body.decode('utf-8')

                # Simple form parsing for csrf_token field
                for part in body_str.split('&'):
                    if part.startswith(f'{self.TOKEN_FORM_FIELD}='):
                        return part.split('=', 1)[1]
            except Exception:
                pass
        return None

    async def validate_csrf_token(self, request: Request) -> bool:
        """
        Validate CSRF token from request.

        Implements double-submit cookie pattern:
        1. Check if token exists in header/form
        2. Compare with stored token (Redis) or validate signature (stateless)
        3. Additional cookie validation for double-submit pattern
        """

        # Extract token from request
        token = self._extract_token_from_request(request)

        # If not in headers, try form data
        if not token:
            token = await self._extract_token_from_form(request)

        if not token:
            logger.warning("CSRF token not found in request")
            return False

        session_id = self._get_session_id(request)

        # Method 1: Redis-based validation (if available)
        if self._use_redis:
            stored_token = await self.get_stored_token(session_id)
            if stored_token:
                # Extract the original token from signed token
                try:
                    original_token = token.split(':')[0]
                    return hmac.compare_digest(stored_token, original_token)
                except IndexError:
                    return hmac.compare_digest(stored_token, token)

        # Method 2: Stateless validation using signed tokens
        if self._verify_signed_token(token):
            return True

        # Method 3: Double-submit cookie validation
        cookie_token = request.cookies.get(self.COOKIE_NAME)
        if cookie_token and hmac.compare_digest(cookie_token, token):
            return True

        logger.warning(f"CSRF token validation failed for session {session_id}")
        return False

    def set_csrf_cookie(self, response: Response, token: str) -> None:
        """Set CSRF token cookie in response."""
        response.set_cookie(
            key=self.COOKIE_NAME,
            value=token,
            max_age=self.TOKEN_LIFETIME,
            secure=self.COOKIE_SECURE and settings.ENVIRONMENT == 'production',
            httponly=self.COOKIE_HTTPONLY,
            samesite=self.COOKIE_SAMESITE
        )

    def should_protect_request(self, request: Request) -> bool:
        """Determine if request should be protected by CSRF."""
        # Only protect unsafe methods
        if request.method in self.SAFE_METHODS:
            return False

        # Skip CSRF for API endpoints with proper authentication
        # (assuming API clients use proper CORS and authentication)
        if self._is_api_request(request):
            return self._should_protect_api_request(request)

        return True

    def _is_api_request(self, request: Request) -> bool:
        """Check if this is an API request."""
        path = request.url.path

        # Check if path starts with API prefix
        if path.startswith('/api/'):
            return True

        # Check for API content types
        content_type = request.headers.get('Content-Type', '')
        if 'application/json' in content_type:
            return True

        # Check for API accept headers
        accept = request.headers.get('Accept', '')
        if 'application/json' in accept:
            return True

        return False

    def _should_protect_api_request(self, request: Request) -> bool:
        """Determine if API request should be CSRF protected."""
        # CSRF protection for API depends on authentication method

        # If using session-based authentication, protect against CSRF
        if request.cookies.get('session_id'):
            return True

        # If using JWT in Authorization header, usually don't need CSRF protection
        # because the token itself provides protection against CSRF
        auth_header = request.headers.get('Authorization')
        if auth_header and auth_header.startswith('Bearer '):
            # Still protect if request might be from browser (has Origin header)
            origin = request.headers.get('Origin')
            return origin is not None

        # Default to protection for API requests without clear authentication
        return True


class CSRFMiddleware(BaseHTTPMiddleware):
    """FastAPI middleware for CSRF protection."""

    # Paths that should be excluded from CSRF protection
    EXCLUDED_PATHS = {
        '/docs', '/redoc', '/openapi.json',
        '/health', '/healthz', '/ready',
        '/api/v1/auth/login',  # Login endpoint creates the token
        '/api/v1/auth/register',  # Registration endpoint
    }

    # Paths that should always be protected
    ALWAYS_PROTECTED_PATHS = {
        '/api/v1/auth/logout',
        '/api/v1/auth/change-password',
        '/api/v1/auth/delete-account',
    }

    def __init__(self, app, secret_key: str = None, redis_url: str = None):
        super().__init__(app)
        self.csrf_protection = CSRFProtection(secret_key, redis_url)
        self._initialized = False

    async def dispatch(self, request: Request, call_next: Callable) -> Response:
        # Initialize Redis on first request
        if not self._initialized:
            await self.csrf_protection.init_redis()
            self._initialized = True

        # Check if this path should be excluded
        if self._should_exclude_path(request.url.path):
            return await call_next(request)

        # Check if request should be protected
        should_protect = (
            request.url.path in self.ALWAYS_PROTECTED_PATHS or
            self.csrf_protection.should_protect_request(request)
        )

        if should_protect and request.method in self.csrf_protection.PROTECTED_METHODS:
            # Validate CSRF token
            is_valid = await self.csrf_protection.validate_csrf_token(request)

            if not is_valid:
                logger.warning(
                    f"CSRF validation failed for {request.method} {request.url.path}",
                    extra={
                        'method': request.method,
                        'path': request.url.path,
                        'client_ip': request.client.host if request.client else None,
                        'user_agent': request.headers.get('User-Agent'),
                        'origin': request.headers.get('Origin'),
                        'referer': request.headers.get('Referer')
                    }
                )

                return JSONResponse(
                    status_code=status.HTTP_403_FORBIDDEN,
                    content={
                        'error': 'CSRF token validation failed',
                        'detail': 'Invalid or missing CSRF token'
                    }
                )

        # Process request
        response = await call_next(request)

        # Add CSRF token to response for state-changing requests
        if (
            request.method in {'GET', 'POST'} and
            response.status_code < 400 and
            not self._should_exclude_path(request.url.path)
        ):
            await self._add_csrf_token_to_response(request, response)

        return response

    def _should_exclude_path(self, path: str) -> bool:
        """Check if path should be excluded from CSRF protection."""
        # Remove query parameters
        path = path.split('?')[0].rstrip('/')

        # Check exact matches
        if path in self.EXCLUDED_PATHS:
            return True

        # Check patterns
        if path.startswith('/static/') or path.startswith('/assets/'):
            return True

        return False

    async def _add_csrf_token_to_response(self, request: Request, response: Response) -> None:
        """Add CSRF token to response headers and cookies."""
        try:
            # Generate new token
            token = await self.csrf_protection.generate_csrf_token(request)

            # Add to response headers
            response.headers['X-CSRF-Token'] = token

            # Set cookie for double-submit pattern
            self.csrf_protection.set_csrf_cookie(response, token)

        except Exception as e:
            logger.error(f"Failed to add CSRF token to response: {e}")


# Global CSRF protection instance
csrf_protection = CSRFProtection()


def setup_csrf_middleware(app, secret_key: str = None, redis_url: str = None):
    """Set up CSRF protection middleware."""
    app.add_middleware(CSRFMiddleware, secret_key=secret_key, redis_url=redis_url)
    logger.info("CSRF protection middleware enabled")


async def get_csrf_token(request: Request) -> str:
    """Helper function to get CSRF token for templates or API responses."""
    return await csrf_protection.generate_csrf_token(request)