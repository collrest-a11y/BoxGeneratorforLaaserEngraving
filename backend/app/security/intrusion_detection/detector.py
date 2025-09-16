"""
Intrusion detection system for monitoring and alerting on security threats.
"""
import asyncio
from datetime import datetime, timedelta
from typing import Dict, List, Optional, Set, Any
from enum import Enum
from pydantic import BaseModel, Field
from loguru import logger
from collections import defaultdict, deque
import ipaddress
import re

from ...core.config import settings
from ..monitoring.events import (
    SecurityEvent,
    SecurityEventType,
    SecurityEventSeverity,
    security_logger
)


class ThreatLevel(str, Enum):
    """Threat severity levels."""

    INFO = "info"
    LOW = "low"
    MEDIUM = "medium"
    HIGH = "high"
    CRITICAL = "critical"


class DetectionRule(BaseModel):
    """Intrusion detection rule definition."""

    rule_id: str = Field(description="Unique rule identifier")
    name: str = Field(description="Human-readable rule name")
    description: str = Field(description="Rule description")

    # Rule conditions
    event_types: List[SecurityEventType] = Field(description="Event types to monitor")
    threshold_count: int = Field(description="Number of events to trigger alert")
    time_window_minutes: int = Field(description="Time window for counting events")

    # Grouping criteria
    group_by_ip: bool = Field(default=True, description="Group events by source IP")
    group_by_user: bool = Field(default=False, description="Group events by user ID")
    group_by_endpoint: bool = Field(default=False, description="Group events by endpoint")

    # Response
    threat_level: ThreatLevel = Field(description="Threat level when triggered")
    auto_block: bool = Field(default=False, description="Automatically block source")
    alert_channels: List[str] = Field(default_factory=list, description="Alert channels to notify")

    # Pattern matching
    ip_whitelist: List[str] = Field(default_factory=list, description="Whitelisted IP addresses/ranges")
    user_whitelist: List[str] = Field(default_factory=list, description="Whitelisted user IDs")

    enabled: bool = Field(default=True, description="Whether rule is active")


class DetectionAlert(BaseModel):
    """Intrusion detection alert."""

    alert_id: str = Field(description="Unique alert identifier")
    rule_id: str = Field(description="Rule that triggered the alert")
    timestamp: datetime = Field(default_factory=datetime.utcnow)

    # Threat information
    threat_level: ThreatLevel = Field(description="Severity of the threat")
    threat_description: str = Field(description="Description of the threat")

    # Source information
    source_ip: Optional[str] = Field(None, description="Source IP address")
    source_country: Optional[str] = Field(None, description="Source country")
    user_id: Optional[str] = Field(None, description="Associated user ID")

    # Attack details
    attack_type: str = Field(description="Type of attack detected")
    event_count: int = Field(description="Number of events that triggered alert")
    time_window: int = Field(description="Time window in minutes")

    # Context
    sample_events: List[Dict[str, Any]] = Field(default_factory=list, description="Sample triggering events")
    indicators_of_compromise: List[str] = Field(default_factory=list, description="IoC indicators")

    # Response
    auto_blocked: bool = Field(default=False, description="Whether source was auto-blocked")
    investigated: bool = Field(default=False, description="Whether alert was investigated")
    false_positive: bool = Field(default=False, description="Whether alert is false positive")


class IPBlocklist:
    """IP address blocklist management."""

    def __init__(self):
        self.blocked_ips: Set[str] = set()
        self.blocked_ranges: List[ipaddress.IPv4Network] = []
        self.temporary_blocks: Dict[str, datetime] = {}
        self.logger = logger.bind(component="ip_blocklist")

    def is_blocked(self, ip_address: str) -> bool:
        """Check if IP address is blocked."""
        try:
            # Check direct blocks
            if ip_address in self.blocked_ips:
                return True

            # Check temporary blocks
            if ip_address in self.temporary_blocks:
                if datetime.utcnow() < self.temporary_blocks[ip_address]:
                    return True
                else:
                    # Expired, remove from temporary blocks
                    del self.temporary_blocks[ip_address]

            # Check range blocks
            ip = ipaddress.ip_address(ip_address)
            for network in self.blocked_ranges:
                if ip in network:
                    return True

            return False

        except Exception as e:
            self.logger.error(f"Error checking IP block status for {ip_address}: {e}")
            return False

    def block_ip(self, ip_address: str, duration_minutes: Optional[int] = None) -> None:
        """Block an IP address permanently or temporarily."""
        try:
            if duration_minutes:
                # Temporary block
                expiry = datetime.utcnow() + timedelta(minutes=duration_minutes)
                self.temporary_blocks[ip_address] = expiry
                self.logger.warning(
                    f"Temporarily blocked IP {ip_address} for {duration_minutes} minutes"
                )
            else:
                # Permanent block
                self.blocked_ips.add(ip_address)
                self.logger.warning(f"Permanently blocked IP {ip_address}")

        except Exception as e:
            self.logger.error(f"Error blocking IP {ip_address}: {e}")

    def unblock_ip(self, ip_address: str) -> None:
        """Unblock an IP address."""
        try:
            self.blocked_ips.discard(ip_address)
            self.temporary_blocks.pop(ip_address, None)
            self.logger.info(f"Unblocked IP {ip_address}")

        except Exception as e:
            self.logger.error(f"Error unblocking IP {ip_address}: {e}")

    def get_blocked_ips(self) -> Dict[str, Any]:
        """Get all currently blocked IPs."""
        return {
            "permanent": list(self.blocked_ips),
            "temporary": {
                ip: expiry.isoformat()
                for ip, expiry in self.temporary_blocks.items()
                if datetime.utcnow() < expiry
            }
        }


class IntrusionDetectionSystem:
    """Main intrusion detection system."""

    def __init__(self):
        self.logger = logger.bind(component="intrusion_detection")
        self.rules: Dict[str, DetectionRule] = {}
        self.event_buffer: deque = deque(maxlen=10000)  # Keep last 10k events
        self.ip_activity: defaultdict = defaultdict(lambda: defaultdict(list))
        self.user_activity: defaultdict = defaultdict(lambda: defaultdict(list))
        self.alerts: List[DetectionAlert] = []
        self.blocklist = IPBlocklist()

        # Initialize default rules
        self._initialize_default_rules()

    def _initialize_default_rules(self) -> None:
        """Initialize default detection rules."""

        # Authentication brute force detection
        brute_force_rule = DetectionRule(
            rule_id="auth_brute_force",
            name="Authentication Brute Force",
            description="Detect authentication brute force attacks",
            event_types=[SecurityEventType.LOGIN_FAILURE],
            threshold_count=5,
            time_window_minutes=5,
            group_by_ip=True,
            threat_level=ThreatLevel.HIGH,
            auto_block=True,
            alert_channels=["security_team", "soc"]
        )
        self.add_rule(brute_force_rule)

        # Rate limit abuse detection
        rate_limit_rule = DetectionRule(
            rule_id="rate_limit_abuse",
            name="Rate Limit Abuse",
            description="Detect excessive rate limit violations",
            event_types=[SecurityEventType.RATE_LIMIT_EXCEEDED],
            threshold_count=10,
            time_window_minutes=10,
            group_by_ip=True,
            threat_level=ThreatLevel.MEDIUM,
            auto_block=True,
            alert_channels=["security_team"]
        )
        self.add_rule(rate_limit_rule)

        # Security violation detection
        security_violation_rule = DetectionRule(
            rule_id="security_violations",
            name="Security Violations",
            description="Detect various security violations",
            event_types=[
                SecurityEventType.CSRF_ATTACK,
                SecurityEventType.XSS_ATTEMPT,
                SecurityEventType.SQL_INJECTION,
                SecurityEventType.PATH_TRAVERSAL,
                SecurityEventType.COMMAND_INJECTION
            ],
            threshold_count=1,  # Any security violation is serious
            time_window_minutes=60,
            group_by_ip=True,
            threat_level=ThreatLevel.CRITICAL,
            auto_block=True,
            alert_channels=["security_team", "soc", "incident_response"]
        )
        self.add_rule(security_violation_rule)

        # Privilege escalation detection
        privilege_escalation_rule = DetectionRule(
            rule_id="privilege_escalation",
            name="Privilege Escalation",
            description="Detect privilege escalation attempts",
            event_types=[SecurityEventType.PRIVILEGE_ESCALATION],
            threshold_count=1,
            time_window_minutes=60,
            group_by_user=True,
            threat_level=ThreatLevel.CRITICAL,
            auto_block=False,  # May be legitimate admin activity
            alert_channels=["security_team", "soc"]
        )
        self.add_rule(privilege_escalation_rule)

        # Suspicious file upload detection
        file_upload_rule = DetectionRule(
            rule_id="suspicious_file_uploads",
            name="Suspicious File Uploads",
            description="Detect suspicious file upload patterns",
            event_types=[
                SecurityEventType.FILE_UPLOAD_REJECTED,
                SecurityEventType.FILE_VIRUS_DETECTED
            ],
            threshold_count=3,
            time_window_minutes=15,
            group_by_ip=True,
            threat_level=ThreatLevel.HIGH,
            auto_block=True,
            alert_channels=["security_team"]
        )
        self.add_rule(file_upload_rule)

    def add_rule(self, rule: DetectionRule) -> None:
        """Add a detection rule."""
        self.rules[rule.rule_id] = rule
        self.logger.info(f"Added detection rule: {rule.name} ({rule.rule_id})")

    def remove_rule(self, rule_id: str) -> None:
        """Remove a detection rule."""
        if rule_id in self.rules:
            rule_name = self.rules[rule_id].name
            del self.rules[rule_id]
            self.logger.info(f"Removed detection rule: {rule_name} ({rule_id})")

    async def process_security_event(self, event: SecurityEvent) -> None:
        """Process a security event through the detection system."""
        try:
            # Add to event buffer
            self.event_buffer.append(event)

            # Check if IP is already blocked
            if event.source_ip and self.blocklist.is_blocked(event.source_ip):
                self.logger.warning(f"Blocked IP {event.source_ip} attempted access")
                return

            # Track activity by IP and user
            if event.source_ip:
                self.ip_activity[event.source_ip][event.event_type].append(event.timestamp)

            if event.user_id:
                self.user_activity[event.user_id][event.event_type].append(event.timestamp)

            # Check all enabled rules
            for rule in self.rules.values():
                if rule.enabled and event.event_type in rule.event_types:
                    await self._check_rule(rule, event)

        except Exception as e:
            self.logger.error(f"Error processing security event: {e}")

    async def _check_rule(self, rule: DetectionRule, event: SecurityEvent) -> None:
        """Check if a rule is triggered by the current event."""
        try:
            cutoff_time = datetime.utcnow() - timedelta(minutes=rule.time_window_minutes)

            # Determine grouping key
            group_key = self._get_group_key(rule, event)
            if not group_key:
                return

            # Check whitelist
            if self._is_whitelisted(rule, event):
                return

            # Count matching events in time window
            matching_events = []

            if rule.group_by_ip and event.source_ip:
                for event_type in rule.event_types:
                    timestamps = self.ip_activity[event.source_ip][event_type]
                    matching_events.extend([
                        ts for ts in timestamps if ts >= cutoff_time
                    ])

            elif rule.group_by_user and event.user_id:
                for event_type in rule.event_types:
                    timestamps = self.user_activity[event.user_id][event_type]
                    matching_events.extend([
                        ts for ts in timestamps if ts >= cutoff_time
                    ])

            # Check threshold
            if len(matching_events) >= rule.threshold_count:
                await self._trigger_alert(rule, event, len(matching_events))

        except Exception as e:
            self.logger.error(f"Error checking rule {rule.rule_id}: {e}")

    def _get_group_key(self, rule: DetectionRule, event: SecurityEvent) -> Optional[str]:
        """Get grouping key for the rule."""
        if rule.group_by_ip and event.source_ip:
            return f"ip:{event.source_ip}"
        elif rule.group_by_user and event.user_id:
            return f"user:{event.user_id}"
        elif rule.group_by_endpoint and event.endpoint:
            return f"endpoint:{event.endpoint}"
        return None

    def _is_whitelisted(self, rule: DetectionRule, event: SecurityEvent) -> bool:
        """Check if event should be whitelisted."""
        if event.source_ip and event.source_ip in rule.ip_whitelist:
            return True

        if event.user_id and event.user_id in rule.user_whitelist:
            return True

        # Check IP ranges in whitelist
        if event.source_ip:
            try:
                ip = ipaddress.ip_address(event.source_ip)
                for whitelist_entry in rule.ip_whitelist:
                    if "/" in whitelist_entry:  # CIDR notation
                        network = ipaddress.ip_network(whitelist_entry, strict=False)
                        if ip in network:
                            return True
            except Exception:
                pass

        return False

    async def _trigger_alert(self, rule: DetectionRule, triggering_event: SecurityEvent, event_count: int) -> None:
        """Trigger an intrusion detection alert."""
        from uuid import uuid4

        alert_id = str(uuid4())

        # Determine attack type
        attack_type = self._determine_attack_type(rule, triggering_event)

        # Create alert
        alert = DetectionAlert(
            alert_id=alert_id,
            rule_id=rule.rule_id,
            threat_level=rule.threat_level,
            threat_description=f"{rule.name}: {rule.description}",
            source_ip=triggering_event.source_ip,
            user_id=triggering_event.user_id,
            attack_type=attack_type,
            event_count=event_count,
            time_window=rule.time_window_minutes,
            sample_events=[triggering_event.dict()],
            indicators_of_compromise=self._extract_iocs(triggering_event),
            auto_blocked=False
        )

        # Auto-block if configured
        if rule.auto_block and triggering_event.source_ip:
            block_duration = self._calculate_block_duration(rule.threat_level)
            self.blocklist.block_ip(triggering_event.source_ip, block_duration)
            alert.auto_blocked = True

        # Store alert
        self.alerts.append(alert)

        # Log security event
        await self._log_intrusion_alert(alert)

        # Send notifications
        await self._send_alert_notifications(alert, rule.alert_channels)

        self.logger.critical(
            f"INTRUSION ALERT: {alert.threat_description} from {alert.source_ip}",
            extra={
                "alert_id": alert_id,
                "rule_id": rule.rule_id,
                "threat_level": rule.threat_level.value,
                "source_ip": alert.source_ip,
                "auto_blocked": alert.auto_blocked
            }
        )

    def _determine_attack_type(self, rule: DetectionRule, event: SecurityEvent) -> str:
        """Determine the type of attack based on rule and event."""
        attack_types = {
            SecurityEventType.LOGIN_FAILURE: "Brute Force Authentication",
            SecurityEventType.RATE_LIMIT_EXCEEDED: "Rate Limit Abuse",
            SecurityEventType.CSRF_ATTACK: "Cross-Site Request Forgery",
            SecurityEventType.XSS_ATTEMPT: "Cross-Site Scripting",
            SecurityEventType.SQL_INJECTION: "SQL Injection",
            SecurityEventType.PATH_TRAVERSAL: "Path Traversal",
            SecurityEventType.COMMAND_INJECTION: "Command Injection",
            SecurityEventType.PRIVILEGE_ESCALATION: "Privilege Escalation",
            SecurityEventType.FILE_UPLOAD_REJECTED: "Malicious File Upload",
            SecurityEventType.FILE_VIRUS_DETECTED: "Malware Upload"
        }

        return attack_types.get(event.event_type, "Unknown Attack")

    def _extract_iocs(self, event: SecurityEvent) -> List[str]:
        """Extract indicators of compromise from event."""
        iocs = []

        if event.source_ip:
            iocs.append(f"source_ip:{event.source_ip}")

        if event.user_agent:
            # Look for suspicious user agents
            suspicious_patterns = [
                r"sqlmap",
                r"nmap",
                r"nikto",
                r"burp",
                r"havij",
                r"pangolin"
            ]
            for pattern in suspicious_patterns:
                if re.search(pattern, event.user_agent, re.IGNORECASE):
                    iocs.append(f"suspicious_user_agent:{event.user_agent}")
                    break

        if event.endpoint:
            # Look for suspicious endpoints
            suspicious_endpoints = [
                "/admin",
                "/wp-admin",
                "/phpmyadmin",
                "/.env",
                "/config"
            ]
            for endpoint in suspicious_endpoints:
                if endpoint in event.endpoint:
                    iocs.append(f"suspicious_endpoint:{event.endpoint}")
                    break

        return iocs

    def _calculate_block_duration(self, threat_level: ThreatLevel) -> int:
        """Calculate block duration in minutes based on threat level."""
        durations = {
            ThreatLevel.INFO: 0,      # No block
            ThreatLevel.LOW: 15,      # 15 minutes
            ThreatLevel.MEDIUM: 60,   # 1 hour
            ThreatLevel.HIGH: 240,    # 4 hours
            ThreatLevel.CRITICAL: 1440  # 24 hours
        }
        return durations.get(threat_level, 60)

    async def _log_intrusion_alert(self, alert: DetectionAlert) -> None:
        """Log intrusion alert as security event."""
        from uuid import uuid4

        event = SecurityEvent(
            event_id=str(uuid4()),
            event_type=SecurityEventType.INTRUSION_DETECTED,
            severity=self._map_threat_to_severity(alert.threat_level),
            source_ip=alert.source_ip,
            user_id=alert.user_id,
            description=alert.threat_description,
            details={
                "alert_id": alert.alert_id,
                "rule_id": alert.rule_id,
                "attack_type": alert.attack_type,
                "event_count": alert.event_count,
                "time_window": alert.time_window,
                "auto_blocked": alert.auto_blocked,
                "indicators_of_compromise": alert.indicators_of_compromise
            },
            risk_score=self._calculate_alert_risk_score(alert),
            indicators_of_compromise=alert.indicators_of_compromise,
            action_taken="alert_generated" + (" + ip_blocked" if alert.auto_blocked else ""),
            requires_investigation=True
        )

        security_logger.log_event(event)

    def _map_threat_to_severity(self, threat_level: ThreatLevel) -> SecurityEventSeverity:
        """Map threat level to security event severity."""
        mapping = {
            ThreatLevel.INFO: SecurityEventSeverity.LOW,
            ThreatLevel.LOW: SecurityEventSeverity.LOW,
            ThreatLevel.MEDIUM: SecurityEventSeverity.MEDIUM,
            ThreatLevel.HIGH: SecurityEventSeverity.HIGH,
            ThreatLevel.CRITICAL: SecurityEventSeverity.CRITICAL
        }
        return mapping.get(threat_level, SecurityEventSeverity.MEDIUM)

    def _calculate_alert_risk_score(self, alert: DetectionAlert) -> int:
        """Calculate risk score for alert (0-100)."""
        base_scores = {
            ThreatLevel.INFO: 10,
            ThreatLevel.LOW: 25,
            ThreatLevel.MEDIUM: 50,
            ThreatLevel.HIGH: 80,
            ThreatLevel.CRITICAL: 95
        }

        score = base_scores.get(alert.threat_level, 50)

        # Increase score based on event count
        if alert.event_count > 10:
            score = min(100, score + 10)

        # Increase score for multiple IoCs
        if len(alert.indicators_of_compromise) > 2:
            score = min(100, score + 5)

        return score

    async def _send_alert_notifications(self, alert: DetectionAlert, channels: List[str]) -> None:
        """Send alert notifications to configured channels."""
        # In production, integrate with actual notification systems
        # like Slack, PagerDuty, email, etc.
        for channel in channels:
            self.logger.critical(
                f"ALERT NOTIFICATION [{channel}]: {alert.threat_description}",
                extra={
                    "channel": channel,
                    "alert_id": alert.alert_id,
                    "threat_level": alert.threat_level.value
                }
            )

    def get_recent_alerts(self, hours: int = 24, threat_level: Optional[ThreatLevel] = None) -> List[DetectionAlert]:
        """Get recent alerts within specified time frame."""
        cutoff_time = datetime.utcnow() - timedelta(hours=hours)

        alerts = [
            alert for alert in self.alerts
            if alert.timestamp >= cutoff_time
        ]

        if threat_level:
            alerts = [alert for alert in alerts if alert.threat_level == threat_level]

        return sorted(alerts, key=lambda x: x.timestamp, reverse=True)

    def get_threat_summary(self, hours: int = 24) -> Dict[str, Any]:
        """Get threat summary for the specified time period."""
        recent_alerts = self.get_recent_alerts(hours)

        summary = {
            "time_period_hours": hours,
            "total_alerts": len(recent_alerts),
            "threat_levels": {},
            "attack_types": {},
            "top_source_ips": {},
            "blocked_ips": len(self.blocklist.get_blocked_ips()["permanent"]) +
                          len(self.blocklist.get_blocked_ips()["temporary"])
        }

        # Count by threat level
        for alert in recent_alerts:
            level = alert.threat_level.value
            summary["threat_levels"][level] = summary["threat_levels"].get(level, 0) + 1

        # Count by attack type
        for alert in recent_alerts:
            attack_type = alert.attack_type
            summary["attack_types"][attack_type] = summary["attack_types"].get(attack_type, 0) + 1

        # Count by source IP
        for alert in recent_alerts:
            if alert.source_ip:
                ip = alert.source_ip
                summary["top_source_ips"][ip] = summary["top_source_ips"].get(ip, 0) + 1

        return summary


# Global intrusion detection system instance
ids = IntrusionDetectionSystem()