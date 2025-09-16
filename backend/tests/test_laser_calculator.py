"""
Comprehensive tests for laser calculator algorithms.
"""
import pytest
from unittest.mock import AsyncMock, MagicMock
from sqlalchemy.ext.asyncio import AsyncSession

from app.services.laser_calculator import LaserCalculatorService, MaterialProperties, LaserBeamProperties
from app.models.material import Material, CuttingParameter, EngravingParameter
from app.schemas.material import CalculationRequest, OptimizationTarget


@pytest.fixture
def mock_db():
    """Mock database session."""
    return AsyncMock(spec=AsyncSession)


@pytest.fixture
def sample_material():
    """Sample material for testing."""
    return Material(
        id=1,
        name="Test Wood",
        category="wood",
        density=650,
        melting_point=250,
        thermal_conductivity=0.15,
        specific_heat=1600,
        absorption_coefficient=0.85,
        reflectivity=0.10,
        vaporization_temperature=400,
        thickness_min=3.0,
        thickness_max=25.0
    )


@pytest.fixture
def sample_cutting_parameters():
    """Sample cutting parameters for testing."""
    return [
        CuttingParameter(
            id=1,
            material_id=1,
            thickness_min=3.0,
            thickness_max=6.0,
            power_percent=45,
            speed_mm_min=800,
            passes=1,
            kerf_width=0.15,
            kerf_compensation=0.075
        ),
        CuttingParameter(
            id=2,
            material_id=1,
            thickness_min=6.0,
            thickness_max=12.0,
            power_percent=65,
            speed_mm_min=500,
            passes=1,
            kerf_width=0.18,
            kerf_compensation=0.09
        )
    ]


@pytest.fixture
def sample_engraving_parameters():
    """Sample engraving parameters for testing."""
    return [
        EngravingParameter(
            id=1,
            material_id=1,
            depth_target=0.1,
            power_percent=25,
            speed_mm_min=1200,
            passes=1,
            line_spacing=0.1,
            overlap_percent=15
        ),
        EngravingParameter(
            id=2,
            material_id=1,
            depth_target=0.3,
            power_percent=40,
            speed_mm_min=800,
            passes=1,
            line_spacing=0.12,
            overlap_percent=20
        )
    ]


@pytest.fixture
def calculator_service(mock_db):
    """Laser calculator service instance."""
    return LaserCalculatorService(mock_db)


class TestMaterialProperties:
    """Test material property calculations."""

    def test_extract_material_properties(self, calculator_service, sample_material):
        """Test extraction of material properties from database model."""
        props = calculator_service._extract_material_properties(sample_material)

        assert isinstance(props, MaterialProperties)
        assert props.density == 650
        assert props.melting_point == 250
        assert props.thermal_conductivity == 0.15
        assert props.absorption_coefficient == 0.85

    def test_material_defaults(self, calculator_service):
        """Test material category defaults."""
        wood_defaults = calculator_service._get_material_defaults("wood")
        assert wood_defaults["density"] == 600
        assert wood_defaults["absorption_coefficient"] == 0.85

        acrylic_defaults = calculator_service._get_material_defaults("acrylic")
        assert acrylic_defaults["density"] == 1180
        assert acrylic_defaults["melting_point"] == 160

        metal_defaults = calculator_service._get_material_defaults("metal")
        assert metal_defaults["reflectivity"] == 0.80

        # Test unknown category defaults to wood
        unknown_defaults = calculator_service._get_material_defaults("unknown")
        assert unknown_defaults == wood_defaults


class TestParameterInterpolation:
    """Test parameter interpolation algorithms."""

    def test_cutting_parameter_interpolation_exact_match(self, calculator_service, sample_cutting_parameters):
        """Test interpolation with exact thickness match."""
        thickness = 5.0  # Within first parameter range
        power, speed, kerf = calculator_service._interpolate_cutting_parameters(
            sample_cutting_parameters, thickness
        )

        # Should match first parameter exactly
        assert power == 45
        assert speed == 800
        assert kerf == 0.15

    def test_cutting_parameter_interpolation_between_ranges(self, calculator_service, sample_cutting_parameters):
        """Test interpolation between parameter ranges."""
        thickness = 7.0  # Between 6.0 and 12.0 range
        power, speed, kerf = calculator_service._interpolate_cutting_parameters(
            sample_cutting_parameters, thickness
        )

        # Should interpolate between ranges
        assert 45 < power < 65
        assert 500 < speed < 800
        assert 0.15 < kerf < 0.18

    def test_cutting_parameter_interpolation_extrapolation(self, calculator_service, sample_cutting_parameters):
        """Test extrapolation beyond available ranges."""
        thickness = 15.0  # Beyond available ranges
        power, speed, kerf = calculator_service._interpolate_cutting_parameters(
            sample_cutting_parameters, thickness
        )

        # Should extrapolate from upper bound
        assert power == 65 * 1.1  # 10% increase for extrapolation
        assert speed == 500 * 0.9  # 10% decrease for extrapolation

    def test_engraving_parameter_interpolation(self, calculator_service, sample_engraving_parameters):
        """Test engraving parameter interpolation."""
        target_depth = 0.2  # Between 0.1 and 0.3
        power, speed, line_spacing = calculator_service._interpolate_engraving_parameters(
            sample_engraving_parameters, target_depth
        )

        # Should interpolate between values
        assert 25 < power < 40
        assert 800 < speed < 1200
        assert 0.1 <= line_spacing <= 0.12

    def test_single_parameter_interpolation(self, calculator_service):
        """Test interpolation with single parameter."""
        single_param = [CuttingParameter(
            material_id=1,
            thickness_min=3.0,
            thickness_max=6.0,
            power_percent=50,
            speed_mm_min=600,
            passes=1,
            kerf_width=0.16,
            kerf_compensation=0.08
        )]

        power, speed, kerf = calculator_service._interpolate_cutting_parameters(single_param, 5.0)
        assert power == 50
        assert speed == 600
        assert kerf == 0.16


class TestParameterOptimization:
    """Test parameter optimization algorithms."""

    def test_cutting_optimization_speed_priority(self, calculator_service):
        """Test cutting optimization for speed priority."""
        base_power, base_speed = 50, 500
        thickness = 6.0

        power, speed, passes = calculator_service._optimize_cutting_parameters(
            base_power, base_speed, OptimizationTarget.SPEED, thickness
        )

        # Speed priority: higher power, higher speed
        assert power > base_power
        assert speed > base_speed
        assert passes == 1

    def test_cutting_optimization_quality_priority(self, calculator_service):
        """Test cutting optimization for quality priority."""
        base_power, base_speed = 50, 500
        thickness = 6.0

        power, speed, passes = calculator_service._optimize_cutting_parameters(
            base_power, base_speed, OptimizationTarget.QUALITY, thickness
        )

        # Quality priority: lower power, lower speed
        assert power < base_power
        assert speed < base_speed

    def test_cutting_optimization_balanced(self, calculator_service):
        """Test cutting optimization for balanced priority."""
        base_power, base_speed = 50, 500
        thickness = 6.0

        power, speed, passes = calculator_service._optimize_cutting_parameters(
            base_power, base_speed, OptimizationTarget.BALANCED, thickness
        )

        # Balanced: should maintain base values
        assert power == base_power
        assert speed == base_speed

    def test_engraving_optimization_speed_priority(self, calculator_service):
        """Test engraving optimization for speed priority."""
        base_power, base_speed = 30, 800
        target_depth = 0.2

        power, speed, passes = calculator_service._optimize_engraving_parameters(
            base_power, base_speed, OptimizationTarget.SPEED, target_depth
        )

        # Speed priority: higher power, higher speed, fewer passes
        assert power > base_power
        assert speed > base_speed
        assert passes == 1

    def test_engraving_optimization_quality_priority(self, calculator_service):
        """Test engraving optimization for quality priority."""
        base_power, base_speed = 30, 800
        target_depth = 0.2

        power, speed, passes = calculator_service._optimize_engraving_parameters(
            base_power, base_speed, OptimizationTarget.QUALITY, target_depth
        )

        # Quality priority: lower power, lower speed, more passes
        assert power < base_power
        assert speed < base_speed
        assert passes > 1


class TestPhysicsCalculations:
    """Test physics-based calculations."""

    def test_cutting_physics_calculation(self, calculator_service):
        """Test physics-based cutting parameter calculation."""
        mat_props = MaterialProperties(
            density=650, melting_point=250, thermal_conductivity=0.15,
            specific_heat=1600, absorption_coefficient=0.85,
            reflectivity=0.10, vaporization_temperature=400
        )
        laser_props = LaserBeamProperties(
            wavelength=10600, max_power=100, beam_diameter=0.2
        )
        thickness = 6.0

        power, speed, kerf = calculator_service._calculate_cutting_from_physics(
            mat_props, laser_props, thickness
        )

        # Validate ranges
        assert 0 <= power <= 100
        assert speed > 0
        assert kerf >= laser_props.beam_diameter

    def test_engraving_physics_calculation(self, calculator_service):
        """Test physics-based engraving parameter calculation."""
        mat_props = MaterialProperties(
            density=650, melting_point=250, thermal_conductivity=0.15,
            specific_heat=1600, absorption_coefficient=0.85,
            reflectivity=0.10, vaporization_temperature=400
        )
        laser_props = LaserBeamProperties(
            wavelength=10600, max_power=100, beam_diameter=0.2
        )
        target_depth = 0.2

        power, speed, line_spacing = calculator_service._calculate_engraving_from_physics(
            mat_props, laser_props, target_depth
        )

        # Validate ranges
        assert 0 <= power <= 100
        assert speed > 0
        assert line_spacing > 0


class TestKerfCalculations:
    """Test kerf compensation calculations."""

    def test_kerf_compensation_wood(self, calculator_service):
        """Test kerf compensation for wood."""
        kerf_width = 0.15
        compensation = calculator_service._calculate_kerf_compensation(kerf_width, "wood")

        # Wood factor is 0.5
        assert compensation == kerf_width * 0.5

    def test_kerf_compensation_acrylic(self, calculator_service):
        """Test kerf compensation for acrylic."""
        kerf_width = 0.12
        compensation = calculator_service._calculate_kerf_compensation(kerf_width, "acrylic")

        # Acrylic factor is 0.6
        assert compensation == kerf_width * 0.6

    def test_kerf_compensation_unknown_material(self, calculator_service):
        """Test kerf compensation for unknown material."""
        kerf_width = 0.18
        compensation = calculator_service._calculate_kerf_compensation(kerf_width, "unknown")

        # Unknown defaults to 0.5 factor
        assert compensation == kerf_width * 0.5


class TestTimeEstimation:
    """Test time estimation algorithms."""

    def test_cutting_time_estimation(self, calculator_service):
        """Test cutting time estimation."""
        perimeter = 100  # mm
        speed = 500      # mm/min
        passes = 2

        time = calculator_service._estimate_cutting_time(perimeter, speed, passes)

        # Base time + overhead
        expected_base = (perimeter * passes) / speed
        expected_with_overhead = expected_base * 1.2

        assert time == expected_with_overhead

    def test_engraving_time_estimation(self, calculator_service):
        """Test engraving time estimation."""
        area = 100          # mm²
        speed = 800         # mm/min
        line_spacing = 0.1  # mm
        passes = 1

        time = calculator_service._estimate_engraving_time(area, speed, line_spacing, passes)

        # Should account for path length and overhead
        assert time > 0
        assert isinstance(time, float)


class TestQualityPrediction:
    """Test quality prediction algorithms."""

    def test_cutting_quality_prediction(self, calculator_service):
        """Test cutting quality score prediction."""
        mat_props = MaterialProperties(
            density=650, melting_point=250, thermal_conductivity=0.15,
            specific_heat=1600, absorption_coefficient=0.85,
            reflectivity=0.10, vaporization_temperature=400
        )

        score = calculator_service._predict_cutting_quality(
            50, 500, 6.0, mat_props, OptimizationTarget.BALANCED
        )

        # Quality score should be between 0 and 10
        assert 0 <= score <= 10

    def test_engraving_quality_prediction(self, calculator_service):
        """Test engraving quality score prediction."""
        mat_props = MaterialProperties(
            density=650, melting_point=250, thermal_conductivity=0.15,
            specific_heat=1600, absorption_coefficient=0.85,
            reflectivity=0.10, vaporization_temperature=400
        )

        score = calculator_service._predict_engraving_quality(
            30, 800, 0.1, 0.2, mat_props, OptimizationTarget.BALANCED
        )

        # Quality score should be between 0 and 10
        assert 0 <= score <= 10

    def test_quality_priority_impact(self, calculator_service):
        """Test that quality priority affects quality scores."""
        mat_props = MaterialProperties(
            density=650, melting_point=250, thermal_conductivity=0.15,
            specific_heat=1600, absorption_coefficient=0.85,
            reflectivity=0.10, vaporization_temperature=400
        )

        balanced_score = calculator_service._predict_cutting_quality(
            50, 500, 6.0, mat_props, OptimizationTarget.BALANCED
        )
        quality_score = calculator_service._predict_cutting_quality(
            50, 500, 6.0, mat_props, OptimizationTarget.QUALITY
        )
        speed_score = calculator_service._predict_cutting_quality(
            50, 500, 6.0, mat_props, OptimizationTarget.SPEED
        )

        # Quality priority should give highest score
        assert quality_score >= balanced_score
        assert balanced_score >= speed_score


class TestAdviceGeneration:
    """Test warning and recommendation generation."""

    def test_cutting_advice_high_power(self, calculator_service, sample_material):
        """Test cutting advice for high power settings."""
        warnings, recommendations = calculator_service._generate_cutting_advice(
            85, 500, 6.0, sample_material, 7.0
        )

        # Should warn about high power
        assert any("high power" in warning.lower() for warning in warnings)

    def test_cutting_advice_thick_material(self, calculator_service, sample_material):
        """Test cutting advice for thick materials."""
        warnings, recommendations = calculator_service._generate_cutting_advice(
            50, 500, 12.0, sample_material, 7.0
        )

        # Should recommend multiple passes for thick material
        assert any("multiple passes" in rec.lower() for rec in recommendations)

    def test_cutting_advice_toxic_material(self, calculator_service):
        """Test cutting advice for toxic materials."""
        toxic_material = Material(
            id=1, name="Test Toxic", category="composite",
            toxic_fumes=True, fire_risk="high"
        )

        warnings, recommendations = calculator_service._generate_cutting_advice(
            50, 500, 6.0, toxic_material, 7.0
        )

        # Should warn about toxic fumes and fire risk
        assert any("toxic" in warning.lower() for warning in warnings)
        assert any("fire risk" in warning.lower() for warning in warnings)

    def test_engraving_advice_deep_engraving(self, calculator_service, sample_material):
        """Test engraving advice for deep engraving."""
        warnings, recommendations = calculator_service._generate_engraving_advice(
            40, 600, 15.0, 20.0, sample_material, 6.0  # 15mm deep in 20mm material
        )

        # Should warn about deep engraving
        assert any("deep engraving" in warning.lower() for warning in warnings)

    def test_engraving_advice_high_speed(self, calculator_service, sample_material):
        """Test engraving advice for high speed."""
        warnings, recommendations = calculator_service._generate_engraving_advice(
            30, 2000, 0.2, 6.0, sample_material, 6.0
        )

        # Should warn about high speed
        assert any("high speed" in warning.lower() for warning in warnings)


class TestMultiPassStrategy:
    """Test multi-pass cutting strategy."""

    @pytest.mark.asyncio
    async def test_single_pass_strategy(self, calculator_service, mock_db, sample_material):
        """Test strategy for thin material (single pass)."""
        mock_db.scalar.return_value = sample_material

        strategy = await calculator_service.calculate_multi_pass_strategy(1, 5.0, 6.0)

        assert strategy["passes"] == 1
        assert strategy["strategy"] == "single_pass"
        assert strategy["total_time_multiplier"] == 1.0

    @pytest.mark.asyncio
    async def test_multi_pass_strategy(self, calculator_service, mock_db, sample_material):
        """Test strategy for thick material (multiple passes)."""
        mock_db.scalar.return_value = sample_material

        strategy = await calculator_service.calculate_multi_pass_strategy(1, 15.0, 6.0)

        assert strategy["passes"] > 1
        assert strategy["strategy"] == "multi_pass"
        assert strategy["total_time_multiplier"] > 1.0
        assert "cooling_time" in strategy

    def test_cooling_time_calculation(self, calculator_service):
        """Test cooling time calculation."""
        cooling_time = calculator_service._calculate_cooling_time(3.0, 0.15)

        assert cooling_time > 0
        assert isinstance(cooling_time, float)


class TestCostEstimation:
    """Test material cost estimation."""

    @pytest.mark.asyncio
    async def test_cost_estimation_with_price(self, calculator_service, mock_db):
        """Test cost estimation when material has price data."""
        material_with_cost = Material(
            id=1, name="Test Material", category="wood",
            cost_per_unit=25.0  # $25 per sheet
        )
        mock_db.scalar.return_value = material_with_cost

        cost = await calculator_service.estimate_material_cost(1, 50000, 1.2)  # 50,000 mm²

        # Standard sheet is 600x400 = 240,000 mm²
        # 50,000 mm² with 1.2 waste factor = 60,000 mm²
        # 60,000 / 240,000 = 0.25 sheets
        # 0.25 * $25 = $6.25
        expected_cost = 6.25
        assert cost == expected_cost

    @pytest.mark.asyncio
    async def test_cost_estimation_without_price(self, calculator_service, mock_db):
        """Test cost estimation when material has no price data."""
        material_without_cost = Material(
            id=1, name="Test Material", category="wood",
            cost_per_unit=None
        )
        mock_db.scalar.return_value = material_without_cost

        cost = await calculator_service.estimate_material_cost(1, 50000, 1.2)

        assert cost is None

    @pytest.mark.asyncio
    async def test_cost_estimation_material_not_found(self, calculator_service, mock_db):
        """Test cost estimation when material doesn't exist."""
        mock_db.scalar.return_value = None

        cost = await calculator_service.estimate_material_cost(999, 50000, 1.2)

        assert cost is None


class TestEndToEndCalculation:
    """Test complete calculation workflows."""

    @pytest.mark.asyncio
    async def test_cutting_calculation_workflow(self, calculator_service, mock_db, sample_material, sample_cutting_parameters):
        """Test complete cutting parameter calculation."""
        # Mock database responses
        mock_db.scalar.return_value = sample_material
        mock_db.execute.return_value.scalars.return_value.all.return_value = sample_cutting_parameters

        request = CalculationRequest(
            material_id=1,
            thickness=5.0,
            operation_type="cutting",
            quality_priority=OptimizationTarget.BALANCED
        )

        result = await calculator_service.calculate_parameters(request)

        assert result.material_name == "Test Wood"
        assert result.thickness == 5.0
        assert result.operation_type == "cutting"
        assert result.power_percent > 0
        assert result.speed_mm_min > 0
        assert result.kerf_width > 0
        assert 0 <= result.quality_score <= 10
        assert 0 <= result.confidence <= 1

    @pytest.mark.asyncio
    async def test_engraving_calculation_workflow(self, calculator_service, mock_db, sample_material, sample_engraving_parameters):
        """Test complete engraving parameter calculation."""
        # Mock database responses
        mock_db.scalar.return_value = sample_material
        mock_db.execute.return_value.scalars.return_value.all.return_value = sample_engraving_parameters

        request = CalculationRequest(
            material_id=1,
            thickness=6.0,
            operation_type="engraving",
            target_depth=0.2,
            quality_priority=OptimizationTarget.QUALITY
        )

        result = await calculator_service.calculate_parameters(request)

        assert result.material_name == "Test Wood"
        assert result.operation_type == "engraving"
        assert result.line_spacing > 0
        assert result.overlap_percent > 0
        assert result.estimated_time > 0

    @pytest.mark.asyncio
    async def test_calculation_with_nonexistent_material(self, calculator_service, mock_db):
        """Test calculation with non-existent material."""
        mock_db.scalar.return_value = None

        request = CalculationRequest(
            material_id=999,
            thickness=5.0,
            operation_type="cutting"
        )

        with pytest.raises(ValueError, match="Material with ID 999 not found"):
            await calculator_service.calculate_parameters(request)

    @pytest.mark.asyncio
    async def test_engraving_without_target_depth(self, calculator_service, mock_db, sample_material):
        """Test engraving calculation without target depth."""
        mock_db.scalar.return_value = sample_material

        request = CalculationRequest(
            material_id=1,
            thickness=5.0,
            operation_type="engraving"
            # Missing target_depth
        )

        with pytest.raises(ValueError, match="Target depth required for engraving operations"):
            await calculator_service.calculate_parameters(request)


if __name__ == "__main__":
    pytest.main([__file__, "-v"])