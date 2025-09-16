"""
GPU monitoring and resource management for AI operations.
"""

import logging
import asyncio
import time
from typing import Dict, Any, Optional, List
from dataclasses import dataclass, asdict
from datetime import datetime, timedelta
import psutil
import GPUtil

try:
    import torch
    TORCH_AVAILABLE = True
except ImportError:
    TORCH_AVAILABLE = False
    torch = None

logger = logging.getLogger(__name__)


@dataclass
class GPUMetrics:
    """GPU performance metrics."""
    gpu_id: int
    name: str
    driver_version: str
    memory_total: float  # GB
    memory_used: float  # GB
    memory_free: float  # GB
    memory_usage_percent: float
    temperature: float  # Celsius
    power_draw: float  # Watts
    utilization: float  # Percentage
    timestamp: datetime


@dataclass
class SystemMetrics:
    """System resource metrics."""
    cpu_usage_percent: float
    memory_total: float  # GB
    memory_used: float  # GB
    memory_usage_percent: float
    disk_usage_percent: float
    timestamp: datetime


@dataclass
class AIResourceUsage:
    """AI processing resource usage tracking."""
    session_id: str
    model_name: str
    start_time: datetime
    end_time: Optional[datetime]
    peak_gpu_memory_gb: float
    peak_cpu_percent: float
    peak_system_memory_gb: float
    total_processing_time: float
    generation_count: int
    average_generation_time: float


class GPUMonitor:
    """
    Monitors GPU and system resources for AI operations.
    Provides optimization recommendations and resource management.
    """

    def __init__(self, monitoring_interval: float = 1.0):
        self.monitoring_interval = monitoring_interval
        self.is_monitoring = False
        self.monitoring_task: Optional[asyncio.Task] = None

        # Metrics storage (in-memory ring buffer)
        self.max_metrics_history = 1000
        self.gpu_metrics_history: List[GPUMetrics] = []
        self.system_metrics_history: List[SystemMetrics] = []

        # Resource usage tracking
        self.active_sessions: Dict[str, AIResourceUsage] = {}
        self.completed_sessions: List[AIResourceUsage] = []

        # Configuration
        self.memory_warning_threshold = 0.85  # 85% memory usage
        self.temperature_warning_threshold = 80.0  # 80°C
        self.power_warning_threshold = 300.0  # 300W

        logger.info("GPUMonitor initialized")

    async def start_monitoring(self):
        """Start continuous GPU and system monitoring."""
        if self.is_monitoring:
            logger.warning("Monitoring already running")
            return

        self.is_monitoring = True
        self.monitoring_task = asyncio.create_task(self._monitoring_loop())
        logger.info("Started GPU monitoring")

    async def stop_monitoring(self):
        """Stop monitoring."""
        if not self.is_monitoring:
            return

        self.is_monitoring = False
        if self.monitoring_task:
            self.monitoring_task.cancel()
            try:
                await self.monitoring_task
            except asyncio.CancelledError:
                pass

        logger.info("Stopped GPU monitoring")

    async def _monitoring_loop(self):
        """Main monitoring loop."""
        try:
            while self.is_monitoring:
                # Collect GPU metrics
                gpu_metrics = self._collect_gpu_metrics()
                if gpu_metrics:
                    self._store_gpu_metrics(gpu_metrics)

                # Collect system metrics
                system_metrics = self._collect_system_metrics()
                self._store_system_metrics(system_metrics)

                # Check for warnings
                self._check_resource_warnings()

                await asyncio.sleep(self.monitoring_interval)

        except asyncio.CancelledError:
            logger.info("Monitoring loop cancelled")
        except Exception as e:
            logger.error(f"Error in monitoring loop: {e}")

    def _collect_gpu_metrics(self) -> List[GPUMetrics]:
        """Collect current GPU metrics."""
        metrics = []

        try:
            # Use GPUtil for general GPU info
            gpus = GPUtil.getGPUs()

            for i, gpu in enumerate(gpus):
                gpu_metric = GPUMetrics(
                    gpu_id=i,
                    name=gpu.name,
                    driver_version=gpu.driver,
                    memory_total=gpu.memoryTotal / 1024,  # Convert to GB
                    memory_used=gpu.memoryUsed / 1024,
                    memory_free=gpu.memoryFree / 1024,
                    memory_usage_percent=gpu.memoryUtil * 100,
                    temperature=gpu.temperature,
                    power_draw=gpu.load * 300,  # Estimated power draw
                    utilization=gpu.load * 100,
                    timestamp=datetime.now()
                )
                metrics.append(gpu_metric)

            # Augment with PyTorch CUDA info if available
            if TORCH_AVAILABLE and torch.cuda.is_available():
                for i in range(torch.cuda.device_count()):
                    if i < len(metrics):
                        # Get more detailed memory info from PyTorch
                        allocated = torch.cuda.memory_allocated(i) / 1024**3  # GB
                        cached = torch.cuda.memory_reserved(i) / 1024**3

                        metrics[i].memory_used = allocated
                        # Update total used including cached
                        total_used = allocated + cached
                        if metrics[i].memory_total > 0:
                            metrics[i].memory_usage_percent = (total_used / metrics[i].memory_total) * 100

        except Exception as e:
            logger.warning(f"Failed to collect GPU metrics: {e}")

        return metrics

    def _collect_system_metrics(self) -> SystemMetrics:
        """Collect current system metrics."""
        try:
            # CPU usage
            cpu_percent = psutil.cpu_percent(interval=None)

            # Memory usage
            memory = psutil.virtual_memory()
            memory_total_gb = memory.total / 1024**3
            memory_used_gb = memory.used / 1024**3

            # Disk usage (for the current directory)
            disk = psutil.disk_usage('/')
            disk_usage_percent = (disk.used / disk.total) * 100

            return SystemMetrics(
                cpu_usage_percent=cpu_percent,
                memory_total=memory_total_gb,
                memory_used=memory_used_gb,
                memory_usage_percent=memory.percent,
                disk_usage_percent=disk_usage_percent,
                timestamp=datetime.now()
            )

        except Exception as e:
            logger.error(f"Failed to collect system metrics: {e}")
            return SystemMetrics(
                cpu_usage_percent=0.0,
                memory_total=0.0,
                memory_used=0.0,
                memory_usage_percent=0.0,
                disk_usage_percent=0.0,
                timestamp=datetime.now()
            )

    def _store_gpu_metrics(self, metrics: List[GPUMetrics]):
        """Store GPU metrics with ring buffer behavior."""
        for metric in metrics:
            self.gpu_metrics_history.append(metric)

        # Maintain ring buffer size
        if len(self.gpu_metrics_history) > self.max_metrics_history:
            excess = len(self.gpu_metrics_history) - self.max_metrics_history
            self.gpu_metrics_history = self.gpu_metrics_history[excess:]

    def _store_system_metrics(self, metrics: SystemMetrics):
        """Store system metrics with ring buffer behavior."""
        self.system_metrics_history.append(metrics)

        # Maintain ring buffer size
        if len(self.system_metrics_history) > self.max_metrics_history:
            excess = len(self.system_metrics_history) - self.max_metrics_history
            self.system_metrics_history = self.system_metrics_history[excess:]

    def _check_resource_warnings(self):
        """Check for resource usage warnings."""
        if not self.gpu_metrics_history or not self.system_metrics_history:
            return

        # Check latest GPU metrics
        for gpu_metric in self.gpu_metrics_history[-len(self._collect_gpu_metrics()) or 1:]:
            if gpu_metric.memory_usage_percent > self.memory_warning_threshold * 100:
                logger.warning(
                    f"High GPU memory usage on {gpu_metric.name}: "
                    f"{gpu_metric.memory_usage_percent:.1f}%"
                )

            if gpu_metric.temperature > self.temperature_warning_threshold:
                logger.warning(
                    f"High GPU temperature on {gpu_metric.name}: "
                    f"{gpu_metric.temperature:.1f}°C"
                )

            if gpu_metric.power_draw > self.power_warning_threshold:
                logger.warning(
                    f"High GPU power draw on {gpu_metric.name}: "
                    f"{gpu_metric.power_draw:.1f}W"
                )

        # Check latest system metrics
        system_metric = self.system_metrics_history[-1]
        if system_metric.memory_usage_percent > 85:
            logger.warning(f"High system memory usage: {system_metric.memory_usage_percent:.1f}%")

        if system_metric.cpu_usage_percent > 90:
            logger.warning(f"High CPU usage: {system_metric.cpu_usage_percent:.1f}%")

    def start_ai_session(self, session_id: str, model_name: str) -> str:
        """Start tracking AI processing session."""
        session = AIResourceUsage(
            session_id=session_id,
            model_name=model_name,
            start_time=datetime.now(),
            end_time=None,
            peak_gpu_memory_gb=0.0,
            peak_cpu_percent=0.0,
            peak_system_memory_gb=0.0,
            total_processing_time=0.0,
            generation_count=0,
            average_generation_time=0.0
        )

        self.active_sessions[session_id] = session
        logger.info(f"Started AI session tracking: {session_id}")
        return session_id

    def end_ai_session(self, session_id: str, generation_count: int = 0):
        """End AI processing session and calculate final metrics."""
        if session_id not in self.active_sessions:
            logger.warning(f"AI session not found: {session_id}")
            return

        session = self.active_sessions[session_id]
        session.end_time = datetime.now()
        session.generation_count = generation_count

        # Calculate total processing time
        if session.start_time:
            session.total_processing_time = (session.end_time - session.start_time).total_seconds()

        # Calculate average generation time
        if generation_count > 0:
            session.average_generation_time = session.total_processing_time / generation_count

        # Calculate peak resource usage during session
        session_start = session.start_time
        session_metrics = [
            m for m in self.gpu_metrics_history + self.system_metrics_history
            if m.timestamp >= session_start
        ]

        # Find peaks
        for metric in session_metrics:
            if isinstance(metric, GPUMetrics):
                session.peak_gpu_memory_gb = max(
                    session.peak_gpu_memory_gb,
                    metric.memory_used
                )
            elif isinstance(metric, SystemMetrics):
                session.peak_cpu_percent = max(
                    session.peak_cpu_percent,
                    metric.cpu_usage_percent
                )
                session.peak_system_memory_gb = max(
                    session.peak_system_memory_gb,
                    metric.memory_used
                )

        # Move to completed sessions
        self.completed_sessions.append(session)
        del self.active_sessions[session_id]

        logger.info(
            f"Ended AI session {session_id}: "
            f"{generation_count} generations in {session.total_processing_time:.1f}s"
        )

    def get_current_gpu_status(self) -> Dict[str, Any]:
        """Get current GPU status and metrics."""
        current_metrics = self._collect_gpu_metrics()

        return {
            "gpu_count": len(current_metrics),
            "cuda_available": TORCH_AVAILABLE and torch.cuda.is_available() if TORCH_AVAILABLE else False,
            "gpus": [asdict(metric) for metric in current_metrics],
            "timestamp": datetime.now().isoformat()
        }

    def get_current_system_status(self) -> Dict[str, Any]:
        """Get current system status and metrics."""
        current_metrics = self._collect_system_metrics()

        return asdict(current_metrics)

    def get_optimization_recommendations(self) -> List[Dict[str, Any]]:
        """Get optimization recommendations based on current metrics."""
        recommendations = []

        if not self.gpu_metrics_history:
            return recommendations

        # Analyze recent metrics (last 10 samples)
        recent_gpu_metrics = self.gpu_metrics_history[-10:]
        recent_system_metrics = self.system_metrics_history[-10:]

        # GPU memory optimization
        avg_gpu_memory_usage = sum(m.memory_usage_percent for m in recent_gpu_metrics) / len(recent_gpu_metrics)
        if avg_gpu_memory_usage > 80:
            recommendations.append({
                "type": "memory_optimization",
                "priority": "high",
                "message": "High GPU memory usage detected",
                "suggestions": [
                    "Consider reducing batch size",
                    "Enable gradient checkpointing",
                    "Use CPU offloading for less critical operations",
                    "Clear GPU cache between operations"
                ]
            })

        # Temperature optimization
        avg_temperature = sum(m.temperature for m in recent_gpu_metrics) / len(recent_gpu_metrics)
        if avg_temperature > 75:
            recommendations.append({
                "type": "thermal_optimization",
                "priority": "medium",
                "message": "High GPU temperature detected",
                "suggestions": [
                    "Check GPU cooling and case ventilation",
                    "Consider reducing processing intensity",
                    "Monitor for thermal throttling"
                ]
            })

        # System memory optimization
        if recent_system_metrics:
            avg_system_memory = sum(m.memory_usage_percent for m in recent_system_metrics) / len(recent_system_metrics)
            if avg_system_memory > 80:
                recommendations.append({
                    "type": "system_memory_optimization",
                    "priority": "medium",
                    "message": "High system memory usage detected",
                    "suggestions": [
                        "Close unnecessary applications",
                        "Increase system swap space",
                        "Consider processing smaller batches"
                    ]
                })

        # Performance optimization
        if len(self.completed_sessions) > 3:
            recent_sessions = self.completed_sessions[-3:]
            avg_generation_time = sum(s.average_generation_time for s in recent_sessions) / len(recent_sessions)

            if avg_generation_time > 30:  # Slow generations
                recommendations.append({
                    "type": "performance_optimization",
                    "priority": "low",
                    "message": "Slow generation times detected",
                    "suggestions": [
                        "Consider using a faster model",
                        "Reduce number of inference steps",
                        "Optimize image dimensions",
                        "Enable mixed precision training"
                    ]
                })

        return recommendations

    def get_resource_summary(self) -> Dict[str, Any]:
        """Get summary of resource usage and statistics."""
        summary = {
            "monitoring_active": self.is_monitoring,
            "uptime": (datetime.now() - self.system_metrics_history[0].timestamp).total_seconds()
                     if self.system_metrics_history else 0,
            "gpu_status": self.get_current_gpu_status(),
            "system_status": self.get_current_system_status(),
            "active_sessions": len(self.active_sessions),
            "completed_sessions": len(self.completed_sessions),
            "total_generations": sum(s.generation_count for s in self.completed_sessions),
            "average_session_time": sum(s.total_processing_time for s in self.completed_sessions) /
                                   len(self.completed_sessions) if self.completed_sessions else 0,
            "recommendations": self.get_optimization_recommendations()
        }

        return summary

    def cleanup_old_metrics(self, max_age_hours: int = 24):
        """Clean up old metrics data."""
        cutoff_time = datetime.now() - timedelta(hours=max_age_hours)

        # Clean GPU metrics
        self.gpu_metrics_history = [
            m for m in self.gpu_metrics_history
            if m.timestamp >= cutoff_time
        ]

        # Clean system metrics
        self.system_metrics_history = [
            m for m in self.system_metrics_history
            if m.timestamp >= cutoff_time
        ]

        # Clean completed sessions
        self.completed_sessions = [
            s for s in self.completed_sessions
            if s.start_time >= cutoff_time
        ]

        logger.info(f"Cleaned up metrics older than {max_age_hours} hours")