"""
Security audit logging infrastructure with structured events.
"""
import json
import time
from datetime import datetime
from typing import Dict, Any, Optional, List, Union
from enum import Enum
from dataclasses import dataclass, asdict
from fastapi import Request
from loguru import logger
import redis.asyncio as redis
from .config import settings


class AuditEventType(str, Enum):
    """Types of security audit events."""

    # Authentication events
    AUTH_LOGIN_SUCCESS = "auth.login.success"
    AUTH_LOGIN_FAILURE = "auth.login.failure"
    AUTH_LOGOUT = "auth.logout"
    AUTH_TOKEN_REFRESH = "auth.token.refresh"
    AUTH_TOKEN_REVOKED = "auth.token.revoked"
    AUTH_PASSWORD_CHANGE = "auth.password.change"
    AUTH_ACCOUNT_LOCKED = "auth.account.locked"
    AUTH_MFA_SUCCESS = "auth.mfa.success"
    AUTH_MFA_FAILURE = "auth.mfa.failure"

    # Authorization events
    AUTHZ_ACCESS_GRANTED = "authz.access.granted"
    AUTHZ_ACCESS_DENIED = "authz.access.denied"
    AUTHZ_PRIVILEGE_ESCALATION = "authz.privilege.escalation"

    # Security violations
    SECURITY_SQL_INJECTION = "security.sql_injection"
    SECURITY_XSS_ATTEMPT = "security.xss_attempt"
    SECURITY_CSRF_VIOLATION = "security.csrf_violation"
    SECURITY_RATE_LIMIT_EXCEEDED = "security.rate_limit_exceeded"
    SECURITY_SUSPICIOUS_ACTIVITY = "security.suspicious_activity"
    SECURITY_MALICIOUS_FILE_UPLOAD = "security.malicious_file_upload"

    # File operations
    FILE_UPLOAD_SUCCESS = "file.upload.success"
    FILE_UPLOAD_FAILURE = "file.upload.failure"
    FILE_DOWNLOAD = "file.download"
    FILE_DELETE = "file.delete"
    FILE_ACCESS_UNAUTHORIZED = "file.access.unauthorized"

    # API access
    API_ACCESS = "api.access"
    API_RATE_LIMITED = "api.rate_limited"
    API_UNAUTHORIZED = "api.unauthorized"
    API_FORBIDDEN = "api.forbidden"
    API_ERROR = "api.error"

    # Data access
    DATA_CREATE = "data.create"
    DATA_READ = "data.read"
    DATA_UPDATE = "data.update"
    DATA_DELETE = "data.delete"
    DATA_EXPORT = "data.export"

    # System events
    SYSTEM_STARTUP = "system.startup"
    SYSTEM_SHUTDOWN = "system.shutdown"
    SYSTEM_CONFIG_CHANGE = "system.config_change"
    SYSTEM_ERROR = "system.error"


class AuditSeverity(str, Enum):
    """Severity levels for audit events."""
    LOW = "low"
    MEDIUM = "medium"
    HIGH = "high"
    CRITICAL = "critical"


@dataclass
class AuditEvent:
    """Structured audit event."""

    event_type: AuditEventType
    severity: AuditSeverity
    timestamp: datetime
    user_id: Optional[str] = None
    session_id: Optional[str] = None
    ip_address: Optional[str] = None
    user_agent: Optional[str] = None
    endpoint: Optional[str] = None
    method: Optional[str] = None
    resource_id: Optional[str] = None
    resource_type: Optional[str] = None
    details: Optional[Dict[str, Any]] = None
    result: Optional[str] = None
    error_message: Optional[str] = None
    request_id: Optional[str] = None
    correlation_id: Optional[str] = None

    def to_dict(self) -> Dict[str, Any]:
        """Convert audit event to dictionary."""
        data = asdict(self)
        data['timestamp'] = self.timestamp.isoformat()
        data['event_type'] = self.event_type.value
        data['severity'] = self.severity.value
        return data

    def to_json(self) -> str:
        """Convert audit event to JSON string."""
        return json.dumps(self.to_dict())


class AuditLogger:
    """Security audit logger with structured events and multiple backends."""

    def __init__(self, redis_url: str = None, retention_days: int = 90):
        """
        Initialize audit logger.

        Args:
            redis_url: Redis URL for storing audit events
            retention_days: How long to retain audit events
        """
        self.redis_url = redis_url or settings.REDIS_URL
        self.retention_days = retention_days
        self.redis_client: Optional[redis.Redis] = None
        self._connected = False

    async def connect(self) -> None:
        """Connect to Redis for audit event storage."""
        try:
            self.redis_client = redis.from_url(
                self.redis_url,
                encoding='utf-8',
                decode_responses=True,
                retry_on_timeout=True
            )
            await self.redis_client.ping()
            self._connected = True
            logger.info("Audit Logger connected to Redis")
        except Exception as e:
            logger.warning(f"Audit Logger Redis connection failed: {e}")
            self._connected = False

    async def log_event(self, event: AuditEvent) -> None:
        """
        Log an audit event to all configured backends.

        Args:
            event: The audit event to log
        """

        # Always log to application logger
        self._log_to_application_logger(event)

        # Store in Redis if connected
        if self._connected and self.redis_client:
            await self._store_in_redis(event)

        # Could add additional backends here (database, external SIEM, etc.)

    def _log_to_application_logger(self, event: AuditEvent) -> None:
        """Log event to the application logger."""

        # Create structured log entry
        log_data = {
            'audit_event': True,
            'event_type': event.event_type.value,
            'severity': event.severity.value,
            'user_id': event.user_id,
            'session_id': event.session_id,
            'ip_address': event.ip_address,
            'endpoint': event.endpoint,
            'method': event.method,
            'resource_id': event.resource_id,
            'resource_type': event.resource_type,
            'result': event.result,
            'request_id': event.request_id,
            'correlation_id': event.correlation_id
        }

        # Add details if present
        if event.details:
            log_data['details'] = event.details

        # Choose log level based on severity
        if event.severity == AuditSeverity.CRITICAL:
            logger.error(f"AUDIT: {event.event_type.value}", extra=log_data)
        elif event.severity == AuditSeverity.HIGH:
            logger.warning(f"AUDIT: {event.event_type.value}", extra=log_data)
        else:
            logger.info(f"AUDIT: {event.event_type.value}", extra=log_data)

    async def _store_in_redis(self, event: AuditEvent) -> None:
        """Store audit event in Redis."""
        try:
            # Create event key
            event_key = f"audit_event:{int(time.time() * 1000)}:{event.event_type.value}"

            # Store event data
            await self.redis_client.setex(
                event_key,
                self.retention_days * 24 * 3600,  # TTL in seconds
                event.to_json()
            )

            # Add to sorted sets for querying
            timestamp_score = time.time()

            # Global events sorted set
            await self.redis_client.zadd("audit_events", {event_key: timestamp_score})
            await self.redis_client.expire("audit_events", self.retention_days * 24 * 3600)

            # Events by type
            type_key = f"audit_events:{event.event_type.value}"
            await self.redis_client.zadd(type_key, {event_key: timestamp_score})
            await self.redis_client.expire(type_key, self.retention_days * 24 * 3600)

            # Events by user (if user_id present)
            if event.user_id:
                user_key = f"audit_events:user:{event.user_id}"
                await self.redis_client.zadd(user_key, {event_key: timestamp_score})
                await self.redis_client.expire(user_key, self.retention_days * 24 * 3600)

            # Events by severity
            severity_key = f"audit_events:severity:{event.severity.value}"
            await self.redis_client.zadd(severity_key, {event_key: timestamp_score})
            await self.redis_client.expire(severity_key, self.retention_days * 24 * 3600)

        except Exception as e:
            logger.error(f"Failed to store audit event in Redis: {e}")

    async def query_events(
        self,
        event_type: Optional[AuditEventType] = None,
        user_id: Optional[str] = None,
        severity: Optional[AuditSeverity] = None,
        start_time: Optional[datetime] = None,
        end_time: Optional[datetime] = None,
        limit: int = 100
    ) -> List[Dict[str, Any]]:
        """
        Query audit events from Redis.

        Args:
            event_type: Filter by event type
            user_id: Filter by user ID
            severity: Filter by severity
            start_time: Start time for range query
            end_time: End time for range query
            limit: Maximum number of events to return

        Returns:
            List of audit events
        """
        if not self._connected or not self.redis_client:
            return []

        try:
            # Determine which sorted set to query
            if user_id:
                key = f"audit_events:user:{user_id}"
            elif event_type:
                key = f"audit_events:{event_type.value}"
            elif severity:
                key = f"audit_events:severity:{severity.value}"
            else:
                key = "audit_events"

            # Calculate time range scores
            min_score = time.mktime(start_time.timetuple()) if start_time else 0
            max_score = time.mktime(end_time.timetuple()) if end_time else "+inf"

            # Query events
            event_keys = await self.redis_client.zrevrangebyscore(
                key, max_score, min_score, start=0, num=limit
            )

            # Fetch event data
            events = []
            if event_keys:
                event_data_list = await self.redis_client.mget(event_keys)
                for event_data in event_data_list:
                    if event_data:
                        try:
                            events.append(json.loads(event_data))
                        except json.JSONDecodeError:
                            continue

            return events

        except Exception as e:
            logger.error(f"Failed to query audit events: {e}")
            return []

    async def get_event_stats(self, days: int = 7) -> Dict[str, Any]:
        """
        Get audit event statistics.

        Args:
            days: Number of days to include in statistics

        Returns:
            Dictionary of statistics
        """
        if not self._connected or not self.redis_client:
            return {}

        try:
            # Calculate time range
            end_time = time.time()
            start_time = end_time - (days * 24 * 3600)

            stats = {
                'time_range': {
                    'start': datetime.fromtimestamp(start_time).isoformat(),
                    'end': datetime.fromtimestamp(end_time).isoformat(),
                    'days': days
                },
                'total_events': 0,
                'events_by_type': {},
                'events_by_severity': {},
                'events_by_day': {}
            }

            # Total events
            total_count = await self.redis_client.zcount("audit_events", start_time, end_time)
            stats['total_events'] = total_count

            # Events by type
            for event_type in AuditEventType:
                type_key = f"audit_events:{event_type.value}"
                count = await self.redis_client.zcount(type_key, start_time, end_time)
                if count > 0:
                    stats['events_by_type'][event_type.value] = count

            # Events by severity
            for severity in AuditSeverity:
                severity_key = f"audit_events:severity:{severity.value}"
                count = await self.redis_client.zcount(severity_key, start_time, end_time)
                if count > 0:
                    stats['events_by_severity'][severity.value] = count

            return stats

        except Exception as e:
            logger.error(f"Failed to get audit event stats: {e}")
            return {}


class AuditContextExtractor:
    """Extract context information from requests for audit logging."""

    @staticmethod
    def extract_from_request(request: Request) -> Dict[str, Any]:
        """Extract audit context from FastAPI request."""
        context = {
            'ip_address': request.client.host if request.client else None,
            'user_agent': request.headers.get('User-Agent'),
            'endpoint': request.url.path,
            'method': request.method,
            'request_id': getattr(request.state, 'request_id', None),
        }

        # Try to extract user information from request state
        if hasattr(request.state, 'user_id'):
            context['user_id'] = request.state.user_id

        if hasattr(request.state, 'session_id'):
            context['session_id'] = request.state.session_id

        return context


# Global audit logger instance
audit_logger = AuditLogger()


async def setup_audit_logging() -> None:
    """Initialize audit logging system."""
    await audit_logger.connect()

    # Log system startup
    startup_event = AuditEvent(
        event_type=AuditEventType.SYSTEM_STARTUP,
        severity=AuditSeverity.MEDIUM,
        timestamp=datetime.utcnow(),
        details={'version': '1.0.0', 'environment': settings.ENVIRONMENT}
    )
    await audit_logger.log_event(startup_event)

    logger.info("Audit logging system initialized")


async def cleanup_audit_logging() -> None:
    """Cleanup audit logging system."""
    # Log system shutdown
    shutdown_event = AuditEvent(
        event_type=AuditEventType.SYSTEM_SHUTDOWN,
        severity=AuditSeverity.MEDIUM,
        timestamp=datetime.utcnow()
    )
    await audit_logger.log_event(shutdown_event)

    if audit_logger.redis_client:
        await audit_logger.redis_client.close()

    logger.info("Audit logging system cleanup complete")


# Helper functions for common audit events
async def log_authentication_event(
    event_type: AuditEventType,
    user_id: str,
    request: Optional[Request] = None,
    success: bool = True,
    details: Optional[Dict[str, Any]] = None
) -> None:
    """Log authentication-related audit event."""

    context = AuditContextExtractor.extract_from_request(request) if request else {}

    event = AuditEvent(
        event_type=event_type,
        severity=AuditSeverity.MEDIUM if success else AuditSeverity.HIGH,
        timestamp=datetime.utcnow(),
        user_id=user_id,
        result="success" if success else "failure",
        details=details,
        **context
    )

    await audit_logger.log_event(event)


async def log_security_violation(
    event_type: AuditEventType,
    request: Request,
    details: Dict[str, Any],
    severity: AuditSeverity = AuditSeverity.HIGH
) -> None:
    """Log security violation audit event."""

    context = AuditContextExtractor.extract_from_request(request)

    event = AuditEvent(
        event_type=event_type,
        severity=severity,
        timestamp=datetime.utcnow(),
        result="blocked",
        details=details,
        **context
    )

    await audit_logger.log_event(event)


async def log_api_access(
    request: Request,
    response_status: int,
    user_id: Optional[str] = None,
    details: Optional[Dict[str, Any]] = None
) -> None:
    """Log API access audit event."""

    context = AuditContextExtractor.extract_from_request(request)

    # Determine severity based on response status
    if response_status >= 500:
        severity = AuditSeverity.HIGH
    elif response_status >= 400:
        severity = AuditSeverity.MEDIUM
    else:
        severity = AuditSeverity.LOW

    event = AuditEvent(
        event_type=AuditEventType.API_ACCESS,
        severity=severity,
        timestamp=datetime.utcnow(),
        user_id=user_id,
        result=str(response_status),
        details=details,
        **context
    )

    await audit_logger.log_event(event)


async def log_data_operation(
    operation: str,  # create, read, update, delete, export
    resource_type: str,
    resource_id: str,
    user_id: str,
    request: Optional[Request] = None,
    details: Optional[Dict[str, Any]] = None
) -> None:
    """Log data operation audit event."""

    # Map operation to event type
    event_type_map = {
        'create': AuditEventType.DATA_CREATE,
        'read': AuditEventType.DATA_READ,
        'update': AuditEventType.DATA_UPDATE,
        'delete': AuditEventType.DATA_DELETE,
        'export': AuditEventType.DATA_EXPORT
    }

    event_type = event_type_map.get(operation, AuditEventType.API_ACCESS)

    context = AuditContextExtractor.extract_from_request(request) if request else {}

    event = AuditEvent(
        event_type=event_type,
        severity=AuditSeverity.MEDIUM,
        timestamp=datetime.utcnow(),
        user_id=user_id,
        resource_type=resource_type,
        resource_id=resource_id,
        result="success",
        details=details,
        **context
    )

    await audit_logger.log_event(event)