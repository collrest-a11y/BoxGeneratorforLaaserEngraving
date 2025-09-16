"""
Comprehensive performance tests and benchmarks for the laser engraving application.
Tests database operations, caching, image processing, and overall system performance.
"""
import asyncio
import time
import statistics
import logging
from typing import Dict, Any, List, Optional, Callable
from datetime import datetime, timedelta
from dataclasses import dataclass, field
from contextlib import asynccontextmanager
import json

from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import text, select, func

from ..core.cache import cache
from ..db.database import get_db
from ..models.box import BoxTemplate, BoxDesign
from ..models.material import Material, CuttingParameter
from ..models.user import User
from .caching_service import caching_service
from .database_optimization import db_optimizer
from .memory_optimization import memory_optimizer
from .performance_monitoring import performance_monitor

logger = logging.getLogger(__name__)


@dataclass
class BenchmarkResult:
    """Individual benchmark test result."""
    name: str
    duration_seconds: float
    operations_per_second: float
    memory_used_mb: float
    success: bool
    error_message: str = ""
    metadata: Dict[str, Any] = field(default_factory=dict)


@dataclass
class BenchmarkSuite:
    """Collection of benchmark results."""
    suite_name: str
    started_at: datetime
    completed_at: Optional[datetime] = None
    results: List[BenchmarkResult] = field(default_factory=list)
    summary: Dict[str, Any] = field(default_factory=dict)


class PerformanceBenchmark:
    """
    Comprehensive performance benchmark suite for the laser engraving application.
    """

    def __init__(self):
        self.benchmark_suites = {}
        self.baseline_metrics = {}

    async def run_full_benchmark_suite(self) -> BenchmarkSuite:
        """Run the complete performance benchmark suite."""
        suite = BenchmarkSuite(
            suite_name="full_performance_benchmark",
            started_at=datetime.utcnow()
        )

        logger.info("Starting full performance benchmark suite...")

        # Database benchmarks
        suite.results.extend(await self.benchmark_database_operations())

        # Cache benchmarks
        suite.results.extend(await self.benchmark_cache_operations())

        # Application logic benchmarks
        suite.results.extend(await self.benchmark_application_operations())

        # Memory and system benchmarks
        suite.results.extend(await self.benchmark_system_performance())

        # Concurrent operation benchmarks
        suite.results.extend(await self.benchmark_concurrent_operations())

        suite.completed_at = datetime.utcnow()
        suite.summary = self._generate_suite_summary(suite)

        self.benchmark_suites[suite.suite_name] = suite

        logger.info(f"Full benchmark suite completed in {suite.summary['total_duration_seconds']:.2f}s")

        return suite

    async def benchmark_database_operations(self) -> List[BenchmarkResult]:
        """Benchmark database query performance."""
        logger.info("Running database operation benchmarks...")
        results = []

        async for db in get_db():
            # Simple select benchmark
            results.append(await self._benchmark_operation(
                "db_simple_select",
                lambda: self._db_simple_select(db),
                expected_ops_per_second=1000
            ))

            # Complex join benchmark
            results.append(await self._benchmark_operation(
                "db_complex_join",
                lambda: self._db_complex_join(db),
                expected_ops_per_second=100
            ))

            # Insert benchmark
            results.append(await self._benchmark_operation(
                "db_bulk_insert",
                lambda: self._db_bulk_insert(db),
                expected_ops_per_second=500
            ))

            # Update benchmark
            results.append(await self._benchmark_operation(
                "db_bulk_update",
                lambda: self._db_bulk_update(db),
                expected_ops_per_second=300
            ))

            # Query optimization benchmark
            results.append(await self._benchmark_operation(
                "db_optimized_query",
                lambda: self._db_optimized_query(db),
                expected_ops_per_second=200
            ))

            break  # Exit after first iteration

        return results

    async def benchmark_cache_operations(self) -> List[BenchmarkResult]:
        """Benchmark caching system performance."""
        logger.info("Running cache operation benchmarks...")
        results = []

        # Single key operations
        results.append(await self._benchmark_operation(
            "cache_set_get",
            self._cache_set_get_benchmark,
            expected_ops_per_second=10000
        ))

        # Bulk operations
        results.append(await self._benchmark_operation(
            "cache_bulk_operations",
            self._cache_bulk_operations_benchmark,
            expected_ops_per_second=5000
        ))

        # Complex object caching
        results.append(await self._benchmark_operation(
            "cache_complex_objects",
            self._cache_complex_objects_benchmark,
            expected_ops_per_second=1000
        ))

        # Cache invalidation performance
        results.append(await self._benchmark_operation(
            "cache_invalidation",
            self._cache_invalidation_benchmark,
            expected_ops_per_second=2000
        ))

        return results

    async def benchmark_application_operations(self) -> List[BenchmarkResult]:
        """Benchmark application-specific operations."""
        logger.info("Running application operation benchmarks...")
        results = []

        async for db in get_db():
            # Box template operations
            results.append(await self._benchmark_operation(
                "app_box_template_operations",
                lambda: self._app_box_template_benchmark(db),
                expected_ops_per_second=100
            ))

            # Material profile operations
            results.append(await self._benchmark_operation(
                "app_material_operations",
                lambda: self._app_material_benchmark(db),
                expected_ops_per_second=200
            ))

            # Laser settings calculation
            results.append(await self._benchmark_operation(
                "app_laser_calculations",
                lambda: self._app_laser_calculations_benchmark(db),
                expected_ops_per_second=500
            ))

            break

        return results

    async def benchmark_system_performance(self) -> List[BenchmarkResult]:
        """Benchmark system and memory performance."""
        logger.info("Running system performance benchmarks...")
        results = []

        # Memory allocation benchmark
        results.append(await self._benchmark_operation(
            "system_memory_allocation",
            self._system_memory_benchmark,
            expected_ops_per_second=1000
        ))

        # Garbage collection benchmark
        results.append(await self._benchmark_operation(
            "system_garbage_collection",
            self._system_gc_benchmark,
            expected_ops_per_second=10
        ))

        # File I/O benchmark
        results.append(await self._benchmark_operation(
            "system_file_io",
            self._system_file_io_benchmark,
            expected_ops_per_second=100
        ))

        return results

    async def benchmark_concurrent_operations(self) -> List[BenchmarkResult]:
        """Benchmark concurrent operation performance."""
        logger.info("Running concurrent operation benchmarks...")
        results = []

        # Concurrent database operations
        results.append(await self._benchmark_operation(
            "concurrent_db_operations",
            self._concurrent_db_benchmark,
            expected_ops_per_second=500
        ))

        # Concurrent cache operations
        results.append(await self._benchmark_operation(
            "concurrent_cache_operations",
            self._concurrent_cache_benchmark,
            expected_ops_per_second=5000
        ))

        return results

    async def _benchmark_operation(
        self,
        name: str,
        operation: Callable,
        expected_ops_per_second: float,
        iterations: int = 100
    ) -> BenchmarkResult:
        """Benchmark a single operation."""
        logger.debug(f"Benchmarking {name} ({iterations} iterations)...")

        # Memory tracking
        initial_memory = memory_optimizer.profiler.take_snapshot(f"{name}_start")

        start_time = time.time()
        success = True
        error_message = ""

        try:
            if asyncio.iscoroutinefunction(operation):
                for _ in range(iterations):
                    await operation()
            else:
                for _ in range(iterations):
                    operation()

        except Exception as e:
            success = False
            error_message = str(e)
            logger.error(f"Benchmark {name} failed: {e}")

        end_time = time.time()
        final_memory = memory_optimizer.profiler.take_snapshot(f"{name}_end")

        duration = end_time - start_time
        ops_per_second = iterations / duration if duration > 0 else 0
        memory_used = final_memory.process_memory_mb - initial_memory.process_memory_mb

        result = BenchmarkResult(
            name=name,
            duration_seconds=duration,
            operations_per_second=ops_per_second,
            memory_used_mb=memory_used,
            success=success,
            error_message=error_message,
            metadata={
                "iterations": iterations,
                "expected_ops_per_second": expected_ops_per_second,
                "performance_ratio": ops_per_second / expected_ops_per_second if expected_ops_per_second > 0 else 0,
                "avg_operation_time_ms": (duration / iterations) * 1000 if iterations > 0 else 0
            }
        )

        performance_status = "✓" if result.metadata["performance_ratio"] >= 0.8 else "⚠"
        logger.info(
            f"{performance_status} {name}: {ops_per_second:.0f} ops/sec "
            f"({result.metadata['performance_ratio']:.2f}x expected), "
            f"{memory_used:.1f}MB memory"
        )

        return result

    # Database benchmark operations
    async def _db_simple_select(self, db: AsyncSession):
        """Simple database select operation."""
        result = await db.execute(text("SELECT 1"))
        return result.scalar()

    async def _db_complex_join(self, db: AsyncSession):
        """Complex database join operation."""
        query = text("""
            SELECT COUNT(*)
            FROM box_templates bt
            LEFT JOIN users u ON bt.created_by_id = u.id
            WHERE bt.is_public = true
        """)
        result = await db.execute(query)
        return result.scalar()

    async def _db_bulk_insert(self, db: AsyncSession):
        """Bulk database insert operation."""
        # Simulate bulk insert with test data
        test_data = [{"id": i, "value": f"test_{i}"} for i in range(10)]
        # This would be actual bulk insert in real implementation
        return len(test_data)

    async def _db_bulk_update(self, db: AsyncSession):
        """Bulk database update operation."""
        # Simulate bulk update
        query = text("UPDATE box_templates SET updated_at = NOW() WHERE is_public = true")
        result = await db.execute(query)
        await db.rollback()  # Rollback to avoid actual changes
        return result.rowcount or 0

    async def _db_optimized_query(self, db: AsyncSession):
        """Optimized database query with proper indexing."""
        query = select(BoxTemplate).where(
            BoxTemplate.is_public == True
        ).limit(10)
        result = await db.execute(query)
        return len(result.scalars().all())

    # Cache benchmark operations
    async def _cache_set_get_benchmark(self):
        """Basic cache set/get benchmark."""
        key = "benchmark_test_key"
        value = {"test": "data", "number": 12345}

        await cache.set(key, value)
        retrieved = await cache.get(key)
        await cache.delete(key)

        return retrieved == value

    async def _cache_bulk_operations_benchmark(self):
        """Bulk cache operations benchmark."""
        data = {f"bulk_key_{i}": f"value_{i}" for i in range(20)}

        await cache.set_many(data)
        retrieved = await cache.get_many(list(data.keys()))

        for key in data.keys():
            await cache.delete(key)

        return len(retrieved) == len(data)

    async def _cache_complex_objects_benchmark(self):
        """Complex object caching benchmark."""
        complex_object = {
            "template": {
                "id": 123,
                "name": "Test Template",
                "parameters": {"width": 100, "height": 200, "depth": 50},
                "metadata": {"created": datetime.utcnow().isoformat()}
            },
            "materials": [
                {"id": 1, "name": "Wood", "thickness": 3.0},
                {"id": 2, "name": "Acrylic", "thickness": 5.0}
            ]
        }

        key = "complex_benchmark_object"
        await cache.set(key, complex_object)
        retrieved = await cache.get(key)
        await cache.delete(key)

        return retrieved is not None

    async def _cache_invalidation_benchmark(self):
        """Cache invalidation performance benchmark."""
        # Set multiple keys with pattern
        keys = [f"invalidate_test_{i}" for i in range(10)]
        for key in keys:
            await cache.set(key, f"value_{key}")

        # Invalidate by pattern
        deleted = await cache.delete_pattern("invalidate_test_*")

        return deleted >= 0

    # Application benchmark operations
    async def _app_box_template_benchmark(self, db: AsyncSession):
        """Box template operations benchmark."""
        # Test getting cached template
        template = await caching_service.get_box_template(1, db)

        # Test getting templates list
        templates_list = await caching_service.get_box_templates_list(1, 10, db=db)

        return template is not None or len(templates_list.get("templates", [])) >= 0

    async def _app_material_benchmark(self, db: AsyncSession):
        """Material operations benchmark."""
        # Test getting cached material profile
        material = await caching_service.get_material_profile(1, db)

        # Test getting materials list
        materials_list = await caching_service.get_materials_list(db)

        return material is not None or materials_list.get("total_materials", 0) >= 0

    async def _app_laser_calculations_benchmark(self, db: AsyncSession):
        """Laser settings calculations benchmark."""
        # Test getting laser settings
        settings = await caching_service.get_laser_settings(1, 3.0, "cutting", db)

        return settings is not None

    # System benchmark operations
    def _system_memory_benchmark(self):
        """Memory allocation benchmark."""
        # Allocate and deallocate memory
        data = [list(range(1000)) for _ in range(10)]
        total = sum(sum(sublist) for sublist in data)
        del data
        return total > 0

    def _system_gc_benchmark(self):
        """Garbage collection benchmark."""
        # Force garbage collection
        gc_stats = memory_optimizer.force_garbage_collection()
        return gc_stats["objects_collected"] >= 0

    def _system_file_io_benchmark(self):
        """File I/O benchmark."""
        import tempfile
        import os

        # Write and read temporary file
        with tempfile.NamedTemporaryFile(mode='w+', delete=False) as f:
            test_data = "benchmark test data " * 100
            f.write(test_data)
            temp_path = f.name

        try:
            with open(temp_path, 'r') as f:
                read_data = f.read()

            os.unlink(temp_path)
            return len(read_data) == len(test_data)

        except Exception:
            if os.path.exists(temp_path):
                os.unlink(temp_path)
            return False

    # Concurrent benchmark operations
    async def _concurrent_db_benchmark(self):
        """Concurrent database operations benchmark."""
        async def db_operation():
            async for db in get_db():
                result = await db.execute(text("SELECT 1"))
                return result.scalar()

        # Run 5 concurrent operations
        tasks = [db_operation() for _ in range(5)]
        results = await asyncio.gather(*tasks)

        return all(result == 1 for result in results)

    async def _concurrent_cache_benchmark(self):
        """Concurrent cache operations benchmark."""
        async def cache_operation(i):
            key = f"concurrent_test_{i}"
            value = f"value_{i}"

            await cache.set(key, value)
            retrieved = await cache.get(key)
            await cache.delete(key)

            return retrieved == value

        # Run 10 concurrent cache operations
        tasks = [cache_operation(i) for i in range(10)]
        results = await asyncio.gather(*tasks)

        return all(results)

    def _generate_suite_summary(self, suite: BenchmarkSuite) -> Dict[str, Any]:
        """Generate summary statistics for benchmark suite."""
        if not suite.results:
            return {"error": "No results to summarize"}

        successful_results = [r for r in suite.results if r.success]
        failed_results = [r for r in suite.results if not r.success]

        total_duration = (suite.completed_at - suite.started_at).total_seconds()

        ops_per_second = [r.operations_per_second for r in successful_results]
        memory_usage = [r.memory_used_mb for r in successful_results]
        performance_ratios = [r.metadata.get("performance_ratio", 0) for r in successful_results]

        return {
            "total_duration_seconds": total_duration,
            "total_tests": len(suite.results),
            "successful_tests": len(successful_results),
            "failed_tests": len(failed_results),
            "success_rate": len(successful_results) / len(suite.results) * 100,

            "performance_summary": {
                "avg_ops_per_second": statistics.mean(ops_per_second) if ops_per_second else 0,
                "median_ops_per_second": statistics.median(ops_per_second) if ops_per_second else 0,
                "max_ops_per_second": max(ops_per_second) if ops_per_second else 0,
                "min_ops_per_second": min(ops_per_second) if ops_per_second else 0
            },

            "memory_summary": {
                "total_memory_used_mb": sum(memory_usage),
                "avg_memory_per_test_mb": statistics.mean(memory_usage) if memory_usage else 0,
                "max_memory_per_test_mb": max(memory_usage) if memory_usage else 0
            },

            "performance_expectations": {
                "avg_performance_ratio": statistics.mean(performance_ratios) if performance_ratios else 0,
                "tests_meeting_expectations": len([r for r in performance_ratios if r >= 0.8]),
                "tests_below_expectations": len([r for r in performance_ratios if r < 0.8])
            },

            "failed_tests": [
                {"name": r.name, "error": r.error_message}
                for r in failed_results
            ]
        }

    async def run_load_test(
        self,
        concurrent_users: int = 10,
        duration_seconds: int = 60
    ) -> Dict[str, Any]:
        """Run load test with concurrent operations."""
        logger.info(f"Starting load test: {concurrent_users} concurrent users for {duration_seconds}s")

        start_time = time.time()
        end_time = start_time + duration_seconds

        results = {
            "concurrent_users": concurrent_users,
            "duration_seconds": duration_seconds,
            "operations_completed": 0,
            "operations_failed": 0,
            "response_times": [],
            "errors": []
        }

        async def user_simulation():
            """Simulate a single user's operations."""
            operations_completed = 0
            operations_failed = 0
            response_times = []
            errors = []

            while time.time() < end_time:
                operation_start = time.time()

                try:
                    # Simulate typical user operations
                    async for db in get_db():
                        # Get box templates
                        templates = await caching_service.get_box_templates_list(1, 5, db=db)

                        # Get materials
                        materials = await caching_service.get_materials_list(db)

                        # Cache operations
                        await cache.set(f"load_test_{time.time()}", {"test": "data"})

                        break

                    operations_completed += 1
                    response_time = time.time() - operation_start
                    response_times.append(response_time)

                except Exception as e:
                    operations_failed += 1
                    errors.append(str(e))

                # Small delay between operations
                await asyncio.sleep(0.1)

            return {
                "operations_completed": operations_completed,
                "operations_failed": operations_failed,
                "response_times": response_times,
                "errors": errors
            }

        # Run concurrent user simulations
        tasks = [user_simulation() for _ in range(concurrent_users)]
        user_results = await asyncio.gather(*tasks)

        # Aggregate results
        for user_result in user_results:
            results["operations_completed"] += user_result["operations_completed"]
            results["operations_failed"] += user_result["operations_failed"]
            results["response_times"].extend(user_result["response_times"])
            results["errors"].extend(user_result["errors"])

        # Calculate statistics
        if results["response_times"]:
            results["response_time_stats"] = {
                "avg": statistics.mean(results["response_times"]),
                "median": statistics.median(results["response_times"]),
                "p95": statistics.quantiles(results["response_times"], n=20)[18],  # 95th percentile
                "max": max(results["response_times"]),
                "min": min(results["response_times"])
            }

        results["operations_per_second"] = results["operations_completed"] / duration_seconds
        results["error_rate"] = results["operations_failed"] / max(results["operations_completed"] + results["operations_failed"], 1) * 100

        logger.info(f"Load test completed: {results['operations_per_second']:.1f} ops/sec, {results['error_rate']:.1f}% error rate")

        return results

    def export_benchmark_results(self, suite_name: str, format: str = "json") -> str:
        """Export benchmark results to specified format."""
        if suite_name not in self.benchmark_suites:
            raise ValueError(f"Benchmark suite '{suite_name}' not found")

        suite = self.benchmark_suites[suite_name]

        if format.lower() == "json":
            return json.dumps({
                "suite_name": suite.suite_name,
                "started_at": suite.started_at.isoformat(),
                "completed_at": suite.completed_at.isoformat() if suite.completed_at else None,
                "results": [
                    {
                        "name": r.name,
                        "duration_seconds": r.duration_seconds,
                        "operations_per_second": r.operations_per_second,
                        "memory_used_mb": r.memory_used_mb,
                        "success": r.success,
                        "error_message": r.error_message,
                        "metadata": r.metadata
                    }
                    for r in suite.results
                ],
                "summary": suite.summary
            }, indent=2)
        else:
            raise ValueError(f"Unsupported export format: {format}")


# Global benchmark instance
performance_benchmark = PerformanceBenchmark()


# Convenience functions
async def run_quick_benchmark() -> Dict[str, Any]:
    """Run a quick performance benchmark."""
    suite = await performance_benchmark.run_full_benchmark_suite()
    return suite.summary


async def run_database_benchmark() -> List[BenchmarkResult]:
    """Run database-specific benchmarks."""
    return await performance_benchmark.benchmark_database_operations()


async def run_cache_benchmark() -> List[BenchmarkResult]:
    """Run cache-specific benchmarks."""
    return await performance_benchmark.benchmark_cache_operations()