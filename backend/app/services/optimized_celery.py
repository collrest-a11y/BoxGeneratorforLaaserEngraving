"""
Optimized Celery application configuration for high-performance background processing.
"""
import logging
import psutil
from celery import Celery
from celery.signals import task_prerun, task_postrun, task_failure
from kombu import Queue, Exchange
from datetime import timedelta

from ..core.config import settings

logger = logging.getLogger(__name__)


def get_optimal_celery_settings():
    """Calculate optimal Celery settings based on system resources."""
    try:
        cpu_count = psutil.cpu_count()
        memory_gb = psutil.virtual_memory().total / (1024**3)

        # Determine optimal concurrency settings
        # Conservative approach: leave some CPU for the main app
        optimal_concurrency = max(2, min(cpu_count - 1, 8))

        # Prefetch multiplier based on task characteristics
        # Lower for memory-intensive tasks, higher for I/O bound tasks
        prefetch_multiplier = 2 if memory_gb >= 8 else 1

        # Max tasks per child to prevent memory leaks
        max_tasks_per_child = 50 if memory_gb < 4 else 100

        logger.info(f"Calculated optimal Celery settings: "
                   f"concurrency={optimal_concurrency}, prefetch={prefetch_multiplier}, "
                   f"max_tasks={max_tasks_per_child} (CPU: {cpu_count}, Memory: {memory_gb:.1f}GB)")

        return {
            "worker_concurrency": optimal_concurrency,
            "worker_prefetch_multiplier": prefetch_multiplier,
            "worker_max_tasks_per_child": max_tasks_per_child,
            "task_soft_time_limit": 300,  # 5 minutes
            "task_time_limit": 600,  # 10 minutes
        }

    except Exception as e:
        logger.warning(f"Could not determine optimal Celery settings: {e}")
        return {
            "worker_concurrency": 4,
            "worker_prefetch_multiplier": 1,
            "worker_max_tasks_per_child": 100,
            "task_soft_time_limit": 300,
            "task_time_limit": 600,
        }


# Get optimal settings
celery_settings = get_optimal_celery_settings()

# Define exchanges and queues for better routing
default_exchange = Exchange('default', type='direct')
priority_exchange = Exchange('priority', type='direct')
maintenance_exchange = Exchange('maintenance', type='direct')

# Create optimized Celery app
optimized_celery_app = Celery(
    "laser_engraving_worker",
    broker=settings.REDIS_URL + "/1",  # Use Redis DB 1 for Celery
    backend=settings.REDIS_URL + "/2",  # Use Redis DB 2 for results
    include=[
        "app.services.image_tasks",
        "app.services.ai_tasks",
        "app.services.performance_tasks",
        "app.services.cache_tasks"
    ]
)

# Optimized Celery configuration
optimized_celery_app.conf.update(
    # Serialization settings
    task_serializer='json',
    result_serializer='json',
    accept_content=['json'],

    # Timezone settings
    timezone='UTC',
    enable_utc=True,

    # Task execution settings
    task_track_started=True,
    task_acks_late=True,  # Acknowledge tasks after completion
    task_reject_on_worker_lost=True,  # Requeue tasks if worker dies

    # Performance settings
    worker_prefetch_multiplier=celery_settings["worker_prefetch_multiplier"],
    worker_max_tasks_per_child=celery_settings["worker_max_tasks_per_child"],
    worker_disable_rate_limits=False,  # Keep rate limits for protection

    # Timeout settings
    task_soft_time_limit=celery_settings["task_soft_time_limit"],
    task_time_limit=celery_settings["task_time_limit"],

    # Result backend settings
    result_expires=timedelta(hours=24),  # Clean up results after 24 hours
    result_persistent=True,

    # Broker settings
    broker_connection_retry_on_startup=True,
    broker_connection_max_retries=10,
    broker_heartbeat=30,
    broker_pool_limit=10,

    # Queue definitions with priorities
    task_default_queue='default',
    task_queues=(
        Queue('high_priority', exchange=priority_exchange, routing_key='high_priority',
              queue_arguments={'x-max-priority': 10}),
        Queue('image_processing', exchange=default_exchange, routing_key='image_processing',
              queue_arguments={'x-max-priority': 5}),
        Queue('ai_generation', exchange=default_exchange, routing_key='ai_generation',
              queue_arguments={'x-max-priority': 3}),
        Queue('ai_optimization', exchange=default_exchange, routing_key='ai_optimization',
              queue_arguments={'x-max-priority': 4}),
        Queue('virus_scanning', exchange=priority_exchange, routing_key='virus_scanning',
              queue_arguments={'x-max-priority': 8}),
        Queue('cache_operations', exchange=default_exchange, routing_key='cache_operations',
              queue_arguments={'x-max-priority': 6}),
        Queue('maintenance', exchange=maintenance_exchange, routing_key='maintenance',
              queue_arguments={'x-max-priority': 1}),
        Queue('health_check', exchange=maintenance_exchange, routing_key='health_check',
              queue_arguments={'x-max-priority': 2}),
        Queue('default', exchange=default_exchange, routing_key='default',
              queue_arguments={'x-max-priority': 2}),
    ),

    # Task routing with priorities
    task_routes={
        # High priority tasks
        'app.services.image_tasks.scan_uploaded_file': {
            'queue': 'virus_scanning',
            'priority': 8
        },
        'app.services.cache_tasks.invalidate_cache': {
            'queue': 'cache_operations',
            'priority': 6
        },

        # Image processing tasks
        'app.services.image_tasks.process_image_task': {
            'queue': 'image_processing',
            'priority': 5
        },

        # AI tasks
        'app.services.ai_tasks.generate_ai_image': {
            'queue': 'ai_generation',
            'priority': 3
        },
        'app.services.ai_tasks.batch_generate_ai_images': {
            'queue': 'ai_generation',
            'priority': 2
        },
        'app.services.ai_tasks.optimize_image_for_laser': {
            'queue': 'ai_optimization',
            'priority': 4
        },
        'app.services.ai_tasks.enhance_image_quality': {
            'queue': 'ai_optimization',
            'priority': 4
        },

        # Maintenance tasks
        'app.services.ai_tasks.cleanup_ai_temp_files': {
            'queue': 'maintenance',
            'priority': 1
        },
        'app.services.ai_tasks.ai_model_health_check': {
            'queue': 'health_check',
            'priority': 2
        },
        'app.services.performance_tasks.collect_metrics': {
            'queue': 'maintenance',
            'priority': 1
        },
    },

    # Enhanced task annotations with retry policies
    task_annotations={
        # Image processing tasks
        'app.services.image_tasks.process_image_task': {
            'rate_limit': '15/m',  # Increased from 10/m
            'retry_policy': {
                'max_retries': 3,
                'interval_start': 2,
                'interval_step': 0.5,
                'interval_max': 30,
            }
        },
        'app.services.image_tasks.scan_uploaded_file': {
            'rate_limit': '100/m',  # Increased from 50/m
            'retry_policy': {
                'max_retries': 2,
                'interval_start': 1,
                'interval_step': 0.2,
                'interval_max': 10,
            }
        },

        # AI tasks with conservative limits
        'app.services.ai_tasks.generate_ai_image': {
            'rate_limit': '8/m',  # Increased from 5/m
            'retry_policy': {
                'max_retries': 2,
                'interval_start': 5,
                'interval_step': 2,
                'interval_max': 60,
            }
        },
        'app.services.ai_tasks.batch_generate_ai_images': {
            'rate_limit': '3/m',  # Increased from 2/m
            'retry_policy': {
                'max_retries': 1,
                'interval_start': 10,
                'interval_step': 5,
                'interval_max': 120,
            }
        },
        'app.services.ai_tasks.optimize_image_for_laser': {
            'rate_limit': '12/m',  # Increased from 10/m
            'retry_policy': {
                'max_retries': 3,
                'interval_start': 3,
                'interval_step': 1,
                'interval_max': 45,
            }
        },
        'app.services.ai_tasks.enhance_image_quality': {
            'rate_limit': '20/m',  # Increased from 15/m
            'retry_policy': {
                'max_retries': 2,
                'interval_start': 2,
                'interval_step': 1,
                'interval_max': 30,
            }
        },

        # Cache operations - high throughput
        'app.services.cache_tasks.warm_cache': {
            'rate_limit': '10/m',
            'retry_policy': {
                'max_retries': 3,
                'interval_start': 1,
                'interval_step': 0.5,
                'interval_max': 15,
            }
        },
        'app.services.cache_tasks.invalidate_cache': {
            'rate_limit': '50/m',
            'retry_policy': {
                'max_retries': 2,
                'interval_start': 0.5,
                'interval_step': 0.3,
                'interval_max': 5,
            }
        }
    },

    # Worker settings
    worker_log_format='[%(asctime)s: %(levelname)s/%(processName)s] %(message)s',
    worker_task_log_format='[%(asctime)s: %(levelname)s/%(processName)s][%(task_name)s(%(task_id)s)] %(message)s',

    # Beat scheduler settings (if using periodic tasks)
    beat_schedule_filename='celerybeat-schedule',

    # Monitoring and instrumentation
    worker_send_task_events=True,
    task_send_sent_event=True,
)


# Task monitoring hooks for performance tracking
@task_prerun.connect
def task_prerun_handler(sender=None, task_id=None, task=None, args=None, kwargs=None, **kwds):
    """Log task start with performance monitoring."""
    logger.info(f"Task starting: {task.name} ({task_id})")
    # Could integrate with performance monitoring here


@task_postrun.connect
def task_postrun_handler(sender=None, task_id=None, task=None, args=None, kwargs=None,
                        retval=None, state=None, **kwds):
    """Log task completion with performance monitoring."""
    logger.info(f"Task completed: {task.name} ({task_id}) - State: {state}")
    # Could record task completion metrics here


@task_failure.connect
def task_failure_handler(sender=None, task_id=None, exception=None, traceback=None, einfo=None, **kwds):
    """Log task failures for monitoring."""
    logger.error(f"Task failed: {sender.name} ({task_id}) - Exception: {exception}")
    # Could increment failure metrics here


class CeleryPerformanceMonitor:
    """Monitor Celery performance and health."""

    @staticmethod
    def get_worker_status():
        """Get comprehensive worker status."""
        try:
            inspect = optimized_celery_app.control.inspect()

            # Get worker statistics
            stats = inspect.stats()
            active_tasks = inspect.active()
            registered_tasks = inspect.registered()
            reserved_tasks = inspect.reserved()

            if not stats:
                return {"status": "unhealthy", "reason": "No workers available"}

            worker_info = {}
            total_active = 0
            total_reserved = 0

            for worker_name, worker_stats in stats.items():
                worker_active = len(active_tasks.get(worker_name, []))
                worker_reserved = len(reserved_tasks.get(worker_name, []))

                total_active += worker_active
                total_reserved += worker_reserved

                worker_info[worker_name] = {
                    "active_tasks": worker_active,
                    "reserved_tasks": worker_reserved,
                    "total_tasks": worker_stats.get('total', {}),
                    "registered_tasks": len(registered_tasks.get(worker_name, [])),
                    "pool_info": worker_stats.get('pool', {}),
                    "rusage": worker_stats.get('rusage', {})
                }

            return {
                "status": "healthy",
                "worker_count": len(stats),
                "total_active_tasks": total_active,
                "total_reserved_tasks": total_reserved,
                "configuration": celery_settings,
                "workers": worker_info
            }

        except Exception as e:
            return {"status": "unhealthy", "reason": str(e)}

    @staticmethod
    def get_queue_lengths():
        """Get current queue lengths."""
        try:
            with optimized_celery_app.connection() as conn:
                queue_lengths = {}
                for queue in optimized_celery_app.conf.task_queues:
                    queue_name = queue.name
                    try:
                        queue_obj = conn.SimpleQueue(queue_name)
                        queue_lengths[queue_name] = queue_obj.qsize()
                    except Exception as e:
                        logger.warning(f"Could not get length for queue {queue_name}: {e}")
                        queue_lengths[queue_name] = -1

                return queue_lengths

        except Exception as e:
            logger.error(f"Failed to get queue lengths: {e}")
            return {}

    @staticmethod
    def optimize_worker_pool():
        """Suggest worker pool optimizations based on current load."""
        try:
            status = CeleryPerformanceMonitor.get_worker_status()
            queue_lengths = CeleryPerformanceMonitor.get_queue_lengths()

            recommendations = []

            if status["status"] == "healthy":
                avg_active_per_worker = status["total_active_tasks"] / max(status["worker_count"], 1)

                # Check if workers are overloaded
                if avg_active_per_worker > celery_settings["worker_prefetch_multiplier"] * 0.8:
                    recommendations.append("Consider increasing worker count or prefetch multiplier")

                # Check queue backlogs
                high_backlog_queues = [
                    name for name, length in queue_lengths.items()
                    if length > 10
                ]

                if high_backlog_queues:
                    recommendations.append(f"High backlog in queues: {', '.join(high_backlog_queues)}")

                # Check for idle workers
                if avg_active_per_worker < 0.1 and status["worker_count"] > 2:
                    recommendations.append("Some workers may be idle - consider reducing worker count")

            return {
                "status": status,
                "queue_lengths": queue_lengths,
                "recommendations": recommendations,
                "timestamp": timedelta().total_seconds()
            }

        except Exception as e:
            logger.error(f"Worker optimization analysis failed: {e}")
            return {"error": str(e)}


# Global performance monitor
celery_monitor = CeleryPerformanceMonitor()


# Helper functions for cache-related tasks
@optimized_celery_app.task(bind=True, name='app.services.cache_tasks.warm_cache')
def warm_cache_task(self, cache_patterns=None):
    """Background task to warm up application caches."""
    try:
        from .caching_service import caching_service
        from ..db.database import AsyncSessionLocal

        async def _warm_cache():
            async with AsyncSessionLocal() as db:
                await caching_service.warm_cache(db)

        import asyncio
        asyncio.run(_warm_cache())

        return {"status": "success", "patterns": cache_patterns or "all"}

    except Exception as e:
        logger.error(f"Cache warming failed: {e}")
        raise self.retry(exc=e, countdown=60, max_retries=3)


@optimized_celery_app.task(bind=True, name='app.services.cache_tasks.invalidate_cache')
def invalidate_cache_task(self, cache_keys):
    """Background task to invalidate specific cache keys."""
    try:
        from ..core.cache import cache

        async def _invalidate_cache():
            for key in cache_keys:
                await cache.delete(key)

        import asyncio
        asyncio.run(_invalidate_cache())

        return {"status": "success", "invalidated_keys": len(cache_keys)}

    except Exception as e:
        logger.error(f"Cache invalidation failed: {e}")
        raise self.retry(exc=e, countdown=10, max_retries=2)


# Performance monitoring task
@optimized_celery_app.task(bind=True, name='app.services.performance_tasks.collect_metrics')
def collect_performance_metrics_task(self):
    """Background task to collect and store performance metrics."""
    try:
        from .performance_monitoring import performance_monitor

        async def _collect_metrics():
            dashboard_data = await performance_monitor.get_performance_dashboard()
            # Store metrics in cache for external consumption
            from ..core.cache import cache
            await cache.set("performance:dashboard", dashboard_data, timedelta(minutes=5))
            return dashboard_data

        import asyncio
        result = asyncio.run(_collect_metrics())

        return {"status": "success", "metrics_collected": True, "active_alerts": result.get("alert_count", 0)}

    except Exception as e:
        logger.error(f"Performance metrics collection failed: {e}")
        raise self.retry(exc=e, countdown=30, max_retries=2)