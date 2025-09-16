"""
Tests for box generation service and algorithms.
"""
import pytest
from unittest.mock import Mock, patch
import math

from app.services.box_generator import BoxGeneratorService, Point, Panel, CutType, CutPath
from app.schemas.box import (
    BoxGenerationRequest,
    BoxValidationRequest,
    BoxPreviewRequest,
    JointType,
    BoxUnit,
    FileType,
)


class TestBoxGeneratorService:
    """Test cases for BoxGeneratorService."""

    def setup_method(self):
        """Set up test fixtures."""
        self.service = BoxGeneratorService()

    def test_unit_conversions(self):
        """Test unit conversion constants."""
        assert self.service.UNIT_CONVERSIONS[BoxUnit.MM] == 1.0
        assert self.service.UNIT_CONVERSIONS[BoxUnit.CM] == 10.0
        assert self.service.UNIT_CONVERSIONS[BoxUnit.INCH] == 25.4

    def test_validate_parameters_valid_box(self):
        """Test validation with valid box parameters."""
        request = BoxValidationRequest(
            length=100,
            width=80,
            height=60,
            thickness=3,
            unit=BoxUnit.MM,
            joint_type=JointType.FINGER,
            kerf_width=0.1,
            margin=5.0,
        )

        result = self.service.validate_parameters(request)

        assert result["is_valid"] is True
        assert len(result["errors"]) == 0
        assert "estimated_material" in result
        assert "estimated_cut_time" in result

    def test_validate_parameters_invalid_dimensions(self):
        """Test validation with invalid dimensions."""
        request = BoxValidationRequest(
            length=5,  # Too small
            width=5,   # Too small
            height=2,  # Too small
            thickness=0.3,  # Too thin
            unit=BoxUnit.MM,
            joint_type=JointType.FINGER,
            kerf_width=0.1,
            margin=5.0,
        )

        result = self.service.validate_parameters(request)

        assert result["is_valid"] is False
        assert len(result["errors"]) > 0
        assert any("Length must be at least 10mm" in error for error in result["errors"])
        assert any("Width must be at least 10mm" in error for error in result["errors"])
        assert any("Height must be at least 5mm" in error for error in result["errors"])
        assert any("Material thickness must be at least 0.5mm" in error for error in result["errors"])

    def test_validate_parameters_finger_joint_too_large(self):
        """Test validation with finger joints too large for dimensions."""
        request = BoxValidationRequest(
            length=30,
            width=30,
            height=20,
            thickness=3,
            unit=BoxUnit.MM,
            joint_type=JointType.FINGER,
            finger_width=20,  # Too large
            kerf_width=0.1,
            margin=5.0,
        )

        result = self.service.validate_parameters(request)

        assert result["is_valid"] is False
        assert any("too large" in error for error in result["errors"])

    def test_normalize_dimensions(self):
        """Test dimension normalization."""
        request = BoxValidationRequest(
            length=10,
            width=8,
            height=6,
            thickness=0.3,
            unit=BoxUnit.CM,
            joint_type=JointType.FINGER,
            kerf_width=0.01,
            margin=0.5,
        )

        dims = self.service._normalize_dimensions(request, 10.0)

        assert dims["length"] == 100.0  # 10cm = 100mm
        assert dims["width"] == 80.0
        assert dims["height"] == 60.0
        assert dims["thickness"] == 3.0
        assert dims["kerf"] == 0.1
        assert dims["margin"] == 5.0

    def test_calculate_optimal_finger_width(self):
        """Test optimal finger width calculation."""
        dims = {"length": 100, "width": 80, "height": 60}
        finger_width = self.service._calculate_optimal_finger_width(dims)

        assert isinstance(finger_width, float)
        assert finger_width > 0
        assert finger_width < 30  # Should be reasonable size

    def test_calculate_finger_count(self):
        """Test finger count calculation."""
        finger_count = self.service._calculate_finger_count(100, 10)

        assert isinstance(finger_count, int)
        assert finger_count >= 3  # Minimum
        assert finger_count % 2 == 1  # Should be odd

    def test_generate_box_simple(self):
        """Test basic box generation."""
        request = BoxGenerationRequest(
            length=100,
            width=80,
            height=60,
            thickness=3,
            unit=BoxUnit.MM,
            joint_type=JointType.FINGER,
            kerf_width=0.1,
            margin=5.0,
            export_format=[FileType.SVG],
            optimization_level=1,
        )

        result = self.service.generate_box(request)

        assert result["success"] is True
        assert "svg_content" in result
        assert "panels" in result
        assert "cut_stats" in result
        assert len(result["panels"]) == 6  # Standard box has 6 panels

    def test_generate_box_validation_failure(self):
        """Test box generation with invalid parameters."""
        request = BoxGenerationRequest(
            length=5,  # Invalid
            width=5,   # Invalid
            height=5,  # Invalid
            thickness=0.1,  # Invalid
            unit=BoxUnit.MM,
            joint_type=JointType.FINGER,
            kerf_width=0.1,
            margin=5.0,
        )

        result = self.service.generate_box(request)

        assert result["success"] is False
        assert "errors" in result
        assert len(result["errors"]) > 0

    def test_generate_preview(self):
        """Test preview generation."""
        request = BoxPreviewRequest(
            length=100,
            width=80,
            height=60,
            thickness=3,
            unit=BoxUnit.MM,
            joint_type=JointType.FINGER,
            kerf_width=0.1,
            margin=5.0,
            include_3d_data=True,
            preview_quality=1,
        )

        result = self.service.generate_preview(request)

        assert "preview_svg" in result
        assert "dimensions_summary" in result
        assert "material_usage" in result
        assert "mesh_data" in result

    def test_generate_preview_no_3d(self):
        """Test preview generation without 3D data."""
        request = BoxPreviewRequest(
            length=100,
            width=80,
            height=60,
            thickness=3,
            unit=BoxUnit.MM,
            joint_type=JointType.FINGER,
            kerf_width=0.1,
            margin=5.0,
            include_3d_data=False,
            preview_quality=1,
        )

        result = self.service.generate_preview(request)

        assert "preview_svg" in result
        assert result["mesh_data"] is None

    def test_calculate_material_usage(self):
        """Test material usage calculation."""
        request = BoxValidationRequest(
            length=100,
            width=80,
            height=60,
            thickness=3,
            unit=BoxUnit.MM,
            joint_type=JointType.FINGER,
            kerf_width=0.1,
            margin=5.0,
        )

        usage = self.service._calculate_material_usage(request)

        assert isinstance(usage, float)
        assert usage > 0
        # Basic sanity check - should be roughly:
        # 2 * (106 * 86) + 2 * (100 * 60) + 2 * (80 * 60)
        expected_approx = 2 * (106 * 86) + 2 * (100 * 60) + 2 * (80 * 60)
        assert abs(usage - expected_approx) / expected_approx < 0.5  # Within 50%

    def test_joint_type_dado(self):
        """Test box generation with dado joints."""
        request = BoxGenerationRequest(
            length=100,
            width=80,
            height=60,
            thickness=3,
            unit=BoxUnit.MM,
            joint_type=JointType.DADO,
            kerf_width=0.1,
            margin=5.0,
        )

        result = self.service.generate_box(request)

        assert result["success"] is True
        assert len(result["panels"]) == 6

    def test_joint_type_rabbet(self):
        """Test box generation with rabbet joints."""
        request = BoxGenerationRequest(
            length=100,
            width=80,
            height=60,
            thickness=3,
            unit=BoxUnit.MM,
            joint_type=JointType.RABBET,
            kerf_width=0.1,
            margin=5.0,
        )

        result = self.service.generate_box(request)

        assert result["success"] is True
        assert len(result["panels"]) == 6

    def test_svg_generation(self):
        """Test SVG content generation."""
        request = BoxGenerationRequest(
            length=50,
            width=40,
            height=30,
            thickness=3,
            unit=BoxUnit.MM,
            joint_type=JointType.FINGER,
            kerf_width=0.1,
            margin=5.0,
        )

        result = self.service.generate_box(request)

        assert result["success"] is True
        svg_content = result["svg_content"]

        # Check SVG structure
        assert "<?xml" in svg_content
        assert "<svg" in svg_content
        assert "</svg>" in svg_content
        assert "viewBox" in svg_content

    def test_cut_optimization(self):
        """Test cut path optimization."""
        # Create sample cut paths
        cut_paths = [
            CutPath([Point(0, 0), Point(10, 0)], CutType.CUT, "cuts"),
            CutPath([Point(5, 5), Point(15, 5)], CutType.MARK, "marks"),
            CutPath([Point(0, 10), Point(10, 10)], CutType.SCORE, "scores"),
            CutPath([Point(20, 0), Point(30, 0)], CutType.CUT, "cuts"),
        ]

        optimized = self.service._optimize_cut_order(cut_paths)

        # Check that marks come first, cuts come last
        cut_types = [path.cut_type for path in optimized]
        mark_index = cut_types.index(CutType.MARK)
        cut_indices = [i for i, ct in enumerate(cut_types) if ct == CutType.CUT]

        assert mark_index < min(cut_indices)

    def test_points_to_svg_path(self):
        """Test SVG path conversion."""
        points = [
            Point(0, 0),
            Point(10, 0),
            Point(10, 10),
            Point(0, 10),
        ]

        path_data = self.service._points_to_svg_path(points)

        assert path_data.startswith("M 0.000 0.000")
        assert "L 10.000 0.000" in path_data
        assert "L 10.000 10.000" in path_data
        assert "L 0.000 10.000" in path_data
        assert path_data.endswith(" Z")

    def test_calculate_final_dimensions(self):
        """Test final dimension calculation."""
        dims = {"length": 100, "width": 80, "height": 60, "thickness": 3}
        joint_params = {"joint_type": JointType.FINGER}

        final_dims = self.service._calculate_final_dimensions(dims, joint_params)

        assert final_dims["interior_length"] == 100
        assert final_dims["interior_width"] == 80
        assert final_dims["interior_height"] == 60
        assert final_dims["exterior_length"] == 106  # 100 + 2*3
        assert final_dims["exterior_width"] == 86   # 80 + 2*3
        assert final_dims["exterior_height"] == 63  # 60 + 3

    def test_inch_to_mm_conversion(self):
        """Test conversion from inches to millimeters."""
        request = BoxValidationRequest(
            length=4,  # inches
            width=3,   # inches
            height=2,  # inches
            thickness=0.125,  # inches
            unit=BoxUnit.INCH,
            joint_type=JointType.FINGER,
            kerf_width=0.004,  # inches (about 0.1mm)
            margin=0.2,        # inches
        )

        scale = self.service.UNIT_CONVERSIONS[request.unit]
        dims = self.service._normalize_dimensions(request, scale)

        # 4 inches = 101.6mm
        assert abs(dims["length"] - 101.6) < 0.1
        # 3 inches = 76.2mm
        assert abs(dims["width"] - 76.2) < 0.1
        # 2 inches = 50.8mm
        assert abs(dims["height"] - 50.8) < 0.1
        # 0.125 inches = 3.175mm
        assert abs(dims["thickness"] - 3.175) < 0.01


class TestPoint:
    """Test Point class operations."""

    def test_point_addition(self):
        """Test point addition."""
        p1 = Point(1, 2)
        p2 = Point(3, 4)
        result = p1 + p2

        assert result.x == 4
        assert result.y == 6

    def test_point_subtraction(self):
        """Test point subtraction."""
        p1 = Point(5, 7)
        p2 = Point(2, 3)
        result = p1 - p2

        assert result.x == 3
        assert result.y == 4

    def test_point_multiplication(self):
        """Test point scalar multiplication."""
        p1 = Point(2, 3)
        result = p1 * 2.5

        assert result.x == 5.0
        assert result.y == 7.5


class TestPanel:
    """Test Panel class."""

    def test_panel_creation(self):
        """Test panel creation with all attributes."""
        panel = Panel(
            name="test_panel",
            width=100,
            height=80,
            thickness=3,
            joint_edges={"top": "finger", "bottom": "slot"},
            cuts=[],
            position=Point(10, 20),
            rotation=45.0,
        )

        assert panel.name == "test_panel"
        assert panel.width == 100
        assert panel.height == 80
        assert panel.thickness == 3
        assert panel.joint_edges["top"] == "finger"
        assert panel.position.x == 10
        assert panel.position.y == 20
        assert panel.rotation == 45.0


class TestCutPath:
    """Test CutPath class."""

    def test_cut_path_creation(self):
        """Test cut path creation."""
        points = [Point(0, 0), Point(10, 0), Point(10, 10)]
        cut_path = CutPath(
            points=points,
            cut_type=CutType.CUT,
            layer="cuts",
            closed=True,
        )

        assert len(cut_path.points) == 3
        assert cut_path.cut_type == CutType.CUT
        assert cut_path.layer == "cuts"
        assert cut_path.closed is True