"""
Performance metrics collection and instrumentation for the laser engraving backend.
Integrates with Prometheus for comprehensive monitoring.
"""
import time
import asyncio
from typing import Dict, Any, Optional, List
from functools import wraps
from contextlib import asynccontextmanager
from enum import Enum

from prometheus_client import Counter, Histogram, Gauge, Summary, start_http_server, CollectorRegistry, CONTENT_TYPE_LATEST, generate_latest
from prometheus_client.exposition import choose_encoder
from fastapi import Request, Response
from fastapi.responses import PlainTextResponse
import psutil
from loguru import logger


class MetricType(str, Enum):
    """Types of performance metrics."""
    REQUEST = "request"
    DATABASE = "database"
    CACHE = "cache"
    QUEUE = "queue"
    BUSINESS = "business"
    SYSTEM = "system"


class PerformanceMetrics:
    """Central performance metrics collector for the application."""

    def __init__(self):
        self.registry = CollectorRegistry()
        self.logger = logger.bind(component="performance_metrics")

        # Initialize metric collectors
        self._init_request_metrics()
        self._init_database_metrics()
        self._init_cache_metrics()
        self._init_queue_metrics()
        self._init_business_metrics()
        self._init_system_metrics()

        self.logger.info("Performance metrics initialized")

    def _init_request_metrics(self):
        """Initialize HTTP request metrics."""
        self.request_duration = Histogram(
            'http_request_duration_seconds',
            'HTTP request duration in seconds',
            ['method', 'endpoint', 'status_code'],
            registry=self.registry,
            buckets=[0.005, 0.01, 0.025, 0.05, 0.075, 0.1, 0.25, 0.5, 0.75, 1.0, 2.5, 5.0, 7.5, 10.0]
        )

        self.request_count = Counter(
            'http_requests_total',
            'Total HTTP requests',
            ['method', 'endpoint', 'status_code'],
            registry=self.registry
        )

        self.request_size = Histogram(
            'http_request_size_bytes',
            'HTTP request size in bytes',
            ['method', 'endpoint'],
            registry=self.registry
        )

        self.response_size = Histogram(
            'http_response_size_bytes',
            'HTTP response size in bytes',
            ['method', 'endpoint', 'status_code'],
            registry=self.registry
        )

        self.active_requests = Gauge(
            'http_requests_active',
            'Currently active HTTP requests',
            ['method', 'endpoint'],
            registry=self.registry
        )

    def _init_database_metrics(self):
        """Initialize database performance metrics."""
        self.db_query_duration = Histogram(
            'database_query_duration_seconds',
            'Database query duration in seconds',
            ['operation', 'table'],
            registry=self.registry,
            buckets=[0.001, 0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1.0, 2.5, 5.0]
        )

        self.db_connections_active = Gauge(
            'database_connections_active',
            'Currently active database connections',
            registry=self.registry
        )

        self.db_connections_max = Gauge(
            'database_connections_max',
            'Maximum database connections',
            registry=self.registry
        )

        self.db_query_count = Counter(
            'database_queries_total',
            'Total database queries',
            ['operation', 'table', 'status'],
            registry=self.registry
        )

    def _init_cache_metrics(self):
        """Initialize cache performance metrics."""
        self.cache_operations = Counter(
            'cache_operations_total',
            'Total cache operations',
            ['operation', 'result'],
            registry=self.registry
        )

        self.cache_hit_ratio = Gauge(
            'cache_hit_ratio',
            'Cache hit ratio (0-1)',
            ['cache_type'],
            registry=self.registry
        )

        self.cache_operation_duration = Histogram(
            'cache_operation_duration_seconds',
            'Cache operation duration in seconds',
            ['operation'],
            registry=self.registry
        )

    def _init_queue_metrics(self):
        """Initialize queue and background task metrics."""
        self.queue_size = Gauge(
            'queue_size',
            'Current queue size',
            ['queue_name'],
            registry=self.registry
        )

        self.task_duration = Histogram(
            'task_duration_seconds',
            'Task processing duration in seconds',
            ['task_type', 'status'],
            registry=self.registry,
            buckets=[0.1, 0.5, 1.0, 5.0, 10.0, 30.0, 60.0, 300.0, 600.0]
        )

        self.task_count = Counter(
            'tasks_total',
            'Total tasks processed',
            ['task_type', 'status'],
            registry=self.registry
        )

    def _init_business_metrics(self):
        """Initialize business-specific metrics."""
        self.box_generation_duration = Histogram(
            'box_generation_duration_seconds',
            'Box generation processing time in seconds',
            ['box_type', 'complexity'],
            registry=self.registry,
            buckets=[0.1, 0.5, 1.0, 2.0, 5.0, 10.0, 30.0, 60.0]
        )

        self.box_generation_count = Counter(
            'box_generation_requests_total',
            'Total box generation requests',
            ['box_type', 'status'],
            registry=self.registry
        )

        self.image_processing_duration = Histogram(
            'image_processing_duration_seconds',
            'Image processing duration in seconds',
            ['operation', 'format'],
            registry=self.registry,
            buckets=[0.1, 0.5, 1.0, 5.0, 10.0, 30.0, 60.0, 300.0]
        )

        self.websocket_connections = Gauge(
            'websocket_connections_active',
            'Active WebSocket connections',
            registry=self.registry
        )

        self.feature_usage = Counter(
            'feature_usage_total',
            'Feature usage counter',
            ['feature', 'user_type'],
            registry=self.registry
        )

    def _init_system_metrics(self):
        """Initialize system resource metrics."""
        self.system_cpu_usage = Gauge(
            'system_cpu_usage_percent',
            'System CPU usage percentage',
            registry=self.registry
        )

        self.system_memory_usage = Gauge(
            'system_memory_usage_bytes',
            'System memory usage in bytes',
            registry=self.registry
        )

        self.system_memory_total = Gauge(
            'system_memory_total_bytes',
            'Total system memory in bytes',
            registry=self.registry
        )

        # Start system metrics collection
        asyncio.create_task(self._collect_system_metrics())

    async def _collect_system_metrics(self):
        """Continuously collect system metrics."""
        while True:
            try:
                # CPU usage
                cpu_percent = psutil.cpu_percent(interval=1)
                self.system_cpu_usage.set(cpu_percent)

                # Memory usage
                memory = psutil.virtual_memory()
                self.system_memory_usage.set(memory.used)
                self.system_memory_total.set(memory.total)

                await asyncio.sleep(10)  # Collect every 10 seconds
            except Exception as e:
                self.logger.error(f"Error collecting system metrics: {e}")
                await asyncio.sleep(30)

    def track_request(self, method: str, endpoint: str):
        """Context manager to track HTTP request metrics."""
        @asynccontextmanager
        async def _track():
            start_time = time.time()
            labels = {'method': method, 'endpoint': endpoint}

            self.active_requests.labels(**labels).inc()

            try:
                yield
            finally:
                self.active_requests.labels(**labels).dec()

        return _track()

    def record_request(self, method: str, endpoint: str, status_code: int, duration: float, request_size: int = 0, response_size: int = 0):
        """Record HTTP request metrics."""
        labels = {'method': method, 'endpoint': endpoint, 'status_code': str(status_code)}

        self.request_duration.labels(**labels).observe(duration)
        self.request_count.labels(**labels).inc()

        if request_size > 0:
            self.request_size.labels(method=method, endpoint=endpoint).observe(request_size)

        if response_size > 0:
            self.response_size.labels(**labels).observe(response_size)

    def track_database_query(self, operation: str, table: str):
        """Context manager to track database query metrics."""
        @asynccontextmanager
        async def _track():
            start_time = time.time()
            labels = {'operation': operation, 'table': table}

            try:
                yield
                status = 'success'
            except Exception as e:
                status = 'error'
                raise
            finally:
                duration = time.time() - start_time
                self.db_query_duration.labels(**labels).observe(duration)
                self.db_query_count.labels(**labels, status=status).inc()

        return _track()

    def record_cache_operation(self, operation: str, hit: bool, duration: float = None):
        """Record cache operation metrics."""
        result = 'hit' if hit else 'miss'
        self.cache_operations.labels(operation=operation, result=result).inc()

        if duration is not None:
            self.cache_operation_duration.labels(operation=operation).observe(duration)

    def update_cache_hit_ratio(self, cache_type: str, ratio: float):
        """Update cache hit ratio."""
        self.cache_hit_ratio.labels(cache_type=cache_type).set(ratio)

    def record_task(self, task_type: str, duration: float, success: bool = True):
        """Record background task metrics."""
        status = 'success' if success else 'error'
        labels = {'task_type': task_type, 'status': status}

        self.task_duration.labels(**labels).observe(duration)
        self.task_count.labels(**labels).inc()

    def update_queue_size(self, queue_name: str, size: int):
        """Update queue size metric."""
        self.queue_size.labels(queue_name=queue_name).set(size)

    def record_box_generation(self, box_type: str, complexity: str, duration: float, success: bool = True):
        """Record box generation metrics."""
        status = 'success' if success else 'error'

        self.box_generation_duration.labels(box_type=box_type, complexity=complexity).observe(duration)
        self.box_generation_count.labels(box_type=box_type, status=status).inc()

    def record_image_processing(self, operation: str, format: str, duration: float):
        """Record image processing metrics."""
        self.image_processing_duration.labels(operation=operation, format=format).observe(duration)

    def update_websocket_connections(self, count: int):
        """Update active WebSocket connections."""
        self.websocket_connections.set(count)

    def record_feature_usage(self, feature: str, user_type: str = 'user'):
        """Record feature usage."""
        self.feature_usage.labels(feature=feature, user_type=user_type).inc()

    def update_db_connections(self, active: int, max_connections: int):
        """Update database connection metrics."""
        self.db_connections_active.set(active)
        self.db_connections_max.set(max_connections)

    async def get_metrics(self) -> str:
        """Get all metrics in Prometheus format."""
        try:
            return generate_latest(self.registry).decode('utf-8')
        except Exception as e:
            self.logger.error(f"Error generating metrics: {e}")
            return ""

    def get_metrics_summary(self) -> Dict[str, Any]:
        """Get a summary of key metrics."""
        try:
            return {
                "timestamp": time.time(),
                "system": {
                    "cpu_usage": psutil.cpu_percent(),
                    "memory_usage": psutil.virtual_memory().percent
                },
                "requests": {
                    "active": sum(self.active_requests._value.values()),
                },
                "database": {
                    "active_connections": self.db_connections_active._value.get() or 0
                },
                "queues": {
                    name: gauge._value.get() or 0
                    for name, gauge in getattr(self.queue_size, '_metrics', {}).items()
                },
                "websocket_connections": self.websocket_connections._value.get() or 0
            }
        except Exception as e:
            self.logger.error(f"Error generating metrics summary: {e}")
            return {}


# Global metrics instance
performance_metrics = PerformanceMetrics()


def track_performance(metric_type: MetricType, **kwargs):
    """Decorator to track function performance."""
    def decorator(func):
        @wraps(func)
        async def async_wrapper(*args, **wrapper_kwargs):
            start_time = time.time()
            success = True

            try:
                result = await func(*args, **wrapper_kwargs)
                return result
            except Exception as e:
                success = False
                raise
            finally:
                duration = time.time() - start_time

                if metric_type == MetricType.DATABASE:
                    operation = kwargs.get('operation', 'unknown')
                    table = kwargs.get('table', 'unknown')
                    performance_metrics.record_task(f"db_{operation}_{table}", duration, success)
                elif metric_type == MetricType.BUSINESS:
                    task_name = kwargs.get('task', func.__name__)
                    performance_metrics.record_task(task_name, duration, success)

        @wraps(func)
        def sync_wrapper(*args, **wrapper_kwargs):
            start_time = time.time()
            success = True

            try:
                result = func(*args, **wrapper_kwargs)
                return result
            except Exception as e:
                success = False
                raise
            finally:
                duration = time.time() - start_time

                if metric_type == MetricType.BUSINESS:
                    task_name = kwargs.get('task', func.__name__)
                    performance_metrics.record_task(task_name, duration, success)

        # Return appropriate wrapper based on function type
        if asyncio.iscoroutinefunction(func):
            return async_wrapper
        else:
            return sync_wrapper

    return decorator


class PerformanceMiddleware:
    """FastAPI middleware for automatic performance tracking."""

    def __init__(self, app, metrics: PerformanceMetrics):
        self.app = app
        self.metrics = metrics

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return

        method = scope["method"]
        path = scope["path"]

        # Normalize endpoint for metrics
        endpoint = self._normalize_endpoint(path)

        start_time = time.time()
        status_code = 500  # Default to error
        response_size = 0

        async def send_wrapper(message):
            nonlocal status_code, response_size
            if message["type"] == "http.response.start":
                status_code = message["status"]
            elif message["type"] == "http.response.body":
                response_size += len(message.get("body", b""))
            await send(message)

        try:
            async with self.metrics.track_request(method, endpoint):
                await self.app(scope, receive, send_wrapper)
        finally:
            duration = time.time() - start_time
            request_size = int(scope.get("headers", {}).get("content-length", 0))

            self.metrics.record_request(
                method=method,
                endpoint=endpoint,
                status_code=status_code,
                duration=duration,
                request_size=request_size,
                response_size=response_size
            )

    def _normalize_endpoint(self, path: str) -> str:
        """Normalize endpoint path for metrics to avoid high cardinality."""
        # Replace dynamic segments with placeholders
        if path.startswith('/api/boxes/'):
            parts = path.split('/')
            if len(parts) > 3 and parts[3].isdigit():
                return '/api/boxes/{id}'

        if path.startswith('/api/users/'):
            parts = path.split('/')
            if len(parts) > 3:
                return '/api/users/{id}'

        if path.startswith('/uploads/'):
            return '/uploads/{file}'

        return path