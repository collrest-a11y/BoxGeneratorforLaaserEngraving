"""
Tests for material calibration service and test pattern generation.
"""
import pytest
from unittest.mock import AsyncMock, MagicMock
from sqlalchemy.ext.asyncio import AsyncSession

from app.services.material_calibration_service import (
    MaterialCalibrationService, CalibrationTestPattern,
    CalibrationRecommendation
)
from app.models.material import Material, CuttingParameter, EngravingParameter, MaterialCalibration
from app.schemas.material import EdgeQuality


@pytest.fixture
def mock_db():
    """Mock database session."""
    return AsyncMock(spec=AsyncSession)


@pytest.fixture
def sample_material():
    """Sample material for testing."""
    return Material(
        id=1,
        name="Test Plywood",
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
def calibration_service(mock_db):
    """Material calibration service instance."""
    return MaterialCalibrationService(mock_db)


@pytest.fixture
def sample_calibration_data():
    """Sample calibration test data."""
    return [
        {
            "test_type": "cutting",
            "parameters": {"power": 45, "speed": 800, "thickness": 6.0},
            "cut_quality": "good",
            "kerf_measured": 0.15,
            "notes": "Clean cut, minimal charring"
        },
        {
            "test_type": "cutting",
            "parameters": {"power": 55, "speed": 600, "thickness": 6.0},
            "cut_quality": "excellent",
            "kerf_measured": 0.16,
            "notes": "Perfect cut quality"
        },
        {
            "test_type": "engraving",
            "parameters": {"power": 30, "speed": 1000, "depth": 0.2},
            "target_depth": 0.2,
            "depth_achieved": 0.18,
            "surface_quality": "smooth"
        }
    ]


class TestTestPatternGeneration:
    """Test test pattern generation functionality."""

    @pytest.mark.asyncio
    async def test_generate_cutting_test_patterns(self, calibration_service, mock_db, sample_material):
        """Test generation of cutting test patterns."""
        mock_db.scalar.return_value = sample_material

        patterns = await calibration_service._generate_cutting_test_patterns(sample_material)

        assert len(patterns) == 3
        pattern_names = [p.name for p in patterns]
        assert "Power/Speed Matrix Test" in pattern_names
        assert "Kerf Measurement Test" in pattern_names
        assert "Edge Quality Test" in pattern_names

        # Verify all patterns have required attributes
        for pattern in patterns:
            assert isinstance(pattern, CalibrationTestPattern)
            assert pattern.name
            assert pattern.description
            assert pattern.svg_content
            assert pattern.test_parameters
            assert pattern.expected_results

    @pytest.mark.asyncio
    async def test_generate_engraving_test_patterns(self, calibration_service, sample_material):
        """Test generation of engraving test patterns."""
        patterns = await calibration_service._generate_engraving_test_patterns(sample_material)

        assert len(patterns) == 3
        pattern_names = [p.name for p in patterns]
        assert "Depth Progression Test" in pattern_names
        assert "Line Spacing Test" in pattern_names
        assert "Power Consistency Test" in pattern_names

        # Verify all patterns have required attributes
        for pattern in patterns:
            assert isinstance(pattern, CalibrationTestPattern)
            assert pattern.name
            assert pattern.description
            assert pattern.svg_content

    @pytest.mark.asyncio
    async def test_generate_both_pattern_types(self, calibration_service, mock_db, sample_material):
        """Test generation of both cutting and engraving patterns."""
        mock_db.scalar.return_value = sample_material

        patterns = await calibration_service.generate_test_patterns(1, "both")

        assert len(patterns) == 6  # 3 cutting + 3 engraving
        cutting_patterns = [p for p in patterns if "cut" in p.name.lower() or "kerf" in p.name.lower() or "edge" in p.name.lower()]
        engraving_patterns = [p for p in patterns if "depth" in p.name.lower() or "spacing" in p.name.lower() or "consistency" in p.name.lower()]

        assert len(cutting_patterns) == 3
        assert len(engraving_patterns) == 3

    @pytest.mark.asyncio
    async def test_generate_cutting_only_patterns(self, calibration_service, mock_db, sample_material):
        """Test generation of cutting-only patterns."""
        mock_db.scalar.return_value = sample_material

        patterns = await calibration_service.generate_test_patterns(1, "cutting")

        assert len(patterns) == 3
        for pattern in patterns:
            assert any(keyword in pattern.name.lower()
                      for keyword in ["cut", "kerf", "edge", "matrix"])

    @pytest.mark.asyncio
    async def test_generate_engraving_only_patterns(self, calibration_service, mock_db, sample_material):
        """Test generation of engraving-only patterns."""
        mock_db.scalar.return_value = sample_material

        patterns = await calibration_service.generate_test_patterns(1, "engraving")

        assert len(patterns) == 3
        for pattern in patterns:
            assert any(keyword in pattern.name.lower()
                      for keyword in ["depth", "spacing", "consistency"])

    @pytest.mark.asyncio
    async def test_generate_patterns_material_not_found(self, calibration_service, mock_db):
        """Test pattern generation with non-existent material."""
        mock_db.scalar.return_value = None

        with pytest.raises(ValueError, match="Material not found"):
            await calibration_service.generate_test_patterns(999, "both")


class TestSpecificPatternGeneration:
    """Test specific pattern generation methods."""

    @pytest.mark.asyncio
    async def test_power_speed_matrix_pattern(self, calibration_service, sample_material):
        """Test power/speed matrix pattern generation."""
        pattern = await calibration_service._create_power_speed_matrix_pattern(sample_material)

        assert pattern.name == "Power/Speed Matrix Test"
        assert "power_range" in pattern.test_parameters
        assert "speed_range" in pattern.test_parameters
        assert len(pattern.test_parameters["power_range"]) == 5
        assert len(pattern.test_parameters["speed_range"]) == 5

        # Verify SVG content contains grid structure
        assert "<svg" in pattern.svg_content
        assert "rect" in pattern.svg_content
        assert "data-power" in pattern.svg_content
        assert "data-speed" in pattern.svg_content

    @pytest.mark.asyncio
    async def test_kerf_measurement_pattern(self, calibration_service, sample_material):
        """Test kerf measurement pattern generation."""
        pattern = await calibration_service._create_kerf_measurement_pattern(sample_material)

        assert pattern.name == "Kerf Measurement Test"
        assert "shapes" in pattern.test_parameters
        assert len(pattern.test_parameters["shapes"]) == 3

        # Verify SVG contains measurement elements
        assert "<svg" in pattern.svg_content
        assert "rect" in pattern.svg_content
        assert "line" in pattern.svg_content  # Reference lines

    @pytest.mark.asyncio
    async def test_edge_quality_pattern(self, calibration_service, sample_material):
        """Test edge quality pattern generation."""
        pattern = await calibration_service._create_edge_quality_pattern(sample_material)

        assert pattern.name == "Edge Quality Test"
        assert "shapes" in pattern.test_parameters
        assert "evaluation_criteria" in pattern.test_parameters

        # Verify SVG contains various shapes
        assert "<svg" in pattern.svg_content
        assert "line" in pattern.svg_content
        assert "path" in pattern.svg_content
        assert "circle" in pattern.svg_content

    @pytest.mark.asyncio
    async def test_depth_progression_pattern(self, calibration_service, sample_material):
        """Test depth progression pattern generation."""
        pattern = await calibration_service._create_depth_progression_pattern(sample_material)

        assert pattern.name == "Depth Progression Test"
        assert "depths" in pattern.test_parameters
        assert len(pattern.test_parameters["depths"]) == 5

        # Verify progressive opacity in SVG
        assert "<svg" in pattern.svg_content
        assert "opacity=" in pattern.svg_content

    @pytest.mark.asyncio
    async def test_line_spacing_pattern(self, calibration_service, sample_material):
        """Test line spacing pattern generation."""
        pattern = await calibration_service._create_line_spacing_pattern(sample_material)

        assert pattern.name == "Line Spacing Test"
        assert "line_spacing" in pattern.test_parameters
        assert len(pattern.test_parameters["line_spacing"]) == 6

        # Verify SVG contains spacing samples
        assert "<svg" in pattern.svg_content
        assert "spacing_" in pattern.svg_content  # Group IDs

    def test_matrix_svg_generation(self, calibration_service):
        """Test SVG generation for power/speed matrix."""
        power_range = [40, 50, 60]
        speed_range = [400, 500, 600]

        svg_content = calibration_service._generate_matrix_svg(power_range, speed_range)

        assert "<svg" in svg_content
        assert "</svg>" in svg_content
        assert svg_content.count("<rect") == 9  # 3x3 grid
        assert "data-power" in svg_content
        assert "data-speed" in svg_content


class TestCalibrationAnalysis:
    """Test calibration result analysis."""

    @pytest.mark.asyncio
    async def test_analyze_calibration_results(self, calibration_service, sample_calibration_data):
        """Test analysis of calibration results."""
        recommendations = await calibration_service.analyze_calibration_results(1, sample_calibration_data)

        assert len(recommendations) >= 1
        for rec in recommendations:
            assert isinstance(rec, CalibrationRecommendation)
            assert rec.parameter_type in ["cutting", "engraving"]
            assert rec.current_values
            assert rec.recommended_values
            assert 0 <= rec.confidence <= 1
            assert rec.reasoning

    @pytest.mark.asyncio
    async def test_analyze_cutting_calibration(self, calibration_service, mock_db):
        """Test cutting calibration analysis."""
        cutting_tests = [
            {
                "test_type": "cutting",
                "parameters": {"power": 45, "speed": 800},
                "cut_quality": "good"
            },
            {
                "test_type": "cutting",
                "parameters": {"power": 55, "speed": 600},
                "cut_quality": "excellent"
            }
        ]

        # Mock database call for current parameters
        mock_db.execute.return_value.scalar_one_or_none.return_value = None

        recommendations = await calibration_service._analyze_cutting_calibration(1, cutting_tests)

        assert len(recommendations) == 1
        rec = recommendations[0]
        assert rec.parameter_type == "cutting"
        assert rec.recommended_values["power"] == 55  # Best quality parameters
        assert rec.recommended_values["speed"] == 600

    @pytest.mark.asyncio
    async def test_analyze_engraving_calibration(self, calibration_service, mock_db):
        """Test engraving calibration analysis."""
        engraving_tests = [
            {
                "test_type": "engraving",
                "parameters": {"power": 30, "speed": 1000},
                "target_depth": 0.2,
                "depth_achieved": 0.15  # 75% accuracy
            },
            {
                "test_type": "engraving",
                "parameters": {"power": 35, "speed": 800},
                "target_depth": 0.2,
                "depth_achieved": 0.19  # 95% accuracy
            }
        ]

        # Mock database call for current parameters
        mock_db.execute.return_value.scalar_one_or_none.return_value = None

        recommendations = await calibration_service._analyze_engraving_calibration(1, engraving_tests)

        assert len(recommendations) == 1
        rec = recommendations[0]
        assert rec.parameter_type == "engraving"
        assert rec.recommended_values["power"] == 35  # Better accuracy parameters
        assert rec.recommended_values["speed"] == 800
        assert rec.confidence > 0.8  # High confidence due to good accuracy

    def test_quality_to_score_conversion(self, calibration_service):
        """Test quality rating to numerical score conversion."""
        assert calibration_service._quality_to_score("poor") == 2
        assert calibration_service._quality_to_score("fair") == 5
        assert calibration_service._quality_to_score("good") == 7
        assert calibration_service._quality_to_score("excellent") == 10
        assert calibration_service._quality_to_score("unknown") == 0


class TestParameterApplication:
    """Test application of calibration recommendations."""

    @pytest.mark.asyncio
    async def test_apply_calibration_recommendations(self, calibration_service, mock_db):
        """Test applying calibration recommendations."""
        recommendations = [
            CalibrationRecommendation(
                parameter_type="cutting",
                current_values={"power": 50, "speed": 500},
                recommended_values={"power": 55, "speed": 600, "thickness": 6.0, "kerf_width": 0.16},
                confidence=0.9,
                reasoning="Test results"
            ),
            CalibrationRecommendation(
                parameter_type="engraving",
                current_values={"power": 30, "speed": 800},
                recommended_values={"power": 35, "speed": 850, "depth": 0.2, "line_spacing": 0.12},
                confidence=0.85,
                reasoning="Depth accuracy improved"
            )
        ]

        results = await calibration_service.apply_calibration_recommendations(1, recommendations, 1)

        assert results["applied_recommendations"] == 2
        assert len(results["errors"]) == 0
        mock_db.add.assert_called()  # Verify parameters were added
        mock_db.commit.assert_called_once()

    @pytest.mark.asyncio
    async def test_apply_cutting_recommendation(self, calibration_service, mock_db):
        """Test applying cutting parameter recommendation."""
        recommendation = CalibrationRecommendation(
            parameter_type="cutting",
            current_values={"power": 50, "speed": 500},
            recommended_values={"power": 55, "speed": 600, "thickness": 6.0, "kerf_width": 0.16, "kerf_compensation": 0.08, "passes": 1},
            confidence=0.9,
            reasoning="Test results"
        )

        await calibration_service._apply_cutting_recommendation(1, recommendation, 1)

        # Verify CuttingParameter was added to database
        mock_db.add.assert_called_once()
        added_param = mock_db.add.call_args[0][0]
        assert added_param.material_id == 1
        assert added_param.power_percent == 55
        assert added_param.speed_mm_min == 600
        assert added_param.tested_by == 1

    @pytest.mark.asyncio
    async def test_apply_engraving_recommendation(self, calibration_service, mock_db):
        """Test applying engraving parameter recommendation."""
        recommendation = CalibrationRecommendation(
            parameter_type="engraving",
            current_values={"power": 30, "speed": 800},
            recommended_values={"power": 35, "speed": 850, "depth": 0.2, "line_spacing": 0.12, "overlap": 20, "passes": 1},
            confidence=0.85,
            reasoning="Depth accuracy improved"
        )

        await calibration_service._apply_engraving_recommendation(1, recommendation, 1)

        # Verify EngravingParameter was added to database
        mock_db.add.assert_called_once()
        added_param = mock_db.add.call_args[0][0]
        assert added_param.material_id == 1
        assert added_param.power_percent == 35
        assert added_param.speed_mm_min == 850
        assert added_param.depth_target == 0.2
        assert added_param.tested_by == 1


class TestCalibrationHistory:
    """Test calibration history functionality."""

    @pytest.mark.asyncio
    async def test_get_calibration_history(self, calibration_service, mock_db):
        """Test retrieval of calibration history."""
        # Mock calibration records
        calibrations = [
            MaterialCalibration(
                id=1,
                material_id=1,
                user_id=1,
                thickness_tested=6.0,
                power_tested=55,
                speed_tested=600,
                cut_quality=EdgeQuality.EXCELLENT,
                kerf_measured=0.16,
                notes="Perfect cut",
                verified_by_admin=True
            ),
            MaterialCalibration(
                id=2,
                material_id=1,
                user_id=1,
                thickness_tested=6.0,
                power_tested=50,
                speed_tested=700,
                cut_quality=EdgeQuality.GOOD,
                kerf_measured=0.15,
                notes="Good quality",
                verified_by_admin=False
            )
        ]

        mock_db.execute.return_value.scalars.return_value.all.return_value = calibrations

        history = await calibration_service.get_calibration_history(1, 1, 10)

        assert len(history) == 2
        for record in history:
            assert "id" in record
            assert "thickness_tested" in record
            assert "power_tested" in record
            assert "speed_tested" in record
            assert "cut_quality" in record
            assert "verified" in record

    @pytest.mark.asyncio
    async def test_get_calibration_history_no_user(self, calibration_service, mock_db):
        """Test calibration history retrieval without user filter."""
        mock_db.execute.return_value.scalars.return_value.all.return_value = []

        history = await calibration_service.get_calibration_history(1, None, 5)

        assert history == []
        # Verify query was constructed without user filter
        mock_db.execute.assert_called_once()


class TestCurrentParameterRetrieval:
    """Test retrieval of current material parameters."""

    @pytest.mark.asyncio
    async def test_get_current_cutting_parameters_with_data(self, calibration_service, mock_db):
        """Test getting current cutting parameters when data exists."""
        cutting_param = CuttingParameter(
            material_id=1,
            power_percent=55,
            speed_mm_min=600,
            passes=1,
            kerf_width=0.16
        )

        mock_db.execute.return_value.scalar_one_or_none.return_value = cutting_param

        params = await calibration_service._get_current_cutting_parameters(1)

        assert params["power"] == 55
        assert params["speed"] == 600
        assert params["passes"] == 1
        assert params["kerf_width"] == 0.16

    @pytest.mark.asyncio
    async def test_get_current_cutting_parameters_without_data(self, calibration_service, mock_db):
        """Test getting current cutting parameters when no data exists."""
        mock_db.execute.return_value.scalar_one_or_none.return_value = None

        params = await calibration_service._get_current_cutting_parameters(1)

        # Should return defaults
        assert params["power"] == 50
        assert params["speed"] == 500
        assert params["passes"] == 1
        assert params["kerf_width"] == 0.15

    @pytest.mark.asyncio
    async def test_get_current_engraving_parameters_with_data(self, calibration_service, mock_db):
        """Test getting current engraving parameters when data exists."""
        engraving_param = EngravingParameter(
            material_id=1,
            power_percent=35,
            speed_mm_min=800,
            depth_target=0.2,
            line_spacing=0.12
        )

        mock_db.execute.return_value.scalar_one_or_none.return_value = engraving_param

        params = await calibration_service._get_current_engraving_parameters(1)

        assert params["power"] == 35
        assert params["speed"] == 800
        assert params["depth"] == 0.2
        assert params["line_spacing"] == 0.12

    @pytest.mark.asyncio
    async def test_get_current_engraving_parameters_without_data(self, calibration_service, mock_db):
        """Test getting current engraving parameters when no data exists."""
        mock_db.execute.return_value.scalar_one_or_none.return_value = None

        params = await calibration_service._get_current_engraving_parameters(1)

        # Should return defaults
        assert params["power"] == 30
        assert params["speed"] == 800
        assert params["depth"] == 0.1
        assert params["line_spacing"] == 0.1


class TestErrorHandling:
    """Test error handling in calibration service."""

    @pytest.mark.asyncio
    async def test_analyze_empty_calibration_data(self, calibration_service):
        """Test analysis with empty calibration data."""
        recommendations = await calibration_service.analyze_calibration_results(1, [])

        assert recommendations == []

    @pytest.mark.asyncio
    async def test_analyze_invalid_calibration_data(self, calibration_service):
        """Test analysis with invalid calibration data."""
        invalid_data = [
            {"test_type": "unknown", "invalid": "data"},
            {"missing": "required_fields"}
        ]

        recommendations = await calibration_service.analyze_calibration_results(1, invalid_data)

        # Should handle gracefully and return empty recommendations
        assert recommendations == []

    @pytest.mark.asyncio
    async def test_apply_recommendations_with_errors(self, calibration_service, mock_db):
        """Test applying recommendations when errors occur."""
        # Mock database to raise an exception
        mock_db.add.side_effect = Exception("Database error")

        recommendations = [
            CalibrationRecommendation(
                parameter_type="cutting",
                current_values={},
                recommended_values={"power": 55, "speed": 600},
                confidence=0.9,
                reasoning="Test"
            )
        ]

        results = await calibration_service.apply_calibration_recommendations(1, recommendations, 1)

        assert results["applied_recommendations"] == 0
        assert len(results["errors"]) == 1
        assert "Database error" in results["errors"][0]


if __name__ == "__main__":
    pytest.main([__file__, "-v"])