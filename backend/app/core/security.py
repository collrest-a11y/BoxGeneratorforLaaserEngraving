"""
Security utilities for authentication and authorization with JWT hardening.
"""
from datetime import datetime, timedelta
from typing import Optional, Union, Any, Dict, List
import secrets
import hashlib
import time
from jose import jwt, JWTError
from passlib.context import CryptContext
from fastapi import HTTPException, status, Request
import redis.asyncio as redis
from loguru import logger
from .config import settings

# Password hashing with enhanced security
pwd_context = CryptContext(
    schemes=["bcrypt"],
    deprecated="auto",
    bcrypt__rounds=12,  # Higher cost factor for better security
)


class SecurityException(HTTPException):
    """Base exception for security-related errors."""
    pass


class JWTSecurityError(SecurityException):
    """Exception for JWT security violations."""
    def __init__(self, detail: str = "JWT security violation"):
        super().__init__(status_code=status.HTTP_401_UNAUTHORIZED, detail=detail)


class SessionSecurityError(SecurityException):
    """Exception for session security violations."""
    def __init__(self, detail: str = "Session security violation"):
        super().__init__(status_code=status.HTTP_401_UNAUTHORIZED, detail=detail)


class JWTSecurityManager:
    """Enhanced JWT security manager with token blacklisting and security features."""

    def __init__(self, redis_url: str = None):
        """Initialize JWT security manager."""
        self.redis_url = redis_url or settings.REDIS_URL
        self.redis_client: Optional[redis.Redis] = None
        self._connected = False

    async def connect(self) -> None:
        """Connect to Redis for token blacklisting."""
        try:
            self.redis_client = redis.from_url(
                self.redis_url,
                encoding='utf-8',
                decode_responses=True,
                retry_on_timeout=True
            )
            await self.redis_client.ping()
            self._connected = True
            logger.info("JWT Security Manager connected to Redis")
        except Exception as e:
            logger.warning(f"JWT Security Manager Redis connection failed: {e}")
            self._connected = False

    async def is_token_blacklisted(self, jti: str) -> bool:
        """Check if a JWT token is blacklisted."""
        if not self._connected or not self.redis_client:
            return False

        try:
            key = f"jwt_blacklist:{jti}"
            result = await self.redis_client.get(key)
            return result is not None
        except Exception as e:
            logger.error(f"Failed to check token blacklist: {e}")
            return False

    async def blacklist_token(self, jti: str, expires_at: datetime) -> None:
        """Add a JWT token to the blacklist."""
        if not self._connected or not self.redis_client:
            logger.warning("Cannot blacklist token - Redis not connected")
            return

        try:
            key = f"jwt_blacklist:{jti}"
            # Set expiry to match token expiry
            ttl = int((expires_at - datetime.utcnow()).total_seconds())
            if ttl > 0:
                await self.redis_client.setex(key, ttl, "blacklisted")
                logger.info(f"Token blacklisted: {jti}")
        except Exception as e:
            logger.error(f"Failed to blacklist token: {e}")

    async def blacklist_all_user_tokens(self, user_id: str) -> None:
        """Blacklist all tokens for a specific user."""
        if not self._connected or not self.redis_client:
            logger.warning("Cannot blacklist user tokens - Redis not connected")
            return

        try:
            # Add user to global blacklist with timestamp
            key = f"user_token_blacklist:{user_id}"
            await self.redis_client.setex(key, 86400 * 30, int(time.time()))  # 30 days
            logger.info(f"All tokens blacklisted for user: {user_id}")
        except Exception as e:
            logger.error(f"Failed to blacklist user tokens: {e}")

    async def is_user_token_blacklisted(self, user_id: str, token_issued_at: int) -> bool:
        """Check if user tokens issued before a certain time are blacklisted."""
        if not self._connected or not self.redis_client:
            return False

        try:
            key = f"user_token_blacklist:{user_id}"
            result = await self.redis_client.get(key)
            if result:
                blacklist_time = int(result)
                return token_issued_at < blacklist_time
            return False
        except Exception as e:
            logger.error(f"Failed to check user token blacklist: {e}")
            return False


class SessionManager:
    """Secure session management with Redis backend."""

    def __init__(self, redis_url: str = None):
        """Initialize session manager."""
        self.redis_url = redis_url or settings.REDIS_URL
        self.redis_client: Optional[redis.Redis] = None
        self._connected = False

    async def connect(self) -> None:
        """Connect to Redis for session storage."""
        try:
            self.redis_client = redis.from_url(
                self.redis_url,
                encoding='utf-8',
                decode_responses=True,
                retry_on_timeout=True
            )
            await self.redis_client.ping()
            self._connected = True
            logger.info("Session Manager connected to Redis")
        except Exception as e:
            logger.warning(f"Session Manager Redis connection failed: {e}")
            self._connected = False

    def generate_session_id(self) -> str:
        """Generate a cryptographically secure session ID."""
        return secrets.token_urlsafe(32)

    async def create_session(self, user_id: str, session_data: Dict[str, Any]) -> str:
        """Create a new session."""
        session_id = self.generate_session_id()

        if not self._connected or not self.redis_client:
            logger.warning("Cannot create session - Redis not connected")
            return session_id

        try:
            session_key = f"session:{session_id}"
            session_info = {
                "user_id": user_id,
                "created_at": int(time.time()),
                "last_accessed": int(time.time()),
                "ip_address": session_data.get("ip_address"),
                "user_agent": session_data.get("user_agent"),
                **session_data
            }

            # Store session with TTL
            ttl = settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60
            await self.redis_client.setex(session_key, ttl, str(session_info))

            # Track user sessions
            user_sessions_key = f"user_sessions:{user_id}"
            await self.redis_client.sadd(user_sessions_key, session_id)
            await self.redis_client.expire(user_sessions_key, ttl)

            logger.info(f"Session created for user {user_id}: {session_id}")
            return session_id
        except Exception as e:
            logger.error(f"Failed to create session: {e}")
            return session_id

    async def get_session(self, session_id: str) -> Optional[Dict[str, Any]]:
        """Retrieve session data."""
        if not self._connected or not self.redis_client:
            return None

        try:
            session_key = f"session:{session_id}"
            session_data = await self.redis_client.get(session_key)
            if session_data:
                # Update last accessed time
                await self.update_session_access(session_id)
                return eval(session_data)  # Note: In production, use json.loads
            return None
        except Exception as e:
            logger.error(f"Failed to get session: {e}")
            return None

    async def update_session_access(self, session_id: str) -> None:
        """Update session last accessed time."""
        if not self._connected or not self.redis_client:
            return

        try:
            session_key = f"session:{session_id}"
            # Use lua script for atomic update
            lua_script = """
                local session_data = redis.call('GET', KEYS[1])
                if session_data then
                    local session = cjson.decode(session_data)
                    session.last_accessed = ARGV[1]
                    redis.call('SET', KEYS[1], cjson.encode(session))
                    return 1
                end
                return 0
            """
            await self.redis_client.eval(lua_script, 1, session_key, int(time.time()))
        except Exception as e:
            logger.error(f"Failed to update session access: {e}")

    async def invalidate_session(self, session_id: str) -> None:
        """Invalidate a session."""
        if not self._connected or not self.redis_client:
            logger.warning("Cannot invalidate session - Redis not connected")
            return

        try:
            session_key = f"session:{session_id}"
            session_data = await self.redis_client.get(session_key)

            if session_data:
                session_info = eval(session_data)
                user_id = session_info.get("user_id")

                # Remove from session store
                await self.redis_client.delete(session_key)

                # Remove from user sessions set
                if user_id:
                    user_sessions_key = f"user_sessions:{user_id}"
                    await self.redis_client.srem(user_sessions_key, session_id)

                logger.info(f"Session invalidated: {session_id}")
        except Exception as e:
            logger.error(f"Failed to invalidate session: {e}")

    async def invalidate_all_user_sessions(self, user_id: str) -> None:
        """Invalidate all sessions for a user."""
        if not self._connected or not self.redis_client:
            logger.warning("Cannot invalidate user sessions - Redis not connected")
            return

        try:
            user_sessions_key = f"user_sessions:{user_id}"
            session_ids = await self.redis_client.smembers(user_sessions_key)

            # Remove all sessions
            for session_id in session_ids:
                session_key = f"session:{session_id}"
                await self.redis_client.delete(session_key)

            # Clear user sessions set
            await self.redis_client.delete(user_sessions_key)

            logger.info(f"All sessions invalidated for user: {user_id}")
        except Exception as e:
            logger.error(f"Failed to invalidate user sessions: {e}")


# Global instances
jwt_security = JWTSecurityManager()
session_manager = SessionManager()


async def setup_security_managers() -> None:
    """Initialize security managers."""
    await jwt_security.connect()
    await session_manager.connect()
    logger.info("Security managers initialized")


async def cleanup_security_managers() -> None:
    """Cleanup security managers."""
    if jwt_security.redis_client:
        await jwt_security.redis_client.close()
    if session_manager.redis_client:
        await session_manager.redis_client.close()
    logger.info("Security managers cleanup complete")


def create_access_token(
    subject: Union[str, Any],
    expires_delta: Optional[timedelta] = None,
    additional_claims: Optional[Dict[str, Any]] = None
) -> str:
    """Create a JWT access token with enhanced security."""
    now = datetime.utcnow()
    if expires_delta:
        expire = now + expires_delta
    else:
        expire = now + timedelta(
            minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES
        )

    # Generate unique JWT ID for token tracking
    jti = secrets.token_urlsafe(16)

    to_encode = {
        "exp": expire,
        "iat": now,
        "nbf": now,
        "sub": str(subject),
        "type": "access",
        "jti": jti,
        "aud": "laser-engraving-api",
        "iss": "laser-engraving-suite"
    }

    # Add additional claims if provided
    if additional_claims:
        to_encode.update(additional_claims)

    # Use stronger algorithm (RS256 would be better but requires key management)
    encoded_jwt = jwt.encode(to_encode, settings.SECRET_KEY, algorithm="HS256")
    return encoded_jwt


def create_refresh_token(
    subject: Union[str, Any],
    expires_delta: Optional[timedelta] = None,
    additional_claims: Optional[Dict[str, Any]] = None
) -> str:
    """Create a JWT refresh token with enhanced security."""
    now = datetime.utcnow()
    if expires_delta:
        expire = now + expires_delta
    else:
        expire = now + timedelta(
            minutes=settings.REFRESH_TOKEN_EXPIRE_MINUTES
        )

    # Generate unique JWT ID for token tracking
    jti = secrets.token_urlsafe(16)

    to_encode = {
        "exp": expire,
        "iat": now,
        "nbf": now,
        "sub": str(subject),
        "type": "refresh",
        "jti": jti,
        "aud": "laser-engraving-api",
        "iss": "laser-engraving-suite"
    }

    # Add additional claims if provided
    if additional_claims:
        to_encode.update(additional_claims)

    encoded_jwt = jwt.encode(to_encode, settings.SECRET_KEY, algorithm="HS256")
    return encoded_jwt


async def verify_token(token: str, token_type: str = "access") -> Optional[Dict[str, Any]]:
    """Verify and decode a JWT token with enhanced security checks."""
    try:
        # Decode token with audience and issuer validation
        payload = jwt.decode(
            token,
            settings.SECRET_KEY,
            algorithms=["HS256"],
            audience="laser-engraving-api",
            issuer="laser-engraving-suite"
        )

        subject: str = payload.get("sub")
        token_type_from_payload: str = payload.get("type")
        jti: str = payload.get("jti")
        iat: int = payload.get("iat", 0)

        if subject is None or token_type_from_payload != token_type:
            raise JWTSecurityError("Invalid token claims")

        if not jti:
            raise JWTSecurityError("Missing JWT ID")

        # Check if token is blacklisted
        if await jwt_security.is_token_blacklisted(jti):
            raise JWTSecurityError("Token has been revoked")

        # Check if user tokens are globally blacklisted
        if await jwt_security.is_user_token_blacklisted(subject, iat):
            raise JWTSecurityError("User tokens have been revoked")

        return {
            "sub": subject,
            "jti": jti,
            "iat": iat,
            "exp": payload.get("exp"),
            "payload": payload
        }

    except JWTError as e:
        logger.warning(f"JWT verification failed: {e}")
        raise JWTSecurityError(f"Invalid token: {str(e)}")
    except Exception as e:
        logger.error(f"Token verification error: {e}")
        raise JWTSecurityError("Token verification failed")


def verify_password(plain_password: str, hashed_password: str) -> bool:
    """Verify a password against its hash."""
    return pwd_context.verify(plain_password, hashed_password)


def get_password_hash(password: str) -> str:
    """Hash a password."""
    return pwd_context.hash(password)


async def create_token_response(user_id: str, session_data: Optional[Dict[str, Any]] = None) -> dict:
    """Create a complete token response with access and refresh tokens and session management."""
    access_token_expires = timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES)
    refresh_token_expires = timedelta(minutes=settings.REFRESH_TOKEN_EXPIRE_MINUTES)

    # Create session if session data is provided
    session_id = None
    if session_data:
        session_id = await session_manager.create_session(user_id, session_data)

    # Add session info to token claims
    additional_claims = {"session_id": session_id} if session_id else None

    access_token = create_access_token(
        subject=user_id,
        expires_delta=access_token_expires,
        additional_claims=additional_claims
    )
    refresh_token = create_refresh_token(
        subject=user_id,
        expires_delta=refresh_token_expires,
        additional_claims=additional_claims
    )

    return {
        "access_token": access_token,
        "refresh_token": refresh_token,
        "token_type": "bearer",
        "expires_in": settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60,
        "session_id": session_id,
    }