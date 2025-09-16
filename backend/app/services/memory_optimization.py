"""
Memory usage optimization service for large operations in the laser engraving application.
Provides memory monitoring, optimization strategies, and resource management utilities.
"""
import gc
import logging
import psutil
import tracemalloc
from typing import Dict, Any, List, Optional, Generator, Callable, AsyncGenerator
from contextlib import contextmanager, asynccontextmanager
from dataclasses import dataclass
from datetime import datetime
import asyncio
import sys
import weakref
from functools import wraps
import numpy as np
from PIL import Image
import io

logger = logging.getLogger(__name__)


@dataclass
class MemorySnapshot:
    """Memory usage snapshot at a point in time."""
    timestamp: datetime
    total_memory_mb: float
    available_memory_mb: float
    used_memory_mb: float
    memory_percent: float
    process_memory_mb: float
    gc_stats: Dict[str, int]


class MemoryProfiler:
    """
    Memory profiler for tracking memory usage patterns and identifying leaks.
    """

    def __init__(self, enable_tracemalloc: bool = True):
        self.enable_tracemalloc = enable_tracemalloc
        self.snapshots = []
        self.max_snapshots = 100
        self.baseline_snapshot = None

        if self.enable_tracemalloc:
            tracemalloc.start()

    def take_snapshot(self, label: str = "") -> MemorySnapshot:
        """Take a memory usage snapshot."""
        # System memory info
        memory = psutil.virtual_memory()
        process = psutil.Process()

        # Garbage collection stats
        gc_stats = {
            f"generation_{i}": len(gc.get_objects(i))
            for i in range(3)
        }

        snapshot = MemorySnapshot(
            timestamp=datetime.utcnow(),
            total_memory_mb=memory.total / (1024 * 1024),
            available_memory_mb=memory.available / (1024 * 1024),
            used_memory_mb=memory.used / (1024 * 1024),
            memory_percent=memory.percent,
            process_memory_mb=process.memory_info().rss / (1024 * 1024),
            gc_stats=gc_stats
        )

        self.snapshots.append(snapshot)

        # Keep only recent snapshots
        if len(self.snapshots) > self.max_snapshots:
            self.snapshots = self.snapshots[-self.max_snapshots:]

        if label:
            logger.info(f"Memory snapshot '{label}': {snapshot.process_memory_mb:.1f}MB process, "
                       f"{snapshot.memory_percent:.1f}% system")

        return snapshot

    def set_baseline(self, label: str = "baseline"):
        """Set current memory usage as baseline for comparison."""
        self.baseline_snapshot = self.take_snapshot(label)
        logger.info(f"Memory baseline set: {self.baseline_snapshot.process_memory_mb:.1f}MB")

    def compare_to_baseline(self) -> Dict[str, float]:
        """Compare current memory usage to baseline."""
        if not self.baseline_snapshot:
            self.set_baseline()

        current = self.take_snapshot("comparison")

        return {
            "baseline_mb": self.baseline_snapshot.process_memory_mb,
            "current_mb": current.process_memory_mb,
            "difference_mb": current.process_memory_mb - self.baseline_snapshot.process_memory_mb,
            "percentage_change": (
                (current.process_memory_mb - self.baseline_snapshot.process_memory_mb) /
                self.baseline_snapshot.process_memory_mb * 100
            )
        }

    def get_memory_trend(self, minutes: int = 30) -> Dict[str, Any]:
        """Analyze memory usage trend over recent history."""
        if len(self.snapshots) < 2:
            return {"status": "insufficient_data"}

        cutoff_time = datetime.utcnow()
        recent_snapshots = [
            s for s in self.snapshots
            if (cutoff_time - s.timestamp).total_seconds() <= minutes * 60
        ]

        if len(recent_snapshots) < 2:
            return {"status": "insufficient_recent_data"}

        # Calculate trend
        memory_values = [s.process_memory_mb for s in recent_snapshots]
        time_points = [s.timestamp.timestamp() for s in recent_snapshots]

        # Simple linear trend calculation
        if len(memory_values) > 1:
            memory_change = memory_values[-1] - memory_values[0]
            time_change = time_points[-1] - time_points[0]
            trend_mb_per_minute = (memory_change / time_change) * 60 if time_change > 0 else 0
        else:
            trend_mb_per_minute = 0

        return {
            "status": "analyzed",
            "trend_mb_per_minute": trend_mb_per_minute,
            "current_mb": memory_values[-1],
            "peak_mb": max(memory_values),
            "min_mb": min(memory_values),
            "average_mb": sum(memory_values) / len(memory_values),
            "snapshots_analyzed": len(recent_snapshots)
        }

    def detect_memory_leak(self, threshold_mb_per_hour: float = 10.0) -> Dict[str, Any]:
        """Detect potential memory leaks based on usage trends."""
        trend = self.get_memory_trend(minutes=60)  # Look at last hour

        if trend["status"] != "analyzed":
            return {"leak_detected": False, "reason": "insufficient_data"}

        trend_mb_per_hour = trend["trend_mb_per_minute"] * 60

        leak_detected = trend_mb_per_hour > threshold_mb_per_hour

        return {
            "leak_detected": leak_detected,
            "trend_mb_per_hour": trend_mb_per_hour,
            "threshold_mb_per_hour": threshold_mb_per_hour,
            "current_memory_mb": trend["current_mb"],
            "recommendation": (
                "Investigate memory usage patterns and consider garbage collection"
                if leak_detected else "Memory usage appears stable"
            )
        }

    def get_top_memory_objects(self, limit: int = 10) -> List[Dict[str, Any]]:
        """Get objects consuming the most memory (requires tracemalloc)."""
        if not self.enable_tracemalloc:
            return []

        try:
            snapshot = tracemalloc.take_snapshot()
            top_stats = snapshot.statistics('lineno')

            return [
                {
                    "filename": stat.traceback.format()[0] if stat.traceback else "unknown",
                    "line_number": stat.traceback[0].lineno if stat.traceback else 0,
                    "size_mb": stat.size / (1024 * 1024),
                    "count": stat.count
                }
                for stat in top_stats[:limit]
            ]

        except Exception as e:
            logger.error(f"Failed to get top memory objects: {e}")
            return []


class MemoryOptimizer:
    """
    Memory optimizer with strategies for large operations.
    """

    def __init__(self):
        self.profiler = MemoryProfiler()
        self.optimization_strategies = {}
        self._object_pools = {}

    @contextmanager
    def memory_limit_context(self, max_memory_mb: float, check_interval: int = 5):
        """Context manager that enforces memory limits during execution."""
        def check_memory():
            process = psutil.Process()
            current_mb = process.memory_info().rss / (1024 * 1024)
            if current_mb > max_memory_mb:
                raise MemoryError(
                    f"Memory limit exceeded: {current_mb:.1f}MB > {max_memory_mb:.1f}MB"
                )

        # Initial check
        check_memory()

        try:
            # Set up periodic checking if needed
            yield check_memory
        finally:
            # Cleanup
            self.force_garbage_collection()

    @contextmanager
    def track_memory_usage(self, operation_name: str):
        """Context manager for tracking memory usage of operations."""
        initial_snapshot = self.profiler.take_snapshot(f"{operation_name}_start")

        try:
            yield
        finally:
            final_snapshot = self.profiler.take_snapshot(f"{operation_name}_end")

            memory_used = final_snapshot.process_memory_mb - initial_snapshot.process_memory_mb

            if memory_used > 50:  # Log significant memory usage
                logger.warning(
                    f"Operation '{operation_name}' used {memory_used:.1f}MB "
                    f"({initial_snapshot.process_memory_mb:.1f} -> {final_snapshot.process_memory_mb:.1f}MB)"
                )

    def force_garbage_collection(self) -> Dict[str, int]:
        """Force garbage collection and return statistics."""
        before_objects = sum(len(gc.get_objects(i)) for i in range(3))

        # Full garbage collection
        collected = gc.collect()

        after_objects = sum(len(gc.get_objects(i)) for i in range(3))

        gc_stats = {
            "objects_before": before_objects,
            "objects_after": after_objects,
            "objects_collected": collected,
            "objects_freed": before_objects - after_objects
        }

        if collected > 0:
            logger.info(f"Garbage collection freed {collected} objects "
                       f"({before_objects} -> {after_objects})")

        return gc_stats

    def optimize_image_memory_usage(self, image_data: bytes, max_dimension: int = 2048) -> bytes:
        """Optimize image memory usage by resizing and compressing if needed."""
        try:
            # Load image
            with Image.open(io.BytesIO(image_data)) as img:
                # Check if resize is needed
                if max(img.size) > max_dimension:
                    # Calculate new size maintaining aspect ratio
                    ratio = max_dimension / max(img.size)
                    new_size = (int(img.size[0] * ratio), int(img.size[1] * ratio))

                    # Resize image
                    img = img.resize(new_size, Image.Resampling.LANCZOS)
                    logger.info(f"Image resized to {new_size} for memory optimization")

                # Save with optimized settings
                output = io.BytesIO()
                if img.format in ['JPEG', 'JPG']:
                    img.save(output, format='JPEG', quality=85, optimize=True)
                elif img.format == 'PNG':
                    img.save(output, format='PNG', optimize=True)
                else:
                    img.save(output, format='JPEG', quality=85)

                return output.getvalue()

        except Exception as e:
            logger.error(f"Image memory optimization failed: {e}")
            return image_data  # Return original if optimization fails

    def create_chunked_processor(self, data: List[Any], chunk_size: int = 100) -> Generator[List[Any], None, None]:
        """Create a chunked processor to handle large datasets in smaller pieces."""
        for i in range(0, len(data), chunk_size):
            chunk = data[i:i + chunk_size]
            yield chunk

            # Force garbage collection between chunks
            if i % (chunk_size * 10) == 0:  # Every 10 chunks
                self.force_garbage_collection()

    async def create_async_chunked_processor(
        self,
        data: List[Any],
        chunk_size: int = 100
    ) -> AsyncGenerator[List[Any], None]:
        """Create an async chunked processor with memory optimization."""
        for i in range(0, len(data), chunk_size):
            chunk = data[i:i + chunk_size]
            yield chunk

            # Allow other tasks to run and perform cleanup
            await asyncio.sleep(0)

            if i % (chunk_size * 10) == 0:  # Every 10 chunks
                self.force_garbage_collection()

    def register_object_pool(self, pool_name: str, factory_func: Callable, max_size: int = 10):
        """Register an object pool for reusing expensive objects."""
        self._object_pools[pool_name] = {
            "factory": factory_func,
            "pool": [],
            "max_size": max_size
        }

    @contextmanager
    def get_pooled_object(self, pool_name: str):
        """Get an object from the pool, creating if needed."""
        if pool_name not in self._object_pools:
            raise ValueError(f"Object pool '{pool_name}' not registered")

        pool_info = self._object_pools[pool_name]

        # Try to get from pool
        if pool_info["pool"]:
            obj = pool_info["pool"].pop()
        else:
            obj = pool_info["factory"]()

        try:
            yield obj
        finally:
            # Return to pool if not full
            if len(pool_info["pool"]) < pool_info["max_size"]:
                # Reset object state if it has a reset method
                if hasattr(obj, 'reset'):
                    obj.reset()
                pool_info["pool"].append(obj)

    def optimize_numpy_arrays(self, array: np.ndarray) -> np.ndarray:
        """Optimize NumPy arrays for memory usage."""
        try:
            # Check if we can use a smaller dtype
            original_dtype = array.dtype

            if array.dtype == np.float64:
                # Try to use float32 if precision allows
                if np.allclose(array, array.astype(np.float32)):
                    array = array.astype(np.float32)
                    logger.debug(f"Optimized array dtype: {original_dtype} -> {array.dtype}")

            elif array.dtype == np.int64:
                # Try to use smaller int types
                if array.max() <= np.iinfo(np.int32).max and array.min() >= np.iinfo(np.int32).min:
                    array = array.astype(np.int32)
                    logger.debug(f"Optimized array dtype: {original_dtype} -> {array.dtype}")

            # Make array contiguous for better memory access
            if not array.flags.c_contiguous:
                array = np.ascontiguousarray(array)

            return array

        except Exception as e:
            logger.error(f"NumPy array optimization failed: {e}")
            return array

    def get_memory_recommendations(self) -> Dict[str, Any]:
        """Get memory optimization recommendations based on current usage."""
        memory_info = psutil.virtual_memory()
        process = psutil.Process()

        current_mb = process.memory_info().rss / (1024 * 1024)
        available_mb = memory_info.available / (1024 * 1024)
        total_mb = memory_info.total / (1024 * 1024)

        recommendations = []

        # High memory usage
        if memory_info.percent > 80:
            recommendations.append({
                "type": "critical",
                "message": f"System memory usage is high ({memory_info.percent:.1f}%)",
                "action": "Consider reducing concurrent operations or increasing system RAM"
            })

        # Process using significant memory
        if current_mb > 1000:  # More than 1GB
            recommendations.append({
                "type": "warning",
                "message": f"Process is using {current_mb:.1f}MB of memory",
                "action": "Monitor for memory leaks and consider chunked processing for large operations"
            })

        # Low available memory
        if available_mb < 500:  # Less than 500MB available
            recommendations.append({
                "type": "warning",
                "message": f"Only {available_mb:.1f}MB of memory available",
                "action": "Consider freeing memory by closing unused applications or optimizing data structures"
            })

        # Memory leak detection
        leak_info = self.profiler.detect_memory_leak()
        if leak_info["leak_detected"]:
            recommendations.append({
                "type": "critical",
                "message": f"Potential memory leak detected: {leak_info['trend_mb_per_hour']:.1f}MB/hour growth",
                "action": "Investigate memory usage patterns and implement proper cleanup"
            })

        # GC recommendations
        gc_stats = gc.get_stats()
        total_objects = sum(stat['collections'] for stat in gc_stats)
        if total_objects > 1000:
            recommendations.append({
                "type": "info",
                "message": f"High garbage collection activity ({total_objects} collections)",
                "action": "Consider optimizing object creation patterns or manual garbage collection"
            })

        return {
            "current_memory_mb": current_mb,
            "available_memory_mb": available_mb,
            "memory_usage_percent": memory_info.percent,
            "recommendations": recommendations,
            "memory_trend": self.profiler.get_memory_trend(),
            "gc_stats": gc.get_stats()
        }


# Global memory optimizer instance
memory_optimizer = MemoryOptimizer()


# Decorators for automatic memory optimization
def optimize_memory(
    max_memory_mb: Optional[float] = None,
    track_usage: bool = True,
    force_gc_after: bool = False
):
    """Decorator for automatic memory optimization of functions."""
    def decorator(func):
        @wraps(func)
        async def async_wrapper(*args, **kwargs):
            operation_name = f"{func.__module__}.{func.__name__}"

            # Memory tracking
            if track_usage:
                with memory_optimizer.track_memory_usage(operation_name):
                    if max_memory_mb:
                        with memory_optimizer.memory_limit_context(max_memory_mb):
                            result = await func(*args, **kwargs)
                    else:
                        result = await func(*args, **kwargs)
            else:
                result = await func(*args, **kwargs)

            # Force garbage collection if requested
            if force_gc_after:
                memory_optimizer.force_garbage_collection()

            return result

        @wraps(func)
        def sync_wrapper(*args, **kwargs):
            operation_name = f"{func.__module__}.{func.__name__}"

            # Memory tracking
            if track_usage:
                with memory_optimizer.track_memory_usage(operation_name):
                    if max_memory_mb:
                        with memory_optimizer.memory_limit_context(max_memory_mb):
                            result = func(*args, **kwargs)
                    else:
                        result = func(*args, **kwargs)
            else:
                result = func(*args, **kwargs)

            # Force garbage collection if requested
            if force_gc_after:
                memory_optimizer.force_garbage_collection()

            return result

        if asyncio.iscoroutinefunction(func):
            return async_wrapper
        else:
            return sync_wrapper

    return decorator


# Memory optimization utilities
class LargeDataProcessor:
    """Utility class for processing large datasets with memory optimization."""

    @staticmethod
    def process_large_image_batch(
        image_paths: List[str],
        process_func: Callable,
        batch_size: int = 10,
        max_memory_mb: float = 1000
    ):
        """Process a large batch of images with memory optimization."""
        results = []

        with memory_optimizer.memory_limit_context(max_memory_mb):
            for batch in memory_optimizer.create_chunked_processor(image_paths, batch_size):
                batch_results = []

                for image_path in batch:
                    try:
                        result = process_func(image_path)
                        batch_results.append(result)
                    except Exception as e:
                        logger.error(f"Failed to process image {image_path}: {e}")
                        batch_results.append(None)

                results.extend(batch_results)

                # Log progress
                logger.info(f"Processed {len(results)}/{len(image_paths)} images")

        return results

    @staticmethod
    async def process_large_data_async(
        data: List[Any],
        process_func: Callable,
        batch_size: int = 100,
        max_memory_mb: float = 1000
    ):
        """Process large datasets asynchronously with memory optimization."""
        results = []

        with memory_optimizer.memory_limit_context(max_memory_mb):
            async for batch in memory_optimizer.create_async_chunked_processor(data, batch_size):
                batch_tasks = []

                for item in batch:
                    if asyncio.iscoroutinefunction(process_func):
                        task = process_func(item)
                    else:
                        task = asyncio.create_task(asyncio.to_thread(process_func, item))
                    batch_tasks.append(task)

                # Process batch concurrently
                batch_results = await asyncio.gather(*batch_tasks, return_exceptions=True)

                # Filter out exceptions and add to results
                for result in batch_results:
                    if isinstance(result, Exception):
                        logger.error(f"Batch processing error: {result}")
                        results.append(None)
                    else:
                        results.append(result)

                logger.info(f"Processed {len(results)}/{len(data)} items")

        return results


# Memory monitoring utilities
def get_memory_usage() -> Dict[str, float]:
    """Get current memory usage statistics."""
    memory = psutil.virtual_memory()
    process = psutil.Process()

    return {
        "system_total_mb": memory.total / (1024 * 1024),
        "system_used_mb": memory.used / (1024 * 1024),
        "system_available_mb": memory.available / (1024 * 1024),
        "system_percent": memory.percent,
        "process_mb": process.memory_info().rss / (1024 * 1024),
        "process_percent": process.memory_percent()
    }


def log_memory_usage(label: str = ""):
    """Log current memory usage with optional label."""
    usage = get_memory_usage()
    label_str = f"[{label}] " if label else ""
    logger.info(
        f"{label_str}Memory usage: {usage['process_mb']:.1f}MB process "
        f"({usage['system_percent']:.1f}% system, {usage['system_available_mb']:.0f}MB available)"
    )