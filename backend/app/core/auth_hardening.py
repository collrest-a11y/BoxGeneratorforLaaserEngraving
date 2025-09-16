"""
Authentication system hardening with multi-factor authentication support.
"""
import secrets
import time
import qrcode
import pyotp
import hashlib
from typing import Optional, Dict, Any, List
from datetime import datetime, timedelta
from enum import Enum
from dataclasses import dataclass
from fastapi import HTTPException, status, Request, Depends
from pydantic import BaseModel, Field
import redis.asyncio as redis
from loguru import logger

from .config import settings
from .security import JWTSecurityError, pwd_context
from .audit_logging import log_authentication_event, AuditEventType


class MFAMethod(str, Enum):
    """Multi-factor authentication methods."""
    TOTP = "totp"  # Time-based One-Time Password (Google Authenticator, etc.)
    SMS = "sms"    # SMS-based verification
    EMAIL = "email"  # Email-based verification
    BACKUP_CODES = "backup_codes"  # Backup recovery codes


class AuthenticationAttemptResult(str, Enum):
    """Authentication attempt results."""
    SUCCESS = "success"
    INVALID_CREDENTIALS = "invalid_credentials"
    ACCOUNT_LOCKED = "account_locked"
    MFA_REQUIRED = "mfa_required"
    INVALID_MFA = "invalid_mfa"
    TOO_MANY_ATTEMPTS = "too_many_attempts"
    SUSPICIOUS_ACTIVITY = "suspicious_activity"


@dataclass
class AuthenticationAttempt:
    """Authentication attempt record."""
    user_id: str
    ip_address: str
    user_agent: str
    timestamp: datetime
    result: AuthenticationAttemptResult
    mfa_method: Optional[MFAMethod] = None
    risk_score: float = 0.0
    location: Optional[str] = None


class PasswordPolicy:
    """Password policy enforcement."""

    def __init__(self):
        """Initialize password policy."""
        self.min_length = 12
        self.max_length = 128
        self.require_uppercase = True
        self.require_lowercase = True
        self.require_digits = True
        self.require_special = True
        self.min_special_chars = 1
        self.max_consecutive_chars = 3
        self.password_history_count = 5
        self.password_expiry_days = 90
        self.lockout_threshold = 5
        self.lockout_duration_minutes = 30

    def validate_password_strength(self, password: str) -> List[str]:
        """
        Validate password against policy.

        Args:
            password: Password to validate

        Returns:
            List of validation errors
        """
        errors = []

        # Length requirements
        if len(password) < self.min_length:
            errors.append(f"Password must be at least {self.min_length} characters long")

        if len(password) > self.max_length:
            errors.append(f"Password must be no more than {self.max_length} characters long")

        # Character requirements
        if self.require_uppercase and not any(c.isupper() for c in password):
            errors.append("Password must contain at least one uppercase letter")

        if self.require_lowercase and not any(c.islower() for c in password):
            errors.append("Password must contain at least one lowercase letter")

        if self.require_digits and not any(c.isdigit() for c in password):
            errors.append("Password must contain at least one digit")

        if self.require_special:
            special_chars = "!@#$%^&*()_+-=[]{}|;:,.<>?"
            special_count = sum(1 for c in password if c in special_chars)
            if special_count < self.min_special_chars:
                errors.append(f"Password must contain at least {self.min_special_chars} special character(s)")

        # Consecutive character check
        consecutive_count = 1
        max_consecutive = 1
        for i in range(1, len(password)):
            if password[i] == password[i-1]:
                consecutive_count += 1
                max_consecutive = max(max_consecutive, consecutive_count)
            else:
                consecutive_count = 1

        if max_consecutive > self.max_consecutive_chars:
            errors.append(f"Password cannot have more than {self.max_consecutive_chars} consecutive identical characters")

        # Common weak passwords
        weak_passwords = {
            "password123!", "admin123!", "welcome123!", "qwerty123!",
            "letmein123!", "password1!", "123456789!", "password2024!"
        }

        if password.lower() in {p.lower() for p in weak_passwords}:
            errors.append("Password is too common and easily guessable")

        # Pattern detection (keyboard patterns, etc.)
        keyboard_patterns = [
            "qwerty", "asdfgh", "zxcvbn", "123456", "abcdef",
            "qwertyui", "asdfghjk", "zxcvbnm"
        ]

        password_lower = password.lower()
        for pattern in keyboard_patterns:
            if pattern in password_lower:
                errors.append("Password contains keyboard patterns")
                break

        return errors

    def is_password_expired(self, password_set_date: datetime) -> bool:
        """Check if password has expired."""
        if self.password_expiry_days <= 0:
            return False

        expiry_date = password_set_date + timedelta(days=self.password_expiry_days)
        return datetime.utcnow() > expiry_date


class AuthenticationHardening:
    """Authentication system hardening with advanced security features."""

    def __init__(self, redis_url: str = None):
        """Initialize authentication hardening."""
        self.redis_url = redis_url or settings.REDIS_URL
        self.redis_client: Optional[redis.Redis] = None
        self._connected = False
        self.password_policy = PasswordPolicy()

    async def connect(self) -> None:
        """Connect to Redis for authentication data storage."""
        try:
            self.redis_client = redis.from_url(
                self.redis_url,
                encoding='utf-8',
                decode_responses=True,
                retry_on_timeout=True
            )
            await self.redis_client.ping()
            self._connected = True
            logger.info("Authentication Hardening connected to Redis")
        except Exception as e:
            logger.warning(f"Authentication Hardening Redis connection failed: {e}")
            self._connected = False

    async def record_authentication_attempt(self, attempt: AuthenticationAttempt) -> None:
        """Record an authentication attempt."""
        if not self._connected or not self.redis_client:
            return

        try:
            # Store attempt details
            attempt_key = f"auth_attempt:{attempt.user_id}:{int(time.time() * 1000)}"
            attempt_data = {
                'user_id': attempt.user_id,
                'ip_address': attempt.ip_address,
                'user_agent': attempt.user_agent,
                'timestamp': attempt.timestamp.isoformat(),
                'result': attempt.result.value,
                'mfa_method': attempt.mfa_method.value if attempt.mfa_method else None,
                'risk_score': attempt.risk_score,
                'location': attempt.location
            }

            # Store with 30-day expiry
            await self.redis_client.setex(attempt_key, 30 * 24 * 3600, str(attempt_data))

            # Add to user's attempt history
            user_attempts_key = f"auth_attempts:{attempt.user_id}"
            await self.redis_client.zadd(
                user_attempts_key,
                {attempt_key: time.time()}
            )
            await self.redis_client.expire(user_attempts_key, 30 * 24 * 3600)

            # Track failed attempts for lockout
            if attempt.result != AuthenticationAttemptResult.SUCCESS:
                failed_attempts_key = f"auth_failures:{attempt.user_id}:{attempt.ip_address}"
                await self.redis_client.incr(failed_attempts_key)
                await self.redis_client.expire(failed_attempts_key, self.password_policy.lockout_duration_minutes * 60)

        except Exception as e:
            logger.error(f"Failed to record authentication attempt: {e}")

    async def is_account_locked(self, user_id: str, ip_address: str) -> bool:
        """Check if account is locked due to too many failed attempts."""
        if not self._connected or not self.redis_client:
            return False

        try:
            # Check global user lockout
            user_lockout_key = f"user_lockout:{user_id}"
            if await self.redis_client.exists(user_lockout_key):
                return True

            # Check IP-based lockout
            failed_attempts_key = f"auth_failures:{user_id}:{ip_address}"
            failed_count = await self.redis_client.get(failed_attempts_key)

            if failed_count and int(failed_count) >= self.password_policy.lockout_threshold:
                # Lock the user account
                await self.redis_client.setex(
                    user_lockout_key,
                    self.password_policy.lockout_duration_minutes * 60,
                    "locked"
                )
                return True

            return False

        except Exception as e:
            logger.error(f"Failed to check account lockout: {e}")
            return False

    async def clear_failed_attempts(self, user_id: str, ip_address: str) -> None:
        """Clear failed authentication attempts after successful login."""
        if not self._connected or not self.redis_client:
            return

        try:
            failed_attempts_key = f"auth_failures:{user_id}:{ip_address}"
            await self.redis_client.delete(failed_attempts_key)

            # Clear user lockout if exists
            user_lockout_key = f"user_lockout:{user_id}"
            await self.redis_client.delete(user_lockout_key)

        except Exception as e:
            logger.error(f"Failed to clear failed attempts: {e}")

    async def calculate_risk_score(self, user_id: str, request: Request) -> float:
        """
        Calculate risk score for authentication attempt.

        Args:
            user_id: User ID
            request: FastAPI request object

        Returns:
            Risk score between 0.0 and 1.0
        """
        risk_score = 0.0

        if not self._connected or not self.redis_client:
            return risk_score

        try:
            # Base factors
            ip_address = request.client.host if request.client else "unknown"
            user_agent = request.headers.get('User-Agent', '')

            # Check for new IP address
            user_ips_key = f"user_ips:{user_id}"
            known_ips = await self.redis_client.smembers(user_ips_key)

            if ip_address not in known_ips:
                risk_score += 0.3  # New IP adds risk

            # Check for new user agent
            user_agents_key = f"user_agents:{user_id}"
            ua_hash = hashlib.md5(user_agent.encode()).hexdigest()
            known_agents = await self.redis_client.smembers(user_agents_key)

            if ua_hash not in known_agents:
                risk_score += 0.2  # New user agent adds risk

            # Check recent failed attempts from this IP
            failed_attempts_key = f"auth_failures:{user_id}:{ip_address}"
            failed_count = await self.redis_client.get(failed_attempts_key)
            if failed_count:
                risk_score += min(int(failed_count) * 0.1, 0.3)

            # Check for suspicious patterns
            suspicious_headers = [
                'X-Forwarded-For', 'X-Real-IP', 'Via', 'X-Proxy-Connection'
            ]
            proxy_headers = sum(1 for header in suspicious_headers if header in request.headers)
            if proxy_headers > 1:
                risk_score += 0.15  # Multiple proxy headers are suspicious

            # Time-based risk (unusual login times)
            current_hour = datetime.utcnow().hour
            if current_hour < 6 or current_hour > 22:  # Late night/early morning
                risk_score += 0.1

            # Cap risk score at 1.0
            return min(risk_score, 1.0)

        except Exception as e:
            logger.error(f"Failed to calculate risk score: {e}")
            return 0.5  # Medium risk on error

    async def update_successful_login_patterns(self, user_id: str, request: Request) -> None:
        """Update patterns for successful logins."""
        if not self._connected or not self.redis_client:
            return

        try:
            ip_address = request.client.host if request.client else "unknown"
            user_agent = request.headers.get('User-Agent', '')

            # Add to known IPs (keep last 10)
            user_ips_key = f"user_ips:{user_id}"
            await self.redis_client.sadd(user_ips_key, ip_address)

            # Trim to keep only recent IPs
            ip_count = await self.redis_client.scard(user_ips_key)
            if ip_count > 10:
                ips = await self.redis_client.smembers(user_ips_key)
                # Remove oldest (this is simplified - in practice, track timestamps)
                oldest_ip = list(ips)[0]
                await self.redis_client.srem(user_ips_key, oldest_ip)

            await self.redis_client.expire(user_ips_key, 90 * 24 * 3600)  # 90 days

            # Add to known user agents
            user_agents_key = f"user_agents:{user_id}"
            ua_hash = hashlib.md5(user_agent.encode()).hexdigest()
            await self.redis_client.sadd(user_agents_key, ua_hash)
            await self.redis_client.expire(user_agents_key, 90 * 24 * 3600)

        except Exception as e:
            logger.error(f"Failed to update login patterns: {e}")


class MFAManager:
    """Multi-factor authentication manager."""

    def __init__(self, redis_url: str = None):
        """Initialize MFA manager."""
        self.redis_url = redis_url or settings.REDIS_URL
        self.redis_client: Optional[redis.Redis] = None
        self._connected = False

    async def connect(self) -> None:
        """Connect to Redis for MFA data storage."""
        try:
            self.redis_client = redis.from_url(
                self.redis_url,
                encoding='utf-8',
                decode_responses=True,
                retry_on_timeout=True
            )
            await self.redis_client.ping()
            self._connected = True
            logger.info("MFA Manager connected to Redis")
        except Exception as e:
            logger.warning(f"MFA Manager Redis connection failed: {e}")
            self._connected = False

    def generate_totp_secret(self) -> str:
        """Generate a new TOTP secret."""
        return pyotp.random_base32()

    def generate_totp_qr_code(self, user_email: str, secret: str) -> str:
        """
        Generate QR code for TOTP setup.

        Args:
            user_email: User's email address
            secret: TOTP secret

        Returns:
            Base64-encoded QR code image
        """
        totp = pyotp.TOTP(secret)
        provisioning_uri = totp.provisioning_uri(
            name=user_email,
            issuer_name="Laser Engraving Suite"
        )

        # Generate QR code
        qr = qrcode.QRCode(version=1, box_size=10, border=5)
        qr.add_data(provisioning_uri)
        qr.make(fit=True)

        # Convert to base64
        from io import BytesIO
        import base64
        buffer = BytesIO()
        qr_img = qr.make_image(fill_color="black", back_color="white")
        qr_img.save(buffer, format='PNG')
        qr_code_data = base64.b64encode(buffer.getvalue()).decode()

        return qr_code_data

    def verify_totp_code(self, secret: str, code: str) -> bool:
        """
        Verify TOTP code.

        Args:
            secret: TOTP secret
            code: 6-digit code from authenticator app

        Returns:
            True if code is valid
        """
        try:
            totp = pyotp.TOTP(secret)
            return totp.verify(code, valid_window=1)  # Allow 30-second window
        except Exception as e:
            logger.error(f"TOTP verification failed: {e}")
            return False

    def generate_backup_codes(self, count: int = 10) -> List[str]:
        """Generate backup recovery codes."""
        codes = []
        for _ in range(count):
            # Generate 8-character alphanumeric codes
            code = ''.join(secrets.choice('0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ') for _ in range(8))
            codes.append(code)
        return codes

    async def store_mfa_config(self, user_id: str, method: MFAMethod, config: Dict[str, Any]) -> None:
        """Store MFA configuration for user."""
        if not self._connected or not self.redis_client:
            return

        try:
            mfa_key = f"mfa_config:{user_id}:{method.value}"
            await self.redis_client.setex(mfa_key, 365 * 24 * 3600, str(config))  # 1 year
        except Exception as e:
            logger.error(f"Failed to store MFA config: {e}")

    async def get_mfa_config(self, user_id: str, method: MFAMethod) -> Optional[Dict[str, Any]]:
        """Get MFA configuration for user."""
        if not self._connected or not self.redis_client:
            return None

        try:
            mfa_key = f"mfa_config:{user_id}:{method.value}"
            config_data = await self.redis_client.get(mfa_key)
            return eval(config_data) if config_data else None
        except Exception as e:
            logger.error(f"Failed to get MFA config: {e}")
            return None

    async def is_backup_code_valid(self, user_id: str, code: str) -> bool:
        """Verify backup recovery code and mark as used."""
        if not self._connected or not self.redis_client:
            return False

        try:
            backup_codes_key = f"backup_codes:{user_id}"
            codes_data = await self.redis_client.get(backup_codes_key)

            if codes_data:
                codes = eval(codes_data)
                if code.upper() in codes:
                    # Remove used code
                    codes.remove(code.upper())
                    await self.redis_client.setex(backup_codes_key, 365 * 24 * 3600, str(codes))
                    return True

            return False

        except Exception as e:
            logger.error(f"Failed to verify backup code: {e}")
            return False


# Global instances
auth_hardening = AuthenticationHardening()
mfa_manager = MFAManager()
password_policy = PasswordPolicy()


async def setup_authentication_hardening() -> None:
    """Initialize authentication hardening system."""
    await auth_hardening.connect()
    await mfa_manager.connect()
    logger.info("Authentication hardening system initialized")


async def cleanup_authentication_hardening() -> None:
    """Cleanup authentication hardening system."""
    if auth_hardening.redis_client:
        await auth_hardening.redis_client.close()
    if mfa_manager.redis_client:
        await mfa_manager.redis_client.close()
    logger.info("Authentication hardening system cleanup complete")


# API Models
class MFASetupRequest(BaseModel):
    """MFA setup request model."""
    method: MFAMethod = Field(..., description="MFA method to set up")


class MFAVerificationRequest(BaseModel):
    """MFA verification request model."""
    code: str = Field(..., min_length=6, max_length=8, description="MFA verification code")
    method: Optional[MFAMethod] = Field(None, description="MFA method used")


class PasswordChangeRequest(BaseModel):
    """Password change request model."""
    current_password: str = Field(..., description="Current password")
    new_password: str = Field(..., min_length=12, max_length=128, description="New password")
    confirm_password: str = Field(..., description="Confirm new password")

    def validate_passwords_match(self):
        """Validate that new passwords match."""
        if self.new_password != self.confirm_password:
            raise ValueError("New passwords do not match")

    def validate_password_strength(self):
        """Validate new password strength."""
        errors = password_policy.validate_password_strength(self.new_password)
        if errors:
            raise ValueError("; ".join(errors))


# Helper functions
async def authenticate_user(
    email: str,
    password: str,
    request: Request,
    mfa_code: Optional[str] = None,
    mfa_method: Optional[MFAMethod] = None
) -> Dict[str, Any]:
    """
    Authenticate user with enhanced security checks.

    Args:
        email: User email
        password: User password
        request: FastAPI request object
        mfa_code: MFA verification code
        mfa_method: MFA method used

    Returns:
        Authentication result dictionary

    Raises:
        HTTPException: If authentication fails
    """

    user_id = hashlib.md5(email.encode()).hexdigest()  # Simplified - get from database
    ip_address = request.client.host if request.client else "unknown"

    # Check if account is locked
    if await auth_hardening.is_account_locked(user_id, ip_address):
        attempt = AuthenticationAttempt(
            user_id=user_id,
            ip_address=ip_address,
            user_agent=request.headers.get('User-Agent', ''),
            timestamp=datetime.utcnow(),
            result=AuthenticationAttemptResult.ACCOUNT_LOCKED
        )
        await auth_hardening.record_authentication_attempt(attempt)
        await log_authentication_event(
            AuditEventType.AUTH_ACCOUNT_LOCKED,
            user_id,
            request,
            success=False
        )
        raise HTTPException(
            status_code=status.HTTP_423_LOCKED,
            detail="Account is temporarily locked due to too many failed attempts"
        )

    # Calculate risk score
    risk_score = await auth_hardening.calculate_risk_score(user_id, request)

    # Verify password (simplified - should check against database)
    if not pwd_context.verify(password, "$2b$12$example_hashed_password"):
        attempt = AuthenticationAttempt(
            user_id=user_id,
            ip_address=ip_address,
            user_agent=request.headers.get('User-Agent', ''),
            timestamp=datetime.utcnow(),
            result=AuthenticationAttemptResult.INVALID_CREDENTIALS,
            risk_score=risk_score
        )
        await auth_hardening.record_authentication_attempt(attempt)
        await log_authentication_event(
            AuditEventType.AUTH_LOGIN_FAILURE,
            user_id,
            request,
            success=False,
            details={"reason": "invalid_credentials", "risk_score": risk_score}
        )
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid credentials"
        )

    # Check if MFA is required (high risk score or policy requirement)
    mfa_required = risk_score > 0.5 or True  # Simplified - check user MFA settings

    if mfa_required and not mfa_code:
        attempt = AuthenticationAttempt(
            user_id=user_id,
            ip_address=ip_address,
            user_agent=request.headers.get('User-Agent', ''),
            timestamp=datetime.utcnow(),
            result=AuthenticationAttemptResult.MFA_REQUIRED,
            risk_score=risk_score
        )
        await auth_hardening.record_authentication_attempt(attempt)
        raise HTTPException(
            status_code=status.HTTP_200_OK,  # Not an error, just requires additional step
            detail={
                "message": "MFA verification required",
                "mfa_required": True,
                "risk_score": risk_score
            }
        )

    # Verify MFA if provided
    if mfa_code and mfa_method:
        if mfa_method == MFAMethod.TOTP:
            mfa_config = await mfa_manager.get_mfa_config(user_id, MFAMethod.TOTP)
            if not mfa_config or not mfa_manager.verify_totp_code(mfa_config.get('secret', ''), mfa_code):
                attempt = AuthenticationAttempt(
                    user_id=user_id,
                    ip_address=ip_address,
                    user_agent=request.headers.get('User-Agent', ''),
                    timestamp=datetime.utcnow(),
                    result=AuthenticationAttemptResult.INVALID_MFA,
                    mfa_method=mfa_method,
                    risk_score=risk_score
                )
                await auth_hardening.record_authentication_attempt(attempt)
                await log_authentication_event(
                    AuditEventType.AUTH_MFA_FAILURE,
                    user_id,
                    request,
                    success=False,
                    details={"method": mfa_method.value}
                )
                raise HTTPException(
                    status_code=status.HTTP_401_UNAUTHORIZED,
                    detail="Invalid MFA code"
                )

        elif mfa_method == MFAMethod.BACKUP_CODES:
            if not await mfa_manager.is_backup_code_valid(user_id, mfa_code):
                attempt = AuthenticationAttempt(
                    user_id=user_id,
                    ip_address=ip_address,
                    user_agent=request.headers.get('User-Agent', ''),
                    timestamp=datetime.utcnow(),
                    result=AuthenticationAttemptResult.INVALID_MFA,
                    mfa_method=mfa_method,
                    risk_score=risk_score
                )
                await auth_hardening.record_authentication_attempt(attempt)
                raise HTTPException(
                    status_code=status.HTTP_401_UNAUTHORIZED,
                    detail="Invalid backup code"
                )

    # Successful authentication
    attempt = AuthenticationAttempt(
        user_id=user_id,
        ip_address=ip_address,
        user_agent=request.headers.get('User-Agent', ''),
        timestamp=datetime.utcnow(),
        result=AuthenticationAttemptResult.SUCCESS,
        mfa_method=mfa_method,
        risk_score=risk_score
    )
    await auth_hardening.record_authentication_attempt(attempt)
    await auth_hardening.clear_failed_attempts(user_id, ip_address)
    await auth_hardening.update_successful_login_patterns(user_id, request)

    await log_authentication_event(
        AuditEventType.AUTH_LOGIN_SUCCESS,
        user_id,
        request,
        success=True,
        details={"risk_score": risk_score, "mfa_used": mfa_method.value if mfa_method else None}
    )

    return {
        "user_id": user_id,
        "email": email,
        "risk_score": risk_score,
        "mfa_verified": bool(mfa_code),
        "authentication_time": datetime.utcnow().isoformat()
    }