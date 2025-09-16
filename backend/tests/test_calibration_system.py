"""
Comprehensive test suite for the laser calibration system.
Tests all calibration components including models, services, workflows, and validation.
"""
import pytest
import asyncio
from datetime import datetime, timedelta
from typing import Dict, Any
from unittest.mock import AsyncMock, patch

from sqlalchemy.ext.asyncio import AsyncSession, create_async_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from backend.app.models.base import Base
from backend.app.models.material import Material, CuttingParameter, EngravingParameter
from backend.app.models.calibration import CalibrationTest, TestPattern, QualityPrediction, TestStatus
from backend.app.services.test_pattern_generator import TestPatternGenerator, TestPatternLibrary, PatternConfig
from backend.app.services.calibration_workflow import CalibrationWorkflowService, WorkflowStep, CalibrationStatus
from backend.app.services.parameter_validator import ParameterValidator, ValidationLevel, ParameterStatus
from backend.app.services.quality_predictor import QualityPredictionService, PredictionModel
from backend.app.services.database_maintenance import DatabaseMaintenanceService


@pytest.fixture
async def test_db():
    """Create test database session."""
    engine = create_async_engine(
        "sqlite+aiosqlite:///:memory:",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
        echo=False
    )

    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)

    async_session = sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)

    async with async_session() as session:
        yield session

    await engine.dispose()


@pytest.fixture
async def sample_material(test_db: AsyncSession):
    """Create a sample material for testing."""
    material = Material(
        name="Test Wood",
        category="wood",
        description="Test wood material",
        density=600.0,
        melting_point=300.0,
        thermal_conductivity=0.15,
        thickness_min=1.0,
        thickness_max=20.0,
        toxic_fumes=False,
        requires_ventilation=True,
        fire_risk="medium",
        is_custom=True
    )
    test_db.add(material)
    await test_db.commit()
    await test_db.refresh(material)
    return material


@pytest.fixture
async def sample_cutting_parameter(test_db: AsyncSession, sample_material: Material):
    """Create a sample cutting parameter."""
    param = CuttingParameter(
        material_id=sample_material.id,
        thickness_min=3.0,
        thickness_max=6.0,
        power_percent=75.0,
        speed_mm_min=1000.0,
        passes=1,
        kerf_width=0.2,
        edge_quality="good",
        optimized_for="balanced",
        test_date=datetime.now()
    )
    test_db.add(param)
    await test_db.commit()
    await test_db.refresh(param)
    return param


@pytest.fixture
async def sample_test_pattern(test_db: AsyncSession):
    """Create a sample test pattern."""
    pattern = TestPattern(
        name="Basic Kerf Test",
        pattern_type="kerf",
        description="Basic kerf width test pattern",
        svg_template='<svg><rect width="10" height="10"/></svg>',
        dimensions_mm={"width": 50, "height": 30},
        test_objectives=["kerf_measurement", "cut_quality"],
        material_categories=["wood", "acrylic"],
        thickness_range_min=1.0,
        thickness_range_max=10.0,
        version="1.0"
    )
    test_db.add(pattern)
    await test_db.commit()
    await test_db.refresh(pattern)
    return pattern


class TestMaterialModels:
    """Test material and calibration models."""

    async def test_material_creation(self, test_db: AsyncSession):
        """Test material model creation and validation."""
        material = Material(
            name="Test Acrylic",
            category="acrylic",
            description="Clear acrylic sheet",
            density=1180.0,
            thickness_min=1.0,
            thickness_max=15.0
        )

        test_db.add(material)
        await test_db.commit()
        await test_db.refresh(material)

        assert material.id is not None
        assert material.name == "Test Acrylic"
        assert material.category == "acrylic"
        assert material.density == 1180.0

    async def test_cutting_parameter_relationships(self, test_db: AsyncSession, sample_material: Material):
        """Test cutting parameter relationships with materials."""
        param = CuttingParameter(
            material_id=sample_material.id,
            thickness_min=2.0,
            thickness_max=4.0,
            power_percent=60.0,
            speed_mm_min=1200.0,
            passes=1,
            kerf_width=0.15
        )

        test_db.add(param)
        await test_db.commit()
        await test_db.refresh(param)

        # Test relationship
        assert param.material_id == sample_material.id
        assert param.material.name == sample_material.name

    async def test_calibration_test_model(self, test_db: AsyncSession, sample_material: Material):
        """Test calibration test model creation."""
        test = CalibrationTest(
            material_id=sample_material.id,
            user_id=1,
            test_name="Test Cut 1",
            test_type="cutting",
            status=TestStatus.COMPLETED.value,
            thickness_tested=3.0,
            power_used=70.0,
            speed_used=1000.0,
            passes_used=1,
            actual_kerf_width=0.18,
            overall_success_rating=8.5,
            cut_through_success=True,
            test_date=datetime.now()
        )

        test_db.add(test)
        await test_db.commit()
        await test_db.refresh(test)

        assert test.id is not None
        assert test.material_id == sample_material.id
        assert test.overall_success_rating == 8.5
        assert test.cut_through_success is True


class TestPatternGenerator:
    """Test test pattern generation."""

    def test_pattern_config_creation(self):
        """Test pattern configuration creation."""
        config = PatternConfig(
            width_mm=50.0,
            height_mm=30.0,
            material_thickness=3.0,
            kerf_offset=0.1
        )

        assert config.width_mm == 50.0
        assert config.height_mm == 30.0
        assert config.material_thickness == 3.0
        assert config.kerf_offset == 0.1

    def test_svg_root_creation(self):
        """Test SVG root element creation."""
        generator = TestPatternGenerator()
        config = PatternConfig(
            width_mm=50.0,
            height_mm=30.0,
            material_thickness=3.0
        )

        root = generator.create_svg_root(config)

        assert root.tag == "svg"
        assert root.get("width") == "50.0mm"
        assert root.get("height") == "30.0mm"
        assert root.get("viewBox") == "0 0 50.0 30.0"

    def test_kerf_test_pattern_generation(self):
        """Test kerf test pattern generation."""
        generator = TestPatternGenerator()
        config = PatternConfig(
            width_mm=60.0,
            height_mm=40.0,
            material_thickness=3.0
        )

        svg_content = generator.generate_kerf_test_pattern(config)

        assert svg_content is not None
        assert "svg" in svg_content
        assert "rect" in svg_content
        assert "kerf_test" in svg_content

    def test_pattern_library_templates(self):
        """Test pattern library template definitions."""
        library = TestPatternLibrary()
        templates = library.get_pattern_templates()

        assert "kerf_basic" in templates
        assert "speed_precision" in templates
        assert "engraving_depth" in templates
        assert "comprehensive" in templates

        kerf_template = templates["kerf_basic"]
        assert kerf_template["name"] == "Basic Kerf Test"
        assert "kerf_measurement" in kerf_template["objectives"]

    def test_pattern_generation_from_library(self):
        """Test pattern generation from library."""
        library = TestPatternLibrary()

        svg_content = library.generate_pattern("kerf_basic", 3.0, 0.1)

        assert svg_content is not None
        assert "svg" in svg_content
        assert len(svg_content) > 100  # Should be substantial content

    def test_invalid_pattern_type(self):
        """Test error handling for invalid pattern types."""
        library = TestPatternLibrary()

        with pytest.raises(ValueError, match="Unknown pattern type"):
            library.generate_pattern("nonexistent_pattern", 3.0)


class TestCalibrationWorkflow:
    """Test calibration workflow service."""

    async def test_workflow_initialization(self, test_db: AsyncSession):
        """Test workflow service initialization."""
        workflow = CalibrationWorkflowService(test_db)
        assert workflow.db == test_db
        assert workflow.pattern_library is not None
        assert isinstance(workflow.active_sessions, dict)

    async def test_start_material_calibration(self, test_db: AsyncSession, sample_material: Material):
        """Test starting a material calibration workflow."""
        workflow = CalibrationWorkflowService(test_db)

        session = await workflow.start_material_calibration(sample_material.id, user_id=1)

        assert session.material_id == sample_material.id
        assert session.user_id == 1
        assert session.current_step == WorkflowStep.MATERIAL_INFO
        assert session.status == CalibrationStatus.IN_PROGRESS

    async def test_nonexistent_material_calibration(self, test_db: AsyncSession):
        """Test error handling for nonexistent material."""
        workflow = CalibrationWorkflowService(test_db)

        with pytest.raises(ValueError, match="Material with id 999 not found"):
            await workflow.start_material_calibration(999, user_id=1)

    async def test_workflow_guidance(self, test_db: AsyncSession, sample_material: Material):
        """Test workflow guidance generation."""
        workflow = CalibrationWorkflowService(test_db)
        session = await workflow.start_material_calibration(sample_material.id, user_id=1)

        guidance = await workflow.get_workflow_guidance(session.id)

        assert guidance["session_id"] == session.id
        assert guidance["current_step"] == WorkflowStep.MATERIAL_INFO.value
        assert guidance["status"] == CalibrationStatus.IN_PROGRESS.value
        assert "instructions" in guidance
        assert "required_data" in guidance
        assert "next_actions" in guidance

    async def test_step_data_processing(self, test_db: AsyncSession, sample_material: Material):
        """Test processing step data."""
        workflow = CalibrationWorkflowService(test_db)
        session = await workflow.start_material_calibration(sample_material.id, user_id=1)

        step_data = {
            "thickness": 3.0,
            "density": 600.0,
            "color": "brown",
            "supplier": "Test Supplier"
        }

        result = await workflow.process_step_data(session.id, step_data)

        assert result["success"] is True
        assert session.data["thickness"] == 3.0
        assert session.data["density"] == 600.0

    async def test_invalid_step_data(self, test_db: AsyncSession, sample_material: Material):
        """Test validation of invalid step data."""
        workflow = CalibrationWorkflowService(test_db)
        session = await workflow.start_material_calibration(sample_material.id, user_id=1)

        invalid_data = {
            "thickness": -1.0,  # Invalid negative thickness
            "density": -500.0   # Invalid negative density
        }

        result = await workflow.process_step_data(session.id, invalid_data)

        assert result["success"] is False
        assert len(result["errors"]) > 0

    async def test_test_pattern_generation(self, test_db: AsyncSession, sample_material: Material):
        """Test test pattern generation in workflow."""
        workflow = CalibrationWorkflowService(test_db)
        session = await workflow.start_material_calibration(sample_material.id, user_id=1)

        # Add material thickness to session
        session.data["thickness"] = 3.0

        svg_content = await workflow.generate_test_pattern(session.id, "kerf_basic")

        assert svg_content is not None
        assert "svg" in svg_content
        assert "current_pattern" in session.data
        assert session.data["current_pattern"]["type"] == "kerf_basic"

    async def test_parameter_estimation(self, test_db: AsyncSession, sample_material: Material):
        """Test initial parameter estimation."""
        workflow = CalibrationWorkflowService(test_db)
        session = await workflow.start_material_calibration(sample_material.id, user_id=1)
        session.data["thickness"] = 3.0

        recommendation = await workflow.estimate_initial_parameters(session.id)

        assert recommendation.power_percent > 0
        assert recommendation.speed_mm_min > 0
        assert recommendation.passes >= 1
        assert 0.0 <= recommendation.confidence <= 1.0


class TestParameterValidator:
    """Test parameter validation service."""

    async def test_validator_initialization(self, test_db: AsyncSession):
        """Test parameter validator initialization."""
        validator = ParameterValidator(test_db)
        assert validator.db == test_db
        assert validator.validation_rules is not None
        assert validator.thermal_models is not None

    async def test_valid_parameter_validation(self, test_db: AsyncSession, sample_material: Material):
        """Test validation of valid parameters."""
        validator = ParameterValidator(test_db)

        result = await validator.validate_cutting_parameters(
            material_id=sample_material.id,
            thickness=3.0,
            power_percent=70.0,
            speed_mm_min=1000.0,
            passes=1,
            validation_level=ValidationLevel.BASIC
        )

        assert result.status in [ParameterStatus.VALID, ParameterStatus.WARNING]
        assert 0.0 <= result.confidence <= 1.0
        assert 0.0 <= result.safety_score <= 10.0

    async def test_invalid_parameter_validation(self, test_db: AsyncSession, sample_material: Material):
        """Test validation of invalid parameters."""
        validator = ParameterValidator(test_db)

        result = await validator.validate_cutting_parameters(
            material_id=sample_material.id,
            thickness=3.0,
            power_percent=150.0,  # Invalid power > 100%
            speed_mm_min=-500.0,  # Invalid negative speed
            passes=0,             # Invalid zero passes
            validation_level=ValidationLevel.STRICT
        )

        assert result.status == ParameterStatus.INVALID
        assert len(result.issues) > 0
        assert result.confidence == 0.0

    async def test_nonexistent_material_validation(self, test_db: AsyncSession):
        """Test validation with nonexistent material."""
        validator = ParameterValidator(test_db)

        result = await validator.validate_cutting_parameters(
            material_id=999,
            thickness=3.0,
            power_percent=70.0,
            speed_mm_min=1000.0
        )

        assert result.status == ParameterStatus.INVALID
        assert "Material not found" in result.issues

    async def test_parameter_optimization(self, test_db: AsyncSession, sample_material: Material):
        """Test parameter optimization."""
        validator = ParameterValidator(test_db)

        result = await validator.optimize_parameters(
            material_id=sample_material.id,
            thickness=3.0,
            optimization_target="balanced"
        )

        assert "optimized_parameters" in result
        assert "validation" in result
        assert result["optimization_target"] == "balanced"

        optimized = result["optimized_parameters"]
        assert 0 < optimized["power"] <= 100
        assert optimized["speed"] > 0
        assert optimized["passes"] >= 1

    async def test_safety_assessment(self, test_db: AsyncSession, sample_material: Material):
        """Test parameter safety assessment."""
        validator = ParameterValidator(test_db)

        assessment = await validator.assess_parameter_safety(
            material_id=sample_material.id,
            thickness=3.0,
            power_percent=80.0,
            speed_mm_min=500.0
        )

        assert "overall_risk" in assessment
        assert assessment["overall_risk"] in ["low", "medium", "high"]
        assert 0.0 <= assessment["risk_score"] <= 10.0
        assert 0.0 <= assessment["fire_risk"] <= 10.0
        assert isinstance(assessment["warnings"], list)
        assert isinstance(assessment["safety_recommendations"], list)


class TestQualityPredictor:
    """Test quality prediction service."""

    async def test_predictor_initialization(self, test_db: AsyncSession):
        """Test quality predictor initialization."""
        predictor = QualityPredictionService(test_db)
        assert predictor.db == test_db
        assert predictor.physics_model is not None
        assert predictor.statistical_model is not None
        assert predictor.ml_model is not None

    async def test_physics_based_prediction(self, test_db: AsyncSession, sample_material: Material):
        """Test physics-based quality prediction."""
        predictor = QualityPredictionService(test_db)

        result = await predictor.predict_quality(
            material_id=sample_material.id,
            thickness=3.0,
            power_percent=70.0,
            speed_mm_min=1000.0,
            passes=1,
            model_type=PredictionModel.PHYSICS_BASED
        )

        assert 0.0 <= result.overall_score <= 10.0
        assert 0.0 <= result.confidence <= 1.0
        assert result.model_used == PredictionModel.PHYSICS_BASED
        assert isinstance(result.individual_metrics, dict)
        assert isinstance(result.risk_factors, dict)
        assert isinstance(result.recommendations, list)

    async def test_statistical_prediction(self, test_db: AsyncSession, sample_material: Material):
        """Test statistical quality prediction."""
        predictor = QualityPredictionService(test_db)

        result = await predictor.predict_quality(
            material_id=sample_material.id,
            thickness=3.0,
            power_percent=70.0,
            speed_mm_min=1000.0,
            passes=1,
            model_type=PredictionModel.STATISTICAL
        )

        assert 0.0 <= result.overall_score <= 10.0
        assert 0.0 <= result.confidence <= 1.0
        assert result.model_used == PredictionModel.STATISTICAL

    async def test_hybrid_prediction(self, test_db: AsyncSession, sample_material: Material):
        """Test hybrid quality prediction."""
        predictor = QualityPredictionService(test_db)

        result = await predictor.predict_quality(
            material_id=sample_material.id,
            thickness=3.0,
            power_percent=70.0,
            speed_mm_min=1000.0,
            passes=1,
            model_type=PredictionModel.HYBRID
        )

        assert 0.0 <= result.overall_score <= 10.0
        assert 0.0 <= result.confidence <= 1.0
        assert result.model_used == PredictionModel.HYBRID
        assert "hybrid" in result.prediction_basis.lower()

    async def test_quality_optimization(self, test_db: AsyncSession, sample_material: Material):
        """Test quality optimization for target score."""
        predictor = QualityPredictionService(test_db)

        result = await predictor.optimize_for_target_quality(
            material_id=sample_material.id,
            thickness=3.0,
            target_quality=8.0,
            constraints={"min_power": 50, "max_power": 90}
        )

        assert result["target_quality"] == 8.0
        assert "best_parameters" in result
        assert "alternative_options" in result

        best_params = result["best_parameters"]
        if best_params:
            assert 50 <= best_params["power"] <= 90  # Within constraints


class TestDatabaseMaintenance:
    """Test database maintenance service."""

    async def test_maintenance_initialization(self, test_db: AsyncSession):
        """Test database maintenance service initialization."""
        maintenance = DatabaseMaintenanceService(test_db)
        assert maintenance.db == test_db
        assert isinstance(maintenance.maintenance_log, list)

    async def test_data_integrity_validation(self, test_db: AsyncSession, sample_material: Material):
        """Test data integrity validation."""
        maintenance = DatabaseMaintenanceService(test_db)

        # Add some invalid data for testing
        invalid_material = Material(
            name="",  # Invalid empty name
            category="wood",
            density=-100.0  # Invalid negative density
        )
        test_db.add(invalid_material)
        await test_db.commit()

        report = await maintenance.validate_data_integrity()

        assert report.operation == "data_integrity_validation"
        assert report.records_processed >= 0
        assert isinstance(report.errors, list)
        assert isinstance(report.warnings, list)
        assert report.execution_time_seconds > 0

    async def test_orphaned_record_cleanup(self, test_db: AsyncSession):
        """Test orphaned record cleanup."""
        maintenance = DatabaseMaintenanceService(test_db)

        report = await maintenance.cleanup_orphaned_records()

        assert report.operation == "orphaned_record_cleanup"
        assert report.records_processed >= 0
        assert report.records_modified >= 0
        assert isinstance(report.errors, list)

    async def test_duplicate_removal(self, test_db: AsyncSession):
        """Test duplicate record removal."""
        maintenance = DatabaseMaintenanceService(test_db)

        # Create duplicate materials
        material1 = Material(name="Duplicate Wood", category="wood")
        material2 = Material(name="Duplicate Wood", category="wood")
        test_db.add(material1)
        test_db.add(material2)
        await test_db.commit()

        report = await maintenance.remove_duplicate_records()

        assert report.operation == "duplicate_record_removal"
        assert report.records_processed >= 0

    async def test_data_export(self, test_db: AsyncSession, sample_material: Material):
        """Test calibration data export."""
        maintenance = DatabaseMaintenanceService(test_db)

        export_data = await maintenance.export_calibration_data(
            material_ids=[sample_material.id],
            include_test_data=True
        )

        assert "export_timestamp" in export_data
        assert "materials" in export_data
        assert "cutting_parameters" in export_data
        assert "test_patterns" in export_data

        # Check that our sample material is included
        material_names = [m["name"] for m in export_data["materials"]]
        assert sample_material.name in material_names


class TestIntegration:
    """Integration tests for the complete calibration system."""

    async def test_complete_calibration_workflow(self, test_db: AsyncSession, sample_material: Material):
        """Test complete calibration workflow from start to finish."""
        workflow = CalibrationWorkflowService(test_db)

        # Start calibration
        session = await workflow.start_material_calibration(sample_material.id, user_id=1)
        assert session.status == CalibrationStatus.IN_PROGRESS

        # Process material info step
        material_data = {
            "thickness": 3.0,
            "density": 600.0,
            "color": "brown"
        }
        result = await workflow.process_step_data(session.id, material_data)
        assert result["success"] is True

        # Generate test pattern
        svg_content = await workflow.generate_test_pattern(session.id, "kerf_basic")
        assert svg_content is not None

        # Get parameter estimation
        recommendation = await workflow.estimate_initial_parameters(session.id)
        assert recommendation.power_percent > 0

        # Record test results
        test_results = {
            "test_type": "cutting",
            "thickness": 3.0,
            "power_percent": recommendation.power_percent,
            "speed_mm_min": recommendation.speed_mm_min,
            "measured_kerf": 0.18,
            "edge_quality_score": 8.0,
            "overall_rating": 8.5,
            "cut_success": True
        }

        test_result = await workflow.record_test_results(session.id, test_results)
        assert test_result.success is True
        assert test_result.quality_score == 8.5

        # Finalize calibration
        final_result = await workflow.finalize_calibration(session.id)
        assert final_result["success"] is True
        assert "parameter_id" in final_result

    async def test_quality_prediction_with_feedback(self, test_db: AsyncSession, sample_material: Material):
        """Test quality prediction and feedback loop."""
        predictor = QualityPredictionService(test_db)

        # Make initial prediction
        prediction = await predictor.predict_quality(
            material_id=sample_material.id,
            thickness=3.0,
            power_percent=70.0,
            speed_mm_min=1000.0
        )

        # Simulate feedback
        from backend.app.services.quality_predictor import FeedbackData
        feedback = FeedbackData(
            prediction_id=prediction.prediction_id,
            actual_quality=8.0,
            actual_metrics={"edge_smoothness": 7.5},
            user_notes="Good cut quality",
            images=[],
            measurement_data={"kerf_width": 0.19}
        )

        feedback_result = await predictor.submit_feedback(prediction.prediction_id, feedback)
        assert feedback_result["feedback_processed"] is True
        assert 0.0 <= feedback_result["prediction_accuracy"] <= 1.0

    async def test_parameter_validation_integration(self, test_db: AsyncSession, sample_material: Material, sample_cutting_parameter: CuttingParameter):
        """Test parameter validation with historical data."""
        validator = ParameterValidator(test_db)

        # Add some test data
        test = CalibrationTest(
            material_id=sample_material.id,
            user_id=1,
            test_name="Integration Test",
            test_type="cutting",
            status=TestStatus.COMPLETED.value,
            thickness_tested=4.0,
            power_used=75.0,
            speed_used=1000.0,
            passes_used=1,
            overall_success_rating=8.0,
            test_date=datetime.now()
        )
        test_db.add(test)
        await test_db.commit()

        # Validate similar parameters
        result = await validator.validate_cutting_parameters(
            material_id=sample_material.id,
            thickness=4.0,
            power_percent=73.0,  # Similar to test data
            speed_mm_min=950.0,  # Similar to test data
            validation_level=ValidationLevel.INTERMEDIATE
        )

        assert result.status in [ParameterStatus.VALID, ParameterStatus.WARNING]
        # Should have higher confidence due to historical data
        assert result.confidence > 0.5


if __name__ == "__main__":
    # Run tests with verbose output
    pytest.main([__file__, "-v", "--tb=short"])