"""
Batch processing manager for AI generation with GPU memory optimization.
"""

import asyncio
import logging
import time
import gc
from typing import List, Dict, Any, Optional, Callable, Tuple
from dataclasses import dataclass, field
from datetime import datetime, timedelta
from enum import Enum
import torch
from concurrent.futures import ThreadPoolExecutor
import uuid

from ...core.exceptions import AIProcessingError, ResourceExhaustionError

logger = logging.getLogger(__name__)


class JobStatus(Enum):
    """Job status enumeration."""
    PENDING = "pending"
    RUNNING = "running"
    COMPLETED = "completed"
    FAILED = "failed"
    CANCELLED = "cancelled"


@dataclass
class GenerationJob:
    """Single AI generation job."""
    id: str
    prompt: str
    parameters: Dict[str, Any]
    status: JobStatus = JobStatus.PENDING
    created_at: datetime = field(default_factory=datetime.now)
    started_at: Optional[datetime] = None
    completed_at: Optional[datetime] = None
    result_path: Optional[str] = None
    error_message: Optional[str] = None
    progress: float = 0.0
    user_id: Optional[str] = None
    priority: int = 0  # Higher number = higher priority


@dataclass
class BatchJob:
    """Batch of generation jobs."""
    id: str
    name: str
    jobs: List[GenerationJob]
    status: JobStatus = JobStatus.PENDING
    created_at: datetime = field(default_factory=datetime.now)
    started_at: Optional[datetime] = None
    completed_at: Optional[datetime] = None
    progress: float = 0.0
    user_id: Optional[str] = None

    @property
    def completed_jobs(self) -> int:
        return len([job for job in self.jobs if job.status == JobStatus.COMPLETED])

    @property
    def failed_jobs(self) -> int:
        return len([job for job in self.jobs if job.status == JobStatus.FAILED])

    @property
    def total_jobs(self) -> int:
        return len(self.jobs)


class BatchManager:
    """
    Manages batch processing of AI generation jobs with GPU memory optimization.
    """

    def __init__(self, stable_diffusion_service):
        self.sd_service = stable_diffusion_service
        self.active_jobs: Dict[str, GenerationJob] = {}
        self.active_batches: Dict[str, BatchJob] = {}
        self.job_queue: List[GenerationJob] = []
        self.batch_queue: List[BatchJob] = []

        # Processing configuration
        self.max_concurrent_jobs = 1  # Process one at a time for memory safety
        self.max_batch_size = 10
        self.memory_threshold = 0.85  # Clear cache if memory usage exceeds this
        self.job_timeout = 300  # 5 minutes per job

        # Statistics
        self.stats = {
            "total_jobs_processed": 0,
            "total_jobs_failed": 0,
            "average_processing_time": 0.0,
            "peak_memory_usage": 0.0
        }

        # Processing state
        self.is_processing = False
        self.processing_task: Optional[asyncio.Task] = None

        logger.info("BatchManager initialized")

    async def submit_job(
        self,
        prompt: str,
        parameters: Dict[str, Any],
        user_id: Optional[str] = None,
        priority: int = 0
    ) -> str:
        """
        Submit a single generation job.

        Args:
            prompt: Text prompt for generation
            parameters: Generation parameters
            user_id: User submitting the job
            priority: Job priority (higher = more important)

        Returns:
            Job ID
        """
        job_id = str(uuid.uuid4())
        job = GenerationJob(
            id=job_id,
            prompt=prompt,
            parameters=parameters,
            user_id=user_id,
            priority=priority
        )

        self.active_jobs[job_id] = job
        self.job_queue.append(job)

        # Sort queue by priority
        self.job_queue.sort(key=lambda x: x.priority, reverse=True)

        logger.info(f"Submitted job {job_id}: {prompt[:50]}...")

        # Start processing if not already running
        if not self.is_processing:
            self.processing_task = asyncio.create_task(self._process_queue())

        return job_id

    async def submit_batch(
        self,
        name: str,
        prompts: List[str],
        parameters: Dict[str, Any],
        user_id: Optional[str] = None
    ) -> str:
        """
        Submit a batch of generation jobs.

        Args:
            name: Batch name
            prompts: List of text prompts
            parameters: Shared generation parameters
            user_id: User submitting the batch

        Returns:
            Batch ID
        """
        if len(prompts) > self.max_batch_size:
            raise AIProcessingError(f"Batch size {len(prompts)} exceeds maximum {self.max_batch_size}")

        batch_id = str(uuid.uuid4())

        # Create individual jobs
        jobs = []
        for i, prompt in enumerate(prompts):
            job_id = str(uuid.uuid4())
            job = GenerationJob(
                id=job_id,
                prompt=prompt,
                parameters=parameters.copy(),
                user_id=user_id,
                priority=5  # Batch jobs get higher priority
            )
            jobs.append(job)
            self.active_jobs[job_id] = job

        # Create batch
        batch = BatchJob(
            id=batch_id,
            name=name,
            jobs=jobs,
            user_id=user_id
        )

        self.active_batches[batch_id] = batch

        # Add jobs to queue
        self.job_queue.extend(jobs)
        self.job_queue.sort(key=lambda x: x.priority, reverse=True)

        logger.info(f"Submitted batch {batch_id} with {len(jobs)} jobs")

        # Start processing if not already running
        if not self.is_processing:
            self.processing_task = asyncio.create_task(self._process_queue())

        return batch_id

    async def _process_queue(self):
        """Main processing loop."""
        self.is_processing = True

        try:
            while self.job_queue:
                # Check memory usage
                await self._check_memory_usage()

                # Get next job
                job = self.job_queue.pop(0)

                try:
                    await self._process_job(job)
                except Exception as e:
                    logger.error(f"Job {job.id} failed: {e}")
                    job.status = JobStatus.FAILED
                    job.error_message = str(e)
                    job.completed_at = datetime.now()
                    self.stats["total_jobs_failed"] += 1

                # Update batch progress
                await self._update_batch_progress(job)

                # Small delay between jobs
                await asyncio.sleep(0.1)

        except Exception as e:
            logger.error(f"Queue processing error: {e}")
        finally:
            self.is_processing = False

    async def _process_job(self, job: GenerationJob):
        """Process a single job."""
        start_time = time.time()

        try:
            job.status = JobStatus.RUNNING
            job.started_at = datetime.now()
            job.progress = 0.1

            logger.info(f"Processing job {job.id}")

            # Generate image
            image = await self.sd_service.generate_image(
                prompt=job.prompt,
                **job.parameters
            )

            # Save result (simplified - would integrate with file storage)
            result_path = f"generated/{job.id}.png"
            # In real implementation, would save through file storage service
            job.result_path = result_path
            job.progress = 1.0

            job.status = JobStatus.COMPLETED
            job.completed_at = datetime.now()

            # Update statistics
            processing_time = time.time() - start_time
            self._update_stats(processing_time)

            logger.info(f"Job {job.id} completed in {processing_time:.2f}s")

        except Exception as e:
            job.status = JobStatus.FAILED
            job.error_message = str(e)
            job.completed_at = datetime.now()
            raise

    async def _update_batch_progress(self, job: GenerationJob):
        """Update progress for batches containing this job."""
        for batch in self.active_batches.values():
            if job in batch.jobs:
                completed = batch.completed_jobs
                total = batch.total_jobs

                batch.progress = completed / total

                if completed == total:
                    batch.status = JobStatus.COMPLETED
                    batch.completed_at = datetime.now()
                    logger.info(f"Batch {batch.id} completed")

    async def _check_memory_usage(self):
        """Check and manage GPU memory usage."""
        if self.sd_service.device.type == "cuda":
            memory_info = self.sd_service.get_memory_info()
            usage_percent = memory_info.get("gpu_memory_usage_percent", 0) / 100

            if usage_percent > self.memory_threshold:
                logger.warning(f"High GPU memory usage: {usage_percent:.1%}")
                self.sd_service._clear_memory()

            # Update peak usage
            self.stats["peak_memory_usage"] = max(
                self.stats["peak_memory_usage"],
                usage_percent
            )

    def _update_stats(self, processing_time: float):
        """Update processing statistics."""
        self.stats["total_jobs_processed"] += 1

        # Update running average
        total_jobs = self.stats["total_jobs_processed"]
        current_avg = self.stats["average_processing_time"]
        self.stats["average_processing_time"] = (
            (current_avg * (total_jobs - 1) + processing_time) / total_jobs
        )

    def get_job_status(self, job_id: str) -> Optional[Dict[str, Any]]:
        """Get status of a specific job."""
        job = self.active_jobs.get(job_id)
        if not job:
            return None

        return {
            "id": job.id,
            "status": job.status.value,
            "progress": job.progress,
            "created_at": job.created_at.isoformat(),
            "started_at": job.started_at.isoformat() if job.started_at else None,
            "completed_at": job.completed_at.isoformat() if job.completed_at else None,
            "result_path": job.result_path,
            "error_message": job.error_message
        }

    def get_batch_status(self, batch_id: str) -> Optional[Dict[str, Any]]:
        """Get status of a specific batch."""
        batch = self.active_batches.get(batch_id)
        if not batch:
            return None

        return {
            "id": batch.id,
            "name": batch.name,
            "status": batch.status.value,
            "progress": batch.progress,
            "total_jobs": batch.total_jobs,
            "completed_jobs": batch.completed_jobs,
            "failed_jobs": batch.failed_jobs,
            "created_at": batch.created_at.isoformat(),
            "started_at": batch.started_at.isoformat() if batch.started_at else None,
            "completed_at": batch.completed_at.isoformat() if batch.completed_at else None
        }

    def get_queue_status(self) -> Dict[str, Any]:
        """Get overall queue status."""
        return {
            "queue_length": len(self.job_queue),
            "active_jobs": len([j for j in self.active_jobs.values() if j.status == JobStatus.RUNNING]),
            "is_processing": self.is_processing,
            "stats": self.stats.copy()
        }

    async def cancel_job(self, job_id: str) -> bool:
        """Cancel a job."""
        job = self.active_jobs.get(job_id)
        if not job:
            return False

        if job.status in [JobStatus.PENDING]:
            # Remove from queue
            if job in self.job_queue:
                self.job_queue.remove(job)

            job.status = JobStatus.CANCELLED
            job.completed_at = datetime.now()
            return True

        # Can't cancel running jobs for now
        return False

    async def cancel_batch(self, batch_id: str) -> bool:
        """Cancel a batch and all its jobs."""
        batch = self.active_batches.get(batch_id)
        if not batch:
            return False

        cancelled_count = 0
        for job in batch.jobs:
            if await self.cancel_job(job.id):
                cancelled_count += 1

        batch.status = JobStatus.CANCELLED
        batch.completed_at = datetime.now()

        logger.info(f"Cancelled batch {batch_id}, {cancelled_count} jobs cancelled")
        return True

    def cleanup_completed_jobs(self, older_than_hours: int = 24):
        """Clean up completed jobs older than specified hours."""
        cutoff_time = datetime.now() - timedelta(hours=older_than_hours)

        jobs_to_remove = []
        for job_id, job in self.active_jobs.items():
            if (job.status in [JobStatus.COMPLETED, JobStatus.FAILED, JobStatus.CANCELLED] and
                job.completed_at and job.completed_at < cutoff_time):
                jobs_to_remove.append(job_id)

        for job_id in jobs_to_remove:
            del self.active_jobs[job_id]

        batches_to_remove = []
        for batch_id, batch in self.active_batches.items():
            if (batch.status in [JobStatus.COMPLETED, JobStatus.CANCELLED] and
                batch.completed_at and batch.completed_at < cutoff_time):
                batches_to_remove.append(batch_id)

        for batch_id in batches_to_remove:
            del self.active_batches[batch_id]

        logger.info(f"Cleaned up {len(jobs_to_remove)} jobs and {len(batches_to_remove)} batches")