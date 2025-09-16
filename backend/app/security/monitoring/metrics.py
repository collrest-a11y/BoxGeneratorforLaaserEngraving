"""
Security metrics collection and analysis system for monitoring and dashboards.
"""
import asyncio
from datetime import datetime, timedelta
from typing import Dict, List, Any, Optional, Tuple
from enum import Enum
from pydantic import BaseModel, Field
from collections import defaultdict, deque
from loguru import logger
import json
import time

from .events import SecurityEvent, SecurityEventType, SecurityEventSeverity
from ..intrusion_detection.detector import DetectionAlert, ThreatLevel
from ..vulnerability_scanner.scanner import ScanResult, VulnerabilitySeverity


class MetricType(str, Enum):
    """Types of security metrics."""

    COUNTER = "counter"          # Monotonically increasing counter
    GAUGE = "gauge"             # Current value that can go up/down
    HISTOGRAM = "histogram"      # Distribution of values
    RATE = "rate"               # Events per unit time


class MetricInterval(str, Enum):
    """Metric aggregation intervals."""

    MINUTE = "1m"
    FIVE_MINUTES = "5m"
    FIFTEEN_MINUTES = "15m"
    HOUR = "1h"
    DAY = "1d"
    WEEK = "1w"


class SecurityMetric(BaseModel):
    """Security metric data point."""

    metric_name: str = Field(description="Unique metric name")
    metric_type: MetricType = Field(description="Type of metric")
    timestamp: datetime = Field(default_factory=datetime.utcnow)
    value: float = Field(description="Metric value")

    # Metadata
    labels: Dict[str, str] = Field(default_factory=dict, description="Metric labels for filtering")
    unit: str = Field(default="count", description="Metric unit")
    description: Optional[str] = Field(None, description="Metric description")

    class Config:
        json_encoders = {
            datetime: lambda v: v.isoformat()
        }


class MetricAggregation(BaseModel):
    """Aggregated metric data."""

    metric_name: str = Field(description="Metric name")
    interval: MetricInterval = Field(description="Aggregation interval")
    start_time: datetime = Field(description="Aggregation start time")
    end_time: datetime = Field(description="Aggregation end time")

    # Aggregated values
    count: int = Field(default=0, description="Number of data points")
    min_value: Optional[float] = Field(None, description="Minimum value")
    max_value: Optional[float] = Field(None, description="Maximum value")
    avg_value: Optional[float] = Field(None, description="Average value")
    sum_value: Optional[float] = Field(None, description="Sum of values")

    # Additional statistics
    percentiles: Dict[str, float] = Field(default_factory=dict, description="Percentile values")
    labels: Dict[str, str] = Field(default_factory=dict, description="Common labels")


class SecurityDashboard(BaseModel):
    """Security dashboard configuration and data."""

    dashboard_id: str = Field(description="Unique dashboard identifier")
    name: str = Field(description="Dashboard name")
    description: Optional[str] = Field(None, description="Dashboard description")

    # Dashboard panels
    panels: List[Dict[str, Any]] = Field(default_factory=list, description="Dashboard panels")

    # Time range
    time_range: str = Field(default="24h", description="Default time range")
    refresh_interval: str = Field(default="5m", description="Auto-refresh interval")

    # Access control
    visibility: str = Field(default="private", description="Dashboard visibility")
    allowed_users: List[str] = Field(default_factory=list, description="Allowed users")


class SecurityMetricsCollector:
    """Service for collecting and aggregating security metrics."""

    def __init__(self):
        self.logger = logger.bind(component="security_metrics")
        self.metrics_buffer: deque = deque(maxlen=50000)  # Keep last 50k metrics
        self.metric_aggregations: Dict[str, List[MetricAggregation]] = defaultdict(list)
        self.dashboards: Dict[str, SecurityDashboard] = {}

        # Start background aggregation task
        self._start_aggregation_task()
        self._initialize_default_dashboards()

    def _start_aggregation_task(self):
        """Start background task for metric aggregation."""
        asyncio.create_task(self._aggregate_metrics_loop())

    def record_metric(self, metric: SecurityMetric):
        """Record a new security metric."""
        self.metrics_buffer.append(metric)

        self.logger.debug(
            f"Recorded metric: {metric.metric_name} = {metric.value}",
            extra={
                "metric_name": metric.metric_name,
                "value": metric.value,
                "labels": metric.labels
            }
        )

    async def process_security_event(self, event: SecurityEvent):
        """Process security event and extract metrics."""
        try:
            # Count events by type
            self.record_metric(SecurityMetric(
                metric_name="security_events_total",
                metric_type=MetricType.COUNTER,
                value=1,
                labels={
                    "event_type": event.event_type.value,
                    "severity": event.severity.value,
                    "source_ip": event.source_ip or "unknown"
                },
                description="Total number of security events"
            ))

            # Track event severity distribution
            severity_score = self._severity_to_score(event.severity)
            self.record_metric(SecurityMetric(
                metric_name="security_event_severity",
                metric_type=MetricType.GAUGE,
                value=severity_score,
                labels={"event_type": event.event_type.value},
                description="Security event severity score"
            ))

            # Track response times if available
            if hasattr(event, 'response_time'):
                self.record_metric(SecurityMetric(
                    metric_name="security_event_response_time",
                    metric_type=MetricType.HISTOGRAM,
                    value=event.response_time,
                    labels={"event_type": event.event_type.value},
                    unit="milliseconds",
                    description="Security event processing response time"
                ))

            # Track risk scores
            if event.risk_score:
                self.record_metric(SecurityMetric(
                    metric_name="security_risk_score",
                    metric_type=MetricType.GAUGE,
                    value=event.risk_score,
                    labels={
                        "event_type": event.event_type.value,
                        "source_ip": event.source_ip or "unknown"
                    },
                    unit="score",
                    description="Security risk score (0-100)"
                ))

            # Track failed authentications specifically
            if event.event_type in [SecurityEventType.LOGIN_FAILURE, SecurityEventType.LOGIN_BRUTE_FORCE]:
                self.record_metric(SecurityMetric(
                    metric_name="authentication_failures_total",
                    metric_type=MetricType.COUNTER,
                    value=1,
                    labels={
                        "source_ip": event.source_ip or "unknown",
                        "user_id": event.user_id or "unknown"
                    },
                    description="Total authentication failures"
                ))

            # Track rate limiting events
            if event.event_type == SecurityEventType.RATE_LIMIT_EXCEEDED:
                self.record_metric(SecurityMetric(
                    metric_name="rate_limit_violations_total",
                    metric_type=MetricType.COUNTER,
                    value=1,
                    labels={
                        "source_ip": event.source_ip or "unknown",
                        "endpoint": event.endpoint or "unknown"
                    },
                    description="Total rate limit violations"
                ))

        except Exception as e:
            self.logger.error(f"Error processing security event for metrics: {str(e)}")

    async def process_intrusion_alert(self, alert: DetectionAlert):
        """Process intrusion detection alert and extract metrics."""
        try:
            # Count intrusion attempts
            self.record_metric(SecurityMetric(
                metric_name="intrusion_attempts_total",
                metric_type=MetricType.COUNTER,
                value=1,
                labels={
                    "attack_type": alert.attack_type,
                    "threat_level": alert.threat_level.value,
                    "source_ip": alert.source_ip or "unknown",
                    "auto_blocked": str(alert.auto_blocked)
                },
                description="Total intrusion attempts detected"
            ))

            # Track threat levels
            threat_score = self._threat_level_to_score(alert.threat_level)
            self.record_metric(SecurityMetric(
                metric_name="threat_level_score",
                metric_type=MetricType.GAUGE,
                value=threat_score,
                labels={
                    "attack_type": alert.attack_type,
                    "source_ip": alert.source_ip or "unknown"
                },
                description="Threat level score"
            ))

            # Track blocked IPs
            if alert.auto_blocked:
                self.record_metric(SecurityMetric(
                    metric_name="blocked_ips_total",
                    metric_type=MetricType.COUNTER,
                    value=1,
                    labels={
                        "source_ip": alert.source_ip or "unknown",
                        "reason": alert.attack_type
                    },
                    description="Total IPs blocked automatically"
                ))

            # Track event frequency in detection window
            self.record_metric(SecurityMetric(
                metric_name="intrusion_event_frequency",
                metric_type=MetricType.GAUGE,
                value=alert.event_count / max(alert.time_window, 1),  # Events per minute
                labels={
                    "attack_type": alert.attack_type,
                    "source_ip": alert.source_ip or "unknown"
                },
                unit="events_per_minute",
                description="Intrusion detection event frequency"
            ))

        except Exception as e:
            self.logger.error(f"Error processing intrusion alert for metrics: {str(e)}")

    async def process_vulnerability_scan(self, scan_result: ScanResult):
        """Process vulnerability scan results and extract metrics."""
        try:
            # Track total vulnerabilities
            self.record_metric(SecurityMetric(
                metric_name="vulnerabilities_total",
                metric_type=MetricType.GAUGE,
                value=scan_result.total_vulnerabilities,
                labels={
                    "scanner": scan_result.scanner_name,
                    "target_type": scan_result.target_type
                },
                description="Total vulnerabilities found"
            ))

            # Track vulnerabilities by severity
            severity_counts = {
                "critical": scan_result.critical_count,
                "high": scan_result.high_count,
                "medium": scan_result.medium_count,
                "low": scan_result.low_count
            }

            for severity, count in severity_counts.items():
                self.record_metric(SecurityMetric(
                    metric_name="vulnerabilities_by_severity",
                    metric_type=MetricType.GAUGE,
                    value=count,
                    labels={
                        "severity": severity,
                        "scanner": scan_result.scanner_name,
                        "target_type": scan_result.target_type
                    },
                    description=f"{severity.title()} severity vulnerabilities"
                ))

            # Track scan duration
            self.record_metric(SecurityMetric(
                metric_name="vulnerability_scan_duration",
                metric_type=MetricType.HISTOGRAM,
                value=scan_result.scan_duration,
                labels={
                    "scanner": scan_result.scanner_name,
                    "success": str(scan_result.success)
                },
                unit="seconds",
                description="Vulnerability scan duration"
            ))

            # Track scan success rate
            self.record_metric(SecurityMetric(
                metric_name="vulnerability_scan_success",
                metric_type=MetricType.COUNTER,
                value=1 if scan_result.success else 0,
                labels={
                    "scanner": scan_result.scanner_name,
                    "target_type": scan_result.target_type
                },
                description="Vulnerability scan success indicator"
            ))

        except Exception as e:
            self.logger.error(f"Error processing vulnerability scan for metrics: {str(e)}")

    def _severity_to_score(self, severity: SecurityEventSeverity) -> float:
        """Convert severity enum to numeric score."""
        scores = {
            SecurityEventSeverity.LOW: 1.0,
            SecurityEventSeverity.MEDIUM: 2.0,
            SecurityEventSeverity.HIGH: 3.0,
            SecurityEventSeverity.CRITICAL: 4.0
        }
        return scores.get(severity, 1.0)

    def _threat_level_to_score(self, threat_level: ThreatLevel) -> float:
        """Convert threat level to numeric score."""
        scores = {
            ThreatLevel.INFO: 0.0,
            ThreatLevel.LOW: 1.0,
            ThreatLevel.MEDIUM: 2.0,
            ThreatLevel.HIGH: 3.0,
            ThreatLevel.CRITICAL: 4.0
        }
        return scores.get(threat_level, 1.0)

    async def _aggregate_metrics_loop(self):
        """Background loop for aggregating metrics."""
        while True:
            try:
                await asyncio.sleep(300)  # Run every 5 minutes
                await self._aggregate_metrics()
            except Exception as e:
                self.logger.error(f"Error in metrics aggregation loop: {str(e)}")

    async def _aggregate_metrics(self):
        """Aggregate metrics over different time intervals."""
        try:
            now = datetime.utcnow()

            # Aggregate for different intervals
            intervals = [
                (MetricInterval.MINUTE, 1),
                (MetricInterval.FIVE_MINUTES, 5),
                (MetricInterval.FIFTEEN_MINUTES, 15),
                (MetricInterval.HOUR, 60)
            ]

            for interval, minutes in intervals:
                start_time = now - timedelta(minutes=minutes)
                await self._aggregate_interval(interval, start_time, now)

            self.logger.debug("Metrics aggregation completed")

        except Exception as e:
            self.logger.error(f"Error aggregating metrics: {str(e)}")

    async def _aggregate_interval(self, interval: MetricInterval, start_time: datetime, end_time: datetime):
        """Aggregate metrics for a specific interval."""
        try:
            # Group metrics by name and labels
            metric_groups = defaultdict(list)

            for metric in self.metrics_buffer:
                if start_time <= metric.timestamp <= end_time:
                    key = (metric.metric_name, frozenset(metric.labels.items()))
                    metric_groups[key].append(metric)

            # Create aggregations
            for (metric_name, labels_frozenset), metrics in metric_groups.items():
                if not metrics:
                    continue

                labels = dict(labels_frozenset)
                values = [m.value for m in metrics]

                aggregation = MetricAggregation(
                    metric_name=metric_name,
                    interval=interval,
                    start_time=start_time,
                    end_time=end_time,
                    count=len(values),
                    min_value=min(values),
                    max_value=max(values),
                    avg_value=sum(values) / len(values),
                    sum_value=sum(values),
                    labels=labels,
                    percentiles=self._calculate_percentiles(values)
                )

                # Store aggregation
                key = f"{metric_name}_{interval.value}"
                self.metric_aggregations[key].append(aggregation)

                # Keep only recent aggregations (last 24 hours)
                cutoff_time = datetime.utcnow() - timedelta(hours=24)
                self.metric_aggregations[key] = [
                    agg for agg in self.metric_aggregations[key]
                    if agg.end_time >= cutoff_time
                ]

        except Exception as e:
            self.logger.error(f"Error aggregating interval {interval}: {str(e)}")

    def _calculate_percentiles(self, values: List[float]) -> Dict[str, float]:
        """Calculate percentile values."""
        if not values:
            return {}

        sorted_values = sorted(values)
        n = len(sorted_values)

        percentiles = {}
        for p in [50, 90, 95, 99]:
            index = int(n * p / 100) - 1
            if index < 0:
                index = 0
            elif index >= n:
                index = n - 1
            percentiles[f"p{p}"] = sorted_values[index]

        return percentiles

    def query_metrics(
        self,
        metric_name: str,
        start_time: Optional[datetime] = None,
        end_time: Optional[datetime] = None,
        labels: Optional[Dict[str, str]] = None,
        interval: Optional[MetricInterval] = None
    ) -> List[SecurityMetric]:
        """Query raw metrics."""
        if not start_time:
            start_time = datetime.utcnow() - timedelta(hours=1)
        if not end_time:
            end_time = datetime.utcnow()

        results = []

        for metric in self.metrics_buffer:
            # Filter by name
            if metric.metric_name != metric_name:
                continue

            # Filter by time range
            if not (start_time <= metric.timestamp <= end_time):
                continue

            # Filter by labels
            if labels:
                if not all(metric.labels.get(k) == v for k, v in labels.items()):
                    continue

            results.append(metric)

        return sorted(results, key=lambda x: x.timestamp)

    def query_aggregated_metrics(
        self,
        metric_name: str,
        interval: MetricInterval,
        start_time: Optional[datetime] = None,
        end_time: Optional[datetime] = None,
        labels: Optional[Dict[str, str]] = None
    ) -> List[MetricAggregation]:
        """Query aggregated metrics."""
        if not start_time:
            start_time = datetime.utcnow() - timedelta(hours=1)
        if not end_time:
            end_time = datetime.utcnow()

        key = f"{metric_name}_{interval.value}"
        aggregations = self.metric_aggregations.get(key, [])

        results = []
        for agg in aggregations:
            # Filter by time range
            if not (start_time <= agg.end_time and agg.start_time <= end_time):
                continue

            # Filter by labels
            if labels:
                if not all(agg.labels.get(k) == v for k, v in labels.items()):
                    continue

            results.append(agg)

        return sorted(results, key=lambda x: x.start_time)

    def get_security_overview(self, hours: int = 24) -> Dict[str, Any]:
        """Get security overview metrics."""
        end_time = datetime.utcnow()
        start_time = end_time - timedelta(hours=hours)

        overview = {
            "time_period_hours": hours,
            "total_events": 0,
            "events_by_severity": {"low": 0, "medium": 0, "high": 0, "critical": 0},
            "top_event_types": {},
            "authentication_failures": 0,
            "rate_limit_violations": 0,
            "intrusion_attempts": 0,
            "blocked_ips": 0,
            "vulnerability_summary": {
                "total": 0,
                "by_severity": {"low": 0, "medium": 0, "high": 0, "critical": 0}
            }
        }

        # Count security events
        security_events = self.query_metrics("security_events_total", start_time, end_time)
        overview["total_events"] = len(security_events)

        for event in security_events:
            severity = event.labels.get("severity", "unknown")
            if severity in overview["events_by_severity"]:
                overview["events_by_severity"][severity] += 1

            event_type = event.labels.get("event_type", "unknown")
            overview["top_event_types"][event_type] = overview["top_event_types"].get(event_type, 0) + 1

        # Count authentication failures
        auth_failures = self.query_metrics("authentication_failures_total", start_time, end_time)
        overview["authentication_failures"] = len(auth_failures)

        # Count rate limit violations
        rate_limit_events = self.query_metrics("rate_limit_violations_total", start_time, end_time)
        overview["rate_limit_violations"] = len(rate_limit_events)

        # Count intrusion attempts
        intrusion_events = self.query_metrics("intrusion_attempts_total", start_time, end_time)
        overview["intrusion_attempts"] = len(intrusion_events)

        # Count blocked IPs
        blocked_ip_events = self.query_metrics("blocked_ips_total", start_time, end_time)
        overview["blocked_ips"] = len(blocked_ip_events)

        # Get vulnerability summary
        vuln_metrics = self.query_metrics("vulnerabilities_by_severity", start_time, end_time)
        for metric in vuln_metrics:
            severity = metric.labels.get("severity", "unknown")
            if severity in overview["vulnerability_summary"]["by_severity"]:
                overview["vulnerability_summary"]["by_severity"][severity] += int(metric.value)
                overview["vulnerability_summary"]["total"] += int(metric.value)

        return overview

    def _initialize_default_dashboards(self):
        """Initialize default security dashboards."""
        # Security Overview Dashboard
        security_overview = SecurityDashboard(
            dashboard_id="security_overview",
            name="Security Overview",
            description="High-level security metrics and KPIs",
            panels=[
                {
                    "id": "total_events",
                    "type": "stat",
                    "title": "Total Security Events (24h)",
                    "metric": "security_events_total",
                    "aggregation": "count",
                    "time_range": "24h"
                },
                {
                    "id": "events_by_severity",
                    "type": "pie_chart",
                    "title": "Events by Severity",
                    "metric": "security_events_total",
                    "group_by": "severity",
                    "time_range": "24h"
                },
                {
                    "id": "top_event_types",
                    "type": "bar_chart",
                    "title": "Top Event Types",
                    "metric": "security_events_total",
                    "group_by": "event_type",
                    "limit": 10,
                    "time_range": "24h"
                },
                {
                    "id": "authentication_timeline",
                    "type": "time_series",
                    "title": "Authentication Failures Over Time",
                    "metric": "authentication_failures_total",
                    "interval": "1h",
                    "time_range": "24h"
                },
                {
                    "id": "intrusion_attempts",
                    "type": "stat",
                    "title": "Intrusion Attempts",
                    "metric": "intrusion_attempts_total",
                    "aggregation": "count",
                    "time_range": "24h"
                },
                {
                    "id": "blocked_ips",
                    "type": "stat",
                    "title": "Blocked IPs",
                    "metric": "blocked_ips_total",
                    "aggregation": "count",
                    "time_range": "24h"
                }
            ]
        )
        self.dashboards[security_overview.dashboard_id] = security_overview

        # Threat Detection Dashboard
        threat_detection = SecurityDashboard(
            dashboard_id="threat_detection",
            name="Threat Detection",
            description="Advanced threat detection and analysis",
            panels=[
                {
                    "id": "threat_levels",
                    "type": "gauge",
                    "title": "Current Threat Level",
                    "metric": "threat_level_score",
                    "aggregation": "avg",
                    "time_range": "1h"
                },
                {
                    "id": "attack_types",
                    "type": "donut_chart",
                    "title": "Attack Types Distribution",
                    "metric": "intrusion_attempts_total",
                    "group_by": "attack_type",
                    "time_range": "24h"
                },
                {
                    "id": "top_attackers",
                    "type": "table",
                    "title": "Top Attacking IPs",
                    "metric": "intrusion_attempts_total",
                    "group_by": "source_ip",
                    "limit": 20,
                    "time_range": "24h"
                },
                {
                    "id": "risk_score_timeline",
                    "type": "time_series",
                    "title": "Risk Score Over Time",
                    "metric": "security_risk_score",
                    "aggregation": "avg",
                    "interval": "15m",
                    "time_range": "24h"
                }
            ]
        )
        self.dashboards[threat_detection.dashboard_id] = threat_detection

        # Vulnerability Management Dashboard
        vulnerability_mgmt = SecurityDashboard(
            dashboard_id="vulnerability_management",
            name="Vulnerability Management",
            description="Vulnerability scanning and management metrics",
            panels=[
                {
                    "id": "total_vulnerabilities",
                    "type": "stat",
                    "title": "Total Vulnerabilities",
                    "metric": "vulnerabilities_total",
                    "aggregation": "latest",
                    "time_range": "24h"
                },
                {
                    "id": "vuln_by_severity",
                    "type": "bar_chart",
                    "title": "Vulnerabilities by Severity",
                    "metric": "vulnerabilities_by_severity",
                    "group_by": "severity",
                    "time_range": "24h"
                },
                {
                    "id": "scan_success_rate",
                    "type": "stat",
                    "title": "Scan Success Rate",
                    "metric": "vulnerability_scan_success",
                    "aggregation": "avg",
                    "time_range": "7d"
                },
                {
                    "id": "scan_duration",
                    "type": "histogram",
                    "title": "Scan Duration Distribution",
                    "metric": "vulnerability_scan_duration",
                    "time_range": "7d"
                }
            ]
        )
        self.dashboards[vulnerability_mgmt.dashboard_id] = vulnerability_mgmt

    def get_dashboard(self, dashboard_id: str) -> Optional[SecurityDashboard]:
        """Get dashboard configuration."""
        return self.dashboards.get(dashboard_id)

    def list_dashboards(self) -> List[SecurityDashboard]:
        """List all available dashboards."""
        return list(self.dashboards.values())

    def get_panel_data(self, dashboard_id: str, panel_id: str, time_range: str = "24h") -> Dict[str, Any]:
        """Get data for a specific dashboard panel."""
        dashboard = self.get_dashboard(dashboard_id)
        if not dashboard:
            return {}

        # Find the panel
        panel = None
        for p in dashboard.panels:
            if p["id"] == panel_id:
                panel = p
                break

        if not panel:
            return {}

        # Parse time range
        hours = self._parse_time_range(time_range)
        end_time = datetime.utcnow()
        start_time = end_time - timedelta(hours=hours)

        # Query metrics based on panel configuration
        metric_name = panel["metric"]
        panel_type = panel["type"]

        if panel_type == "stat":
            return self._get_stat_data(metric_name, start_time, end_time, panel)
        elif panel_type in ["pie_chart", "donut_chart"]:
            return self._get_pie_chart_data(metric_name, start_time, end_time, panel)
        elif panel_type == "bar_chart":
            return self._get_bar_chart_data(metric_name, start_time, end_time, panel)
        elif panel_type == "time_series":
            return self._get_time_series_data(metric_name, start_time, end_time, panel)
        elif panel_type == "table":
            return self._get_table_data(metric_name, start_time, end_time, panel)
        elif panel_type == "gauge":
            return self._get_gauge_data(metric_name, start_time, end_time, panel)
        elif panel_type == "histogram":
            return self._get_histogram_data(metric_name, start_time, end_time, panel)

        return {}

    def _parse_time_range(self, time_range: str) -> int:
        """Parse time range string to hours."""
        if time_range.endswith('h'):
            return int(time_range[:-1])
        elif time_range.endswith('d'):
            return int(time_range[:-1]) * 24
        elif time_range.endswith('m'):
            return max(1, int(time_range[:-1]) / 60)
        else:
            return 24  # Default to 24 hours

    def _get_stat_data(self, metric_name: str, start_time: datetime, end_time: datetime, panel: Dict[str, Any]) -> Dict[str, Any]:
        """Get data for stat panel."""
        metrics = self.query_metrics(metric_name, start_time, end_time)

        aggregation = panel.get("aggregation", "count")

        if aggregation == "count":
            value = len(metrics)
        elif aggregation == "sum":
            value = sum(m.value for m in metrics)
        elif aggregation == "avg":
            value = sum(m.value for m in metrics) / len(metrics) if metrics else 0
        elif aggregation == "latest":
            value = metrics[-1].value if metrics else 0
        else:
            value = len(metrics)

        return {
            "type": "stat",
            "value": value,
            "title": panel.get("title", ""),
            "unit": panel.get("unit", "")
        }

    def _get_pie_chart_data(self, metric_name: str, start_time: datetime, end_time: datetime, panel: Dict[str, Any]) -> Dict[str, Any]:
        """Get data for pie chart panel."""
        metrics = self.query_metrics(metric_name, start_time, end_time)
        group_by = panel.get("group_by", "")

        groups = defaultdict(int)
        for metric in metrics:
            key = metric.labels.get(group_by, "unknown")
            groups[key] += 1

        return {
            "type": "pie_chart",
            "data": dict(groups),
            "title": panel.get("title", "")
        }

    def _get_bar_chart_data(self, metric_name: str, start_time: datetime, end_time: datetime, panel: Dict[str, Any]) -> Dict[str, Any]:
        """Get data for bar chart panel."""
        metrics = self.query_metrics(metric_name, start_time, end_time)
        group_by = panel.get("group_by", "")
        limit = panel.get("limit", 10)

        groups = defaultdict(int)
        for metric in metrics:
            key = metric.labels.get(group_by, "unknown")
            groups[key] += 1

        # Sort and limit
        sorted_groups = sorted(groups.items(), key=lambda x: x[1], reverse=True)[:limit]

        return {
            "type": "bar_chart",
            "data": dict(sorted_groups),
            "title": panel.get("title", "")
        }

    def _get_time_series_data(self, metric_name: str, start_time: datetime, end_time: datetime, panel: Dict[str, Any]) -> Dict[str, Any]:
        """Get data for time series panel."""
        interval_str = panel.get("interval", "1h")
        interval = MetricInterval(interval_str)

        aggregations = self.query_aggregated_metrics(metric_name, interval, start_time, end_time)

        data_points = []
        for agg in aggregations:
            data_points.append({
                "timestamp": agg.start_time.isoformat(),
                "value": agg.sum_value or 0
            })

        return {
            "type": "time_series",
            "data": data_points,
            "title": panel.get("title", "")
        }

    def _get_table_data(self, metric_name: str, start_time: datetime, end_time: datetime, panel: Dict[str, Any]) -> Dict[str, Any]:
        """Get data for table panel."""
        metrics = self.query_metrics(metric_name, start_time, end_time)
        group_by = panel.get("group_by", "")
        limit = panel.get("limit", 20)

        groups = defaultdict(int)
        for metric in metrics:
            key = metric.labels.get(group_by, "unknown")
            groups[key] += 1

        # Sort and limit
        sorted_groups = sorted(groups.items(), key=lambda x: x[1], reverse=True)[:limit]

        rows = []
        for key, count in sorted_groups:
            rows.append({
                group_by: key,
                "count": count
            })

        return {
            "type": "table",
            "columns": [group_by, "count"],
            "rows": rows,
            "title": panel.get("title", "")
        }

    def _get_gauge_data(self, metric_name: str, start_time: datetime, end_time: datetime, panel: Dict[str, Any]) -> Dict[str, Any]:
        """Get data for gauge panel."""
        metrics = self.query_metrics(metric_name, start_time, end_time)
        aggregation = panel.get("aggregation", "avg")

        if not metrics:
            value = 0
        elif aggregation == "avg":
            value = sum(m.value for m in metrics) / len(metrics)
        elif aggregation == "max":
            value = max(m.value for m in metrics)
        elif aggregation == "min":
            value = min(m.value for m in metrics)
        else:
            value = metrics[-1].value if metrics else 0

        return {
            "type": "gauge",
            "value": value,
            "min": panel.get("min", 0),
            "max": panel.get("max", 100),
            "title": panel.get("title", "")
        }

    def _get_histogram_data(self, metric_name: str, start_time: datetime, end_time: datetime, panel: Dict[str, Any]) -> Dict[str, Any]:
        """Get data for histogram panel."""
        metrics = self.query_metrics(metric_name, start_time, end_time)

        values = [m.value for m in metrics]
        if not values:
            return {"type": "histogram", "data": [], "title": panel.get("title", "")}

        # Create histogram bins
        min_val, max_val = min(values), max(values)
        bins = 20
        bin_width = (max_val - min_val) / bins if max_val > min_val else 1

        histogram = [0] * bins
        for value in values:
            bin_index = min(int((value - min_val) / bin_width), bins - 1)
            histogram[bin_index] += 1

        bin_labels = []
        for i in range(bins):
            start = min_val + i * bin_width
            end = start + bin_width
            bin_labels.append(f"{start:.1f}-{end:.1f}")

        return {
            "type": "histogram",
            "data": {
                "bins": bin_labels,
                "counts": histogram
            },
            "title": panel.get("title", "")
        }


# Global security metrics collector
security_metrics = SecurityMetricsCollector()