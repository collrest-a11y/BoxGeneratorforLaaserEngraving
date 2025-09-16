"""
Optimized database connection and session management with advanced connection pooling.
"""
import logging
import time
from datetime import datetime
from typing import AsyncGenerator, Dict, Any, List
from contextlib import asynccontextmanager

import psutil
from sqlalchemy.ext.asyncio import create_async_engine, AsyncSession, async_sessionmaker
from sqlalchemy.orm import DeclarativeBase
from sqlalchemy.pool import QueuePool
from sqlalchemy import text

from ..core.config import settings

logger = logging.getLogger(__name__)


class Base(DeclarativeBase):
    """Base class for all database models."""
    pass


def get_optimal_pool_settings() -> Dict[str, Any]:
    """Calculate optimal database pool settings based on system resources."""
    try:
        cpu_count = psutil.cpu_count()
        memory_gb = psutil.virtual_memory().total / (1024**3)

        # Conservative approach for connection pooling:
        # - Base pool size: 1.5 connections per CPU core (min 5, max 20)
        # - Max overflow: 0.5 connections per CPU core (min 3, max 10)
        # - Consider available memory for larger pools

        base_pool_size = max(5, min(int(cpu_count * 1.5), 20))
        max_overflow = max(3, min(int(cpu_count * 0.5), 10))

        # Adjust for low-memory systems
        if memory_gb < 4:
            base_pool_size = min(base_pool_size, 8)
            max_overflow = min(max_overflow, 5)
        elif memory_gb > 16:
            base_pool_size = min(base_pool_size + 5, 25)
            max_overflow = min(max_overflow + 2, 12)

        logger.info(f"Calculated optimal pool settings: size={base_pool_size}, overflow={max_overflow} "
                   f"(CPU: {cpu_count}, Memory: {memory_gb:.1f}GB)")

        return {
            "pool_size": base_pool_size,
            "max_overflow": max_overflow,
            "pool_timeout": 30,  # seconds to wait for a connection
            "pool_recycle": 3600,  # 1 hour - recycle connections
            "pool_pre_ping": True,  # validate connections before use
        }
    except Exception as e:
        logger.warning(f"Could not determine optimal pool settings, using defaults: {e}")
        return {
            "pool_size": 10,
            "max_overflow": 5,
            "pool_timeout": 30,
            "pool_recycle": 3600,
            "pool_pre_ping": True,
        }


# Get optimal pool settings
pool_settings = get_optimal_pool_settings()

# Create async engine with optimized connection pooling
optimized_engine = create_async_engine(
    settings.DATABASE_URL,
    echo=settings.DEBUG,
    future=True,
    poolclass=QueuePool,
    pool_size=pool_settings["pool_size"],
    max_overflow=pool_settings["max_overflow"],
    pool_timeout=pool_settings["pool_timeout"],
    pool_recycle=pool_settings["pool_recycle"],
    pool_pre_ping=pool_settings["pool_pre_ping"],
    # Additional performance optimizations
    connect_args={
        "command_timeout": 60,
        "server_settings": {
            "application_name": "laser_engraving_api",
            "jit": "off",  # Disable JIT for faster connection times
        },
    },
)

# Create optimized session factory
OptimizedAsyncSessionLocal = async_sessionmaker(
    optimized_engine,
    class_=AsyncSession,
    expire_on_commit=False,
    autocommit=False,
    autoflush=False,
)


@asynccontextmanager
async def get_optimized_db_session() -> AsyncGenerator[AsyncSession, None]:
    """
    Context manager that provides an optimized database session with
    automatic error handling and connection cleanup.
    """
    session = OptimizedAsyncSessionLocal()
    try:
        yield session
        await session.commit()
    except Exception as e:
        await session.rollback()
        logger.error(f"Database session error: {e}")
        raise
    finally:
        await session.close()


async def get_optimized_db() -> AsyncGenerator[AsyncSession, None]:
    """Dependency that provides an optimized database session."""
    async with get_optimized_db_session() as session:
        yield session


class DatabaseConnectionManager:
    """
    Advanced database connection manager with monitoring and optimization.
    """

    def __init__(self, engine=None):
        self.engine = engine or optimized_engine
        self._connection_stats = {
            "total_connections": 0,
            "active_connections": 0,
            "failed_connections": 0,
            "pool_stats": {}
        }

    async def get_pool_status(self) -> Dict[str, Any]:
        """Get current connection pool status."""
        try:
            pool = self.engine.pool

            return {
                "pool_size": pool.size(),
                "checked_in": pool.checkedin(),
                "checked_out": pool.checkedout(),
                "overflow": pool.overflow(),
                "invalid": pool.invalid(),
                "settings": {
                    "configured_size": pool_settings["pool_size"],
                    "max_overflow": pool_settings["max_overflow"],
                    "timeout": pool_settings["pool_timeout"]
                }
            }
        except Exception as e:
            logger.error(f"Failed to get pool status: {e}")
            return {"error": str(e)}

    async def test_connection(self) -> Dict[str, Any]:
        """Test database connection and measure performance."""
        start_time = time.time()

        try:
            async with get_optimized_db_session() as session:
                result = await session.execute(text("SELECT 1"))
                _ = result.scalar()

            connection_time = time.time() - start_time

            return {
                "success": True,
                "connection_time": connection_time,
                "timestamp": datetime.utcnow().isoformat()
            }
        except Exception as e:
            connection_time = time.time() - start_time

            return {
                "success": False,
                "error": str(e),
                "connection_time": connection_time,
                "timestamp": datetime.utcnow().isoformat()
            }

    async def optimize_pool_settings(self) -> Dict[str, Any]:
        """Dynamically optimize pool settings based on current usage."""
        try:
            pool_status = await self.get_pool_status()

            # Analyze current usage patterns
            checked_out = pool_status.get("checked_out", 0)
            pool_size = pool_status.get("pool_size", 0)
            overflow = pool_status.get("overflow", 0)

            recommendations = []

            # Check if pool is frequently exhausted
            if checked_out >= pool_size * 0.8:
                recommendations.append("Consider increasing pool_size")

            # Check if overflow is frequently used
            if overflow >= pool_settings["max_overflow"] * 0.5:
                recommendations.append("Consider increasing max_overflow")

            # Check for underutilized pool
            if checked_out <= pool_size * 0.2:
                recommendations.append("Pool might be oversized")

            return {
                "current_usage": pool_status,
                "recommendations": recommendations,
                "optimization_needed": len(recommendations) > 0
            }

        except Exception as e:
            logger.error(f"Pool optimization analysis failed: {e}")
            return {"error": str(e)}

    async def monitor_slow_queries(self, threshold_seconds: float = 1.0) -> Dict[str, Any]:
        """Monitor and report slow database queries."""
        try:
            async with get_optimized_db_session() as session:
                # Get slow query statistics from PostgreSQL
                slow_queries_query = text("""
                    SELECT
                        query,
                        calls,
                        total_time,
                        mean_time,
                        max_time,
                        rows
                    FROM pg_stat_statements
                    WHERE mean_time > :threshold
                    ORDER BY mean_time DESC
                    LIMIT 20;
                """)

                result = await session.execute(
                    slow_queries_query,
                    {"threshold": threshold_seconds * 1000}  # Convert to milliseconds
                )
                slow_queries = result.fetchall()

                return {
                    "threshold_seconds": threshold_seconds,
                    "slow_queries_count": len(slow_queries),
                    "slow_queries": [
                        {
                            "query": row.query[:200] + "..." if len(row.query) > 200 else row.query,
                            "calls": row.calls,
                            "total_time_ms": float(row.total_time),
                            "mean_time_ms": float(row.mean_time),
                            "max_time_ms": float(row.max_time),
                            "avg_rows": float(row.rows) / float(row.calls) if row.calls > 0 else 0
                        }
                        for row in slow_queries
                    ]
                }

        except Exception as e:
            logger.warning(f"Slow query monitoring failed (pg_stat_statements may not be available): {e}")
            return {"error": str(e), "available": False}

    async def cleanup_idle_connections(self) -> Dict[str, Any]:
        """Clean up idle database connections."""
        try:
            async with get_optimized_db_session() as session:
                # Terminate idle connections older than 1 hour
                cleanup_query = text("""
                    SELECT pg_terminate_backend(pid)
                    FROM pg_stat_activity
                    WHERE datname = current_database()
                    AND state = 'idle'
                    AND state_change < NOW() - INTERVAL '1 hour'
                    AND pid != pg_backend_pid();
                """)

                result = await session.execute(cleanup_query)
                terminated_count = len(result.fetchall())

                return {
                    "terminated_connections": terminated_count,
                    "timestamp": datetime.utcnow().isoformat()
                }

        except Exception as e:
            logger.error(f"Connection cleanup failed: {e}")
            return {"error": str(e)}


# Global connection manager
db_connection_manager = DatabaseConnectionManager()


# Performance monitoring decorators
def monitor_db_performance(operation_name: str):
    """Decorator to monitor database operation performance."""
    def decorator(func):
        async def wrapper(*args, **kwargs):
            start_time = time.time()

            try:
                result = await func(*args, **kwargs)
                execution_time = time.time() - start_time

                if execution_time > 1.0:  # Log slow operations
                    logger.warning(f"Slow database operation: {operation_name} took {execution_time:.2f}s")

                return result

            except Exception as e:
                execution_time = time.time() - start_time
                logger.error(f"Database operation failed: {operation_name} after {execution_time:.2f}s - {e}")
                raise

        return wrapper
    return decorator


# Optimized batch operations
async def bulk_insert_optimized(session: AsyncSession, model_class, data_list: List[Dict[str, Any]]) -> int:
    """Optimized bulk insert operation."""
    try:
        if not data_list:
            return 0

        # Use bulk_insert_mappings for better performance
        result = await session.execute(
            model_class.__table__.insert(),
            data_list
        )

        return result.rowcount

    except Exception as e:
        logger.error(f"Bulk insert failed: {e}")
        raise


async def bulk_update_optimized(
    session: AsyncSession,
    model_class,
    updates: List[Dict[str, Any]],
    key_field: str = "id"
) -> int:
    """Optimized bulk update operation."""
    try:
        if not updates:
            return 0

        # Use bulk_update_mappings for better performance
        await session.bulk_update_mappings(model_class, updates)

        return len(updates)

    except Exception as e:
        logger.error(f"Bulk update failed: {e}")
        raise


# Connection health check
async def check_database_health() -> Dict[str, Any]:
    """Comprehensive database health check."""
    health_data = {
        "status": "unknown",
        "connection_test": {},
        "pool_status": {},
        "timestamp": datetime.utcnow().isoformat()
    }

    try:
        # Test connection
        health_data["connection_test"] = await db_connection_manager.test_connection()

        # Get pool status
        health_data["pool_status"] = await db_connection_manager.get_pool_status()

        # Determine overall status
        if health_data["connection_test"].get("success"):
            health_data["status"] = "healthy"
        else:
            health_data["status"] = "unhealthy"

    except Exception as e:
        health_data["status"] = "error"
        health_data["error"] = str(e)
        logger.error(f"Database health check failed: {e}")

    return health_data