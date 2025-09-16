"""
Real-time security alerting system with production-ready integrations.
"""
import asyncio
import smtplib
import ssl
from datetime import datetime, timedelta
from typing import Dict, List, Optional, Any, Protocol
from enum import Enum
from pydantic import BaseModel, Field
from loguru import logger
from email.mime.text import MimeText
from email.mime.multipart import MimeMultipart
import aiohttp
import json

from ...core.config import settings
from .events import SecurityEvent, SecurityEventSeverity
from ..intrusion_detection.detector import DetectionAlert, ThreatLevel


class AlertChannel(str, Enum):
    """Available alert channels."""

    EMAIL = "email"
    SLACK = "slack"
    PAGERDUTY = "pagerduty"
    WEBHOOK = "webhook"
    SYSLOG = "syslog"
    DATABASE = "database"


class AlertPriority(str, Enum):
    """Alert priority levels."""

    LOW = "low"
    MEDIUM = "medium"
    HIGH = "high"
    CRITICAL = "critical"
    URGENT = "urgent"


class AlertRule(BaseModel):
    """Alert routing rule definition."""

    rule_id: str = Field(description="Unique rule identifier")
    name: str = Field(description="Human-readable rule name")

    # Conditions
    event_types: List[str] = Field(description="Event types to match")
    severity_threshold: SecurityEventSeverity = Field(description="Minimum severity to trigger")
    channels: List[AlertChannel] = Field(description="Channels to send alerts")

    # Timing
    enabled: bool = Field(default=True, description="Whether rule is active")
    business_hours_only: bool = Field(default=False, description="Only alert during business hours")
    rate_limit_minutes: int = Field(default=5, description="Minimum minutes between identical alerts")

    # Recipients
    email_recipients: List[str] = Field(default_factory=list, description="Email addresses")
    slack_channels: List[str] = Field(default_factory=list, description="Slack channels")
    pagerduty_service: Optional[str] = Field(None, description="PagerDuty service key")
    webhook_urls: List[str] = Field(default_factory=list, description="Webhook URLs")


class AlertMessage(BaseModel):
    """Structured alert message."""

    alert_id: str = Field(description="Unique alert identifier")
    timestamp: datetime = Field(default_factory=datetime.utcnow)
    priority: AlertPriority = Field(description="Alert priority")

    # Content
    title: str = Field(description="Alert title")
    summary: str = Field(description="Brief summary")
    description: str = Field(description="Detailed description")

    # Source information
    source_system: str = Field(default="security_monitor", description="Source system")
    source_ip: Optional[str] = Field(None, description="Source IP address")
    user_id: Optional[str] = Field(None, description="Associated user ID")

    # Context
    event_data: Dict[str, Any] = Field(default_factory=dict, description="Related event data")
    indicators_of_compromise: List[str] = Field(default_factory=list, description="IoC indicators")
    recommended_actions: List[str] = Field(default_factory=list, description="Recommended actions")

    # Metadata
    tags: List[str] = Field(default_factory=list, description="Alert tags")
    external_references: List[str] = Field(default_factory=list, description="External references")

    class Config:
        json_encoders = {
            datetime: lambda v: v.isoformat()
        }


class AlertChannel(Protocol):
    """Protocol for alert channel implementations."""

    async def send_alert(self, message: AlertMessage) -> bool:
        """Send an alert message through this channel."""
        ...


class EmailAlertChannel:
    """Email alert channel implementation."""

    def __init__(self, smtp_config: Dict[str, Any]):
        self.smtp_host = smtp_config.get("host", "localhost")
        self.smtp_port = smtp_config.get("port", 587)
        self.username = smtp_config.get("username")
        self.password = smtp_config.get("password")
        self.use_tls = smtp_config.get("use_tls", True)
        self.from_address = smtp_config.get("from_address", "security-alerts@example.com")
        self.logger = logger.bind(component="email_alerts")

    async def send_alert(self, message: AlertMessage, recipients: List[str]) -> bool:
        """Send alert via email."""
        try:
            # Create email message
            msg = MimeMultipart()
            msg['From'] = self.from_address
            msg['To'] = ", ".join(recipients)
            msg['Subject'] = f"[{message.priority.upper()}] {message.title}"

            # Create HTML body
            html_body = self._create_html_email(message)
            msg.attach(MimeText(html_body, 'html'))

            # Send email
            context = ssl.create_default_context()

            with smtplib.SMTP(self.smtp_host, self.smtp_port) as server:
                if self.use_tls:
                    server.starttls(context=context)

                if self.username and self.password:
                    server.login(self.username, self.password)

                server.send_message(msg)

            self.logger.info(f"Email alert sent to {len(recipients)} recipients: {message.alert_id}")
            return True

        except Exception as e:
            self.logger.error(f"Failed to send email alert: {str(e)}")
            return False

    def _create_html_email(self, message: AlertMessage) -> str:
        """Create HTML email body."""
        html = f"""
        <!DOCTYPE html>
        <html>
        <head>
            <meta charset="utf-8">
            <title>Security Alert</title>
            <style>
                body {{ font-family: Arial, sans-serif; margin: 0; padding: 20px; }}
                .alert-header {{ background-color: {'#dc3545' if message.priority in ['critical', 'urgent'] else '#fd7e14' if message.priority == 'high' else '#ffc107'};
                                color: white; padding: 15px; border-radius: 5px; margin-bottom: 20px; }}
                .alert-content {{ background-color: #f8f9fa; padding: 15px; border-radius: 5px; margin-bottom: 20px; }}
                .details {{ margin-top: 20px; }}
                .details th {{ text-align: left; padding: 5px 10px; background-color: #e9ecef; }}
                .details td {{ padding: 5px 10px; }}
                .ioc-list {{ background-color: #fff3cd; padding: 10px; border-radius: 3px; }}
                .actions {{ background-color: #d1ecf1; padding: 10px; border-radius: 3px; }}
            </style>
        </head>
        <body>
            <div class="alert-header">
                <h2>🚨 Security Alert: {message.title}</h2>
                <p><strong>Priority:</strong> {message.priority.upper()}</p>
                <p><strong>Time:</strong> {message.timestamp.strftime('%Y-%m-%d %H:%M:%S UTC')}</p>
            </div>

            <div class="alert-content">
                <h3>Summary</h3>
                <p>{message.summary}</p>

                <h3>Description</h3>
                <p>{message.description}</p>
            </div>

            <table class="details" style="width: 100%; border-collapse: collapse;">
                <tr><th>Alert ID</th><td>{message.alert_id}</td></tr>
                <tr><th>Source IP</th><td>{message.source_ip or 'N/A'}</td></tr>
                <tr><th>User ID</th><td>{message.user_id or 'N/A'}</td></tr>
                <tr><th>Source System</th><td>{message.source_system}</td></tr>
            </table>

            {self._render_iocs(message.indicators_of_compromise)}
            {self._render_actions(message.recommended_actions)}
        </body>
        </html>
        """
        return html

    def _render_iocs(self, iocs: List[str]) -> str:
        """Render indicators of compromise section."""
        if not iocs:
            return ""

        ioc_items = "".join([f"<li>{ioc}</li>" for ioc in iocs])
        return f"""
        <div class="ioc-list">
            <h3>⚠️ Indicators of Compromise</h3>
            <ul>{ioc_items}</ul>
        </div>
        """

    def _render_actions(self, actions: List[str]) -> str:
        """Render recommended actions section."""
        if not actions:
            return ""

        action_items = "".join([f"<li>{action}</li>" for action in actions])
        return f"""
        <div class="actions">
            <h3>🛠️ Recommended Actions</h3>
            <ul>{action_items}</ul>
        </div>
        """


class SlackAlertChannel:
    """Slack alert channel implementation."""

    def __init__(self, webhook_url: str):
        self.webhook_url = webhook_url
        self.logger = logger.bind(component="slack_alerts")

    async def send_alert(self, message: AlertMessage, channels: List[str]) -> bool:
        """Send alert to Slack channels."""
        try:
            # Create Slack message payload
            color = self._get_color_for_priority(message.priority)

            payload = {
                "username": "Security Monitor",
                "icon_emoji": ":shield:",
                "attachments": [
                    {
                        "color": color,
                        "title": f"🚨 {message.title}",
                        "text": message.summary,
                        "fields": [
                            {
                                "title": "Priority",
                                "value": message.priority.upper(),
                                "short": True
                            },
                            {
                                "title": "Time",
                                "value": message.timestamp.strftime('%Y-%m-%d %H:%M:%S UTC'),
                                "short": True
                            },
                            {
                                "title": "Source IP",
                                "value": message.source_ip or "N/A",
                                "short": True
                            },
                            {
                                "title": "User ID",
                                "value": message.user_id or "N/A",
                                "short": True
                            }
                        ]
                    }
                ]
            }

            # Add indicators of compromise if present
            if message.indicators_of_compromise:
                payload["attachments"].append({
                    "color": "warning",
                    "title": "⚠️ Indicators of Compromise",
                    "text": "\n".join([f"• {ioc}" for ioc in message.indicators_of_compromise])
                })

            # Add recommended actions if present
            if message.recommended_actions:
                payload["attachments"].append({
                    "color": "good",
                    "title": "🛠️ Recommended Actions",
                    "text": "\n".join([f"• {action}" for action in message.recommended_actions])
                })

            # Send to Slack
            async with aiohttp.ClientSession() as session:
                async with session.post(self.webhook_url, json=payload) as response:
                    if response.status == 200:
                        self.logger.info(f"Slack alert sent: {message.alert_id}")
                        return True
                    else:
                        self.logger.error(f"Slack alert failed with status {response.status}")
                        return False

        except Exception as e:
            self.logger.error(f"Failed to send Slack alert: {str(e)}")
            return False

    def _get_color_for_priority(self, priority: AlertPriority) -> str:
        """Get Slack color for priority level."""
        colors = {
            AlertPriority.LOW: "good",
            AlertPriority.MEDIUM: "warning",
            AlertPriority.HIGH: "danger",
            AlertPriority.CRITICAL: "#8B0000",
            AlertPriority.URGENT: "#FF0000"
        }
        return colors.get(priority, "warning")


class PagerDutyAlertChannel:
    """PagerDuty alert channel implementation."""

    def __init__(self, integration_key: str):
        self.integration_key = integration_key
        self.api_url = "https://events.pagerduty.com/v2/enqueue"
        self.logger = logger.bind(component="pagerduty_alerts")

    async def send_alert(self, message: AlertMessage) -> bool:
        """Send alert to PagerDuty."""
        try:
            # Create PagerDuty event payload
            payload = {
                "routing_key": self.integration_key,
                "event_action": "trigger",
                "dedup_key": f"security_alert_{message.alert_id}",
                "payload": {
                    "summary": message.title,
                    "source": message.source_system,
                    "severity": self._map_priority_to_severity(message.priority),
                    "custom_details": {
                        "description": message.description,
                        "source_ip": message.source_ip,
                        "user_id": message.user_id,
                        "indicators_of_compromise": message.indicators_of_compromise,
                        "recommended_actions": message.recommended_actions,
                        "alert_id": message.alert_id
                    }
                }
            }

            # Add links if available
            if message.external_references:
                payload["payload"]["component"] = "Security Monitor"
                payload["payload"]["group"] = "Security Alerts"

            # Send to PagerDuty
            async with aiohttp.ClientSession() as session:
                async with session.post(self.api_url, json=payload) as response:
                    if response.status == 202:
                        self.logger.info(f"PagerDuty alert sent: {message.alert_id}")
                        return True
                    else:
                        error_text = await response.text()
                        self.logger.error(f"PagerDuty alert failed with status {response.status}: {error_text}")
                        return False

        except Exception as e:
            self.logger.error(f"Failed to send PagerDuty alert: {str(e)}")
            return False

    def _map_priority_to_severity(self, priority: AlertPriority) -> str:
        """Map alert priority to PagerDuty severity."""
        mapping = {
            AlertPriority.LOW: "info",
            AlertPriority.MEDIUM: "warning",
            AlertPriority.HIGH: "error",
            AlertPriority.CRITICAL: "critical",
            AlertPriority.URGENT: "critical"
        }
        return mapping.get(priority, "warning")


class WebhookAlertChannel:
    """Generic webhook alert channel."""

    def __init__(self, webhook_url: str, headers: Optional[Dict[str, str]] = None):
        self.webhook_url = webhook_url
        self.headers = headers or {"Content-Type": "application/json"}
        self.logger = logger.bind(component="webhook_alerts")

    async def send_alert(self, message: AlertMessage) -> bool:
        """Send alert to webhook endpoint."""
        try:
            payload = message.dict()

            async with aiohttp.ClientSession() as session:
                async with session.post(
                    self.webhook_url,
                    json=payload,
                    headers=self.headers
                ) as response:
                    if 200 <= response.status < 300:
                        self.logger.info(f"Webhook alert sent: {message.alert_id}")
                        return True
                    else:
                        self.logger.error(f"Webhook alert failed with status {response.status}")
                        return False

        except Exception as e:
            self.logger.error(f"Failed to send webhook alert: {str(e)}")
            return False


class SecurityAlertingService:
    """Main security alerting service."""

    def __init__(self):
        self.logger = logger.bind(component="security_alerting")
        self.alert_rules: Dict[str, AlertRule] = {}
        self.alert_channels: Dict[AlertChannel, Any] = {}
        self.alert_history: List[AlertMessage] = []
        self.rate_limit_cache: Dict[str, datetime] = {}

        # Initialize channels
        self._initialize_channels()
        self._initialize_default_rules()

    def _initialize_channels(self):
        """Initialize alert channels based on configuration."""
        # Email channel
        if hasattr(settings, 'EMAIL_CONFIG'):
            self.alert_channels[AlertChannel.EMAIL] = EmailAlertChannel(settings.EMAIL_CONFIG)

        # Slack channel
        if hasattr(settings, 'SLACK_WEBHOOK_URL'):
            self.alert_channels[AlertChannel.SLACK] = SlackAlertChannel(settings.SLACK_WEBHOOK_URL)

        # PagerDuty channel
        if hasattr(settings, 'PAGERDUTY_INTEGRATION_KEY'):
            self.alert_channels[AlertChannel.PAGERDUTY] = PagerDutyAlertChannel(settings.PAGERDUTY_INTEGRATION_KEY)

        # Webhook channel
        if hasattr(settings, 'WEBHOOK_ALERT_URL'):
            self.alert_channels[AlertChannel.WEBHOOK] = WebhookAlertChannel(settings.WEBHOOK_ALERT_URL)

    def _initialize_default_rules(self):
        """Initialize default alerting rules."""
        # Critical security events
        critical_rule = AlertRule(
            rule_id="critical_security_events",
            name="Critical Security Events",
            event_types=["INTRUSION_DETECTED", "SYSTEM_COMPROMISE", "VULNERABILITY_CRITICAL"],
            severity_threshold=SecurityEventSeverity.CRITICAL,
            channels=[AlertChannel.EMAIL, AlertChannel.PAGERDUTY, AlertChannel.SLACK],
            rate_limit_minutes=1,  # Allow immediate alerts for critical events
            email_recipients=["security@example.com", "soc@example.com"],
            slack_channels=["#security-alerts", "#incident-response"]
        )
        self.add_alert_rule(critical_rule)

        # High severity events
        high_severity_rule = AlertRule(
            rule_id="high_severity_events",
            name="High Severity Security Events",
            event_types=["PRIVILEGE_ESCALATION", "SECURITY_VIOLATION", "BRUTE_FORCE"],
            severity_threshold=SecurityEventSeverity.HIGH,
            channels=[AlertChannel.EMAIL, AlertChannel.SLACK],
            rate_limit_minutes=5,
            email_recipients=["security@example.com"],
            slack_channels=["#security-alerts"]
        )
        self.add_alert_rule(high_severity_rule)

        # Business hours only events
        business_hours_rule = AlertRule(
            rule_id="business_hours_alerts",
            name="Business Hours Security Alerts",
            event_types=["AUTHENTICATION_FAILURE", "ACCESS_DENIED"],
            severity_threshold=SecurityEventSeverity.MEDIUM,
            channels=[AlertChannel.EMAIL],
            business_hours_only=True,
            rate_limit_minutes=15,
            email_recipients=["security@example.com"]
        )
        self.add_alert_rule(business_hours_rule)

    def add_alert_rule(self, rule: AlertRule):
        """Add an alert rule."""
        self.alert_rules[rule.rule_id] = rule
        self.logger.info(f"Added alert rule: {rule.name}")

    def remove_alert_rule(self, rule_id: str):
        """Remove an alert rule."""
        if rule_id in self.alert_rules:
            rule_name = self.alert_rules[rule_id].name
            del self.alert_rules[rule_id]
            self.logger.info(f"Removed alert rule: {rule_name}")

    async def process_security_event(self, event: SecurityEvent):
        """Process a security event and send alerts if rules match."""
        try:
            for rule in self.alert_rules.values():
                if await self._should_alert(rule, event):
                    await self._send_alert_for_event(rule, event)

        except Exception as e:
            self.logger.error(f"Error processing security event for alerts: {str(e)}")

    async def process_intrusion_alert(self, alert: DetectionAlert):
        """Process an intrusion detection alert."""
        try:
            # Create alert message
            alert_message = self._create_alert_from_intrusion_detection(alert)

            # Send through all applicable channels
            await self._send_alert_message(alert_message)

        except Exception as e:
            self.logger.error(f"Error processing intrusion alert: {str(e)}")

    async def _should_alert(self, rule: AlertRule, event: SecurityEvent) -> bool:
        """Determine if an event should trigger an alert based on the rule."""
        # Check if rule is enabled
        if not rule.enabled:
            return False

        # Check event type match
        if event.event_type.value not in rule.event_types:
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

        # Check business hours constraint
        if rule.business_hours_only and not self._is_business_hours():
            return False

        # Check rate limiting
        rate_limit_key = f"{rule.rule_id}_{event.event_type.value}_{event.source_ip or 'no_ip'}"
        if self._is_rate_limited(rate_limit_key, rule.rate_limit_minutes):
            return False

        return True

    def _is_business_hours(self) -> bool:
        """Check if current time is within business hours (9 AM - 5 PM weekdays)."""
        now = datetime.now()
        return (
            now.weekday() < 5 and  # Monday = 0, Friday = 4
            9 <= now.hour < 17
        )

    def _is_rate_limited(self, key: str, rate_limit_minutes: int) -> bool:
        """Check if alert is rate limited."""
        if key not in self.rate_limit_cache:
            self.rate_limit_cache[key] = datetime.utcnow()
            return False

        last_alert = self.rate_limit_cache[key]
        if datetime.utcnow() - last_alert >= timedelta(minutes=rate_limit_minutes):
            self.rate_limit_cache[key] = datetime.utcnow()
            return False

        return True

    async def _send_alert_for_event(self, rule: AlertRule, event: SecurityEvent):
        """Send alert for a security event."""
        # Create alert message
        alert_message = self._create_alert_from_security_event(rule, event)

        # Send through configured channels
        await self._send_alert_message(alert_message, rule)

    def _create_alert_from_security_event(self, rule: AlertRule, event: SecurityEvent) -> AlertMessage:
        """Create alert message from security event."""
        from uuid import uuid4

        # Determine priority based on severity
        priority_map = {
            SecurityEventSeverity.LOW: AlertPriority.LOW,
            SecurityEventSeverity.MEDIUM: AlertPriority.MEDIUM,
            SecurityEventSeverity.HIGH: AlertPriority.HIGH,
            SecurityEventSeverity.CRITICAL: AlertPriority.CRITICAL
        }

        priority = priority_map.get(event.severity, AlertPriority.MEDIUM)

        # Create recommended actions
        actions = self._generate_recommended_actions(event)

        return AlertMessage(
            alert_id=str(uuid4()),
            priority=priority,
            title=f"Security Event: {event.event_type.value}",
            summary=event.description,
            description=f"Security event detected: {event.description}",
            source_ip=event.source_ip,
            user_id=event.user_id,
            event_data=event.dict(),
            indicators_of_compromise=event.indicators_of_compromise,
            recommended_actions=actions,
            tags=[event.event_type.value, event.severity.value]
        )

    def _create_alert_from_intrusion_detection(self, alert: DetectionAlert) -> AlertMessage:
        """Create alert message from intrusion detection alert."""
        # Map threat level to priority
        priority_map = {
            ThreatLevel.LOW: AlertPriority.LOW,
            ThreatLevel.MEDIUM: AlertPriority.MEDIUM,
            ThreatLevel.HIGH: AlertPriority.HIGH,
            ThreatLevel.CRITICAL: AlertPriority.CRITICAL
        }

        priority = priority_map.get(alert.threat_level, AlertPriority.MEDIUM)
        if alert.auto_blocked:
            priority = AlertPriority.URGENT

        actions = [
            "Investigate the security incident immediately",
            "Review system logs for related activities"
        ]

        if alert.auto_blocked:
            actions.append(f"IP {alert.source_ip} has been automatically blocked")
        else:
            actions.append(f"Consider blocking IP {alert.source_ip} if threat is confirmed")

        if alert.requires_investigation:
            actions.append("Manual investigation required - escalate to security team")

        return AlertMessage(
            alert_id=alert.alert_id,
            priority=priority,
            title=f"Intrusion Detected: {alert.attack_type}",
            summary=alert.threat_description,
            description=f"Intrusion detection system detected {alert.attack_type} from {alert.source_ip}. "
                       f"{alert.event_count} events in {alert.time_window} minutes.",
            source_ip=alert.source_ip,
            user_id=alert.user_id,
            event_data=alert.dict(),
            indicators_of_compromise=alert.indicators_of_compromise,
            recommended_actions=actions,
            tags=["intrusion_detection", alert.threat_level.value, alert.attack_type]
        )

    def _generate_recommended_actions(self, event: SecurityEvent) -> List[str]:
        """Generate recommended actions based on event type."""
        actions = []

        event_type = event.event_type.value

        if "login" in event_type.lower() and "failure" in event_type.lower():
            actions.extend([
                "Review authentication logs for brute force patterns",
                "Consider implementing account lockout policies",
                "Verify user account security"
            ])
        elif "rate_limit" in event_type.lower():
            actions.extend([
                "Monitor source IP for abuse patterns",
                "Consider adjusting rate limit thresholds",
                "Review API usage patterns"
            ])
        elif any(term in event_type.lower() for term in ["xss", "sql", "csrf", "injection"]):
            actions.extend([
                "Block malicious IP immediately",
                "Review application security controls",
                "Check for additional attack attempts",
                "Verify data integrity"
            ])
        elif "file" in event_type.lower():
            actions.extend([
                "Quarantine uploaded files for analysis",
                "Review file upload security controls",
                "Scan systems for malware"
            ])

        # Always include general actions
        actions.extend([
            "Monitor system for related suspicious activities",
            "Document incident for security review"
        ])

        return actions

    async def _send_alert_message(self, message: AlertMessage, rule: Optional[AlertRule] = None):
        """Send alert message through configured channels."""
        sent_channels = []
        failed_channels = []

        # Determine which channels to use
        channels_to_use = rule.channels if rule else [AlertChannel.EMAIL, AlertChannel.SLACK]

        for channel in channels_to_use:
            try:
                if channel not in self.alert_channels:
                    self.logger.warning(f"Alert channel {channel} not configured")
                    continue

                channel_impl = self.alert_channels[channel]
                success = False

                if channel == AlertChannel.EMAIL and rule:
                    success = await channel_impl.send_alert(message, rule.email_recipients)
                elif channel == AlertChannel.SLACK and rule:
                    success = await channel_impl.send_alert(message, rule.slack_channels)
                elif channel == AlertChannel.PAGERDUTY:
                    success = await channel_impl.send_alert(message)
                elif channel == AlertChannel.WEBHOOK:
                    success = await channel_impl.send_alert(message)

                if success:
                    sent_channels.append(channel.value)
                else:
                    failed_channels.append(channel.value)

            except Exception as e:
                self.logger.error(f"Failed to send alert through {channel}: {str(e)}")
                failed_channels.append(channel.value)

        # Store alert in history
        self.alert_history.append(message)

        # Log results
        self.logger.info(
            f"Alert {message.alert_id} sent through channels: {sent_channels}. "
            f"Failed channels: {failed_channels}"
        )

    def get_alert_history(self, hours: int = 24) -> List[AlertMessage]:
        """Get recent alert history."""
        cutoff_time = datetime.utcnow() - timedelta(hours=hours)
        return [
            alert for alert in self.alert_history
            if alert.timestamp >= cutoff_time
        ]

    def get_alert_statistics(self, hours: int = 24) -> Dict[str, Any]:
        """Get alert statistics for the specified time period."""
        recent_alerts = self.get_alert_history(hours)

        stats = {
            "total_alerts": len(recent_alerts),
            "by_priority": {},
            "by_channel": {},
            "by_tag": {},
            "top_source_ips": {}
        }

        for alert in recent_alerts:
            # Count by priority
            priority = alert.priority.value
            stats["by_priority"][priority] = stats["by_priority"].get(priority, 0) + 1

            # Count by tags
            for tag in alert.tags:
                stats["by_tag"][tag] = stats["by_tag"].get(tag, 0) + 1

            # Count by source IP
            if alert.source_ip:
                ip = alert.source_ip
                stats["top_source_ips"][ip] = stats["top_source_ips"].get(ip, 0) + 1

        return stats


# Global security alerting service
security_alerting = SecurityAlertingService()