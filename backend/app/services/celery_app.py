"""
Celery application configuration for background image processing.
"""
import logging
from celery import Celery
from ..core.image_config import image_settings

logger = logging.getLogger(__name__)

# Create Celery app
celery_app = Celery(
    "image_processor",
    broker=image_settings.CELERY_BROKER_URL,
    backend=image_settings.CELERY_RESULT_BACKEND,
    include=["app.services.image_tasks"]
)

# Configure Celery
celery_app.conf.update(
    task_serializer=image_settings.CELERY_TASK_SERIALIZER,
    accept_content=image_settings.CELERY_ACCEPT_CONTENT,
    result_serializer=image_settings.CELERY_RESULT_SERIALIZER,
    timezone=image_settings.CELERY_TIMEZONE,
    enable_utc=True,
    task_track_started=True,
    task_time_limit=image_settings.PROCESSING_TIMEOUT,
    task_soft_time_limit=image_settings.PROCESSING_TIMEOUT - 30,
    worker_prefetch_multiplier=1,
    task_acks_late=True,
    worker_max_tasks_per_child=1000,
    task_routes={
        "app.services.image_tasks.process_image_task": {"queue": "image_processing"},
        "app.services.image_tasks.scan_uploaded_file": {"queue": "virus_scanning"},
    },
    task_annotations={
        "app.services.image_tasks.process_image_task": {"rate_limit": "10/m"},
        "app.services.image_tasks.scan_uploaded_file": {"rate_limit": "50/m"},
    }
)

logger.info("Celery app configured successfully")