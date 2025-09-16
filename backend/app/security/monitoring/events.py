"""
Security event definitions and structured logging.
"""
from datetime import datetime
from enum import Enum
from typing import Dict, Any, Optional
from pydantic import BaseModel, Field
from loguru import logger
import json


class SecurityEventType(str, Enum):
    """Security event types for structured logging."""

    # Authentication Events
    LOGIN_SUCCESS = "auth.login.success"
    LOGIN_FAILURE = "auth.login.failure"
    LOGIN_BRUTE_FORCE = "auth.login.brute_force"
    LOGOUT = "auth.logout"
    TOKEN_REFRESH = "auth.token.refresh"
    TOKEN_REVOKED = "auth.token.revoked"
    PASSWORD_CHANGE = "auth.password.change"

    # Authorization Events
    ACCESS_DENIED = "authz.access.denied"
    PRIVILEGE_ESCALATION = "authz.privilege.escalation"
    ROLE_CHANGED = "authz.role.changed"

    # File Operations
    FILE_UPLOAD = "file.upload"
    FILE_UPLOAD_REJECTED = "file.upload.rejected"
    FILE_DOWNLOAD = "file.download"
    FILE_DELETE = "file.delete"
    FILE_VIRUS_DETECTED = "file.virus.detected"

    # Rate Limiting
    RATE_LIMIT_EXCEEDED = "rate_limit.exceeded"
    RATE_LIMIT_BLOCKED = "rate_limit.blocked"

    # Security Violations
    CSRF_ATTACK = "security.csrf.attack"
    XSS_ATTEMPT = "security.xss.attempt"
    SQL_INJECTION = "security.sql_injection.attempt"
    PATH_TRAVERSAL = "security.path_traversal.attempt"
    COMMAND_INJECTION = "security.command_injection.attempt"

    # System Events
    VULNERABILITY_DETECTED = "system.vulnerability.detected"
    INTRUSION_DETECTED = "system.intrusion.detected"
    SUSPICIOUS_ACTIVITY = "system.suspicious.activity"
    SYSTEM_COMPROMISE = "system.compromise.detected"

    # Compliance Events
    DATA_ACCESS = "compliance.data.access"
    DATA_EXPORT = "compliance.data.export"
    AUDIT_LOG_ACCESSED = "compliance.audit.accessed"
    POLICY_VIOLATION = "compliance.policy.violation"


class SecurityEventSeverity(str, Enum):
    """Security event severity levels."""

    LOW = "low"
    MEDIUM = "medium"
    HIGH = "high"
    CRITICAL = "critical"


class SecurityEvent(BaseModel):
    """Structured security event model."""

    event_id: str = Field(description="Unique event identifier")
    timestamp: datetime = Field(default_factory=datetime.utcnow)
    event_type: SecurityEventType = Field(description="Type of security event")
    severity: SecurityEventSeverity = Field(description="Event severity level")

    # Source information
    source_ip: Optional[str] = Field(None, description="Source IP address")
    user_agent: Optional[str] = Field(None, description="User agent string")
    user_id: Optional[str] = Field(None, description="Associated user ID")
    session_id: Optional[str] = Field(None, description="Session identifier")
    request_id: Optional[str] = Field(None, description="Request identifier")

    # Event details
    description: str = Field(description="Human-readable event description")
    details: Dict[str, Any] = Field(default_factory=dict, description="Additional event details")

    # Context information
    endpoint: Optional[str] = Field(None, description="API endpoint involved")
    method: Optional[str] = Field(None, description="HTTP method")
    status_code: Optional[int] = Field(None, description="HTTP status code")

    # Risk assessment
    risk_score: Optional[int] = Field(None, ge=0, le=100, description="Risk score 0-100")
    indicators_of_compromise: list[str] = Field(default_factory=list, description="IoC indicators")

    # Response information
    action_taken: Optional[str] = Field(None, description="Automated response action")
    requires_investigation: bool = Field(False, description="Requires manual investigation")

    class Config:
        json_encoders = {
            datetime: lambda v: v.isoformat()
        }


class SecurityEventLogger:
    """Service for logging structured security events."""

    def __init__(self):
        self.logger = logger.bind(component="security_monitor")

    def log_event(self, event: SecurityEvent) -> None:
        """Log a security event with structured data."""

        # Convert to dict for logging
        event_data = event.dict()

        # Determine log level based on severity
        log_level = self._get_log_level(event.severity)

        # Log with structured data
        self.logger.log(
            log_level,
            f"Security Event: {event.event_type.value}",
            extra={
                "security_event": event_data,
                "event_type": event.event_type.value,
                "severity": event.severity.value,
                "event_id": event.event_id,
                "timestamp": event.timestamp.isoformat(),
                "user_id": event.user_id,
                "source_ip": event.source_ip,
                "risk_score": event.risk_score,
                "requires_investigation": event.requires_investigation
            }
        )

        # Additional alerting for high severity events
        if event.severity in [SecurityEventSeverity.HIGH, SecurityEventSeverity.CRITICAL]:
            self._trigger_alert(event)

    def _get_log_level(self, severity: SecurityEventSeverity) -> str:
        """Map severity to log level."""
        mapping = {
            SecurityEventSeverity.LOW: "INFO",
            SecurityEventSeverity.MEDIUM: "WARNING",
            SecurityEventSeverity.HIGH: "ERROR",
            SecurityEventSeverity.CRITICAL: "CRITICAL"
        }
        return mapping.get(severity, "INFO")

    def _trigger_alert(self, event: SecurityEvent) -> None:
        """Trigger immediate alert for high severity events."""
        # In production, this would integrate with alerting systems
        # like PagerDuty, Slack, email notifications, etc.
        self.logger.critical(
            f"SECURITY ALERT: {event.event_type.value} - {event.description}",
            extra={
                "alert": True,
                "event_id": event.event_id,
                "severity": event.severity.value,
                "immediate_action_required": event.requires_investigation
            }
        )


# Global security event logger instance
security_logger = SecurityEventLogger()


# Convenience functions for common events
def log_authentication_failure(
    user_id: Optional[str],
    source_ip: str,
    user_agent: Optional[str],
    reason: str,
    request_id: Optional[str] = None
) -> None:
    """Log authentication failure event."""
    from uuid import uuid4

    event = SecurityEvent(
        event_id=str(uuid4()),
        event_type=SecurityEventType.LOGIN_FAILURE,
        severity=SecurityEventSeverity.MEDIUM,
        source_ip=source_ip,
        user_agent=user_agent,
        user_id=user_id,
        request_id=request_id,
        description=f"Authentication failed: {reason}",
        details={"failure_reason": reason},
        requires_investigation=True
    )
    security_logger.log_event(event)


def log_authentication_success(
    user_id: str,
    source_ip: str,
    user_agent: Optional[str],
    request_id: Optional[str] = None
) -> None:
    """Log successful authentication event."""
    from uuid import uuid4

    event = SecurityEvent(
        event_id=str(uuid4()),
        event_type=SecurityEventType.LOGIN_SUCCESS,
        severity=SecurityEventSeverity.LOW,
        source_ip=source_ip,
        user_agent=user_agent,
        user_id=user_id,
        request_id=request_id,
        description="User authentication successful"
    )
    security_logger.log_event(event)


def log_rate_limit_exceeded(
    source_ip: str,
    endpoint: str,
    limit: int,
    time_window: int,
    request_id: Optional[str] = None
) -> None:
    """Log rate limit exceeded event."""
    from uuid import uuid4

    event = SecurityEvent(
        event_id=str(uuid4()),
        event_type=SecurityEventType.RATE_LIMIT_EXCEEDED,
        severity=SecurityEventSeverity.MEDIUM,
        source_ip=source_ip,
        request_id=request_id,
        endpoint=endpoint,
        description=f"Rate limit exceeded: {limit} requests in {time_window}s",
        details={
            "limit": limit,
            "time_window": time_window,
            "endpoint": endpoint
        },
        risk_score=60,
        requires_investigation=True
    )
    security_logger.log_event(event)


def log_file_upload_rejected(
    user_id: Optional[str],
    source_ip: str,
    filename: str,
    reason: str,
    request_id: Optional[str] = None
) -> None:
    """Log file upload rejection event."""
    from uuid import uuid4

    event = SecurityEvent(
        event_id=str(uuid4()),
        event_type=SecurityEventType.FILE_UPLOAD_REJECTED,
        severity=SecurityEventSeverity.MEDIUM,
        source_ip=source_ip,
        user_id=user_id,
        request_id=request_id,
        description=f"File upload rejected: {reason}",
        details={
            "filename": filename,
            "rejection_reason": reason
        },
        risk_score=50
    )
    security_logger.log_event(event)


def log_security_violation(
    event_type: SecurityEventType,
    source_ip: str,
    description: str,
    details: Dict[str, Any],
    severity: SecurityEventSeverity = SecurityEventSeverity.HIGH,
    user_id: Optional[str] = None,
    request_id: Optional[str] = None
) -> None:
    """Log generic security violation event."""
    from uuid import uuid4

    event = SecurityEvent(
        event_id=str(uuid4()),
        event_type=event_type,
        severity=severity,
        source_ip=source_ip,
        user_id=user_id,
        request_id=request_id,
        description=description,
        details=details,
        risk_score=80,
        requires_investigation=True
    )
    security_logger.log_event(event)