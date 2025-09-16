"""
Redis caching service with connection management and health checks.
"""
import json
import pickle
import logging
from typing import Any, Optional, Union, Dict, List
from datetime import timedelta, datetime
import redis.asyncio as redis
from redis.asyncio.retry import Retry
from redis.backoff import ExponentialBackoff
from redis.exceptions import RedisError, ConnectionError
import asyncio
from contextlib import asynccontextmanager

from .config import settings

logger = logging.getLogger(__name__)


class CacheError(Exception):
    """Custom exception for cache-related errors."""
    pass


class RedisCache:
    """
    Redis-based caching service with connection pooling, error handling,
    and performance optimization features.
    """

    def __init__(self):
        self._pool: Optional[redis.ConnectionPool] = None
        self._client: Optional[redis.Redis] = None
        self._health_check_interval = 30  # seconds
        self._last_health_check = 0
        self._is_healthy = False
        self._circuit_breaker_failures = 0
        self._circuit_breaker_threshold = 5
        self._circuit_breaker_timeout = 60  # seconds
        self._circuit_breaker_reset_time = 0

    async def initialize(self):
        """Initialize Redis connection pool and client."""
        try:
            retry_policy = Retry(
                ExponentialBackoff(),
                retries=3
            )

            self._pool = redis.ConnectionPool.from_url(
                settings.REDIS_URL,
                encoding="utf-8",
                decode_responses=False,
                max_connections=20,
                retry=retry_policy,
                retry_on_timeout=True,
                socket_keepalive=True,
                socket_keepalive_options={},
                health_check_interval=30
            )

            self._client = redis.Redis(connection_pool=self._pool)

            # Test connection
            await self._client.ping()
            self._is_healthy = True
            logger.info("Redis cache initialized successfully")

        except Exception as e:
            logger.error(f"Failed to initialize Redis cache: {e}")
            self._is_healthy = False
            raise CacheError(f"Redis initialization failed: {e}")

    async def close(self):
        """Close Redis connections and cleanup."""
        if self._client:
            await self._client.close()
        if self._pool:
            await self._pool.disconnect()
        logger.info("Redis cache connections closed")

    @asynccontextmanager
    async def get_client(self):
        """Context manager for Redis client with circuit breaker pattern."""
        if not self._is_healthy and not await self._check_circuit_breaker():
            raise CacheError("Redis cache is unavailable (circuit breaker open)")

        try:
            yield self._client
            # Reset failure count on successful operation
            self._circuit_breaker_failures = 0
        except (ConnectionError, RedisError) as e:
            self._circuit_breaker_failures += 1
            if self._circuit_breaker_failures >= self._circuit_breaker_threshold:
                self._circuit_breaker_reset_time = datetime.now().timestamp() + self._circuit_breaker_timeout
                self._is_healthy = False
                logger.warning(f"Circuit breaker opened due to Redis failures: {e}")
            raise CacheError(f"Redis operation failed: {e}")

    async def _check_circuit_breaker(self) -> bool:
        """Check if circuit breaker should be reset."""
        now = datetime.now().timestamp()
        if now > self._circuit_breaker_reset_time:
            try:
                # Try to reconnect
                await self._client.ping()
                self._is_healthy = True
                self._circuit_breaker_failures = 0
                logger.info("Circuit breaker reset - Redis connection restored")
                return True
            except Exception:
                return False
        return False

    async def health_check(self) -> Dict[str, Any]:
        """Perform comprehensive health check."""
        now = datetime.now().timestamp()

        # Skip if checked recently
        if now - self._last_health_check < self._health_check_interval:
            return {"status": "healthy" if self._is_healthy else "unhealthy"}

        try:
            async with self.get_client() as client:
                # Test basic operations
                test_key = "health_check"
                await client.set(test_key, "test", ex=5)
                result = await client.get(test_key)
                await client.delete(test_key)

                # Get Redis info
                info = await client.info()

                self._is_healthy = True
                self._last_health_check = now

                return {
                    "status": "healthy",
                    "connected_clients": info.get("connected_clients", 0),
                    "used_memory": info.get("used_memory_human", "unknown"),
                    "uptime": info.get("uptime_in_seconds", 0),
                    "version": info.get("redis_version", "unknown"),
                    "circuit_breaker_failures": self._circuit_breaker_failures
                }

        except Exception as e:
            self._is_healthy = False
            self._last_health_check = now
            logger.error(f"Redis health check failed: {e}")
            return {
                "status": "unhealthy",
                "error": str(e),
                "circuit_breaker_failures": self._circuit_breaker_failures
            }

    def _serialize_value(self, value: Any) -> bytes:
        """Serialize value for Redis storage."""
        if isinstance(value, (dict, list, tuple)):
            return json.dumps(value).encode('utf-8')
        elif isinstance(value, str):
            return value.encode('utf-8')
        elif isinstance(value, (int, float, bool)):
            return json.dumps(value).encode('utf-8')
        else:
            return pickle.dumps(value)

    def _deserialize_value(self, value: bytes) -> Any:
        """Deserialize value from Redis storage."""
        try:
            # Try JSON first (most common)
            return json.loads(value.decode('utf-8'))
        except (json.JSONDecodeError, UnicodeDecodeError):
            try:
                # Fall back to pickle
                return pickle.loads(value)
            except Exception:
                # Return as string if all else fails
                return value.decode('utf-8', errors='replace')

    async def get(self, key: str) -> Optional[Any]:
        """Get value from cache."""
        try:
            async with self.get_client() as client:
                value = await client.get(key)
                if value is None:
                    return None
                return self._deserialize_value(value)
        except CacheError:
            logger.warning(f"Cache get failed for key '{key}' - returning None")
            return None

    async def set(
        self,
        key: str,
        value: Any,
        expire: Optional[Union[int, timedelta]] = None
    ) -> bool:
        """Set value in cache with optional expiration."""
        try:
            async with self.get_client() as client:
                serialized_value = self._serialize_value(value)

                if expire:
                    if isinstance(expire, timedelta):
                        expire = int(expire.total_seconds())
                    await client.set(key, serialized_value, ex=expire)
                else:
                    await client.set(key, serialized_value)
                return True
        except CacheError:
            logger.warning(f"Cache set failed for key '{key}'")
            return False

    async def delete(self, key: str) -> bool:
        """Delete key from cache."""
        try:
            async with self.get_client() as client:
                result = await client.delete(key)
                return result > 0
        except CacheError:
            logger.warning(f"Cache delete failed for key '{key}'")
            return False

    async def delete_pattern(self, pattern: str) -> int:
        """Delete all keys matching pattern."""
        try:
            async with self.get_client() as client:
                keys = await client.keys(pattern)
                if keys:
                    return await client.delete(*keys)
                return 0
        except CacheError:
            logger.warning(f"Cache delete pattern failed for pattern '{pattern}'")
            return 0

    async def exists(self, key: str) -> bool:
        """Check if key exists in cache."""
        try:
            async with self.get_client() as client:
                return await client.exists(key) > 0
        except CacheError:
            return False

    async def increment(self, key: str, amount: int = 1) -> Optional[int]:
        """Increment value in cache."""
        try:
            async with self.get_client() as client:
                return await client.incrby(key, amount)
        except CacheError:
            return None

    async def expire(self, key: str, seconds: int) -> bool:
        """Set expiration time for key."""
        try:
            async with self.get_client() as client:
                return await client.expire(key, seconds)
        except CacheError:
            return False

    async def get_many(self, keys: List[str]) -> Dict[str, Any]:
        """Get multiple values from cache."""
        try:
            async with self.get_client() as client:
                values = await client.mget(keys)
                result = {}
                for key, value in zip(keys, values):
                    if value is not None:
                        result[key] = self._deserialize_value(value)
                return result
        except CacheError:
            return {}

    async def set_many(
        self,
        mapping: Dict[str, Any],
        expire: Optional[Union[int, timedelta]] = None
    ) -> bool:
        """Set multiple values in cache."""
        try:
            async with self.get_client() as client:
                # Serialize all values
                serialized_mapping = {
                    key: self._serialize_value(value)
                    for key, value in mapping.items()
                }

                # Set all values
                await client.mset(serialized_mapping)

                # Set expiration if specified
                if expire:
                    if isinstance(expire, timedelta):
                        expire = int(expire.total_seconds())

                    pipe = client.pipeline()
                    for key in mapping.keys():
                        pipe.expire(key, expire)
                    await pipe.execute()

                return True
        except CacheError:
            return False

    async def get_stats(self) -> Dict[str, Any]:
        """Get cache performance statistics."""
        try:
            async with self.get_client() as client:
                info = await client.info("stats")
                return {
                    "hits": info.get("keyspace_hits", 0),
                    "misses": info.get("keyspace_misses", 0),
                    "hit_rate": (
                        info.get("keyspace_hits", 0) /
                        max(info.get("keyspace_hits", 0) + info.get("keyspace_misses", 0), 1)
                    ),
                    "total_commands": info.get("total_commands_processed", 0),
                    "expired_keys": info.get("expired_keys", 0),
                    "evicted_keys": info.get("evicted_keys", 0)
                }
        except CacheError:
            return {}


# Global cache instance
cache = RedisCache()


# Cache key generators for common patterns
class CacheKeys:
    """Standard cache key patterns for the application."""

    USER_PROFILE = "user:profile:{user_id}"
    USER_PROJECTS = "user:projects:{user_id}"
    BOX_TEMPLATE = "box:template:{template_id}"
    BOX_TEMPLATES_LIST = "box:templates:list:{page}:{size}"
    MATERIAL_PROFILE = "material:profile:{material_id}"
    MATERIAL_PROFILES_LIST = "material:profiles:list"
    LASER_SETTINGS = "laser:settings:{material_id}:{thickness}"
    IMAGE_PROCESSING_RESULT = "image:result:{file_id}:{transform}"
    CALIBRATION_DATA = "calibration:{material_id}:{laser_type}"
    AI_MODEL_STATUS = "ai:model:status:{model_name}"

    @staticmethod
    def format_key(template: str, **kwargs) -> str:
        """Format cache key template with parameters."""
        return template.format(**kwargs)


# Decorator for automatic caching
def cached(
    key_template: str,
    expire: Optional[Union[int, timedelta]] = None,
    key_func: Optional[callable] = None
):
    """
    Decorator for automatic function result caching.

    Args:
        key_template: Cache key template or callable that returns key
        expire: Cache expiration time
        key_func: Function to generate cache key from function arguments
    """
    def decorator(func):
        async def wrapper(*args, **kwargs):
            # Generate cache key
            if key_func:
                cache_key = key_func(*args, **kwargs)
            elif callable(key_template):
                cache_key = key_template(*args, **kwargs)
            else:
                # Use function name and args hash as fallback
                import hashlib
                args_str = str(args) + str(sorted(kwargs.items()))
                args_hash = hashlib.md5(args_str.encode()).hexdigest()[:8]
                cache_key = f"{func.__name__}:{args_hash}"

            # Try to get from cache
            result = await cache.get(cache_key)
            if result is not None:
                return result

            # Execute function and cache result
            result = await func(*args, **kwargs)
            await cache.set(cache_key, result, expire)
            return result

        return wrapper
    return decorator