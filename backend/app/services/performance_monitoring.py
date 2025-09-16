"""
Performance monitoring service with comprehensive metrics collection,
alerting, and performance analytics for the laser engraving application.
"""
import logging
import time
import asyncio
import psutil
from datetime import datetime, timedelta
from typing import Dict, Any, List, Optional, Callable
from dataclasses import dataclass, field
from collections import deque, defaultdict
from contextlib import asynccontextmanager
import json
import statistics

from ..core.cache import cache
from ..core.config import settings

logger = logging.getLogger(__name__)


@dataclass
class PerformanceMetric:
    """Individual performance metric data point."""
    name: str
    value: float
    timestamp: datetime
    tags: Dict[str, str] = field(default_factory=dict)
    unit: str = ""


@dataclass
class SystemStats:
    """System resource utilization statistics."""
    cpu_percent: float
    memory_percent: float
    memory_available_mb: float
    disk_usage_percent: float
    disk_free_gb: float
    network_bytes_sent: int
    network_bytes_recv: int
    timestamp: datetime


class MetricsCollector:
    """
    Collects various performance metrics including system resources,
    application performance, and custom business metrics.
    """

    def __init__(self, max_datapoints: int = 1000):
        self.max_datapoints = max_datapoints
        self.metrics_buffer = deque(maxlen=max_datapoints)
        self.system_stats_buffer = deque(maxlen=max_datapoints)
        self.performance_timers = {}
        self.metric_aggregations = defaultdict(list)
        self._collection_running = False

    async def collect_system_metrics(self) -> SystemStats:
        """Collect system resource utilization metrics."""
        try:
            # CPU usage
            cpu_percent = psutil.cpu_percent(interval=0.1)

            # Memory usage
            memory = psutil.virtual_memory()
            memory_percent = memory.percent
            memory_available_mb = memory.available / (1024 * 1024)

            # Disk usage
            disk = psutil.disk_usage('/')
            disk_usage_percent = (disk.used / disk.total) * 100
            disk_free_gb = disk.free / (1024 ** 3)

            # Network I/O
            network = psutil.net_io_counters()
            network_bytes_sent = network.bytes_sent
            network_bytes_recv = network.bytes_recv

            return SystemStats(
                cpu_percent=cpu_percent,
                memory_percent=memory_percent,
                memory_available_mb=memory_available_mb,
                disk_usage_percent=disk_usage_percent,
                disk_free_gb=disk_free_gb,
                network_bytes_sent=network_bytes_sent,
                network_bytes_recv=network_bytes_recv,
                timestamp=datetime.utcnow()
            )

        except Exception as e:
            logger.error(f"Failed to collect system metrics: {e}")
            raise

    def add_metric(self, name: str, value: float, tags: Dict[str, str] = None, unit: str = ""):
        """Add a custom metric data point."""
        metric = PerformanceMetric(
            name=name,
            value=value,
            timestamp=datetime.utcnow(),
            tags=tags or {},
            unit=unit
        )

        self.metrics_buffer.append(metric)
        self.metric_aggregations[name].append(value)

        # Keep aggregations manageable
        if len(self.metric_aggregations[name]) > 100:
            self.metric_aggregations[name] = self.metric_aggregations[name][-100:]

    @asynccontextmanager
    async def time_operation(self, operation_name: str, tags: Dict[str, str] = None):
        """Context manager for timing operations."""
        start_time = time.time()

        try:
            yield
        finally:
            duration = time.time() - start_time
            self.add_metric(
                f"operation_duration.{operation_name}",
                duration,
                tags=tags,
                unit="seconds"
            )

    def get_metric_statistics(self, metric_name: str) -> Dict[str, float]:
        """Get statistical summary for a metric."""
        values = self.metric_aggregations.get(metric_name, [])

        if not values:
            return {}

        return {
            "count": len(values),
            "min": min(values),
            "max": max(values),
            "mean": statistics.mean(values),
            "median": statistics.median(values),
            "std_dev": statistics.stdev(values) if len(values) > 1 else 0.0
        }

    async def start_background_collection(self, interval_seconds: int = 30):
        """Start background system metrics collection."""
        self._collection_running = True

        while self._collection_running:
            try:
                system_stats = await self.collect_system_metrics()
                self.system_stats_buffer.append(system_stats)

                # Add system metrics to the general metrics buffer
                timestamp = system_stats.timestamp
                self.metrics_buffer.extend([
                    PerformanceMetric("system.cpu_percent", system_stats.cpu_percent, timestamp, unit="%"),
                    PerformanceMetric("system.memory_percent", system_stats.memory_percent, timestamp, unit="%"),
                    PerformanceMetric("system.memory_available", system_stats.memory_available_mb, timestamp, unit="MB"),
                    PerformanceMetric("system.disk_usage_percent", system_stats.disk_usage_percent, timestamp, unit="%"),
                    PerformanceMetric("system.disk_free", system_stats.disk_free_gb, timestamp, unit="GB"),
                ])

                await asyncio.sleep(interval_seconds)

            except Exception as e:
                logger.error(f"Background metrics collection error: {e}")
                await asyncio.sleep(interval_seconds)

    def stop_background_collection(self):
        """Stop background metrics collection."""
        self._collection_running = False

    def get_recent_metrics(self, minutes: int = 15) -> List[PerformanceMetric]:
        """Get metrics from the last N minutes."""
        cutoff_time = datetime.utcnow() - timedelta(minutes=minutes)
        return [
            metric for metric in self.metrics_buffer
            if metric.timestamp >= cutoff_time
        ]

    def get_system_health_summary(self) -> Dict[str, Any]:
        """Get comprehensive system health summary."""
        if not self.system_stats_buffer:
            return {"status": "no_data", "message": "No system metrics available"}

        recent_stats = list(self.system_stats_buffer)[-10:]  # Last 10 data points

        avg_cpu = statistics.mean([s.cpu_percent for s in recent_stats])
        avg_memory = statistics.mean([s.memory_percent for s in recent_stats])
        avg_disk = statistics.mean([s.disk_usage_percent for s in recent_stats])

        # Determine health status
        status = "healthy"
        warnings = []

        if avg_cpu > 80:
            status = "warning"
            warnings.append(f"High CPU usage: {avg_cpu:.1f}%")

        if avg_memory > 85:
            status = "warning"
            warnings.append(f"High memory usage: {avg_memory:.1f}%")

        if avg_disk > 90:
            status = "critical"
            warnings.append(f"High disk usage: {avg_disk:.1f}%")

        return {
            "status": status,
            "warnings": warnings,
            "current_stats": {
                "cpu_percent": avg_cpu,
                "memory_percent": avg_memory,
                "disk_usage_percent": avg_disk,
                "memory_available_mb": recent_stats[-1].memory_available_mb,
                "disk_free_gb": recent_stats[-1].disk_free_gb
            },
            "timestamp": datetime.utcnow().isoformat()
        }


class AlertManager:
    """
    Manages performance alerts and notifications based on thresholds.
    """

    def __init__(self):
        self.alert_rules = {}
        self.active_alerts = {}
        self.alert_history = deque(maxlen=1000)

    def add_alert_rule(
        self,
        name: str,
        metric_name: str,
        threshold: float,
        comparison: str = "greater",  # greater, less, equal
        duration_minutes: int = 5,
        severity: str = "warning"  # info, warning, critical
    ):
        """Add a new alert rule."""
        self.alert_rules[name] = {
            "metric_name": metric_name,
            "threshold": threshold,
            "comparison": comparison,
            "duration_minutes": duration_minutes,
            "severity": severity,
            "created_at": datetime.utcnow()
        }

    async def evaluate_alerts(self, metrics: List[PerformanceMetric]):
        """Evaluate alert rules against current metrics."""
        current_time = datetime.utcnow()

        for rule_name, rule in self.alert_rules.items():
            # Get recent metrics for this rule
            relevant_metrics = [
                m for m in metrics
                if m.name == rule["metric_name"]
                and current_time - m.timestamp <= timedelta(minutes=rule["duration_minutes"])
            ]

            if not relevant_metrics:
                continue

            # Check if threshold is violated consistently
            violations = 0
            for metric in relevant_metrics:
                if self._check_threshold(metric.value, rule["threshold"], rule["comparison"]):
                    violations += 1

            violation_rate = violations / len(relevant_metrics)

            # Trigger alert if violations exceed 80% of the time window
            if violation_rate >= 0.8:
                if rule_name not in self.active_alerts:
                    await self._trigger_alert(rule_name, rule, relevant_metrics[-1])
            else:
                if rule_name in self.active_alerts:
                    await self._resolve_alert(rule_name)

    def _check_threshold(self, value: float, threshold: float, comparison: str) -> bool:
        """Check if value violates threshold based on comparison type."""
        if comparison == "greater":
            return value > threshold
        elif comparison == "less":
            return value < threshold
        elif comparison == "equal":
            return abs(value - threshold) < 0.001
        return False

    async def _trigger_alert(self, rule_name: str, rule: Dict[str, Any], triggering_metric: PerformanceMetric):
        """Trigger a new alert."""
        alert = {
            "id": f"alert_{int(time.time())}_{rule_name}",
            "rule_name": rule_name,
            "severity": rule["severity"],
            "message": f"Alert: {rule_name} - {rule['metric_name']} is {triggering_metric.value} (threshold: {rule['threshold']})",
            "metric_name": rule["metric_name"],
            "current_value": triggering_metric.value,
            "threshold": rule["threshold"],
            "triggered_at": datetime.utcnow(),
            "resolved_at": None,
            "status": "active"
        }

        self.active_alerts[rule_name] = alert
        self.alert_history.append(alert.copy())

        logger.warning(f"ALERT TRIGGERED: {alert['message']}")

        # Cache alert for external systems
        await cache.set(f"alert:{alert['id']}", alert, timedelta(hours=24))

    async def _resolve_alert(self, rule_name: str):
        """Resolve an active alert."""
        if rule_name in self.active_alerts:
            alert = self.active_alerts[rule_name]
            alert["resolved_at"] = datetime.utcnow()
            alert["status"] = "resolved"

            # Update history
            for hist_alert in reversed(self.alert_history):
                if hist_alert["rule_name"] == rule_name and hist_alert["status"] == "active":
                    hist_alert.update(alert)
                    break

            del self.active_alerts[rule_name]

            logger.info(f"ALERT RESOLVED: {rule_name}")

    def get_active_alerts(self) -> List[Dict[str, Any]]:
        """Get all currently active alerts."""
        return list(self.active_alerts.values())

    def get_alert_history(self, hours: int = 24) -> List[Dict[str, Any]]:
        """Get alert history for the last N hours."""
        cutoff_time = datetime.utcnow() - timedelta(hours=hours)
        return [
            alert for alert in self.alert_history
            if alert["triggered_at"] >= cutoff_time
        ]


class PerformanceMonitor:
    """
    Main performance monitoring service that coordinates metrics collection,
    alerting, and reporting.
    """

    def __init__(self):
        self.metrics_collector = MetricsCollector()
        self.alert_manager = AlertManager()
        self.monitoring_active = False
        self._setup_default_alerts()

    def _setup_default_alerts(self):
        """Setup default alert rules for common performance issues."""
        # System resource alerts
        self.alert_manager.add_alert_rule(
            "high_cpu_usage",
            "system.cpu_percent",
            80.0,
            "greater",
            duration_minutes=5,
            severity="warning"
        )

        self.alert_manager.add_alert_rule(
            "critical_cpu_usage",
            "system.cpu_percent",
            95.0,
            "greater",
            duration_minutes=2,
            severity="critical"
        )

        self.alert_manager.add_alert_rule(
            "high_memory_usage",
            "system.memory_percent",
            85.0,
            "greater",
            duration_minutes=10,
            severity="warning"
        )

        self.alert_manager.add_alert_rule(
            "low_disk_space",
            "system.disk_free",
            2.0,  # Less than 2GB free
            "less",
            duration_minutes=1,
            severity="critical"
        )

        # Application performance alerts
        self.alert_manager.add_alert_rule(
            "slow_database_operations",
            "operation_duration.database_query",
            2.0,  # More than 2 seconds
            "greater",
            duration_minutes=5,
            severity="warning"
        )

        self.alert_manager.add_alert_rule(
            "slow_image_processing",
            "operation_duration.image_processing",
            30.0,  # More than 30 seconds
            "greater",
            duration_minutes=3,
            severity="warning"
        )

    async def start_monitoring(self, collection_interval: int = 30):
        """Start comprehensive performance monitoring."""
        self.monitoring_active = True

        # Start background metrics collection
        collection_task = asyncio.create_task(
            self.metrics_collector.start_background_collection(collection_interval)
        )

        # Start alert evaluation loop
        alert_task = asyncio.create_task(self._alert_evaluation_loop())

        logger.info("Performance monitoring started")

        try:
            await asyncio.gather(collection_task, alert_task)
        except asyncio.CancelledError:
            logger.info("Performance monitoring stopped")
        except Exception as e:
            logger.error(f"Performance monitoring error: {e}")

    async def stop_monitoring(self):
        """Stop performance monitoring."""
        self.monitoring_active = False
        self.metrics_collector.stop_background_collection()
        logger.info("Performance monitoring stopped")

    async def _alert_evaluation_loop(self):
        """Background loop for evaluating alerts."""
        while self.monitoring_active:
            try:
                recent_metrics = self.metrics_collector.get_recent_metrics(minutes=15)
                await self.alert_manager.evaluate_alerts(recent_metrics)
                await asyncio.sleep(60)  # Check alerts every minute

            except Exception as e:
                logger.error(f"Alert evaluation error: {e}")
                await asyncio.sleep(60)

    def record_metric(self, name: str, value: float, tags: Dict[str, str] = None, unit: str = ""):
        """Record a custom application metric."""
        self.metrics_collector.add_metric(name, value, tags, unit)

    @asynccontextmanager
    async def time_operation(self, operation_name: str, tags: Dict[str, str] = None):
        """Context manager for timing operations with monitoring."""
        async with self.metrics_collector.time_operation(operation_name, tags):
            yield

    async def get_performance_dashboard(self) -> Dict[str, Any]:
        """Get comprehensive performance dashboard data."""
        system_health = self.metrics_collector.get_system_health_summary()
        active_alerts = self.alert_manager.get_active_alerts()
        recent_metrics = self.metrics_collector.get_recent_metrics(minutes=60)

        # Aggregate metrics by category
        metrics_by_category = defaultdict(list)
        for metric in recent_metrics:
            category = metric.name.split('.')[0]
            metrics_by_category[category].append(metric)

        # Calculate metric summaries
        metric_summaries = {}
        for category, category_metrics in metrics_by_category.items():
            if category_metrics:
                values = [m.value for m in category_metrics]
                metric_summaries[category] = {
                    "count": len(values),
                    "latest": category_metrics[-1].value,
                    "avg": statistics.mean(values),
                    "min": min(values),
                    "max": max(values)
                }

        return {
            "system_health": system_health,
            "active_alerts": active_alerts,
            "alert_count": len(active_alerts),
            "metrics_collected": len(recent_metrics),
            "metric_summaries": metric_summaries,
            "monitoring_status": "active" if self.monitoring_active else "inactive",
            "dashboard_generated_at": datetime.utcnow().isoformat()
        }

    async def export_metrics(self, format: str = "json", hours: int = 24) -> str:
        """Export metrics data in specified format."""
        cutoff_time = datetime.utcnow() - timedelta(hours=hours)

        metrics_data = []
        for metric in self.metrics_collector.metrics_buffer:
            if metric.timestamp >= cutoff_time:
                metrics_data.append({
                    "name": metric.name,
                    "value": metric.value,
                    "timestamp": metric.timestamp.isoformat(),
                    "tags": metric.tags,
                    "unit": metric.unit
                })

        if format.lower() == "json":
            return json.dumps({
                "metrics": metrics_data,
                "exported_at": datetime.utcnow().isoformat(),
                "total_metrics": len(metrics_data),
                "time_range_hours": hours
            }, indent=2)
        else:
            raise ValueError(f"Unsupported export format: {format}")

    def get_performance_insights(self) -> Dict[str, Any]:
        """Get performance insights and recommendations."""
        system_health = self.metrics_collector.get_system_health_summary()
        insights = []
        recommendations = []

        current_stats = system_health.get("current_stats", {})

        # CPU insights
        cpu_percent = current_stats.get("cpu_percent", 0)
        if cpu_percent > 70:
            insights.append(f"CPU usage is high at {cpu_percent:.1f}%")
            recommendations.append("Consider scaling horizontally or optimizing CPU-intensive operations")

        # Memory insights
        memory_percent = current_stats.get("memory_percent", 0)
        if memory_percent > 80:
            insights.append(f"Memory usage is high at {memory_percent:.1f}%")
            recommendations.append("Review memory usage patterns and consider garbage collection tuning")

        # Disk insights
        disk_free_gb = current_stats.get("disk_free_gb", 0)
        if disk_free_gb < 5:
            insights.append(f"Low disk space: only {disk_free_gb:.1f}GB free")
            recommendations.append("Clean up old files and implement log rotation")

        # Application performance insights
        db_stats = self.metrics_collector.get_metric_statistics("operation_duration.database_query")
        if db_stats and db_stats.get("mean", 0) > 1.0:
            insights.append(f"Average database query time is {db_stats['mean']:.2f}s")
            recommendations.append("Analyze slow queries and consider adding database indexes")

        return {
            "insights": insights,
            "recommendations": recommendations,
            "performance_score": self._calculate_performance_score(current_stats),
            "generated_at": datetime.utcnow().isoformat()
        }

    def _calculate_performance_score(self, stats: Dict[str, float]) -> int:
        """Calculate overall performance score (0-100)."""
        score = 100

        # Deduct points for high resource usage
        cpu_percent = stats.get("cpu_percent", 0)
        memory_percent = stats.get("memory_percent", 0)
        disk_usage_percent = stats.get("disk_usage_percent", 0)

        if cpu_percent > 50:
            score -= min(30, (cpu_percent - 50) * 0.6)

        if memory_percent > 50:
            score -= min(25, (memory_percent - 50) * 0.5)

        if disk_usage_percent > 80:
            score -= min(20, (disk_usage_percent - 80) * 1.0)

        # Deduct points for active alerts
        active_alerts = len(self.alert_manager.get_active_alerts())
        score -= min(25, active_alerts * 5)

        return max(0, int(score))


# Global performance monitor instance
performance_monitor = PerformanceMonitor()


# Decorators for automatic performance monitoring
def monitor_performance(operation_name: str, tags: Dict[str, str] = None):
    """Decorator for automatic performance monitoring of functions."""
    def decorator(func):
        async def async_wrapper(*args, **kwargs):
            async with performance_monitor.time_operation(operation_name, tags):
                return await func(*args, **kwargs)

        def sync_wrapper(*args, **kwargs):
            start_time = time.time()
            try:
                result = func(*args, **kwargs)
                duration = time.time() - start_time
                performance_monitor.record_metric(
                    f"operation_duration.{operation_name}",
                    duration,
                    tags,
                    "seconds"
                )
                return result
            except Exception as e:
                duration = time.time() - start_time
                error_tags = (tags or {}).copy()
                error_tags["error"] = type(e).__name__
                performance_monitor.record_metric(
                    f"operation_error.{operation_name}",
                    duration,
                    error_tags,
                    "seconds"
                )
                raise

        if asyncio.iscoroutinefunction(func):
            return async_wrapper
        else:
            return sync_wrapper

    return decorator


# Utility functions
async def get_performance_summary() -> Dict[str, Any]:
    """Get a quick performance summary."""
    return await performance_monitor.get_performance_dashboard()


def record_business_metric(metric_name: str, value: float, tags: Dict[str, str] = None):
    """Record a business-specific metric."""
    performance_monitor.record_metric(f"business.{metric_name}", value, tags)