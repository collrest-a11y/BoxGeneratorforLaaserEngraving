"""
Database optimization service with indexing strategies, query optimization,
and performance monitoring for the laser engraving application.
"""
import logging
from typing import Dict, Any, List, Optional, Tuple
from datetime import datetime, timedelta
import asyncio
from sqlalchemy.ext.asyncio import AsyncSession, create_async_engine
from sqlalchemy import text, inspect, Index, select, func
from sqlalchemy.engine import Engine
from sqlalchemy.pool import QueuePool
from contextlib import asynccontextmanager
import psutil
import time

from ..core.config import settings
from ..db.database import get_db, engine
from ..models.base import BaseModel
from ..models.box import BoxTemplate, BoxDesign, BoxFile
from ..models.material import Material, CuttingParameter, EngravingParameter
from ..models.user import User

logger = logging.getLogger(__name__)


class DatabaseOptimizer:
    """
    Database optimization service that provides query optimization,
    indexing strategies, and performance monitoring.
    """

    def __init__(self):
        self.query_cache = {}
        self.slow_query_threshold = 1.0  # seconds
        self.slow_queries = []
        self.performance_stats = {}

    async def analyze_table_performance(self, db: AsyncSession) -> Dict[str, Any]:
        """Analyze table sizes, indexes, and query performance."""
        try:
            # Get table sizes
            table_stats_query = text("""
                SELECT
                    schemaname,
                    tablename,
                    attname,
                    n_distinct,
                    correlation,
                    most_common_vals,
                    most_common_freqs
                FROM pg_stats
                WHERE schemaname = 'public'
                ORDER BY tablename, attname;
            """)

            table_size_query = text("""
                SELECT
                    tablename,
                    pg_size_pretty(pg_total_relation_size(schemaname||'.'||tablename)) as total_size,
                    pg_size_pretty(pg_relation_size(schemaname||'.'||tablename)) as table_size,
                    pg_total_relation_size(schemaname||'.'||tablename) as total_bytes
                FROM pg_tables
                WHERE schemaname = 'public'
                ORDER BY pg_total_relation_size(schemaname||'.'||tablename) DESC;
            """)

            # Get index usage statistics
            index_stats_query = text("""
                SELECT
                    schemaname,
                    tablename,
                    indexname,
                    idx_scan,
                    idx_tup_read,
                    idx_tup_fetch
                FROM pg_stat_user_indexes
                ORDER BY idx_scan DESC;
            """)

            # Execute queries
            stats_result = await db.execute(table_stats_query)
            stats_data = stats_result.fetchall()

            size_result = await db.execute(table_size_query)
            size_data = size_result.fetchall()

            index_result = await db.execute(index_stats_query)
            index_data = index_result.fetchall()

            # Process results
            table_analysis = {}
            for row in size_data:
                table_name = row.tablename
                table_analysis[table_name] = {
                    "total_size": row.total_size,
                    "table_size": row.table_size,
                    "total_bytes": row.total_bytes,
                    "columns": {},
                    "indexes": []
                }

            # Add column statistics
            for row in stats_data:
                table_name = row.tablename
                if table_name in table_analysis:
                    table_analysis[table_name]["columns"][row.attname] = {
                        "n_distinct": row.n_distinct,
                        "correlation": row.correlation,
                        "most_common_vals": row.most_common_vals[:5] if row.most_common_vals else [],
                        "most_common_freqs": row.most_common_freqs[:5] if row.most_common_freqs else []
                    }

            # Add index statistics
            for row in index_data:
                table_name = row.tablename
                if table_name in table_analysis:
                    table_analysis[table_name]["indexes"].append({
                        "name": row.indexname,
                        "scans": row.idx_scan,
                        "tuples_read": row.idx_tup_read,
                        "tuples_fetched": row.idx_tup_fetch
                    })

            return table_analysis

        except Exception as e:
            logger.error(f"Table analysis failed: {e}")
            return {}

    async def suggest_indexes(self, db: AsyncSession) -> Dict[str, List[str]]:
        """Analyze query patterns and suggest optimal indexes."""
        suggestions = {
            "box_templates": [
                "CREATE INDEX CONCURRENTLY idx_box_templates_category_public ON box_templates(category, is_public) WHERE is_public = true;",
                "CREATE INDEX CONCURRENTLY idx_box_templates_created_by_public ON box_templates(created_by_id) WHERE is_public = true;",
                "CREATE INDEX CONCURRENTLY idx_box_templates_search ON box_templates USING gin(to_tsvector('english', name || ' ' || COALESCE(description, '')));"
            ],
            "box_designs": [
                "CREATE INDEX CONCURRENTLY idx_box_designs_user_project ON box_designs(created_by_id, project_id);",
                "CREATE INDEX CONCURRENTLY idx_box_designs_template_active ON box_designs(template_id) WHERE template_id IS NOT NULL;",
                "CREATE INDEX CONCURRENTLY idx_box_designs_dimensions ON box_designs(length, width, height, thickness);",
                "CREATE INDEX CONCURRENTLY idx_box_designs_created_at_desc ON box_designs(created_at DESC);"
            ],
            "materials": [
                "CREATE INDEX CONCURRENTLY idx_materials_category_active ON materials(category, is_active) WHERE is_active = true;",
                "CREATE INDEX CONCURRENTLY idx_materials_thickness_range ON materials(thickness_min, thickness_max) WHERE thickness_min IS NOT NULL AND thickness_max IS NOT NULL;",
                "CREATE INDEX CONCURRENTLY idx_materials_search ON materials USING gin(to_tsvector('english', name || ' ' || COALESCE(description, '')));"
            ],
            "cutting_parameters": [
                "CREATE INDEX CONCURRENTLY idx_cutting_params_material_thickness_optimized ON cutting_parameters(material_id, thickness_min, thickness_max, optimized_for);",
                "CREATE INDEX CONCURRENTLY idx_cutting_params_performance ON cutting_parameters(material_id, cut_speed_rating DESC, edge_quality);"
            ],
            "engraving_parameters": [
                "CREATE INDEX CONCURRENTLY idx_engraving_params_material_depth_quality ON engraving_parameters(material_id, depth_target, surface_finish);",
                "CREATE INDEX CONCURRENTLY idx_engraving_params_lookup ON engraving_parameters(material_id, depth_target, line_spacing);"
            ],
            "users": [
                "CREATE INDEX CONCURRENTLY idx_users_email_active ON users(email) WHERE is_active = true;",
                "CREATE INDEX CONCURRENTLY idx_users_username_active ON users(username) WHERE is_active = true;",
                "CREATE INDEX CONCURRENTLY idx_users_created_at ON users(created_at DESC);"
            ]
        }

        # Check which indexes already exist
        existing_indexes_query = text("""
            SELECT indexname, tablename, indexdef
            FROM pg_indexes
            WHERE schemaname = 'public'
        """)

        result = await db.execute(existing_indexes_query)
        existing_indexes = {row.indexname: row.indexdef for row in result.fetchall()}

        # Filter out existing indexes
        filtered_suggestions = {}
        for table, index_list in suggestions.items():
            filtered_list = []
            for index_sql in index_list:
                # Extract index name from SQL (simple parsing)
                if "idx_" in index_sql:
                    index_name = index_sql.split("idx_")[1].split(" ")[0]
                    full_index_name = f"idx_{index_name}"
                    if full_index_name not in existing_indexes:
                        filtered_list.append(index_sql)
                else:
                    filtered_list.append(index_sql)

            if filtered_list:
                filtered_suggestions[table] = filtered_list

        return filtered_suggestions

    async def create_recommended_indexes(self, db: AsyncSession, table_name: Optional[str] = None) -> Dict[str, Any]:
        """Create recommended indexes for optimal performance."""
        suggestions = await self.suggest_indexes(db)
        results = {"created": [], "failed": [], "skipped": []}

        tables_to_process = [table_name] if table_name else suggestions.keys()

        for table in tables_to_process:
            if table not in suggestions:
                continue

            for index_sql in suggestions[table]:
                try:
                    logger.info(f"Creating index: {index_sql}")
                    await db.execute(text(index_sql))
                    await db.commit()
                    results["created"].append(index_sql)

                except Exception as e:
                    logger.error(f"Failed to create index: {e}")
                    results["failed"].append({"sql": index_sql, "error": str(e)})
                    await db.rollback()

        return results

    @asynccontextmanager
    async def query_profiler(self, query_name: str, db: AsyncSession):
        """Context manager for profiling database queries."""
        start_time = time.time()
        query_start = datetime.utcnow()

        try:
            yield
        finally:
            end_time = time.time()
            execution_time = end_time - start_time

            query_info = {
                "name": query_name,
                "execution_time": execution_time,
                "timestamp": query_start,
                "slow": execution_time > self.slow_query_threshold
            }

            if query_info["slow"]:
                self.slow_queries.append(query_info)
                logger.warning(f"Slow query detected: {query_name} took {execution_time:.2f}s")

            # Update performance stats
            if query_name not in self.performance_stats:
                self.performance_stats[query_name] = {
                    "count": 0,
                    "total_time": 0.0,
                    "avg_time": 0.0,
                    "min_time": float('inf'),
                    "max_time": 0.0
                }

            stats = self.performance_stats[query_name]
            stats["count"] += 1
            stats["total_time"] += execution_time
            stats["avg_time"] = stats["total_time"] / stats["count"]
            stats["min_time"] = min(stats["min_time"], execution_time)
            stats["max_time"] = max(stats["max_time"], execution_time)

    async def optimize_query_plan(self, query: str, db: AsyncSession) -> Dict[str, Any]:
        """Analyze query execution plan and provide optimization suggestions."""
        try:
            # Get execution plan
            explain_query = text(f"EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON) {query}")
            result = await db.execute(explain_query)
            plan_data = result.scalar()

            if not plan_data:
                return {"error": "Could not get execution plan"}

            plan = plan_data[0]["Plan"]

            # Analyze plan for optimization opportunities
            analysis = {
                "execution_time": plan.get("Actual Total Time", 0),
                "planning_time": plan_data[0].get("Planning Time", 0),
                "total_cost": plan.get("Total Cost", 0),
                "rows_returned": plan.get("Actual Rows", 0),
                "node_type": plan.get("Node Type"),
                "suggestions": []
            }

            # Check for common issues
            if "Seq Scan" in str(plan) and analysis["execution_time"] > 100:
                analysis["suggestions"].append("Consider adding indexes for sequential scans")

            if "Sort" in str(plan) and plan.get("Sort Method") == "external merge":
                analysis["suggestions"].append("Increase work_mem for large sorts")

            if analysis["planning_time"] > 10:
                analysis["suggestions"].append("Query planning is expensive - consider simpler query structure")

            # Check buffer usage
            if "Shared Hit Blocks" in str(plan):
                hit_blocks = self._extract_buffer_stats(plan, "Shared Hit Blocks")
                read_blocks = self._extract_buffer_stats(plan, "Shared Read Blocks")

                if read_blocks and hit_blocks:
                    hit_ratio = hit_blocks / (hit_blocks + read_blocks)
                    if hit_ratio < 0.9:
                        analysis["suggestions"].append(f"Low buffer hit ratio ({hit_ratio:.2f}) - consider increasing shared_buffers")

            return analysis

        except Exception as e:
            logger.error(f"Query plan analysis failed: {e}")
            return {"error": str(e)}

    def _extract_buffer_stats(self, plan: Dict, stat_name: str) -> Optional[int]:
        """Extract buffer statistics from execution plan recursively."""
        if isinstance(plan, dict):
            if stat_name in plan:
                return plan[stat_name]

            for key, value in plan.items():
                result = self._extract_buffer_stats(value, stat_name)
                if result is not None:
                    return result

        elif isinstance(plan, list):
            for item in plan:
                result = self._extract_buffer_stats(item, stat_name)
                if result is not None:
                    return result

        return None

    async def get_database_health_metrics(self, db: AsyncSession) -> Dict[str, Any]:
        """Get comprehensive database health and performance metrics."""
        try:
            # Connection and activity stats
            activity_query = text("""
                SELECT
                    state,
                    COUNT(*) as count
                FROM pg_stat_activity
                WHERE datname = current_database()
                GROUP BY state;
            """)

            # Database size
            size_query = text("""
                SELECT
                    pg_size_pretty(pg_database_size(current_database())) as database_size,
                    pg_database_size(current_database()) as database_bytes
            """)

            # Cache hit ratio
            cache_query = text("""
                SELECT
                    sum(heap_blks_hit) / (sum(heap_blks_hit) + sum(heap_blks_read)) as buffer_hit_ratio,
                    sum(idx_blks_hit) / (sum(idx_blks_hit) + sum(idx_blks_read)) as index_hit_ratio
                FROM pg_statio_user_tables;
            """)

            # Lock information
            locks_query = text("""
                SELECT
                    mode,
                    COUNT(*) as count
                FROM pg_locks
                WHERE database = (SELECT oid FROM pg_database WHERE datname = current_database())
                GROUP BY mode;
            """)

            # Execute all queries
            activity_result = await db.execute(activity_query)
            size_result = await db.execute(size_query)
            cache_result = await db.execute(cache_query)
            locks_result = await db.execute(locks_query)

            # Process results
            activity_stats = {row.state or "unknown": row.count for row in activity_result.fetchall()}
            size_info = size_result.fetchone()
            cache_info = cache_result.fetchone()
            lock_stats = {row.mode: row.count for row in locks_result.fetchall()}

            return {
                "database_size": size_info.database_size if size_info else "unknown",
                "database_bytes": size_info.database_bytes if size_info else 0,
                "connections": activity_stats,
                "buffer_hit_ratio": float(cache_info.buffer_hit_ratio or 0) if cache_info else 0,
                "index_hit_ratio": float(cache_info.index_hit_ratio or 0) if cache_info else 0,
                "locks": lock_stats,
                "slow_queries_count": len(self.slow_queries),
                "performance_stats": self.performance_stats
            }

        except Exception as e:
            logger.error(f"Health metrics collection failed: {e}")
            return {"error": str(e)}

    async def optimize_connection_pool(self) -> Dict[str, Any]:
        """Optimize database connection pool settings."""
        try:
            # Get system resources
            cpu_count = psutil.cpu_count()
            memory_gb = psutil.virtual_memory().total / (1024**3)

            # Calculate optimal pool sizes
            # Conservative approach: 2 connections per CPU core, max 20
            optimal_pool_size = min(cpu_count * 2, 20)
            optimal_max_overflow = min(cpu_count, 10)

            current_engine = engine
            current_pool = current_engine.pool

            recommendations = {
                "current_pool_size": getattr(current_pool, "size", "unknown"),
                "current_max_overflow": getattr(current_pool, "max_overflow", "unknown"),
                "recommended_pool_size": optimal_pool_size,
                "recommended_max_overflow": optimal_max_overflow,
                "system_info": {
                    "cpu_cores": cpu_count,
                    "memory_gb": round(memory_gb, 1)
                }
            }

            # Check if current settings are optimal
            if hasattr(current_pool, "size"):
                current_size = current_pool.size()
                if current_size != optimal_pool_size:
                    recommendations["needs_optimization"] = True
                    recommendations["optimization_reason"] = f"Current pool size ({current_size}) doesn't match optimal ({optimal_pool_size})"
                else:
                    recommendations["needs_optimization"] = False

            return recommendations

        except Exception as e:
            logger.error(f"Connection pool optimization failed: {e}")
            return {"error": str(e)}

    async def vacuum_analyze_tables(self, db: AsyncSession, table_names: Optional[List[str]] = None) -> Dict[str, Any]:
        """Perform VACUUM ANALYZE on specified tables or all tables."""
        results = {"success": [], "failed": []}

        try:
            if table_names is None:
                # Get all user tables
                tables_query = text("""
                    SELECT tablename
                    FROM pg_tables
                    WHERE schemaname = 'public';
                """)
                result = await db.execute(tables_query)
                table_names = [row.tablename for row in result.fetchall()]

            for table_name in table_names:
                try:
                    # VACUUM ANALYZE cannot be run in a transaction
                    await db.commit()  # Commit any pending transactions
                    vacuum_query = text(f"VACUUM ANALYZE {table_name}")
                    await db.execute(vacuum_query)
                    results["success"].append(table_name)
                    logger.info(f"VACUUM ANALYZE completed for {table_name}")

                except Exception as e:
                    logger.error(f"VACUUM ANALYZE failed for {table_name}: {e}")
                    results["failed"].append({"table": table_name, "error": str(e)})

        except Exception as e:
            logger.error(f"VACUUM ANALYZE operation failed: {e}")
            results["error"] = str(e)

        return results

    def get_performance_summary(self) -> Dict[str, Any]:
        """Get summary of query performance statistics."""
        if not self.performance_stats:
            return {"message": "No performance data available"}

        # Find slowest queries
        sorted_queries = sorted(
            self.performance_stats.items(),
            key=lambda x: x[1]["avg_time"],
            reverse=True
        )

        return {
            "total_queries_tracked": len(self.performance_stats),
            "slow_queries_count": len(self.slow_queries),
            "slowest_queries": [
                {
                    "name": name,
                    "avg_time": stats["avg_time"],
                    "max_time": stats["max_time"],
                    "count": stats["count"]
                }
                for name, stats in sorted_queries[:10]
            ],
            "recent_slow_queries": [
                {
                    "name": query["name"],
                    "execution_time": query["execution_time"],
                    "timestamp": query["timestamp"].isoformat()
                }
                for query in self.slow_queries[-10:]
            ]
        }

    def clear_performance_stats(self):
        """Clear accumulated performance statistics."""
        self.performance_stats.clear()
        self.slow_queries.clear()
        logger.info("Performance statistics cleared")


# Global database optimizer instance
db_optimizer = DatabaseOptimizer()


# Decorators for automatic query profiling
def profile_query(query_name: str):
    """Decorator for profiling database query performance."""
    def decorator(func):
        async def wrapper(*args, **kwargs):
            # Find AsyncSession in arguments
            db_session = None
            for arg in args:
                if isinstance(arg, AsyncSession):
                    db_session = arg
                    break

            if not db_session:
                # Try to find in kwargs
                db_session = kwargs.get('db')

            if db_session:
                async with db_optimizer.query_profiler(query_name, db_session):
                    return await func(*args, **kwargs)
            else:
                return await func(*args, **kwargs)

        return wrapper
    return decorator


# Optimized query functions
@profile_query("get_popular_box_templates")
async def get_popular_box_templates(db: AsyncSession, limit: int = 10) -> List[Dict[str, Any]]:
    """Get most popular box templates with optimized query."""
    query = select(BoxTemplate)\
        .where(BoxTemplate.is_public == True)\
        .order_by(BoxTemplate.created_at.desc())\
        .limit(limit)

    result = await db.execute(query)
    templates = result.scalars().all()

    return [
        {
            "id": template.id,
            "name": template.name,
            "category": template.category,
            "created_at": template.created_at
        }
        for template in templates
    ]


@profile_query("get_material_parameters_optimized")
async def get_material_parameters_optimized(
    db: AsyncSession,
    material_id: int,
    thickness: float
) -> Optional[Dict[str, Any]]:
    """Get material cutting parameters with optimized query."""
    # Use index on material_id and thickness range
    query = select(CuttingParameter)\
        .where(CuttingParameter.material_id == material_id)\
        .where(CuttingParameter.thickness_min <= thickness)\
        .where(CuttingParameter.thickness_max >= thickness)\
        .order_by(CuttingParameter.cut_speed_rating.desc())\
        .limit(1)

    result = await db.execute(query)
    param = result.scalar_one_or_none()

    if param:
        return {
            "power_percent": param.power_percent,
            "speed_mm_min": param.speed_mm_min,
            "passes": param.passes,
            "kerf_width": param.kerf_width
        }

    return None