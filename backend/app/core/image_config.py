"""
Extended configuration for image processing functionality.
"""
from typing import Optional, List
from pydantic_settings import BaseSettings


class ImageProcessingSettings(BaseSettings):
    """Image processing specific settings."""

    # S3/MinIO Configuration
    AWS_ACCESS_KEY_ID: Optional[str] = None
    AWS_SECRET_ACCESS_KEY: Optional[str] = None
    S3_BUCKET_NAME: str = "laser-engraving-files"
    S3_ENDPOINT_URL: Optional[str] = None  # For MinIO
    AWS_DEFAULT_REGION: str = "us-east-1"

    # Image Processing
    IMAGE_PROCESSING_ENABLED: bool = True
    MAX_IMAGE_SIZE: int = 50 * 1024 * 1024  # 50MB
    SUPPORTED_IMAGE_FORMATS: List[str] = [".jpg", ".jpeg", ".png", ".gif", ".bmp", ".tiff", ".webp", ".svg"]
    THUMBNAIL_SIZE: str = "150x150"
    PROCESSING_TIMEOUT: int = 300  # 5 minutes

    # Virus Scanning
    VIRUS_SCAN_ENABLED: bool = True
    CLAMD_HOST: str = "localhost"
    CLAMD_PORT: int = 3310
    CLAMD_SOCKET: Optional[str] = None
    VIRUS_SCAN_TIMEOUT: int = 30
    FAIL_ON_SCAN_ERROR: bool = False

    # Celery Configuration
    CELERY_BROKER_URL: str = "redis://localhost:6379/1"
    CELERY_RESULT_BACKEND: str = "redis://localhost:6379/2"
    CELERY_TASK_SERIALIZER: str = "json"
    CELERY_RESULT_SERIALIZER: str = "json"
    CELERY_ACCEPT_CONTENT: List[str] = ["json"]
    CELERY_TIMEZONE: str = "UTC"

    class Config:
        case_sensitive = True
        env_file = ".env"


# Create image processing settings instance
image_settings = ImageProcessingSettings()