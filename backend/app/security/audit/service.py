"""
Security audit service for compliance tracking and audit trail management.
"""
from datetime import datetime, timedelta
from typing import List, Dict, Any, Optional
from enum import Enum
from pydantic import BaseModel, Field
from sqlalchemy.ext.asyncio import AsyncSession
from loguru import logger
import json

from ...core.config import settings
from ..monitoring.events import SecurityEvent, SecurityEventType, SecurityEventSeverity


class AuditEventCategory(str, Enum):
    """Categories for audit events."""

    AUTHENTICATION = "authentication"
    AUTHORIZATION = "authorization"
    DATA_ACCESS = "data_access"
    DATA_MODIFICATION = "data_modification"
    SYSTEM_ADMINISTRATION = "system_administration"
    SECURITY_INCIDENT = "security_incident"
    COMPLIANCE = "compliance"


class ComplianceStandard(str, Enum):
    """Supported compliance standards."""

    SOC2 = "soc2"
    ISO27001 = "iso27001"
    GDPR = "gdpr"
    HIPAA = "hipaa"
    PCI_DSS = "pci_dss"
    NIST = "nist"


class AuditEvent(BaseModel):
    """Audit event model for compliance tracking."""

    audit_id: str = Field(description="Unique audit event identifier")
    timestamp: datetime = Field(default_factory=datetime.utcnow)
    category: AuditEventCategory = Field(description="Audit event category")

    # Event details
    actor_id: Optional[str] = Field(None, description="ID of actor performing action")
    actor_type: str = Field("user", description="Type of actor (user, system, service)")
    action: str = Field(description="Action performed")
    resource: Optional[str] = Field(None, description="Resource affected")
    resource_type: Optional[str] = Field(None, description="Type of resource")

    # Context
    source_ip: Optional[str] = Field(None, description="Source IP address")
    user_agent: Optional[str] = Field(None, description="User agent")
    session_id: Optional[str] = Field(None, description="Session identifier")
    request_id: Optional[str] = Field(None, description="Request identifier")

    # Outcome
    outcome: str = Field(description="Success, failure, or error")
    details: Dict[str, Any] = Field(default_factory=dict, description="Additional details")

    # Compliance mapping
    compliance_standards: List[ComplianceStandard] = Field(default_factory=list)
    retention_period_days: int = Field(2557, description="Retention period in days (7 years default)")

    # Risk and impact
    risk_level: SecurityEventSeverity = Field(SecurityEventSeverity.LOW)
    business_impact: Optional[str] = Field(None, description="Business impact assessment")

    class Config:
        json_encoders = {
            datetime: lambda v: v.isoformat()
        }


class AuditService:
    """Service for managing security audit trails and compliance reporting."""

    def __init__(self):
        self.logger = logger.bind(component="audit_service")

    async def log_audit_event(self, event: AuditEvent) -> None:
        """Log an audit event for compliance tracking."""
        try:
            # Log to structured logging system
            self.logger.info(
                f"Audit Event: {event.action}",
                extra={
                    "audit_event": event.dict(),
                    "audit_id": event.audit_id,
                    "category": event.category.value,
                    "actor_id": event.actor_id,
                    "action": event.action,
                    "resource": event.resource,
                    "outcome": event.outcome,
                    "compliance_standards": [std.value for std in event.compliance_standards],
                    "risk_level": event.risk_level.value,
                    "timestamp": event.timestamp.isoformat()
                }
            )

            # Store in audit database (implement with your preferred storage)
            await self._store_audit_event(event)

        except Exception as e:
            self.logger.error(f"Failed to log audit event: {str(e)}")
            raise

    async def _store_audit_event(self, event: AuditEvent) -> None:
        """Store audit event in persistent storage."""
        # In a production system, this would store to a separate audit database
        # with write-only access and encryption at rest
        pass

    async def query_audit_events(
        self,
        start_date: datetime,
        end_date: datetime,
        category: Optional[AuditEventCategory] = None,
        actor_id: Optional[str] = None,
        action: Optional[str] = None,
        outcome: Optional[str] = None,
        limit: int = 1000
    ) -> List[Dict[str, Any]]:
        """Query audit events for investigation and reporting."""
        # Implementation would query the audit database
        # This is a placeholder for the actual database query
        return []

    async def generate_compliance_report(
        self,
        standard: ComplianceStandard,
        start_date: datetime,
        end_date: datetime
    ) -> Dict[str, Any]:
        """Generate compliance report for specified standard and time period."""

        # Query relevant audit events
        events = await self.query_audit_events(
            start_date=start_date,
            end_date=end_date
        )

        # Filter events relevant to the compliance standard
        relevant_events = [
            event for event in events
            if standard in event.get("compliance_standards", [])
        ]

        # Generate report based on standard requirements
        report = {
            "standard": standard.value,
            "period": {
                "start": start_date.isoformat(),
                "end": end_date.isoformat()
            },
            "summary": {
                "total_events": len(relevant_events),
                "categories": self._categorize_events(relevant_events),
                "risk_levels": self._risk_level_distribution(relevant_events),
                "outcomes": self._outcome_distribution(relevant_events)
            },
            "findings": await self._analyze_compliance_findings(relevant_events, standard),
            "recommendations": await self._generate_recommendations(relevant_events, standard)
        }

        return report

    def _categorize_events(self, events: List[Dict[str, Any]]) -> Dict[str, int]:
        """Categorize events by type."""
        categories = {}
        for event in events:
            category = event.get("category", "unknown")
            categories[category] = categories.get(category, 0) + 1
        return categories

    def _risk_level_distribution(self, events: List[Dict[str, Any]]) -> Dict[str, int]:
        """Calculate risk level distribution."""
        risk_levels = {}
        for event in events:
            risk_level = event.get("risk_level", "unknown")
            risk_levels[risk_level] = risk_levels.get(risk_level, 0) + 1
        return risk_levels

    def _outcome_distribution(self, events: List[Dict[str, Any]]) -> Dict[str, int]:
        """Calculate outcome distribution."""
        outcomes = {}
        for event in events:
            outcome = event.get("outcome", "unknown")
            outcomes[outcome] = outcomes.get(outcome, 0) + 1
        return outcomes

    async def _analyze_compliance_findings(
        self,
        events: List[Dict[str, Any]],
        standard: ComplianceStandard
    ) -> List[Dict[str, Any]]:
        """Analyze events for compliance violations and findings."""
        findings = []

        # SOC 2 Type II findings
        if standard == ComplianceStandard.SOC2:
            findings.extend(await self._analyze_soc2_findings(events))

        # ISO 27001 findings
        elif standard == ComplianceStandard.ISO27001:
            findings.extend(await self._analyze_iso27001_findings(events))

        # GDPR findings
        elif standard == ComplianceStandard.GDPR:
            findings.extend(await self._analyze_gdpr_findings(events))

        return findings

    async def _analyze_soc2_findings(self, events: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
        """Analyze SOC 2 compliance findings."""
        findings = []

        # Check for authentication failures (security principle)
        auth_failures = [e for e in events if e.get("outcome") == "failure" and "auth" in e.get("action", "").lower()]
        if len(auth_failures) > 10:  # Threshold
            findings.append({
                "finding_id": "SOC2-SEC-001",
                "severity": "medium",
                "title": "High number of authentication failures",
                "description": f"Detected {len(auth_failures)} authentication failures in the reporting period",
                "recommendation": "Review authentication mechanisms and implement additional security controls"
            })

        # Check for privileged access (security principle)
        admin_actions = [e for e in events if e.get("category") == "system_administration"]
        findings.append({
            "finding_id": "SOC2-SEC-002",
            "severity": "info",
            "title": "Privileged access monitoring",
            "description": f"Monitored {len(admin_actions)} administrative actions",
            "recommendation": "Continue monitoring privileged access and ensure proper authorization"
        })

        return findings

    async def _analyze_iso27001_findings(self, events: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
        """Analyze ISO 27001 compliance findings."""
        findings = []

        # A.9.4.2 - Secure log-on procedures
        login_events = [e for e in events if "login" in e.get("action", "").lower()]
        findings.append({
            "finding_id": "ISO27001-A942",
            "severity": "info",
            "title": "Log-on procedure monitoring",
            "description": f"Monitored {len(login_events)} login events for secure log-on procedures",
            "recommendation": "Ensure all login attempts are properly logged and monitored"
        })

        return findings

    async def _analyze_gdpr_findings(self, events: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
        """Analyze GDPR compliance findings."""
        findings = []

        # Article 32 - Security of processing
        data_access_events = [e for e in events if e.get("category") == "data_access"]
        findings.append({
            "finding_id": "GDPR-ART32",
            "severity": "info",
            "title": "Data access monitoring",
            "description": f"Monitored {len(data_access_events)} data access events",
            "recommendation": "Ensure continued monitoring of personal data access"
        })

        return findings

    async def _generate_recommendations(
        self,
        events: List[Dict[str, Any]],
        standard: ComplianceStandard
    ) -> List[str]:
        """Generate recommendations based on audit findings."""
        recommendations = []

        # General recommendations based on event patterns
        high_risk_events = [e for e in events if e.get("risk_level") == "high"]
        if len(high_risk_events) > 5:
            recommendations.append(
                "Consider implementing additional security controls to reduce high-risk events"
            )

        failed_events = [e for e in events if e.get("outcome") == "failure"]
        if len(failed_events) > len(events) * 0.1:  # More than 10% failures
            recommendations.append(
                "High failure rate detected. Review system reliability and user training"
            )

        # Standard-specific recommendations
        if standard == ComplianceStandard.SOC2:
            recommendations.extend([
                "Ensure security monitoring is continuously operating",
                "Review access controls quarterly",
                "Maintain incident response procedures"
            ])

        return recommendations


# Global audit service instance
audit_service = AuditService()


# Convenience functions for common audit events
async def audit_data_access(
    actor_id: str,
    resource: str,
    resource_type: str,
    outcome: str,
    source_ip: Optional[str] = None,
    details: Optional[Dict[str, Any]] = None
) -> None:
    """Audit data access event."""
    from uuid import uuid4

    event = AuditEvent(
        audit_id=str(uuid4()),
        category=AuditEventCategory.DATA_ACCESS,
        actor_id=actor_id,
        action="data_access",
        resource=resource,
        resource_type=resource_type,
        outcome=outcome,
        source_ip=source_ip,
        details=details or {},
        compliance_standards=[ComplianceStandard.GDPR, ComplianceStandard.SOC2]
    )
    await audit_service.log_audit_event(event)


async def audit_authentication(
    actor_id: Optional[str],
    action: str,
    outcome: str,
    source_ip: Optional[str] = None,
    session_id: Optional[str] = None,
    details: Optional[Dict[str, Any]] = None
) -> None:
    """Audit authentication event."""
    from uuid import uuid4

    event = AuditEvent(
        audit_id=str(uuid4()),
        category=AuditEventCategory.AUTHENTICATION,
        actor_id=actor_id,
        action=action,
        outcome=outcome,
        source_ip=source_ip,
        session_id=session_id,
        details=details or {},
        compliance_standards=[ComplianceStandard.SOC2, ComplianceStandard.ISO27001]
    )
    await audit_service.log_audit_event(event)


async def audit_system_administration(
    actor_id: str,
    action: str,
    resource: Optional[str],
    outcome: str,
    details: Optional[Dict[str, Any]] = None
) -> None:
    """Audit system administration event."""
    from uuid import uuid4

    event = AuditEvent(
        audit_id=str(uuid4()),
        category=AuditEventCategory.SYSTEM_ADMINISTRATION,
        actor_id=actor_id,
        action=action,
        resource=resource,
        outcome=outcome,
        details=details or {},
        compliance_standards=[ComplianceStandard.SOC2, ComplianceStandard.ISO27001],
        risk_level=SecurityEventSeverity.MEDIUM
    )
    await audit_service.log_audit_event(event)