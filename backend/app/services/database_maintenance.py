"""
Database maintenance and migration tools for laser calibration system.
Provides database optimization, data validation, cleanup, and migration utilities.
"""
import asyncio
import json
from datetime import datetime, timedelta
from typing import Dict, List, Optional, Any, Tuple
from dataclasses import dataclass
from pathlib import Path
import hashlib

from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, delete, update, func, and_, or_, text
from sqlalchemy.orm import selectinload
from sqlalchemy.exc import IntegrityError

from ..models.material import Material, CuttingParameter, EngravingParameter, LaserMachine, MaterialCalibration
from ..models.calibration import CalibrationTest, TestPattern, QualityPrediction
from ..models.base import BaseModel


@dataclass
class MaintenanceReport:
    """Report of database maintenance operations."""
    operation: str
    timestamp: datetime
    records_processed: int
    records_modified: int
    errors: List[str]
    warnings: List[str]
    execution_time_seconds: float
    details: Dict[str, Any]


@dataclass
class DataIntegrityIssue:
    """Represents a data integrity issue found during validation."""
    table: str
    record_id: int
    issue_type: str
    description: str
    severity: str  # low, medium, high, critical
    suggested_fix: str


class DatabaseMaintenanceService:
    """Comprehensive database maintenance and optimization service."""

    def __init__(self, db: AsyncSession):
        self.db = db
        self.maintenance_log: List[MaintenanceReport] = []

    async def run_full_maintenance(self) -> MaintenanceReport:
        """Run complete database maintenance cycle."""
        start_time = datetime.now()
        total_processed = 0
        total_modified = 0
        all_errors = []
        all_warnings = []

        # 1. Data integrity validation
        integrity_report = await self.validate_data_integrity()
        total_processed += integrity_report.records_processed
        total_modified += integrity_report.records_modified
        all_errors.extend(integrity_report.errors)
        all_warnings.extend(integrity_report.warnings)

        # 2. Orphaned record cleanup
        cleanup_report = await self.cleanup_orphaned_records()
        total_processed += cleanup_report.records_processed
        total_modified += cleanup_report.records_modified
        all_errors.extend(cleanup_report.errors)
        all_warnings.extend(cleanup_report.warnings)

        # 3. Duplicate removal
        dedup_report = await self.remove_duplicate_records()
        total_processed += dedup_report.records_processed
        total_modified += dedup_report.records_modified
        all_errors.extend(dedup_report.errors)
        all_warnings.extend(dedup_report.warnings)

        # 4. Quality prediction cleanup
        quality_report = await self.cleanup_stale_predictions()
        total_processed += quality_report.records_processed
        total_modified += quality_report.records_modified
        all_errors.extend(quality_report.errors)
        all_warnings.extend(quality_report.warnings)

        # 5. Archive old test data
        archive_report = await self.archive_old_test_data()
        total_processed += archive_report.records_processed
        total_modified += archive_report.records_modified
        all_errors.extend(archive_report.errors)
        all_warnings.extend(archive_report.warnings)

        execution_time = (datetime.now() - start_time).total_seconds()

        full_report = MaintenanceReport(
            operation="full_maintenance",
            timestamp=start_time,
            records_processed=total_processed,
            records_modified=total_modified,
            errors=all_errors,
            warnings=all_warnings,
            execution_time_seconds=execution_time,
            details={
                "sub_operations": {
                    "integrity_validation": integrity_report.details,
                    "orphaned_cleanup": cleanup_report.details,
                    "duplicate_removal": dedup_report.details,
                    "quality_cleanup": quality_report.details,
                    "archival": archive_report.details
                }
            }
        )

        self.maintenance_log.append(full_report)
        return full_report

    async def validate_data_integrity(self) -> MaintenanceReport:
        """Validate data integrity across all calibration tables."""
        start_time = datetime.now()
        issues: List[DataIntegrityIssue] = []
        records_processed = 0
        records_modified = 0

        # Validate materials
        material_issues = await self._validate_materials()
        issues.extend(material_issues)
        records_processed += len(material_issues)

        # Validate cutting parameters
        cutting_param_issues = await self._validate_cutting_parameters()
        issues.extend(cutting_param_issues)
        records_processed += len(cutting_param_issues)

        # Validate calibration tests
        test_issues = await self._validate_calibration_tests()
        issues.extend(test_issues)
        records_processed += len(test_issues)

        # Validate test patterns
        pattern_issues = await self._validate_test_patterns()
        issues.extend(pattern_issues)
        records_processed += len(pattern_issues)

        # Fix critical issues automatically
        records_modified = await self._auto_fix_critical_issues(issues)

        execution_time = (datetime.now() - start_time).total_seconds()

        return MaintenanceReport(
            operation="data_integrity_validation",
            timestamp=start_time,
            records_processed=records_processed,
            records_modified=records_modified,
            errors=[issue.description for issue in issues if issue.severity == "critical"],
            warnings=[issue.description for issue in issues if issue.severity in ["medium", "high"]],
            execution_time_seconds=execution_time,
            details={
                "total_issues_found": len(issues),
                "critical_issues": len([i for i in issues if i.severity == "critical"]),
                "high_issues": len([i for i in issues if i.severity == "high"]),
                "medium_issues": len([i for i in issues if i.severity == "medium"]),
                "low_issues": len([i for i in issues if i.severity == "low"]),
                "issues": [asdict(issue) for issue in issues]
            }
        )

    async def cleanup_orphaned_records(self) -> MaintenanceReport:
        """Remove orphaned records that reference non-existent parent records."""
        start_time = datetime.now()
        records_processed = 0
        records_modified = 0
        errors = []

        try:
            # Find orphaned cutting parameters
            orphaned_cutting_query = text("""
                SELECT cp.id FROM cutting_parameters cp
                LEFT JOIN materials m ON cp.material_id = m.id
                WHERE m.id IS NULL
            """)
            result = await self.db.execute(orphaned_cutting_query)
            orphaned_cutting_ids = [row[0] for row in result.fetchall()]

            if orphaned_cutting_ids:
                delete_query = delete(CuttingParameter).where(CuttingParameter.id.in_(orphaned_cutting_ids))
                await self.db.execute(delete_query)
                records_modified += len(orphaned_cutting_ids)

            records_processed += len(orphaned_cutting_ids)

            # Find orphaned engraving parameters
            orphaned_engraving_query = text("""
                SELECT ep.id FROM engraving_parameters ep
                LEFT JOIN materials m ON ep.material_id = m.id
                WHERE m.id IS NULL
            """)
            result = await self.db.execute(orphaned_engraving_query)
            orphaned_engraving_ids = [row[0] for row in result.fetchall()]

            if orphaned_engraving_ids:
                delete_query = delete(EngravingParameter).where(EngravingParameter.id.in_(orphaned_engraving_ids))
                await self.db.execute(delete_query)
                records_modified += len(orphaned_engraving_ids)

            records_processed += len(orphaned_engraving_ids)

            # Find orphaned calibration tests
            orphaned_tests_query = text("""
                SELECT ct.id FROM calibration_tests ct
                LEFT JOIN materials m ON ct.material_id = m.id
                WHERE m.id IS NULL
            """)
            result = await self.db.execute(orphaned_tests_query)
            orphaned_test_ids = [row[0] for row in result.fetchall()]

            if orphaned_test_ids:
                delete_query = delete(CalibrationTest).where(CalibrationTest.id.in_(orphaned_test_ids))
                await self.db.execute(delete_query)
                records_modified += len(orphaned_test_ids)

            records_processed += len(orphaned_test_ids)

            await self.db.commit()

        except Exception as e:
            errors.append(f"Error during orphaned record cleanup: {str(e)}")
            await self.db.rollback()

        execution_time = (datetime.now() - start_time).total_seconds()

        return MaintenanceReport(
            operation="orphaned_record_cleanup",
            timestamp=start_time,
            records_processed=records_processed,
            records_modified=records_modified,
            errors=errors,
            warnings=[],
            execution_time_seconds=execution_time,
            details={
                "orphaned_cutting_parameters": len(orphaned_cutting_ids) if 'orphaned_cutting_ids' in locals() else 0,
                "orphaned_engraving_parameters": len(orphaned_engraving_ids) if 'orphaned_engraving_ids' in locals() else 0,
                "orphaned_calibration_tests": len(orphaned_test_ids) if 'orphaned_test_ids' in locals() else 0
            }
        )

    async def remove_duplicate_records(self) -> MaintenanceReport:
        """Remove duplicate records based on key fields."""
        start_time = datetime.now()
        records_processed = 0
        records_modified = 0
        errors = []

        try:
            # Remove duplicate materials (same name and category)
            duplicate_materials = await self._find_duplicate_materials()
            for material_group in duplicate_materials:
                # Keep the oldest one, remove the rest
                oldest_id = min(material_group)
                duplicates_to_remove = [mid for mid in material_group if mid != oldest_id]

                if duplicates_to_remove:
                    delete_query = delete(Material).where(Material.id.in_(duplicates_to_remove))
                    await self.db.execute(delete_query)
                    records_modified += len(duplicates_to_remove)

            records_processed += sum(len(group) for group in duplicate_materials)

            # Remove duplicate cutting parameters (same material, overlapping thickness ranges)
            duplicate_params = await self._find_duplicate_cutting_parameters()
            for param_group in duplicate_params:
                # Keep the most recent one
                newest_id = max(param_group, key=lambda x: x[1])[0]  # (id, created_at)
                duplicates_to_remove = [pid for pid, _ in param_group if pid != newest_id]

                if duplicates_to_remove:
                    delete_query = delete(CuttingParameter).where(CuttingParameter.id.in_(duplicates_to_remove))
                    await self.db.execute(delete_query)
                    records_modified += len(duplicates_to_remove)

            records_processed += sum(len(group) for group in duplicate_params)

            await self.db.commit()

        except Exception as e:
            errors.append(f"Error during duplicate removal: {str(e)}")
            await self.db.rollback()

        execution_time = (datetime.now() - start_time).total_seconds()

        return MaintenanceReport(
            operation="duplicate_record_removal",
            timestamp=start_time,
            records_processed=records_processed,
            records_modified=records_modified,
            errors=errors,
            warnings=[],
            execution_time_seconds=execution_time,
            details={
                "duplicate_material_groups": len(duplicate_materials),
                "duplicate_parameter_groups": len(duplicate_params)
            }
        )

    async def cleanup_stale_predictions(self) -> MaintenanceReport:
        """Clean up stale quality predictions and unused data."""
        start_time = datetime.now()
        records_processed = 0
        records_modified = 0
        errors = []

        try:
            # Remove predictions older than 6 months with no feedback
            cutoff_date = datetime.now() - timedelta(days=180)

            stale_predictions_query = select(QualityPrediction).where(
                and_(
                    QualityPrediction.created_at < cutoff_date,
                    QualityPrediction.actual_quality_score.is_(None)
                )
            )

            result = await self.db.execute(stale_predictions_query)
            stale_predictions = result.scalars().all()
            records_processed = len(stale_predictions)

            if stale_predictions:
                stale_ids = [p.id for p in stale_predictions]
                delete_query = delete(QualityPrediction).where(QualityPrediction.id.in_(stale_ids))
                await self.db.execute(delete_query)
                records_modified = len(stale_ids)

            await self.db.commit()

        except Exception as e:
            errors.append(f"Error during stale prediction cleanup: {str(e)}")
            await self.db.rollback()

        execution_time = (datetime.now() - start_time).total_seconds()

        return MaintenanceReport(
            operation="stale_prediction_cleanup",
            timestamp=start_time,
            records_processed=records_processed,
            records_modified=records_modified,
            errors=errors,
            warnings=[],
            execution_time_seconds=execution_time,
            details={
                "cutoff_date": cutoff_date.isoformat(),
                "predictions_removed": records_modified
            }
        )

    async def archive_old_test_data(self, archive_threshold_days: int = 365) -> MaintenanceReport:
        """Archive old test data to reduce database size."""
        start_time = datetime.now()
        records_processed = 0
        records_modified = 0
        errors = []
        warnings = []

        try:
            cutoff_date = datetime.now() - timedelta(days=archive_threshold_days)

            # Find old test data
            old_tests_query = select(CalibrationTest).where(
                CalibrationTest.test_date < cutoff_date
            )

            result = await self.db.execute(old_tests_query)
            old_tests = result.scalars().all()
            records_processed = len(old_tests)

            if old_tests:
                # Export to JSON before archiving (in production, this might go to cloud storage)
                archive_data = []
                for test in old_tests:
                    archive_data.append({
                        "id": test.id,
                        "material_id": test.material_id,
                        "test_name": test.test_name,
                        "test_type": test.test_type,
                        "thickness_tested": test.thickness_tested,
                        "power_used": test.power_used,
                        "speed_used": test.speed_used,
                        "overall_success_rating": test.overall_success_rating,
                        "test_date": test.test_date.isoformat(),
                        "created_at": test.created_at.isoformat()
                    })

                archive_filename = f"calibration_archive_{cutoff_date.strftime('%Y%m%d')}.json"
                # In production, save to proper archive storage
                warnings.append(f"Would archive {len(archive_data)} records to {archive_filename}")

                # For now, just mark as archived instead of deleting
                # In production, you'd move to archive storage and delete from main DB
                update_query = update(CalibrationTest).where(
                    CalibrationTest.id.in_([test.id for test in old_tests])
                ).values(test_notes=func.concat(CalibrationTest.test_notes, " [ARCHIVED]"))

                await self.db.execute(update_query)
                records_modified = len(old_tests)

            await self.db.commit()

        except Exception as e:
            errors.append(f"Error during archival: {str(e)}")
            await self.db.rollback()

        execution_time = (datetime.now() - start_time).total_seconds()

        return MaintenanceReport(
            operation="test_data_archival",
            timestamp=start_time,
            records_processed=records_processed,
            records_modified=records_modified,
            errors=errors,
            warnings=warnings,
            execution_time_seconds=execution_time,
            details={
                "archive_threshold_days": archive_threshold_days,
                "cutoff_date": cutoff_date.isoformat(),
                "tests_archived": records_modified
            }
        )

    async def migrate_legacy_data(self, legacy_data: Dict[str, Any]) -> MaintenanceReport:
        """Migrate legacy data to new schema format."""
        start_time = datetime.now()
        records_processed = 0
        records_modified = 0
        errors = []
        warnings = []

        try:
            # Migrate material data
            if "materials" in legacy_data:
                for material_data in legacy_data["materials"]:
                    try:
                        # Check if material already exists
                        existing_query = select(Material).where(
                            and_(
                                Material.name == material_data["name"],
                                Material.category == material_data["category"]
                            )
                        )
                        result = await self.db.execute(existing_query)
                        existing = result.scalar_one_or_none()

                        if not existing:
                            # Create new material
                            new_material = Material(
                                name=material_data["name"],
                                category=material_data["category"],
                                description=material_data.get("description"),
                                density=material_data.get("density"),
                                melting_point=material_data.get("melting_point"),
                                thermal_conductivity=material_data.get("thermal_conductivity"),
                                is_custom=True,
                                created_by=material_data.get("created_by")
                            )
                            self.db.add(new_material)
                            records_modified += 1
                        else:
                            warnings.append(f"Material {material_data['name']} already exists, skipping")

                        records_processed += 1

                    except Exception as e:
                        errors.append(f"Error migrating material {material_data.get('name', 'unknown')}: {str(e)}")

            # Migrate parameter data
            if "cutting_parameters" in legacy_data:
                for param_data in legacy_data["cutting_parameters"]:
                    try:
                        # Find material by name
                        material_query = select(Material).where(Material.name == param_data["material_name"])
                        result = await self.db.execute(material_query)
                        material = result.scalar_one_or_none()

                        if material:
                            new_param = CuttingParameter(
                                material_id=material.id,
                                thickness_min=param_data["thickness_min"],
                                thickness_max=param_data["thickness_max"],
                                power_percent=param_data["power"],
                                speed_mm_min=param_data["speed"],
                                passes=param_data.get("passes", 1),
                                kerf_width=param_data.get("kerf_width", 0.2),
                                edge_quality=param_data.get("quality", "good"),
                                test_date=datetime.now(),
                                test_notes="Migrated from legacy data"
                            )
                            self.db.add(new_param)
                            records_modified += 1
                        else:
                            errors.append(f"Material {param_data['material_name']} not found for parameter migration")

                        records_processed += 1

                    except Exception as e:
                        errors.append(f"Error migrating parameter: {str(e)}")

            await self.db.commit()

        except Exception as e:
            errors.append(f"Critical error during migration: {str(e)}")
            await self.db.rollback()

        execution_time = (datetime.now() - start_time).total_seconds()

        return MaintenanceReport(
            operation="legacy_data_migration",
            timestamp=start_time,
            records_processed=records_processed,
            records_modified=records_modified,
            errors=errors,
            warnings=warnings,
            execution_time_seconds=execution_time,
            details={
                "legacy_data_keys": list(legacy_data.keys()),
                "materials_processed": len(legacy_data.get("materials", [])),
                "parameters_processed": len(legacy_data.get("cutting_parameters", []))
            }
        )

    async def optimize_database_performance(self) -> MaintenanceReport:
        """Optimize database performance through indexing and statistics updates."""
        start_time = datetime.now()
        records_processed = 0
        records_modified = 0
        errors = []
        warnings = []

        try:
            # Update table statistics (database-specific)
            statistics_queries = [
                "ANALYZE materials",
                "ANALYZE cutting_parameters",
                "ANALYZE engraving_parameters",
                "ANALYZE calibration_tests",
                "ANALYZE test_patterns",
                "ANALYZE quality_predictions"
            ]

            for query in statistics_queries:
                try:
                    await self.db.execute(text(query))
                    records_processed += 1
                except Exception as e:
                    warnings.append(f"Could not update statistics for query '{query}': {str(e)}")

            # Check for missing indexes
            missing_indexes = await self._check_missing_indexes()
            if missing_indexes:
                warnings.extend([f"Missing recommended index: {idx}" for idx in missing_indexes])

            await self.db.commit()

        except Exception as e:
            errors.append(f"Error during performance optimization: {str(e)}")
            await self.db.rollback()

        execution_time = (datetime.now() - start_time).total_seconds()

        return MaintenanceReport(
            operation="database_performance_optimization",
            timestamp=start_time,
            records_processed=records_processed,
            records_modified=records_modified,
            errors=errors,
            warnings=warnings,
            execution_time_seconds=execution_time,
            details={
                "statistics_updated": records_processed,
                "missing_indexes": missing_indexes if 'missing_indexes' in locals() else []
            }
        )

    async def export_calibration_data(self, material_ids: Optional[List[int]] = None,
                                    include_test_data: bool = True) -> Dict[str, Any]:
        """Export calibration data for backup or sharing."""

        export_data = {
            "export_timestamp": datetime.now().isoformat(),
            "export_version": "1.0",
            "materials": [],
            "cutting_parameters": [],
            "engraving_parameters": [],
            "test_patterns": []
        }

        # Export materials
        material_query = select(Material)
        if material_ids:
            material_query = material_query.where(Material.id.in_(material_ids))

        result = await self.db.execute(material_query.options(
            selectinload(Material.cutting_parameters),
            selectinload(Material.engraving_parameters)
        ))
        materials = result.scalars().all()

        for material in materials:
            material_data = {
                "id": material.id,
                "name": material.name,
                "category": material.category,
                "description": material.description,
                "density": material.density,
                "melting_point": material.melting_point,
                "thermal_conductivity": material.thermal_conductivity,
                "specific_heat": material.specific_heat,
                "absorption_coefficient": material.absorption_coefficient,
                "thickness_min": material.thickness_min,
                "thickness_max": material.thickness_max,
                "color": material.color,
                "supplier": material.supplier,
                "toxic_fumes": material.toxic_fumes,
                "requires_ventilation": material.requires_ventilation,
                "fire_risk": material.fire_risk,
                "is_custom": material.is_custom,
                "created_at": material.created_at.isoformat()
            }
            export_data["materials"].append(material_data)

            # Export cutting parameters
            for param in material.cutting_parameters:
                param_data = {
                    "material_id": material.id,
                    "material_name": material.name,
                    "thickness_min": param.thickness_min,
                    "thickness_max": param.thickness_max,
                    "power_percent": param.power_percent,
                    "speed_mm_min": param.speed_mm_min,
                    "passes": param.passes,
                    "kerf_width": param.kerf_width,
                    "edge_quality": param.edge_quality,
                    "optimized_for": param.optimized_for,
                    "test_date": param.test_date.isoformat() if param.test_date else None,
                    "test_notes": param.test_notes
                }
                export_data["cutting_parameters"].append(param_data)

            # Export engraving parameters
            for param in material.engraving_parameters:
                param_data = {
                    "material_id": material.id,
                    "material_name": material.name,
                    "depth_target": param.depth_target,
                    "power_percent": param.power_percent,
                    "speed_mm_min": param.speed_mm_min,
                    "line_spacing": param.line_spacing,
                    "surface_finish": param.surface_finish,
                    "test_date": param.test_date.isoformat() if param.test_date else None
                }
                export_data["engraving_parameters"].append(param_data)

        # Export test patterns
        pattern_query = select(TestPattern)
        result = await self.db.execute(pattern_query)
        patterns = result.scalars().all()

        for pattern in patterns:
            pattern_data = {
                "id": pattern.id,
                "name": pattern.name,
                "pattern_type": pattern.pattern_type,
                "description": pattern.description,
                "dimensions_mm": pattern.dimensions_mm,
                "test_objectives": pattern.test_objectives,
                "material_categories": pattern.material_categories,
                "thickness_range_min": pattern.thickness_range_min,
                "thickness_range_max": pattern.thickness_range_max,
                "version": pattern.version,
                "svg_template": pattern.svg_template
            }
            export_data["test_patterns"].append(pattern_data)

        # Export test data if requested
        if include_test_data:
            export_data["calibration_tests"] = []

            test_query = select(CalibrationTest)
            if material_ids:
                test_query = test_query.where(CalibrationTest.material_id.in_(material_ids))

            result = await self.db.execute(test_query.limit(1000))  # Limit to prevent huge exports
            tests = result.scalars().all()

            for test in tests:
                test_data = {
                    "material_id": test.material_id,
                    "test_name": test.test_name,
                    "test_type": test.test_type,
                    "thickness_tested": test.thickness_tested,
                    "power_used": test.power_used,
                    "speed_used": test.speed_used,
                    "passes_used": test.passes_used,
                    "actual_kerf_width": test.actual_kerf_width,
                    "overall_success_rating": test.overall_success_rating,
                    "edge_quality_score": test.edge_quality_score,
                    "cut_through_success": test.cut_through_success,
                    "test_date": test.test_date.isoformat(),
                    "issues_encountered": test.issues_encountered,
                    "parameter_recommendations": test.parameter_recommendations
                }
                export_data["calibration_tests"].append(test_data)

        return export_data

    # Helper methods for validation

    async def _validate_materials(self) -> List[DataIntegrityIssue]:
        """Validate material records."""
        issues = []

        query = select(Material)
        result = await self.db.execute(query)
        materials = result.scalars().all()

        for material in materials:
            # Check required fields
            if not material.name or not material.category:
                issues.append(DataIntegrityIssue(
                    table="materials",
                    record_id=material.id,
                    issue_type="missing_required_field",
                    description=f"Material {material.id} missing name or category",
                    severity="critical",
                    suggested_fix="Add missing name or category"
                ))

            # Check value ranges
            if material.density and material.density <= 0:
                issues.append(DataIntegrityIssue(
                    table="materials",
                    record_id=material.id,
                    issue_type="invalid_value",
                    description=f"Material {material.id} has invalid density {material.density}",
                    severity="medium",
                    suggested_fix="Set density to positive value or NULL"
                ))

        return issues

    async def _validate_cutting_parameters(self) -> List[DataIntegrityIssue]:
        """Validate cutting parameter records."""
        issues = []

        query = select(CuttingParameter)
        result = await self.db.execute(query)
        parameters = result.scalars().all()

        for param in parameters:
            # Check thickness range
            if param.thickness_min >= param.thickness_max:
                issues.append(DataIntegrityIssue(
                    table="cutting_parameters",
                    record_id=param.id,
                    issue_type="invalid_range",
                    description=f"Parameter {param.id} has invalid thickness range",
                    severity="high",
                    suggested_fix="Ensure thickness_min < thickness_max"
                ))

            # Check power range
            if not (0 <= param.power_percent <= 100):
                issues.append(DataIntegrityIssue(
                    table="cutting_parameters",
                    record_id=param.id,
                    issue_type="out_of_range",
                    description=f"Parameter {param.id} has power {param.power_percent}% outside valid range",
                    severity="high",
                    suggested_fix="Set power between 0-100%"
                ))

            # Check speed
            if param.speed_mm_min <= 0:
                issues.append(DataIntegrityIssue(
                    table="cutting_parameters",
                    record_id=param.id,
                    issue_type="invalid_value",
                    description=f"Parameter {param.id} has invalid speed {param.speed_mm_min}",
                    severity="high",
                    suggested_fix="Set speed to positive value"
                ))

        return issues

    async def _validate_calibration_tests(self) -> List[DataIntegrityIssue]:
        """Validate calibration test records."""
        issues = []

        query = select(CalibrationTest)
        result = await self.db.execute(query)
        tests = result.scalars().all()

        for test in tests:
            # Check ratings are in valid range
            if test.overall_success_rating and not (0 <= test.overall_success_rating <= 10):
                issues.append(DataIntegrityIssue(
                    table="calibration_tests",
                    record_id=test.id,
                    issue_type="out_of_range",
                    description=f"Test {test.id} has invalid rating {test.overall_success_rating}",
                    severity="medium",
                    suggested_fix="Set rating between 0-10"
                ))

            # Check test parameters
            if not (0 <= test.power_used <= 100):
                issues.append(DataIntegrityIssue(
                    table="calibration_tests",
                    record_id=test.id,
                    issue_type="out_of_range",
                    description=f"Test {test.id} has invalid power {test.power_used}%",
                    severity="medium",
                    suggested_fix="Set power between 0-100%"
                ))

        return issues

    async def _validate_test_patterns(self) -> List[DataIntegrityIssue]:
        """Validate test pattern records."""
        issues = []

        query = select(TestPattern)
        result = await self.db.execute(query)
        patterns = result.scalars().all()

        for pattern in patterns:
            # Check required fields
            if not pattern.svg_template:
                issues.append(DataIntegrityIssue(
                    table="test_patterns",
                    record_id=pattern.id,
                    issue_type="missing_required_field",
                    description=f"Pattern {pattern.id} missing SVG template",
                    severity="critical",
                    suggested_fix="Add SVG template content"
                ))

            # Check thickness range
            if (pattern.thickness_range_min and pattern.thickness_range_max and
                pattern.thickness_range_min >= pattern.thickness_range_max):
                issues.append(DataIntegrityIssue(
                    table="test_patterns",
                    record_id=pattern.id,
                    issue_type="invalid_range",
                    description=f"Pattern {pattern.id} has invalid thickness range",
                    severity="medium",
                    suggested_fix="Ensure min_thickness < max_thickness"
                ))

        return issues

    async def _auto_fix_critical_issues(self, issues: List[DataIntegrityIssue]) -> int:
        """Automatically fix critical data integrity issues."""
        fixed_count = 0

        for issue in issues:
            if issue.severity == "critical":
                try:
                    if issue.table == "materials" and issue.issue_type == "missing_required_field":
                        # Set default values for missing fields
                        update_query = update(Material).where(Material.id == issue.record_id)
                        if "name" in issue.description:
                            update_query = update_query.values(name=f"Material_{issue.record_id}")
                        if "category" in issue.description:
                            update_query = update_query.values(category="unknown")

                        await self.db.execute(update_query)
                        fixed_count += 1

                    elif issue.table == "test_patterns" and issue.issue_type == "missing_required_field":
                        # Provide default SVG template
                        default_svg = '<svg xmlns="http://www.w3.org/2000/svg"><rect width="10" height="10" fill="none" stroke="red"/></svg>'
                        update_query = update(TestPattern).where(TestPattern.id == issue.record_id).values(svg_template=default_svg)
                        await self.db.execute(update_query)
                        fixed_count += 1

                except Exception as e:
                    # Log error but continue with other fixes
                    print(f"Failed to auto-fix issue {issue.record_id}: {str(e)}")

        if fixed_count > 0:
            await self.db.commit()

        return fixed_count

    async def _find_duplicate_materials(self) -> List[List[int]]:
        """Find groups of duplicate materials."""
        query = text("""
            SELECT array_agg(id) as ids
            FROM materials
            GROUP BY name, category
            HAVING count(*) > 1
        """)

        try:
            result = await self.db.execute(query)
            return [list(row[0]) for row in result.fetchall()]
        except:
            # Fallback for databases that don't support array_agg
            return []

    async def _find_duplicate_cutting_parameters(self) -> List[List[Tuple[int, datetime]]]:
        """Find groups of duplicate cutting parameters."""
        # This is a simplified approach - in production you'd want more sophisticated overlap detection
        query = select(CuttingParameter.id, CuttingParameter.created_at, CuttingParameter.material_id,
                      CuttingParameter.thickness_min, CuttingParameter.thickness_max).order_by(CuttingParameter.material_id)

        result = await self.db.execute(query)
        all_params = result.fetchall()

        duplicates = []
        material_groups = {}

        # Group by material
        for param in all_params:
            material_id = param[2]
            if material_id not in material_groups:
                material_groups[material_id] = []
            material_groups[material_id].append((param[0], param[1], param[3], param[4]))  # id, created_at, min, max

        # Find overlapping ranges within each material
        for material_id, params in material_groups.items():
            if len(params) > 1:
                for i, param1 in enumerate(params):
                    for j, param2 in enumerate(params[i+1:], i+1):
                        # Check if thickness ranges overlap
                        if (param1[2] <= param2[3] and param1[3] >= param2[2]):
                            duplicates.append([(param1[0], param1[1]), (param2[0], param2[1])])

        return duplicates

    async def _check_missing_indexes(self) -> List[str]:
        """Check for missing recommended indexes."""
        # This would be database-specific implementation
        recommended_indexes = [
            "idx_materials_category",
            "idx_cutting_parameters_material_thickness",
            "idx_calibration_tests_material_date",
            "idx_quality_predictions_material_params"
        ]

        # In a real implementation, you'd query the database system tables
        # to check which indexes actually exist
        return []  # Placeholder

from dataclasses import asdict