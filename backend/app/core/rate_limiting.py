"""
Rate limiting middleware with Redis backend and configurable thresholds.
"""
import time
import asyncio
from typing import Dict, Optional, Tuple, Callable, List
from datetime import datetime, timedelta
from fastapi import Request, Response, HTTPException, status
from fastapi.responses import JSONResponse
from starlette.middleware.base import BaseHTTPMiddleware
import redis.asyncio as redis
from loguru import logger
import json
import hashlib

from .config import settings


class RateLimitExceeded(HTTPException):
    """Exception raised when rate limit is exceeded."""

    def __init__(self, retry_after: int, limit: int, window: int):
        self.retry_after = retry_after
        self.limit = limit
        self.window = window
        super().__init__(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail={
                'error': 'Rate limit exceeded',
                'retry_after': retry_after,
                'limit': limit,
                'window': window
            }
        )


class RateLimitConfig:
    """Configuration for rate limiting rules."""

    def __init__(
        self,
        requests: int,
        window: int,
        burst_requests: Optional[int] = None,
        burst_window: Optional[int] = None,
        progressive_penalty: bool = True
    ):
        """
        Initialize rate limit configuration.

        Args:
            requests: Number of requests allowed in the window
            window: Time window in seconds
            burst_requests: Burst limit (if different from normal limit)
            burst_window: Burst window in seconds
            progressive_penalty: Enable progressive penalties for violations
        """
        self.requests = requests
        self.window = window
        self.burst_requests = burst_requests or requests * 2
        self.burst_window = burst_window or min(window // 10, 60)
        self.progressive_penalty = progressive_penalty


class RateLimiter:
    """
    Redis-backed rate limiter with support for multiple algorithms and
    progressive penalties.
    """

    # Rate limit configurations by endpoint pattern
    ENDPOINT_CONFIGS = {
        # Authentication endpoints - stricter limits
        '/api/v1/auth/login': RateLimitConfig(5, 300),  # 5 requests per 5 minutes
        '/api/v1/auth/register': RateLimitConfig(3, 3600),  # 3 requests per hour
        '/api/v1/auth/reset-password': RateLimitConfig(3, 3600),  # 3 requests per hour
        '/api/v1/auth/refresh': RateLimitConfig(10, 300),  # 10 requests per 5 minutes

        # File upload endpoints - moderate limits
        '/api/v1/images/upload': RateLimitConfig(20, 300),  # 20 uploads per 5 minutes
        '/api/v1/boxes/generate': RateLimitConfig(50, 300),  # 50 generations per 5 minutes

        # General API endpoints - relaxed limits
        '/api/v1/boxes': RateLimitConfig(100, 60),  # 100 requests per minute
        '/api/v1/materials': RateLimitConfig(200, 60),  # 200 requests per minute
        '/api/v1/calibration': RateLimitConfig(50, 60),  # 50 requests per minute

        # Default configuration
        'default': RateLimitConfig(100, 60)  # 100 requests per minute
    }

    # Progressive penalty multipliers
    PENALTY_MULTIPLIERS = [1, 2, 4, 8, 16, 32]  # Exponential backoff

    def __init__(self, redis_url: str = None):
        """Initialize rate limiter with Redis connection."""
        self.redis_url = redis_url or settings.REDIS_URL
        self.redis_client: Optional[redis.Redis] = None
        self._connected = False

    async def connect(self) -> None:
        """Connect to Redis."""
        try:
            self.redis_client = redis.from_url(
                self.redis_url,
                encoding='utf-8',
                decode_responses=True,
                retry_on_timeout=True,
                socket_connect_timeout=5,
                socket_timeout=5
            )

            # Test connection
            await self.redis_client.ping()
            self._connected = True
            logger.info("Connected to Redis for rate limiting")

        except Exception as e:
            logger.error(f"Failed to connect to Redis: {e}")
            self._connected = False

    async def disconnect(self) -> None:
        """Disconnect from Redis."""
        if self.redis_client:
            await self.redis_client.close()
            self._connected = False

    def _get_rate_limit_config(self, endpoint: str) -> RateLimitConfig:
        """Get rate limit configuration for an endpoint."""
        # Try exact match first
        if endpoint in self.ENDPOINT_CONFIGS:
            return self.ENDPOINT_CONFIGS[endpoint]

        # Try pattern matching
        for pattern, config in self.ENDPOINT_CONFIGS.items():
            if pattern != 'default' and endpoint.startswith(pattern):
                return config

        # Return default configuration
        return self.ENDPOINT_CONFIGS['default']

    def _get_client_identifier(self, request: Request) -> str:
        """Get unique identifier for the client."""
        # Prefer authenticated user ID
        if hasattr(request.state, 'user_id'):
            return f"user:{request.state.user_id}"

        # Fall back to IP address
        client_ip = request.client.host if request.client else 'unknown'

        # Consider X-Forwarded-For header for proxy setups
        forwarded_for = request.headers.get('X-Forwarded-For')
        if forwarded_for:
            client_ip = forwarded_for.split(',')[0].strip()

        return f"ip:{client_ip}"

    def _get_cache_keys(
        self,
        client_id: str,
        endpoint: str,
        config: RateLimitConfig
    ) -> Tuple[str, str, str]:
        """Generate Redis cache keys for rate limiting."""
        # Create base key
        base_key = f"rate_limit:{hashlib.md5(f'{client_id}:{endpoint}'.encode()).hexdigest()}"

        # Keys for different time windows
        current_window = int(time.time()) // config.window
        burst_window = int(time.time()) // config.burst_window

        window_key = f"{base_key}:window:{current_window}"
        burst_key = f"{base_key}:burst:{burst_window}"
        penalty_key = f"{base_key}:penalty"

        return window_key, burst_key, penalty_key

    async def _get_penalty_multiplier(self, penalty_key: str) -> int:
        """Get current penalty multiplier for progressive penalties."""
        if not self._connected:
            return 1

        try:
            penalty_data = await self.redis_client.get(penalty_key)
            if penalty_data:
                penalty_info = json.loads(penalty_data)
                violations = penalty_info.get('violations', 0)
                last_violation = penalty_info.get('last_violation', 0)

                # Reset penalties after 24 hours of good behavior
                if time.time() - last_violation > 86400:
                    await self.redis_client.delete(penalty_key)
                    return 1

                # Return penalty multiplier based on violation count
                penalty_index = min(violations, len(self.PENALTY_MULTIPLIERS) - 1)
                return self.PENALTY_MULTIPLIERS[penalty_index]

        except Exception as e:
            logger.error(f"Failed to get penalty multiplier: {e}")

        return 1

    async def _record_violation(self, penalty_key: str) -> None:
        """Record a rate limit violation for progressive penalties."""
        if not self._connected:
            return

        try:
            penalty_data = await self.redis_client.get(penalty_key)
            violations = 1
            if penalty_data:
                penalty_info = json.loads(penalty_data)
                violations = penalty_info.get('violations', 0) + 1

            penalty_info = {
                'violations': violations,
                'last_violation': time.time()
            }

            # Store penalty info with 7-day expiration
            await self.redis_client.setex(
                penalty_key,
                604800,  # 7 days
                json.dumps(penalty_info)
            )

        except Exception as e:
            logger.error(f"Failed to record violation: {e}")

    async def check_rate_limit(
        self,
        request: Request,
        endpoint: str
    ) -> Tuple[bool, Dict[str, any]]:
        """
        Check if request is within rate limits.

        Args:
            request: FastAPI request object
            endpoint: Normalized endpoint path

        Returns:
            Tuple of (is_allowed, rate_limit_info)
        """

        # If Redis is not connected, allow all requests
        if not self._connected:
            return True, {
                'limit': 'unlimited',
                'remaining': 'unlimited',
                'reset': 'unknown',
                'retry_after': 0
            }

        client_id = self._get_client_identifier(request)
        config = self._get_rate_limit_config(endpoint)

        # Get cache keys
        window_key, burst_key, penalty_key = self._get_cache_keys(client_id, endpoint, config)

        try:
            # Get current counts
            pipe = self.redis_client.pipeline()
            pipe.get(window_key)
            pipe.get(burst_key)
            results = await pipe.execute()

            window_count = int(results[0] or 0)
            burst_count = int(results[1] or 0)

            # Get penalty multiplier
            penalty_multiplier = await self._get_penalty_multiplier(penalty_key)

            # Adjust limits based on penalties
            effective_limit = max(1, config.requests // penalty_multiplier)
            effective_burst_limit = max(1, config.burst_requests // penalty_multiplier)

            # Check burst limit first
            if burst_count >= effective_burst_limit:
                await self._record_violation(penalty_key)
                retry_after = config.burst_window
                return False, {
                    'limit': effective_burst_limit,
                    'remaining': 0,
                    'reset': int(time.time()) + retry_after,
                    'retry_after': retry_after,
                    'window': config.burst_window,
                    'type': 'burst_limit'
                }

            # Check window limit
            if window_count >= effective_limit:
                await self._record_violation(penalty_key)
                current_window = int(time.time()) // config.window
                retry_after = (current_window + 1) * config.window - int(time.time())
                return False, {
                    'limit': effective_limit,
                    'remaining': 0,
                    'reset': int(time.time()) + retry_after,
                    'retry_after': retry_after,
                    'window': config.window,
                    'type': 'window_limit'
                }

            # Increment counters
            pipe = self.redis_client.pipeline()
            pipe.incr(window_key)
            pipe.expire(window_key, config.window)
            pipe.incr(burst_key)
            pipe.expire(burst_key, config.burst_window)
            await pipe.execute()

            # Calculate reset time
            current_window = int(time.time()) // config.window
            reset_time = (current_window + 1) * config.window

            return True, {
                'limit': effective_limit,
                'remaining': max(0, effective_limit - window_count - 1),
                'reset': reset_time,
                'retry_after': 0,
                'window': config.window,
                'penalty_multiplier': penalty_multiplier
            }

        except Exception as e:
            logger.error(f"Rate limiting check failed: {e}")
            # On error, allow the request to proceed
            return True, {
                'limit': 'error',
                'remaining': 'error',
                'reset': 'error',
                'retry_after': 0
            }

    async def get_rate_limit_stats(self, client_id: str) -> Dict[str, any]:
        """Get rate limiting statistics for a client."""
        if not self._connected:
            return {'error': 'Redis not connected'}

        try:
            stats = {}
            current_time = int(time.time())

            # Check stats for each endpoint
            for endpoint, config in self.ENDPOINT_CONFIGS.items():
                window_key, burst_key, penalty_key = self._get_cache_keys(client_id, endpoint, config)

                pipe = self.redis_client.pipeline()
                pipe.get(window_key)
                pipe.get(burst_key)
                pipe.get(penalty_key)
                results = await pipe.execute()

                window_count = int(results[0] or 0)
                burst_count = int(results[1] or 0)
                penalty_data = results[2]

                penalty_info = {}
                if penalty_data:
                    penalty_info = json.loads(penalty_data)

                stats[endpoint] = {
                    'window_count': window_count,
                    'burst_count': burst_count,
                    'window_limit': config.requests,
                    'burst_limit': config.burst_requests,
                    'penalty_violations': penalty_info.get('violations', 0),
                    'last_violation': penalty_info.get('last_violation', 0)
                }

            return stats

        except Exception as e:
            logger.error(f"Failed to get rate limit stats: {e}")
            return {'error': str(e)}


class RateLimitMiddleware(BaseHTTPMiddleware):
    """FastAPI middleware for rate limiting."""

    def __init__(self, app, redis_url: str = None):
        super().__init__(app)
        self.rate_limiter = RateLimiter(redis_url)
        self._startup_complete = False

    async def dispatch(self, request: Request, call_next: Callable) -> Response:
        # Initialize Redis connection on first request
        if not self._startup_complete:
            await self.rate_limiter.connect()
            self._startup_complete = True

        # Skip rate limiting for health checks and static files
        if self._should_skip_rate_limiting(request):
            return await call_next(request)

        # Normalize endpoint path
        endpoint = self._normalize_endpoint(request.url.path)

        # Check rate limit
        is_allowed, rate_info = await self.rate_limiter.check_rate_limit(request, endpoint)

        if not is_allowed:
            # Log rate limit violation
            client_id = self.rate_limiter._get_client_identifier(request)
            logger.warning(
                f"Rate limit exceeded for {client_id} on {endpoint}",
                extra={
                    'client_id': client_id,
                    'endpoint': endpoint,
                    'rate_info': rate_info
                }
            )

            # Return rate limit exceeded response
            response = JSONResponse(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                content={
                    'error': 'Rate limit exceeded',
                    'retry_after': rate_info['retry_after'],
                    'limit': rate_info['limit'],
                    'window': rate_info['window']
                }
            )

            # Add rate limit headers
            self._add_rate_limit_headers(response, rate_info)
            return response

        # Process request
        response = await call_next(request)

        # Add rate limit headers to successful responses
        self._add_rate_limit_headers(response, rate_info)

        return response

    def _should_skip_rate_limiting(self, request: Request) -> bool:
        """Check if rate limiting should be skipped for this request."""
        path = request.url.path

        # Skip for health checks
        if path in ['/health', '/healthz', '/ready']:
            return True

        # Skip for static files
        if path.startswith('/static/') or path.startswith('/assets/'):
            return True

        # Skip for API documentation
        if path in ['/docs', '/redoc', '/openapi.json']:
            return True

        return False

    def _normalize_endpoint(self, path: str) -> str:
        """Normalize endpoint path for rate limiting."""
        # Remove query parameters
        path = path.split('?')[0]

        # Remove trailing slashes
        path = path.rstrip('/')

        # Replace ID patterns with placeholders for grouping
        import re
        # Replace UUIDs
        path = re.sub(r'/[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}', '/{id}', path)
        # Replace numeric IDs
        path = re.sub(r'/\d+', '/{id}', path)

        return path

    def _add_rate_limit_headers(self, response: Response, rate_info: Dict[str, any]) -> None:
        """Add rate limiting headers to the response."""
        response.headers['X-RateLimit-Limit'] = str(rate_info.get('limit', 'unknown'))
        response.headers['X-RateLimit-Remaining'] = str(rate_info.get('remaining', 'unknown'))
        response.headers['X-RateLimit-Reset'] = str(rate_info.get('reset', 'unknown'))

        if rate_info.get('retry_after', 0) > 0:
            response.headers['Retry-After'] = str(rate_info['retry_after'])

        if 'window' in rate_info:
            response.headers['X-RateLimit-Window'] = str(rate_info['window'])


# Global rate limiter instance
rate_limiter = RateLimiter()


async def setup_rate_limiting() -> None:
    """Initialize rate limiting system."""
    if settings.RATE_LIMIT_ENABLED:
        await rate_limiter.connect()
        logger.info("Rate limiting initialized")
    else:
        logger.info("Rate limiting disabled")


async def cleanup_rate_limiting() -> None:
    """Cleanup rate limiting system."""
    await rate_limiter.disconnect()
    logger.info("Rate limiting cleanup complete")