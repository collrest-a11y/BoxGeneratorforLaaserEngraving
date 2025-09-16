"""
Application-level caching service for frequently accessed data.
Implements intelligent caching strategies for box templates, material profiles,
and other performance-critical data.
"""
import logging
from typing import Optional, Dict, Any, List
from datetime import timedelta, datetime
import json
import hashlib
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, text
from sqlalchemy.orm import selectinload

from ..core.cache import cache, CacheKeys, cached
from ..models.box import BoxTemplate, BoxDesign
from ..models.material import Material, CuttingParameter, EngravingParameter
from ..models.user import User
from ..db.database import get_db

logger = logging.getLogger(__name__)


class CachingService:
    """
    High-level caching service that implements intelligent caching strategies
    for frequently accessed application data.
    """

    def __init__(self):
        self.default_ttl = timedelta(hours=1)
        self.long_ttl = timedelta(hours=24)
        self.short_ttl = timedelta(minutes=15)

    async def get_or_set_cache(
        self,
        key: str,
        fetch_func: callable,
        ttl: Optional[timedelta] = None,
        force_refresh: bool = False
    ) -> Any:
        """Generic cache-or-fetch pattern."""
        if not force_refresh:
            cached_value = await cache.get(key)
            if cached_value is not None:
                return cached_value

        # Fetch fresh data
        fresh_value = await fetch_func()
        if fresh_value is not None:
            await cache.set(key, fresh_value, ttl or self.default_ttl)

        return fresh_value

    # Box Template Caching
    async def get_box_template(self, template_id: int, db: AsyncSession) -> Optional[Dict[str, Any]]:
        """Get cached box template with parameters."""
        cache_key = CacheKeys.format_key(CacheKeys.BOX_TEMPLATE, template_id=template_id)

        async def fetch_template():
            result = await db.execute(
                select(BoxTemplate)
                .options(selectinload(BoxTemplate.created_by))
                .where(BoxTemplate.id == template_id)
            )
            template = result.scalar_one_or_none()

            if template:
                return {
                    "id": template.id,
                    "name": template.name,
                    "description": template.description,
                    "category": template.category,
                    "parameters": template.parameters,
                    "joint_config": template.joint_config,
                    "is_public": template.is_public,
                    "created_by_id": template.created_by_id,
                    "created_by_name": template.created_by.username if template.created_by else None,
                    "created_at": template.created_at.isoformat() if template.created_at else None,
                    "updated_at": template.updated_at.isoformat() if template.updated_at else None
                }
            return None

        return await self.get_or_set_cache(cache_key, fetch_template, self.long_ttl)

    async def get_box_templates_list(
        self,
        page: int = 1,
        size: int = 20,
        category: Optional[str] = None,
        db: Optional[AsyncSession] = None
    ) -> Dict[str, Any]:
        """Get cached paginated list of box templates."""
        # Create cache key that includes pagination and filters
        cache_params = f"page:{page}_size:{size}_category:{category or 'all'}"
        cache_key = f"box:templates:list:{cache_params}"

        async def fetch_templates():
            if not db:
                return {"templates": [], "total": 0, "page": page, "size": size}

            # Build query
            query = select(BoxTemplate).where(BoxTemplate.is_public == True)
            count_query = select(text("count(*)")).select_from(BoxTemplate).where(BoxTemplate.is_public == True)

            if category:
                query = query.where(BoxTemplate.category == category)
                count_query = count_query.where(BoxTemplate.category == category)

            query = query.options(selectinload(BoxTemplate.created_by))
            query = query.offset((page - 1) * size).limit(size)

            # Execute queries
            result = await db.execute(query)
            templates = result.scalars().all()

            count_result = await db.execute(count_query)
            total = count_result.scalar() or 0

            # Format response
            templates_data = []
            for template in templates:
                templates_data.append({
                    "id": template.id,
                    "name": template.name,
                    "description": template.description,
                    "category": template.category,
                    "created_by_name": template.created_by.username if template.created_by else "System",
                    "created_at": template.created_at.isoformat() if template.created_at else None,
                    "parameter_count": len(template.parameters) if template.parameters else 0
                })

            return {
                "templates": templates_data,
                "total": total,
                "page": page,
                "size": size,
                "pages": (total + size - 1) // size
            }

        return await self.get_or_set_cache(cache_key, fetch_templates, self.default_ttl)

    async def invalidate_box_template_cache(self, template_id: Optional[int] = None):
        """Invalidate box template cache entries."""
        if template_id:
            # Invalidate specific template
            cache_key = CacheKeys.format_key(CacheKeys.BOX_TEMPLATE, template_id=template_id)
            await cache.delete(cache_key)

        # Invalidate template lists
        await cache.delete_pattern("box:templates:list:*")

    # Material Profile Caching
    async def get_material_profile(self, material_id: int, db: AsyncSession) -> Optional[Dict[str, Any]]:
        """Get cached material profile with laser parameters."""
        cache_key = CacheKeys.format_key(CacheKeys.MATERIAL_PROFILE, material_id=material_id)

        async def fetch_material():
            result = await db.execute(
                select(Material)
                .options(
                    selectinload(Material.cutting_parameters),
                    selectinload(Material.engraving_parameters)
                )
                .where(Material.id == material_id)
                .where(Material.is_active == True)
            )
            material = result.scalar_one_or_none()

            if material:
                return {
                    "id": material.id,
                    "name": material.name,
                    "category": material.category,
                    "description": material.description,
                    "properties": {
                        "density": material.density,
                        "melting_point": material.melting_point,
                        "thermal_conductivity": material.thermal_conductivity,
                        "specific_heat": material.specific_heat,
                        "absorption_coefficient": material.absorption_coefficient,
                        "reflectivity": material.reflectivity,
                        "vaporization_temperature": material.vaporization_temperature
                    },
                    "thickness_range": {
                        "min": material.thickness_min,
                        "max": material.thickness_max
                    },
                    "safety": {
                        "toxic_fumes": material.toxic_fumes,
                        "requires_ventilation": material.requires_ventilation,
                        "fire_risk": material.fire_risk
                    },
                    "cutting_parameters": [
                        {
                            "id": param.id,
                            "thickness_min": param.thickness_min,
                            "thickness_max": param.thickness_max,
                            "power_percent": param.power_percent,
                            "speed_mm_min": param.speed_mm_min,
                            "passes": param.passes,
                            "kerf_width": param.kerf_width,
                            "kerf_compensation": param.kerf_compensation,
                            "edge_quality": param.edge_quality,
                            "optimized_for": param.optimized_for
                        } for param in material.cutting_parameters
                    ],
                    "engraving_parameters": [
                        {
                            "id": param.id,
                            "depth_target": param.depth_target,
                            "power_percent": param.power_percent,
                            "speed_mm_min": param.speed_mm_min,
                            "passes": param.passes,
                            "line_spacing": param.line_spacing,
                            "surface_finish": param.surface_finish,
                            "contrast_level": param.contrast_level
                        } for param in material.engraving_parameters
                    ],
                    "updated_at": material.updated_at.isoformat() if material.updated_at else None
                }
            return None

        return await self.get_or_set_cache(cache_key, fetch_material, self.long_ttl)

    async def get_materials_list(self, db: AsyncSession) -> Dict[str, Any]:
        """Get cached list of all active materials."""
        cache_key = CacheKeys.MATERIAL_PROFILES_LIST

        async def fetch_materials():
            result = await db.execute(
                select(Material)
                .where(Material.is_active == True)
                .order_by(Material.category, Material.name)
            )
            materials = result.scalars().all()

            # Group by category
            by_category = {}
            for material in materials:
                category = material.category
                if category not in by_category:
                    by_category[category] = []

                by_category[category].append({
                    "id": material.id,
                    "name": material.name,
                    "description": material.description,
                    "thickness_range": {
                        "min": material.thickness_min,
                        "max": material.thickness_max
                    },
                    "safety": {
                        "toxic_fumes": material.toxic_fumes,
                        "fire_risk": material.fire_risk
                    }
                })

            return {
                "categories": by_category,
                "total_materials": len(materials),
                "cached_at": datetime.utcnow().isoformat()
            }

        return await self.get_or_set_cache(cache_key, fetch_materials, self.long_ttl)

    async def get_laser_settings(
        self,
        material_id: int,
        thickness: float,
        operation: str,  # 'cutting' or 'engraving'
        db: AsyncSession
    ) -> Optional[Dict[str, Any]]:
        """Get cached laser settings for specific material and thickness."""
        cache_key = CacheKeys.format_key(
            CacheKeys.LASER_SETTINGS,
            material_id=material_id,
            thickness=thickness
        )
        cache_key += f":{operation}"

        async def fetch_settings():
            if operation == "cutting":
                result = await db.execute(
                    select(CuttingParameter)
                    .where(CuttingParameter.material_id == material_id)
                    .where(CuttingParameter.thickness_min <= thickness)
                    .where(CuttingParameter.thickness_max >= thickness)
                    .order_by(CuttingParameter.cut_speed_rating.desc())
                    .limit(1)
                )
                param = result.scalar_one_or_none()

                if param:
                    return {
                        "operation": "cutting",
                        "power_percent": param.power_percent,
                        "speed_mm_min": param.speed_mm_min,
                        "passes": param.passes,
                        "kerf_width": param.kerf_width,
                        "kerf_compensation": param.kerf_compensation,
                        "edge_quality": param.edge_quality,
                        "air_assist": param.air_assist,
                        "pulse_frequency": param.pulse_frequency,
                        "duty_cycle": param.duty_cycle,
                        "optimized_for": param.optimized_for
                    }

            elif operation == "engraving":
                result = await db.execute(
                    select(EngravingParameter)
                    .where(EngravingParameter.material_id == material_id)
                    .order_by(EngravingParameter.depth_target)
                    .limit(1)
                )
                param = result.scalar_one_or_none()

                if param:
                    return {
                        "operation": "engraving",
                        "power_percent": param.power_percent,
                        "speed_mm_min": param.speed_mm_min,
                        "passes": param.passes,
                        "depth_target": param.depth_target,
                        "line_spacing": param.line_spacing,
                        "surface_finish": param.surface_finish,
                        "contrast_level": param.contrast_level,
                        "raster_angle": param.raster_angle,
                        "bidirectional": param.bidirectional,
                        "pulse_frequency": param.pulse_frequency,
                        "duty_cycle": param.duty_cycle
                    }

            return None

        return await self.get_or_set_cache(cache_key, fetch_settings, self.default_ttl)

    async def invalidate_material_cache(self, material_id: Optional[int] = None):
        """Invalidate material cache entries."""
        if material_id:
            # Invalidate specific material
            cache_key = CacheKeys.format_key(CacheKeys.MATERIAL_PROFILE, material_id=material_id)
            await cache.delete(cache_key)

            # Invalidate laser settings for this material
            await cache.delete_pattern(f"laser:settings:{material_id}:*")

        # Invalidate materials list
        await cache.delete(CacheKeys.MATERIAL_PROFILES_LIST)

    # User Data Caching
    async def get_user_projects(self, user_id: int, db: AsyncSession) -> Dict[str, Any]:
        """Get cached user projects list."""
        cache_key = CacheKeys.format_key(CacheKeys.USER_PROJECTS, user_id=user_id)

        async def fetch_projects():
            # This would fetch from projects table when it's available
            # For now return empty structure
            return {
                "projects": [],
                "total": 0,
                "cached_at": datetime.utcnow().isoformat()
            }

        return await self.get_or_set_cache(cache_key, fetch_projects, self.default_ttl)

    async def invalidate_user_cache(self, user_id: int):
        """Invalidate user-specific cache entries."""
        patterns = [
            f"user:*:{user_id}",
            f"user:projects:{user_id}"
        ]

        for pattern in patterns:
            await cache.delete_pattern(pattern)

    # Image Processing Result Caching
    async def cache_image_processing_result(
        self,
        file_id: str,
        transform_type: str,
        result_data: Dict[str, Any],
        ttl: Optional[timedelta] = None
    ):
        """Cache image processing results."""
        cache_key = CacheKeys.format_key(
            CacheKeys.IMAGE_PROCESSING_RESULT,
            file_id=file_id,
            transform=transform_type
        )

        await cache.set(cache_key, result_data, ttl or self.long_ttl)

    async def get_cached_image_result(self, file_id: str, transform_type: str) -> Optional[Dict[str, Any]]:
        """Get cached image processing result."""
        cache_key = CacheKeys.format_key(
            CacheKeys.IMAGE_PROCESSING_RESULT,
            file_id=file_id,
            transform=transform_type
        )

        return await cache.get(cache_key)

    async def invalidate_image_cache(self, file_id: str):
        """Invalidate all cached results for a file."""
        pattern = f"image:result:{file_id}:*"
        await cache.delete_pattern(pattern)

    # Performance Metrics and Statistics
    async def get_cache_stats(self) -> Dict[str, Any]:
        """Get comprehensive cache performance statistics."""
        redis_stats = await cache.get_stats()
        health = await cache.health_check()

        return {
            "redis_stats": redis_stats,
            "health": health,
            "cache_patterns": {
                "box_templates": await self._count_pattern("box:template:*"),
                "materials": await self._count_pattern("material:*"),
                "user_data": await self._count_pattern("user:*"),
                "image_results": await self._count_pattern("image:result:*"),
                "laser_settings": await self._count_pattern("laser:settings:*")
            }
        }

    async def _count_pattern(self, pattern: str) -> int:
        """Count keys matching pattern."""
        try:
            async with cache.get_client() as client:
                keys = await client.keys(pattern)
                return len(keys)
        except Exception:
            return 0

    # Cache Warming (Pre-population)
    async def warm_cache(self, db: AsyncSession):
        """Pre-populate cache with frequently accessed data."""
        logger.info("Starting cache warming process...")

        try:
            # Warm up materials list
            await self.get_materials_list(db)
            logger.info("Warmed materials list cache")

            # Warm up popular box templates
            templates_list = await self.get_box_templates_list(page=1, size=50, db=db)
            popular_templates = templates_list.get("templates", [])[:10]  # Top 10

            for template_data in popular_templates:
                await self.get_box_template(template_data["id"], db)

            logger.info(f"Warmed {len(popular_templates)} box template caches")

            # Warm up common material profiles
            materials_data = await self.get_materials_list(db)
            common_materials = []

            for category_materials in materials_data.get("categories", {}).values():
                common_materials.extend(category_materials[:3])  # Top 3 per category

            for material_data in common_materials[:15]:  # Limit to 15 total
                await self.get_material_profile(material_data["id"], db)

            logger.info(f"Warmed {len(common_materials)} material profile caches")

        except Exception as e:
            logger.error(f"Cache warming failed: {e}")


# Global caching service instance
caching_service = CachingService()


# Utility functions for common caching patterns
async def get_cached_box_template(template_id: int, db: AsyncSession) -> Optional[Dict[str, Any]]:
    """Convenience function for getting cached box template."""
    return await caching_service.get_box_template(template_id, db)


async def get_cached_material_profile(material_id: int, db: AsyncSession) -> Optional[Dict[str, Any]]:
    """Convenience function for getting cached material profile."""
    return await caching_service.get_material_profile(material_id, db)


async def get_cached_laser_settings(
    material_id: int,
    thickness: float,
    operation: str,
    db: AsyncSession
) -> Optional[Dict[str, Any]]:
    """Convenience function for getting cached laser settings."""
    return await caching_service.get_laser_settings(material_id, thickness, operation, db)