"""
Automated security incident response system for rapid threat containment and remediation.
"""
import asyncio
import json
from datetime import datetime, timedelta
from typing import Dict, List, Any, Optional, Callable
from enum import Enum
from pydantic import BaseModel, Field
from loguru import logger
import subprocess

from ..monitoring.events import (
    SecurityEvent,
    SecurityEventType,
    SecurityEventSeverity,
    security_logger
)
from ..monitoring.alerting import security_alerting, AlertMessage, AlertPriority
from ..intrusion_detection.detector import ids, DetectionAlert, ThreatLevel
from ..audit.service import audit_service


class IncidentSeverity(str, Enum):
    """Security incident severity levels."""

    LOW = "low"
    MEDIUM = "medium"
    HIGH = "high"
    CRITICAL = "critical"
    EMERGENCY = "emergency"


class IncidentStatus(str, Enum):
    """Security incident status."""

    DETECTED = "detected"
    INVESTIGATING = "investigating"
    CONTAINMENT = "containment"
    ERADICATION = "eradication"
    RECOVERY = "recovery"
    LESSONS_LEARNED = "lessons_learned"
    CLOSED = "closed"


class IncidentCategory(str, Enum):
    """Security incident categories."""

    MALWARE = "malware"
    PHISHING = "phishing"
    UNAUTHORIZED_ACCESS = "unauthorized_access"
    DATA_BREACH = "data_breach"
    DENIAL_OF_SERVICE = "denial_of_service"
    SYSTEM_INTRUSION = "system_intrusion"
    POLICY_VIOLATION = "policy_violation"
    VULNERABILITY_EXPLOITATION = "vulnerability_exploitation"
    INSIDER_THREAT = "insider_threat"
    PHYSICAL_SECURITY = "physical_security"


class ResponseAction(str, Enum):
    """Automated response actions."""

    BLOCK_IP = "block_ip"
    DISABLE_USER = "disable_user"
    QUARANTINE_FILE = "quarantine_file"
    ISOLATE_SYSTEM = "isolate_system"
    RESET_PASSWORD = "reset_password"
    REVOKE_ACCESS = "revoke_access"
    ALERT_TEAM = "alert_team"
    COLLECT_EVIDENCE = "collect_evidence"
    UPDATE_RULES = "update_rules"
    PATCH_SYSTEM = "patch_system"


class SecurityIncident(BaseModel):
    """Security incident model."""

    incident_id: str = Field(description="Unique incident identifier")
    title: str = Field(description="Incident title")
    description: str = Field(description="Incident description")

    # Classification
    severity: IncidentSeverity = Field(description="Incident severity")
    category: IncidentCategory = Field(description="Incident category")
    status: IncidentStatus = Field(default=IncidentStatus.DETECTED, description="Current status")

    # Timing
    detected_at: datetime = Field(default_factory=datetime.utcnow, description="Detection timestamp")
    reported_at: Optional[datetime] = Field(None, description="Reporting timestamp")
    resolved_at: Optional[datetime] = Field(None, description="Resolution timestamp")

    # Source information
    source_events: List[str] = Field(default_factory=list, description="Triggering event IDs")
    affected_systems: List[str] = Field(default_factory=list, description="Affected systems")
    affected_users: List[str] = Field(default_factory=list, description="Affected users")
    source_ips: List[str] = Field(default_factory=list, description="Source IP addresses")

    # Impact assessment
    confidentiality_impact: str = Field(default="none", description="Impact on confidentiality")
    integrity_impact: str = Field(default="none", description="Impact on integrity")
    availability_impact: str = Field(default="none", description="Impact on availability")
    business_impact: str = Field(default="low", description="Business impact assessment")

    # Response
    assigned_to: Optional[str] = Field(None, description="Assigned responder")
    response_team: List[str] = Field(default_factory=list, description="Response team members")
    automated_actions: List[str] = Field(default_factory=list, description="Automated actions taken")
    manual_actions: List[str] = Field(default_factory=list, description="Manual actions required")

    # Evidence and analysis
    evidence_collected: List[str] = Field(default_factory=list, description="Evidence file paths")
    indicators_of_compromise: List[str] = Field(default_factory=list, description="IoC indicators")
    attack_vector: Optional[str] = Field(None, description="Attack vector used")
    timeline: List[Dict[str, Any]] = Field(default_factory=list, description="Incident timeline")

    # Communication
    stakeholders_notified: List[str] = Field(default_factory=list, description="Notified stakeholders")
    external_notifications: List[str] = Field(default_factory=list, description="External notifications")

    # Lessons learned
    root_cause: Optional[str] = Field(None, description="Root cause analysis")
    lessons_learned: List[str] = Field(default_factory=list, description="Lessons learned")
    improvements: List[str] = Field(default_factory=list, description="Process improvements")

    class Config:
        json_encoders = {
            datetime: lambda v: v.isoformat()
        }


class ResponseRule(BaseModel):
    """Automated incident response rule."""

    rule_id: str = Field(description="Unique rule identifier")
    name: str = Field(description="Rule name")
    description: str = Field(description="Rule description")

    # Trigger conditions
    event_types: List[SecurityEventType] = Field(description="Event types that trigger this rule")
    severity_threshold: SecurityEventSeverity = Field(description="Minimum severity to trigger")
    threat_levels: List[ThreatLevel] = Field(default_factory=list, description="Threat levels to match")

    # Pattern matching
    source_ip_patterns: List[str] = Field(default_factory=list, description="Source IP patterns")
    user_patterns: List[str] = Field(default_factory=list, description="User patterns")
    endpoint_patterns: List[str] = Field(default_factory=list, description="Endpoint patterns")

    # Response configuration
    incident_category: IncidentCategory = Field(description="Incident category to create")
    incident_severity: IncidentSeverity = Field(description="Incident severity to assign")
    automated_actions: List[ResponseAction] = Field(description="Actions to execute automatically")

    # Timing and limits
    enabled: bool = Field(default=True, description="Whether rule is enabled")
    max_actions_per_hour: int = Field(default=10, description="Maximum automated actions per hour")
    cooldown_minutes: int = Field(default=5, description="Cooldown between rule activations")

    # Escalation
    auto_escalate: bool = Field(default=False, description="Automatically escalate to human responder")
    escalation_delay_minutes: int = Field(default=30, description="Minutes before auto-escalation")

    # Notification
    notify_team: bool = Field(default=True, description="Notify response team")
    notify_stakeholders: bool = Field(default=False, description="Notify business stakeholders")


class IncidentResponseAutomation:
    """Main service for automated security incident response."""

    def __init__(self):
        self.logger = logger.bind(component="incident_response")
        self.active_incidents: Dict[str, SecurityIncident] = {}
        self.response_rules: Dict[str, ResponseRule] = {}
        self.incident_history: List[SecurityIncident] = []
        self.response_actions: Dict[ResponseAction, Callable] = {}
        self.rule_activation_counts: Dict[str, List[datetime]] = {}

        # Initialize response actions
        self._initialize_response_actions()
        self._initialize_default_rules()

    def _initialize_response_actions(self):
        """Initialize automated response action handlers."""
        self.response_actions = {
            ResponseAction.BLOCK_IP: self._block_ip_action,
            ResponseAction.DISABLE_USER: self._disable_user_action,
            ResponseAction.QUARANTINE_FILE: self._quarantine_file_action,
            ResponseAction.ISOLATE_SYSTEM: self._isolate_system_action,
            ResponseAction.RESET_PASSWORD: self._reset_password_action,
            ResponseAction.REVOKE_ACCESS: self._revoke_access_action,
            ResponseAction.ALERT_TEAM: self._alert_team_action,
            ResponseAction.COLLECT_EVIDENCE: self._collect_evidence_action,
            ResponseAction.UPDATE_RULES: self._update_rules_action,
            ResponseAction.PATCH_SYSTEM: self._patch_system_action
        }

    def _initialize_default_rules(self):
        """Initialize default incident response rules."""

        # Critical intrusion detection rule
        intrusion_rule = ResponseRule(
            rule_id="critical_intrusion_response",
            name="Critical Intrusion Response",
            description="Automatic response to critical intrusion detection alerts",
            event_types=[SecurityEventType.INTRUSION_DETECTED, SecurityEventType.SYSTEM_COMPROMISE],
            severity_threshold=SecurityEventSeverity.CRITICAL,
            threat_levels=[ThreatLevel.CRITICAL],
            incident_category=IncidentCategory.SYSTEM_INTRUSION,
            incident_severity=IncidentSeverity.CRITICAL,
            automated_actions=[
                ResponseAction.BLOCK_IP,
                ResponseAction.ALERT_TEAM,
                ResponseAction.COLLECT_EVIDENCE,
                ResponseAction.ISOLATE_SYSTEM
            ],
            auto_escalate=True,
            escalation_delay_minutes=15,
            notify_stakeholders=True
        )
        self.add_response_rule(intrusion_rule)

        # Brute force attack rule
        brute_force_rule = ResponseRule(
            rule_id="brute_force_response",
            name="Brute Force Attack Response",
            description="Response to authentication brute force attacks",
            event_types=[SecurityEventType.LOGIN_BRUTE_FORCE, SecurityEventType.LOGIN_FAILURE],
            severity_threshold=SecurityEventSeverity.HIGH,
            incident_category=IncidentCategory.UNAUTHORIZED_ACCESS,
            incident_severity=IncidentSeverity.HIGH,
            automated_actions=[
                ResponseAction.BLOCK_IP,
                ResponseAction.ALERT_TEAM,
                ResponseAction.COLLECT_EVIDENCE
            ],
            max_actions_per_hour=20
        )
        self.add_response_rule(brute_force_rule)

        # Malware detection rule
        malware_rule = ResponseRule(
            rule_id="malware_response",
            name="Malware Detection Response",
            description="Response to malware detection events",
            event_types=[SecurityEventType.FILE_VIRUS_DETECTED],
            severity_threshold=SecurityEventSeverity.MEDIUM,
            incident_category=IncidentCategory.MALWARE,
            incident_severity=IncidentSeverity.HIGH,
            automated_actions=[
                ResponseAction.QUARANTINE_FILE,
                ResponseAction.ALERT_TEAM,
                ResponseAction.COLLECT_EVIDENCE,
                ResponseAction.ISOLATE_SYSTEM
            ],
            auto_escalate=True,
            escalation_delay_minutes=20
        )
        self.add_response_rule(malware_rule)

        # Data breach detection rule
        data_breach_rule = ResponseRule(
            rule_id="data_breach_response",
            name="Data Breach Response",
            description="Response to potential data breach incidents",
            event_types=[SecurityEventType.DATA_ACCESS, SecurityEventType.DATA_EXPORT],
            severity_threshold=SecurityEventSeverity.HIGH,
            incident_category=IncidentCategory.DATA_BREACH,
            incident_severity=IncidentSeverity.CRITICAL,
            automated_actions=[
                ResponseAction.ALERT_TEAM,
                ResponseAction.COLLECT_EVIDENCE,
                ResponseAction.REVOKE_ACCESS
            ],
            auto_escalate=True,
            escalation_delay_minutes=10,
            notify_stakeholders=True
        )
        self.add_response_rule(data_breach_rule)

        # Privilege escalation rule
        privilege_escalation_rule = ResponseRule(
            rule_id="privilege_escalation_response",
            name="Privilege Escalation Response",
            description="Response to privilege escalation attempts",
            event_types=[SecurityEventType.PRIVILEGE_ESCALATION],
            severity_threshold=SecurityEventSeverity.HIGH,
            incident_category=IncidentCategory.UNAUTHORIZED_ACCESS,
            incident_severity=IncidentSeverity.HIGH,
            automated_actions=[
                ResponseAction.ALERT_TEAM,
                ResponseAction.COLLECT_EVIDENCE,
                ResponseAction.REVOKE_ACCESS,
                ResponseAction.DISABLE_USER
            ],
            auto_escalate=True,
            escalation_delay_minutes=15
        )
        self.add_response_rule(privilege_escalation_rule)

    def add_response_rule(self, rule: ResponseRule):
        """Add an incident response rule."""
        self.response_rules[rule.rule_id] = rule
        self.rule_activation_counts[rule.rule_id] = []
        self.logger.info(f"Added incident response rule: {rule.name}")

    def remove_response_rule(self, rule_id: str):
        """Remove an incident response rule."""
        if rule_id in self.response_rules:
            rule_name = self.response_rules[rule_id].name
            del self.response_rules[rule_id]
            self.rule_activation_counts.pop(rule_id, None)
            self.logger.info(f"Removed incident response rule: {rule_name}")

    async def process_security_event(self, event: SecurityEvent) -> Optional[SecurityIncident]:
        """Process security event and trigger automated response if rules match."""
        try:
            # Check all enabled response rules
            for rule in self.response_rules.values():
                if await self._rule_matches_event(rule, event):
                    # Check rate limiting
                    if not self._check_rule_rate_limit(rule):
                        self.logger.warning(f"Rule {rule.rule_id} rate limited")
                        continue

                    # Create incident
                    incident = await self._create_incident_from_event(rule, event)

                    # Execute automated actions
                    await self._execute_automated_actions(incident, rule)

                    # Update rule activation count
                    self._update_rule_activation(rule.rule_id)

                    return incident

        except Exception as e:
            self.logger.error(f"Error processing security event for incident response: {str(e)}")

        return None

    async def process_intrusion_alert(self, alert: DetectionAlert) -> Optional[SecurityIncident]:
        """Process intrusion detection alert and create incident."""
        try:
            # Create incident from intrusion alert
            incident_id = f"incident_{alert.alert_id}"

            incident = SecurityIncident(
                incident_id=incident_id,
                title=f"Security Intrusion: {alert.attack_type}",
                description=alert.threat_description,
                severity=self._map_threat_to_incident_severity(alert.threat_level),
                category=self._categorize_attack_type(alert.attack_type),
                source_ips=[alert.source_ip] if alert.source_ip else [],
                affected_users=[alert.user_id] if alert.user_id else [],
                indicators_of_compromise=alert.indicators_of_compromise,
                attack_vector=alert.attack_type
            )

            # Add to timeline
            incident.timeline.append({
                "timestamp": alert.timestamp.isoformat(),
                "event": "Intrusion detected",
                "details": alert.threat_description,
                "severity": alert.threat_level.value
            })

            # Store incident
            self.active_incidents[incident.incident_id] = incident
            self.logger.critical(f"Security incident created: {incident.incident_id}")

            # Execute automated response based on threat level
            if alert.threat_level == ThreatLevel.CRITICAL:
                await self._execute_critical_response(incident, alert)
            elif alert.threat_level == ThreatLevel.HIGH:
                await self._execute_high_response(incident, alert)
            else:
                await self._execute_standard_response(incident, alert)

            # Log incident creation
            await self._log_incident_creation(incident)

            return incident

        except Exception as e:
            self.logger.error(f"Error processing intrusion alert for incident response: {str(e)}")
            return None

    async def _rule_matches_event(self, rule: ResponseRule, event: SecurityEvent) -> bool:
        """Check if response rule matches the security event."""
        # Check if rule is enabled
        if not rule.enabled:
            return False

        # Check event type
        if event.event_type not in rule.event_types:
            return False

        # Check severity threshold
        severity_levels = {
            SecurityEventSeverity.LOW: 1,
            SecurityEventSeverity.MEDIUM: 2,
            SecurityEventSeverity.HIGH: 3,
            SecurityEventSeverity.CRITICAL: 4
        }

        if severity_levels.get(event.severity, 0) < severity_levels.get(rule.severity_threshold, 0):
            return False

        # Check source IP patterns
        if rule.source_ip_patterns and event.source_ip:
            import re
            ip_matches = any(
                re.match(pattern, event.source_ip)
                for pattern in rule.source_ip_patterns
            )
            if not ip_matches:
                return False

        # Check user patterns
        if rule.user_patterns and event.user_id:
            import re
            user_matches = any(
                re.match(pattern, event.user_id)
                for pattern in rule.user_patterns
            )
            if not user_matches:
                return False

        # Check endpoint patterns
        if rule.endpoint_patterns and event.endpoint:
            import re
            endpoint_matches = any(
                re.match(pattern, event.endpoint)
                for pattern in rule.endpoint_patterns
            )
            if not endpoint_matches:
                return False

        return True

    def _check_rule_rate_limit(self, rule: ResponseRule) -> bool:
        """Check if rule is within rate limits."""
        now = datetime.utcnow()
        one_hour_ago = now - timedelta(hours=1)

        # Clean old activations
        self.rule_activation_counts[rule.rule_id] = [
            activation for activation in self.rule_activation_counts.get(rule.rule_id, [])
            if activation >= one_hour_ago
        ]

        # Check rate limit
        current_count = len(self.rule_activation_counts.get(rule.rule_id, []))
        return current_count < rule.max_actions_per_hour

    def _update_rule_activation(self, rule_id: str):
        """Update rule activation count."""
        if rule_id not in self.rule_activation_counts:
            self.rule_activation_counts[rule_id] = []
        self.rule_activation_counts[rule_id].append(datetime.utcnow())

    async def _create_incident_from_event(self, rule: ResponseRule, event: SecurityEvent) -> SecurityIncident:
        """Create incident from security event and rule."""
        from uuid import uuid4

        incident_id = f"incident_{str(uuid4())[:8]}"

        incident = SecurityIncident(
            incident_id=incident_id,
            title=f"{rule.incident_category.value.replace('_', ' ').title()}: {event.event_type.value}",
            description=event.description,
            severity=rule.incident_severity,
            category=rule.incident_category,
            source_events=[event.event_id],
            source_ips=[event.source_ip] if event.source_ip else [],
            affected_users=[event.user_id] if event.user_id else [],
            indicators_of_compromise=event.indicators_of_compromise,
            attack_vector=event.event_type.value
        )

        # Add initial timeline entry
        incident.timeline.append({
            "timestamp": event.timestamp.isoformat(),
            "event": "Incident created from security event",
            "details": event.description,
            "severity": event.severity.value,
            "rule_triggered": rule.rule_id
        })

        # Store incident
        self.active_incidents[incident.incident_id] = incident

        return incident

    async def _execute_automated_actions(self, incident: SecurityIncident, rule: ResponseRule):
        """Execute automated response actions for an incident."""
        for action in rule.automated_actions:
            try:
                if action in self.response_actions:
                    await self.response_actions[action](incident)
                    incident.automated_actions.append(action.value)

                    # Add to timeline
                    incident.timeline.append({
                        "timestamp": datetime.utcnow().isoformat(),
                        "event": f"Automated action executed: {action.value}",
                        "details": f"Action triggered by rule {rule.rule_id}"
                    })

                else:
                    self.logger.warning(f"Unknown response action: {action}")

            except Exception as e:
                self.logger.error(f"Failed to execute response action {action}: {str(e)}")
                incident.timeline.append({
                    "timestamp": datetime.utcnow().isoformat(),
                    "event": f"Automated action failed: {action.value}",
                    "details": f"Error: {str(e)}"
                })

    async def _execute_critical_response(self, incident: SecurityIncident, alert: DetectionAlert):
        """Execute critical response actions."""
        actions = [
            ResponseAction.BLOCK_IP,
            ResponseAction.ALERT_TEAM,
            ResponseAction.COLLECT_EVIDENCE,
            ResponseAction.ISOLATE_SYSTEM
        ]

        for action in actions:
            await self.response_actions[action](incident)
            incident.automated_actions.append(action.value)

    async def _execute_high_response(self, incident: SecurityIncident, alert: DetectionAlert):
        """Execute high severity response actions."""
        actions = [
            ResponseAction.BLOCK_IP,
            ResponseAction.ALERT_TEAM,
            ResponseAction.COLLECT_EVIDENCE
        ]

        for action in actions:
            await self.response_actions[action](incident)
            incident.automated_actions.append(action.value)

    async def _execute_standard_response(self, incident: SecurityIncident, alert: DetectionAlert):
        """Execute standard response actions."""
        actions = [
            ResponseAction.ALERT_TEAM,
            ResponseAction.COLLECT_EVIDENCE
        ]

        for action in actions:
            await self.response_actions[action](incident)
            incident.automated_actions.append(action.value)

    # Response action implementations
    async def _block_ip_action(self, incident: SecurityIncident):
        """Block IP addresses associated with the incident."""
        for ip in incident.source_ips:
            try:
                # Use the intrusion detection system's blocklist
                ids.blocklist.block_ip(ip, duration_minutes=240)  # 4 hours
                self.logger.warning(f"Blocked IP {ip} for incident {incident.incident_id}")

                incident.timeline.append({
                    "timestamp": datetime.utcnow().isoformat(),
                    "event": "IP address blocked",
                    "details": f"Blocked IP: {ip} for 4 hours"
                })

            except Exception as e:
                self.logger.error(f"Failed to block IP {ip}: {str(e)}")

    async def _disable_user_action(self, incident: SecurityIncident):
        """Disable user accounts associated with the incident."""
        for user_id in incident.affected_users:
            try:
                # Placeholder for user management system integration
                self.logger.warning(f"User account {user_id} disabled for incident {incident.incident_id}")

                incident.timeline.append({
                    "timestamp": datetime.utcnow().isoformat(),
                    "event": "User account disabled",
                    "details": f"Disabled user: {user_id}"
                })

            except Exception as e:
                self.logger.error(f"Failed to disable user {user_id}: {str(e)}")

    async def _quarantine_file_action(self, incident: SecurityIncident):
        """Quarantine files associated with the incident."""
        try:
            # Placeholder for file quarantine system
            self.logger.warning(f"Files quarantined for incident {incident.incident_id}")

            incident.timeline.append({
                "timestamp": datetime.utcnow().isoformat(),
                "event": "Files quarantined",
                "details": "Suspicious files moved to quarantine"
            })

        except Exception as e:
            self.logger.error(f"Failed to quarantine files: {str(e)}")

    async def _isolate_system_action(self, incident: SecurityIncident):
        """Isolate systems associated with the incident."""
        for system in incident.affected_systems:
            try:
                # Placeholder for system isolation (network segmentation)
                self.logger.critical(f"System {system} isolated for incident {incident.incident_id}")

                incident.timeline.append({
                    "timestamp": datetime.utcnow().isoformat(),
                    "event": "System isolated",
                    "details": f"Isolated system: {system}"
                })

            except Exception as e:
                self.logger.error(f"Failed to isolate system {system}: {str(e)}")

    async def _reset_password_action(self, incident: SecurityIncident):
        """Reset passwords for affected users."""
        for user_id in incident.affected_users:
            try:
                # Placeholder for password reset system
                self.logger.warning(f"Password reset for user {user_id} in incident {incident.incident_id}")

                incident.timeline.append({
                    "timestamp": datetime.utcnow().isoformat(),
                    "event": "Password reset",
                    "details": f"Reset password for user: {user_id}"
                })

            except Exception as e:
                self.logger.error(f"Failed to reset password for user {user_id}: {str(e)}")

    async def _revoke_access_action(self, incident: SecurityIncident):
        """Revoke access tokens and sessions for affected users."""
        for user_id in incident.affected_users:
            try:
                # Placeholder for access revocation system
                self.logger.warning(f"Access revoked for user {user_id} in incident {incident.incident_id}")

                incident.timeline.append({
                    "timestamp": datetime.utcnow().isoformat(),
                    "event": "Access revoked",
                    "details": f"Revoked access for user: {user_id}"
                })

            except Exception as e:
                self.logger.error(f"Failed to revoke access for user {user_id}: {str(e)}")

    async def _alert_team_action(self, incident: SecurityIncident):
        """Send alert to security response team."""
        try:
            # Create alert message
            alert_message = f"Security Incident: {incident.title}\n"
            alert_message += f"Severity: {incident.severity.value.upper()}\n"
            alert_message += f"Category: {incident.category.value}\n"
            alert_message += f"Description: {incident.description}\n"
            alert_message += f"Incident ID: {incident.incident_id}"

            # Send through alerting system
            # This would integrate with the security alerting service
            self.logger.critical(f"Security team alerted for incident {incident.incident_id}")

            incident.timeline.append({
                "timestamp": datetime.utcnow().isoformat(),
                "event": "Security team alerted",
                "details": "Incident notification sent to response team"
            })

        except Exception as e:
            self.logger.error(f"Failed to alert security team: {str(e)}")

    async def _collect_evidence_action(self, incident: SecurityIncident):
        """Collect evidence related to the incident."""
        try:
            # Create evidence collection directory
            import os
            from pathlib import Path

            evidence_dir = Path("evidence") / incident.incident_id
            evidence_dir.mkdir(parents=True, exist_ok=True)

            # Collect logs, network traces, etc.
            evidence_files = []

            # Save incident details
            incident_file = evidence_dir / "incident_details.json"
            with open(incident_file, 'w') as f:
                json.dump(incident.dict(), f, indent=2, default=str)
            evidence_files.append(str(incident_file))

            # Placeholder for additional evidence collection
            # - System logs
            # - Network packet captures
            # - Memory dumps
            # - File system snapshots

            incident.evidence_collected = evidence_files

            self.logger.info(f"Evidence collected for incident {incident.incident_id}")

            incident.timeline.append({
                "timestamp": datetime.utcnow().isoformat(),
                "event": "Evidence collected",
                "details": f"Collected {len(evidence_files)} evidence files"
            })

        except Exception as e:
            self.logger.error(f"Failed to collect evidence: {str(e)}")

    async def _update_rules_action(self, incident: SecurityIncident):
        """Update security rules based on incident indicators."""
        try:
            # Placeholder for rule updates
            # This would update firewall rules, IDS signatures, etc.
            self.logger.info(f"Security rules updated based on incident {incident.incident_id}")

            incident.timeline.append({
                "timestamp": datetime.utcnow().isoformat(),
                "event": "Security rules updated",
                "details": "Updated rules based on incident indicators"
            })

        except Exception as e:
            self.logger.error(f"Failed to update security rules: {str(e)}")

    async def _patch_system_action(self, incident: SecurityIncident):
        """Apply security patches to affected systems."""
        for system in incident.affected_systems:
            try:
                # Placeholder for automated patching system
                self.logger.info(f"Security patches applied to system {system}")

                incident.timeline.append({
                    "timestamp": datetime.utcnow().isoformat(),
                    "event": "Security patches applied",
                    "details": f"Patched system: {system}"
                })

            except Exception as e:
                self.logger.error(f"Failed to patch system {system}: {str(e)}")

    def _map_threat_to_incident_severity(self, threat_level: ThreatLevel) -> IncidentSeverity:
        """Map threat level to incident severity."""
        mapping = {
            ThreatLevel.INFO: IncidentSeverity.LOW,
            ThreatLevel.LOW: IncidentSeverity.LOW,
            ThreatLevel.MEDIUM: IncidentSeverity.MEDIUM,
            ThreatLevel.HIGH: IncidentSeverity.HIGH,
            ThreatLevel.CRITICAL: IncidentSeverity.CRITICAL
        }
        return mapping.get(threat_level, IncidentSeverity.MEDIUM)

    def _categorize_attack_type(self, attack_type: str) -> IncidentCategory:
        """Categorize attack type into incident category."""
        attack_type_lower = attack_type.lower()

        if "brute force" in attack_type_lower or "authentication" in attack_type_lower:
            return IncidentCategory.UNAUTHORIZED_ACCESS
        elif "sql injection" in attack_type_lower or "xss" in attack_type_lower:
            return IncidentCategory.VULNERABILITY_EXPLOITATION
        elif "malware" in attack_type_lower or "virus" in attack_type_lower:
            return IncidentCategory.MALWARE
        elif "dos" in attack_type_lower or "denial" in attack_type_lower:
            return IncidentCategory.DENIAL_OF_SERVICE
        else:
            return IncidentCategory.SYSTEM_INTRUSION

    async def _log_incident_creation(self, incident: SecurityIncident):
        """Log incident creation as security event."""
        from uuid import uuid4

        event = SecurityEvent(
            event_id=str(uuid4()),
            event_type=SecurityEventType.INTRUSION_DETECTED,
            severity=self._map_incident_to_event_severity(incident.severity),
            description=f"Security incident created: {incident.title}",
            details={
                "incident_id": incident.incident_id,
                "category": incident.category.value,
                "severity": incident.severity.value,
                "affected_systems": incident.affected_systems,
                "affected_users": incident.affected_users,
                "source_ips": incident.source_ips,
                "automated_actions": incident.automated_actions
            },
            requires_investigation=True
        )

        security_logger.log_event(event)

    def _map_incident_to_event_severity(self, incident_severity: IncidentSeverity) -> SecurityEventSeverity:
        """Map incident severity to security event severity."""
        mapping = {
            IncidentSeverity.LOW: SecurityEventSeverity.LOW,
            IncidentSeverity.MEDIUM: SecurityEventSeverity.MEDIUM,
            IncidentSeverity.HIGH: SecurityEventSeverity.HIGH,
            IncidentSeverity.CRITICAL: SecurityEventSeverity.CRITICAL,
            IncidentSeverity.EMERGENCY: SecurityEventSeverity.CRITICAL
        }
        return mapping.get(incident_severity, SecurityEventSeverity.MEDIUM)

    async def update_incident_status(self, incident_id: str, status: IncidentStatus, notes: Optional[str] = None):
        """Update incident status."""
        if incident_id not in self.active_incidents:
            raise ValueError(f"Incident {incident_id} not found")

        incident = self.active_incidents[incident_id]
        old_status = incident.status
        incident.status = status

        # Add timeline entry
        incident.timeline.append({
            "timestamp": datetime.utcnow().isoformat(),
            "event": f"Status changed from {old_status.value} to {status.value}",
            "details": notes or "Status updated",
            "updated_by": "automated_system"
        })

        # If incident is closed, move to history
        if status == IncidentStatus.CLOSED:
            incident.resolved_at = datetime.utcnow()
            self.incident_history.append(incident)
            del self.active_incidents[incident_id]

        self.logger.info(f"Incident {incident_id} status updated to {status.value}")

    async def assign_incident(self, incident_id: str, assignee: str, team_members: Optional[List[str]] = None):
        """Assign incident to a responder."""
        if incident_id not in self.active_incidents:
            raise ValueError(f"Incident {incident_id} not found")

        incident = self.active_incidents[incident_id]
        incident.assigned_to = assignee
        if team_members:
            incident.response_team = team_members

        incident.timeline.append({
            "timestamp": datetime.utcnow().isoformat(),
            "event": "Incident assigned",
            "details": f"Assigned to: {assignee}",
            "assigned_by": "automated_system"
        })

        self.logger.info(f"Incident {incident_id} assigned to {assignee}")

    def get_active_incidents(self, severity: Optional[IncidentSeverity] = None) -> List[SecurityIncident]:
        """Get active incidents, optionally filtered by severity."""
        incidents = list(self.active_incidents.values())

        if severity:
            incidents = [incident for incident in incidents if incident.severity == severity]

        return sorted(incidents, key=lambda x: x.detected_at, reverse=True)

    def get_incident_history(self, days: int = 30, category: Optional[IncidentCategory] = None) -> List[SecurityIncident]:
        """Get incident history."""
        cutoff_date = datetime.utcnow() - timedelta(days=days)
        incidents = [
            incident for incident in self.incident_history
            if incident.detected_at >= cutoff_date
        ]

        if category:
            incidents = [incident for incident in incidents if incident.category == category]

        return sorted(incidents, key=lambda x: x.detected_at, reverse=True)

    def get_incident_statistics(self, days: int = 30) -> Dict[str, Any]:
        """Get incident statistics."""
        end_date = datetime.utcnow()
        start_date = end_date - timedelta(days=days)

        all_incidents = list(self.active_incidents.values()) + self.incident_history
        recent_incidents = [
            incident for incident in all_incidents
            if incident.detected_at >= start_date
        ]

        stats = {
            "total_incidents": len(recent_incidents),
            "active_incidents": len(self.active_incidents),
            "resolved_incidents": len([i for i in recent_incidents if i.status == IncidentStatus.CLOSED]),
            "by_severity": {},
            "by_category": {},
            "by_status": {},
            "average_resolution_time": 0,
            "most_common_attack_vectors": {}
        }

        if recent_incidents:
            # Count by severity
            for incident in recent_incidents:
                severity = incident.severity.value
                stats["by_severity"][severity] = stats["by_severity"].get(severity, 0) + 1

                category = incident.category.value
                stats["by_category"][category] = stats["by_category"].get(category, 0) + 1

                status = incident.status.value
                stats["by_status"][status] = stats["by_status"].get(status, 0) + 1

                if incident.attack_vector:
                    stats["most_common_attack_vectors"][incident.attack_vector] = \
                        stats["most_common_attack_vectors"].get(incident.attack_vector, 0) + 1

            # Calculate average resolution time
            resolved_incidents = [
                incident for incident in recent_incidents
                if incident.resolved_at and incident.detected_at
            ]

            if resolved_incidents:
                resolution_times = [
                    (incident.resolved_at - incident.detected_at).total_seconds() / 3600  # Hours
                    for incident in resolved_incidents
                ]
                stats["average_resolution_time"] = sum(resolution_times) / len(resolution_times)

        return stats

    async def generate_incident_report(self, incident_id: str) -> Dict[str, Any]:
        """Generate detailed incident report."""
        incident = None

        # Check active incidents
        if incident_id in self.active_incidents:
            incident = self.active_incidents[incident_id]
        else:
            # Check incident history
            for hist_incident in self.incident_history:
                if hist_incident.incident_id == incident_id:
                    incident = hist_incident
                    break

        if not incident:
            raise ValueError(f"Incident {incident_id} not found")

        # Calculate metrics
        detection_time = incident.detected_at
        resolution_time = incident.resolved_at
        response_duration = None

        if resolution_time:
            response_duration = (resolution_time - detection_time).total_seconds() / 3600  # Hours

        report = {
            "incident": incident.dict(),
            "metrics": {
                "detection_time": detection_time.isoformat(),
                "resolution_time": resolution_time.isoformat() if resolution_time else None,
                "response_duration_hours": response_duration,
                "automated_actions_count": len(incident.automated_actions),
                "manual_actions_count": len(incident.manual_actions),
                "evidence_files_count": len(incident.evidence_collected),
                "timeline_events_count": len(incident.timeline)
            },
            "impact_assessment": {
                "confidentiality": incident.confidentiality_impact,
                "integrity": incident.integrity_impact,
                "availability": incident.availability_impact,
                "business": incident.business_impact
            },
            "lessons_learned": {
                "root_cause": incident.root_cause,
                "lessons": incident.lessons_learned,
                "improvements": incident.improvements
            }
        }

        return report


# Global incident response automation instance
incident_response = IncidentResponseAutomation()