"""
Comprehensive tests for advanced box generation features including
assembly instructions, manufacturing sequences, and quality control.
"""
import pytest
from typing import Dict, Any, List
import xml.etree.ElementTree as ET

from app.services.advanced_box import (
    AdvancedBoxService,
    HingeConfiguration,
    DividerConfiguration,
    AssemblyStep,
    ManufacturingSequence,
    QualityControlPoint,
    HingeType,
    DividerPattern,
    LivingHingePattern,
    ManufacturingStage
)
from app.services.box_generator import Point
from app.schemas.box import BoxGenerationRequest, BoxUnit, JointType


@pytest.fixture
def advanced_box_service():
    """Create an AdvancedBoxService instance for testing."""
    return AdvancedBoxService()


@pytest.fixture
def basic_box_request():
    """Create a basic box generation request for testing."""
    return BoxGenerationRequest(
        length=100.0,
        width=80.0,
        height=50.0,
        thickness=3.0,
        unit=BoxUnit.MM,
        joint_type=JointType.FINGER,
        finger_width=None,
        kerf_width=0.1,
        margin=5.0,
        cut_optimization=True,
        include_assembly_marks=True,
        score_fold_lines=False
    )


@pytest.fixture
def piano_hinge_config():
    """Create a piano hinge configuration for testing."""
    return HingeConfiguration(
        hinge_type=HingeType.PIANO,
        position=Point(50, 0),
        length=80.0,
        pin_diameter=2.0,
        material_compensation=0.1
    )


@pytest.fixture
def living_hinge_config():
    """Create a living hinge configuration for testing."""
    return HingeConfiguration(
        hinge_type=HingeType.LIVING,
        position=Point(0, 25),
        length=100.0,
        flex_pattern=LivingHingePattern.STRAIGHT_CUTS,
        material_compensation=0.1
    )


@pytest.fixture
def rectangular_divider_config():
    """Create a rectangular grid divider configuration for testing."""
    return DividerConfiguration(
        pattern=DividerPattern.RECTANGULAR_GRID,
        cell_width=20.0,
        cell_height=15.0,
        wall_thickness=2.0,
        grid_rows=3,
        grid_cols=4,
        press_fit_tolerance=0.05,
        material_optimization=True
    )


class TestAdvancedBoxService:
    """Test cases for the AdvancedBoxService class."""

    def test_service_initialization(self, advanced_box_service):
        """Test that the service initializes correctly."""
        assert advanced_box_service is not None
        assert advanced_box_service.min_living_hinge_cuts == 5
        assert advanced_box_service.max_stress_concentration == 0.8
        assert advanced_box_service.tolerance == 0.001

    def test_generate_basic_advanced_box(self, advanced_box_service, basic_box_request):
        """Test generating an advanced box without special features."""
        result = advanced_box_service.generate_advanced_box(basic_box_request)

        assert result["success"] is True
        assert "svg_content" in result
        assert "assembly_instructions" in result
        assert "manufacturing_sequence" in result
        assert "cost_analysis" in result
        assert result["production_ready"] is True

    def test_generate_box_with_piano_hinge(self, advanced_box_service, basic_box_request, piano_hinge_config):
        """Test generating a box with piano hinge."""
        result = advanced_box_service.generate_advanced_box(
            basic_box_request,
            hinge_configs=[piano_hinge_config]
        )

        assert result["success"] is True
        assert result["advanced_features"]["hinges"] == 1

        # Check that hinge-specific assembly instructions are included
        assembly_steps = result["assembly_instructions"]
        hinge_steps = [step for step in assembly_steps if "hinge" in step["description"].lower()]
        assert len(hinge_steps) > 0

        # Verify piano hinge specific instructions
        piano_steps = [step for step in hinge_steps if "piano" in step["description"].lower()]
        assert len(piano_steps) > 0

    def test_generate_box_with_living_hinge(self, advanced_box_service, basic_box_request, living_hinge_config):
        """Test generating a box with living hinge."""
        result = advanced_box_service.generate_advanced_box(
            basic_box_request,
            hinge_configs=[living_hinge_config]
        )

        assert result["success"] is True
        assert result["advanced_features"]["hinges"] == 1

        # Verify living hinge specific instructions
        assembly_steps = result["assembly_instructions"]
        living_hinge_steps = [step for step in assembly_steps if "living" in step["description"].lower()]
        assert len(living_hinge_steps) > 0

    def test_generate_box_with_dividers(self, advanced_box_service, basic_box_request, rectangular_divider_config):
        """Test generating a box with rectangular grid dividers."""
        result = advanced_box_service.generate_advanced_box(
            basic_box_request,
            divider_config=rectangular_divider_config
        )

        assert result["success"] is True
        assert result["advanced_features"]["dividers"] is True

        # Check divider-specific assembly instructions
        assembly_steps = result["assembly_instructions"]
        divider_steps = [step for step in assembly_steps if "divider" in step["description"].lower()]
        assert len(divider_steps) > 0

    def test_generate_box_with_multiple_features(self, advanced_box_service, basic_box_request,
                                               piano_hinge_config, living_hinge_config,
                                               rectangular_divider_config):
        """Test generating a box with multiple advanced features."""
        result = advanced_box_service.generate_advanced_box(
            basic_box_request,
            hinge_configs=[piano_hinge_config, living_hinge_config],
            divider_config=rectangular_divider_config
        )

        assert result["success"] is True
        assert result["advanced_features"]["hinges"] == 2
        assert result["advanced_features"]["dividers"] is True

        # Verify comprehensive assembly instructions
        assembly_steps = result["assembly_instructions"]
        assert len(assembly_steps) >= 5  # Should have multiple steps for complex assembly


class TestHingeGeneration:
    """Test cases for hinge generation functionality."""

    def test_create_piano_hinge(self, advanced_box_service, piano_hinge_config):
        """Test piano hinge creation."""
        result = advanced_box_service._create_piano_hinge(piano_hinge_config)

        assert "panels" in result
        assert "cut_paths" in result
        assert len(result["panels"]) == 2  # Two hinge leaves

        # Check for pin holes in cut paths
        hole_paths = [path for path in result["cut_paths"] if "hole" in path.layer]
        assert len(hole_paths) > 0  # Should have hole cut paths

    def test_create_living_hinge(self, advanced_box_service, living_hinge_config):
        """Test living hinge creation."""
        result = advanced_box_service._create_living_hinge(living_hinge_config)

        assert "panels" in result
        assert "cut_paths" in result
        assert len(result["panels"]) == 1  # One hinge strip

        # Verify straight cut pattern
        cut_paths = result["cut_paths"]
        straight_cuts = [path for path in cut_paths if not path.closed]
        assert len(straight_cuts) >= advanced_box_service.min_living_hinge_cuts

    def test_hinge_parameter_calculation(self, advanced_box_service):
        """Test hinge parameter calculations."""
        dims = {"length": 100, "width": 80, "height": 50, "thickness": 3, "kerf": 0.1}

        # Test piano hinge parameters
        piano_config = HingeConfiguration(
            hinge_type=HingeType.PIANO,
            position=Point(0, 0),
            length=80.0
        )

        # This would test internal parameter calculations
        # Implementation depends on the specific calculation methods


class TestDividerGeneration:
    """Test cases for divider system generation."""

    def test_create_rectangular_grid_dividers(self, advanced_box_service, rectangular_divider_config):
        """Test rectangular grid divider creation."""
        length, width, height = 100.0, 80.0, 50.0

        result = advanced_box_service._create_rectangular_grid_dividers(
            rectangular_divider_config, length, width, height
        )

        assert "panels" in result
        assert "cut_paths" in result

        # Check divider panel count
        expected_vertical = rectangular_divider_config.grid_cols - 1
        expected_horizontal = rectangular_divider_config.grid_rows - 1
        expected_total = expected_vertical + expected_horizontal

        panels = result["panels"]
        vertical_panels = [p for p in panels if "vertical" in p.name]
        horizontal_panels = [p for p in panels if "horizontal" in p.name]

        assert len(vertical_panels) == expected_vertical
        assert len(horizontal_panels) == expected_horizontal
        assert len(panels) == expected_total

    def test_divider_slot_generation(self, advanced_box_service):
        """Test that divider slots are properly generated for interlocking."""
        config = DividerConfiguration(
            pattern=DividerPattern.RECTANGULAR_GRID,
            cell_width=25.0,
            cell_height=20.0,
            wall_thickness=3.0,
            grid_rows=2,
            grid_cols=2,
            press_fit_tolerance=0.05
        )

        result = advanced_box_service._create_rectangular_grid_dividers(
            config, 100.0, 80.0, 50.0
        )

        # Verify slot cuts are present
        cut_paths = result["cut_paths"]
        slot_cuts = [path for path in cut_paths if "slot" in path.cut_type.value.lower() or
                    len(path.points) == 4]  # Rectangular slots
        assert len(slot_cuts) > 0


class TestAssemblyInstructions:
    """Test cases for assembly instruction generation."""

    def test_basic_assembly_instruction_generation(self, advanced_box_service, basic_box_request):
        """Test basic assembly instruction generation."""
        instructions = advanced_box_service._generate_assembly_instructions(
            [{"name": "bottom"}, {"name": "top"}, {"name": "side1"}, {"name": "side2"}],
            None, None
        )

        assert len(instructions) >= 3  # Should have preparation, assembly, and completion steps
        assert all(isinstance(step, AssemblyStep) for step in instructions)

        # Check step numbering
        for i, step in enumerate(instructions, 1):
            assert step.step_number == i

        # Verify required fields
        for step in instructions:
            assert step.description
            assert isinstance(step.parts, list)
            assert isinstance(step.tools_required, list)
            assert step.estimated_time > 0
            assert 1 <= step.difficulty <= 5

    def test_assembly_instructions_with_hinges(self, advanced_box_service, piano_hinge_config):
        """Test assembly instructions include hinge installation steps."""
        instructions = advanced_box_service._generate_assembly_instructions(
            [{"name": "panel1"}],
            [piano_hinge_config], None
        )

        hinge_steps = [step for step in instructions if "hinge" in step.description.lower()]
        assert len(hinge_steps) > 0

        # Check hinge-specific tools and warnings
        for step in hinge_steps:
            if "piano" in step.description.lower():
                assert any("pin" in tool.lower() for tool in step.tools_required)

    def test_assembly_instructions_with_dividers(self, advanced_box_service, rectangular_divider_config):
        """Test assembly instructions include divider installation steps."""
        instructions = advanced_box_service._generate_assembly_instructions(
            [{"name": "panel1"}],
            None, rectangular_divider_config
        )

        divider_steps = [step for step in instructions if "divider" in step.description.lower()]
        assert len(divider_steps) > 0

        # Check divider-specific warnings
        for step in divider_steps:
            if "grid" in step.description.lower():
                assert any("slot" in warning.lower() for warning in step.warnings)


class TestManufacturingSequence:
    """Test cases for manufacturing sequence generation."""

    def test_basic_manufacturing_sequence(self, advanced_box_service, basic_box_request):
        """Test basic manufacturing sequence generation."""
        sequence = advanced_box_service._generate_manufacturing_sequence(
            [{"name": "panel1", "width": 100, "height": 50}],
            [], basic_box_request
        )

        assert isinstance(sequence, ManufacturingSequence)
        assert len(sequence.stages) > 0
        assert sequence.total_time_estimate > 0
        assert sequence.setup_time > 0

        # Verify required stages are present
        stage_values = [stage.value for stage in sequence.stages]
        assert ManufacturingStage.MATERIAL_PREP.value in stage_values
        assert ManufacturingStage.PRECISION_CUTTING.value in stage_values
        assert ManufacturingStage.QUALITY_CHECK.value in stage_values

    def test_manufacturing_stage_instructions(self, advanced_box_service, basic_box_request):
        """Test manufacturing stage instructions are comprehensive."""
        sequence = advanced_box_service._generate_manufacturing_sequence(
            [{"name": "panel1", "width": 100, "height": 50}],
            [], basic_box_request
        )

        for stage in sequence.stages:
            instructions = sequence.stage_instructions[stage]
            assert "description" in instructions
            assert "tasks" in instructions
            assert "estimated_time" in instructions
            assert "quality_checks" in instructions
            assert isinstance(instructions["tasks"], list)
            assert len(instructions["tasks"]) > 0

    def test_manufacturing_time_calculation(self, advanced_box_service):
        """Test manufacturing time calculation accuracy."""
        # Create mock cut paths for testing
        from app.services.box_generator import CutPath, CutType
        cut_paths = [
            CutPath([Point(0, 0), Point(100, 0), Point(100, 50), Point(0, 50)],
                   CutType.CUT, "cuts", True)
        ]

        cutting_time = advanced_box_service._calculate_cutting_time(cut_paths)
        assert cutting_time > 0

        # Verify time scales with path complexity
        double_paths = cut_paths * 2
        double_time = advanced_box_service._calculate_cutting_time(double_paths)
        assert double_time > cutting_time


class TestQualityControl:
    """Test cases for quality control procedures."""

    def test_basic_quality_control_generation(self, advanced_box_service):
        """Test basic quality control procedure generation."""
        qc_points = advanced_box_service._generate_quality_control_procedures(
            [{"name": "panel1"}], None, None
        )

        assert len(qc_points) > 0
        assert all(isinstance(qc, QualityControlPoint) for qc in qc_points)

        # Verify required QC checkpoints
        checkpoint_ids = [qc.checkpoint_id for qc in qc_points]
        assert any("QC001" in cid for cid in checkpoint_ids)  # Dimensional accuracy
        assert any("QC002" in cid for cid in checkpoint_ids)  # Joint fit

    def test_hinge_quality_control(self, advanced_box_service, living_hinge_config):
        """Test quality control for living hinges."""
        qc_points = advanced_box_service._generate_quality_control_procedures(
            [{"name": "panel1"}], [living_hinge_config], None
        )

        hinge_qc = [qc for qc in qc_points if "HINGE" in qc.checkpoint_id]
        assert len(hinge_qc) > 0

        # Check living hinge specific tests
        living_qc = hinge_qc[0]
        assert "flexibility" in living_qc.test_procedure.lower()
        assert "fatigue" in living_qc.test_procedure.lower()

    def test_divider_quality_control(self, advanced_box_service, rectangular_divider_config):
        """Test quality control for divider systems."""
        qc_points = advanced_box_service._generate_quality_control_procedures(
            [{"name": "panel1"}], None, rectangular_divider_config
        )

        divider_qc = [qc for qc in qc_points if "DIVIDER" in qc.checkpoint_id]
        assert len(divider_qc) > 0

        # Check divider specific tests
        div_qc = divider_qc[0]
        assert "slot" in div_qc.test_procedure.lower()
        assert "alignment" in div_qc.test_procedure.lower()


class TestCostAnalysis:
    """Test cases for manufacturing cost analysis."""

    def test_basic_cost_calculation(self, advanced_box_service, basic_box_request):
        """Test basic cost calculation functionality."""
        sequence = ManufacturingSequence(
            stages=[ManufacturingStage.PRECISION_CUTTING],
            stage_instructions={ManufacturingStage.PRECISION_CUTTING: {"estimated_time": 30}},
            total_time_estimate=30.0,
            material_requirements={},
            quality_checkpoints=[],
            setup_time=10.0
        )

        cost_analysis = advanced_box_service._calculate_manufacturing_costs(
            sequence, {"total_cut_length_mm": 1000}, basic_box_request
        )

        assert "material_cost" in cost_analysis
        assert "labor_cost" in cost_analysis
        assert "machine_cost" in cost_analysis
        assert "total_cost" in cost_analysis
        assert cost_analysis["total_cost"] > 0

    def test_cost_breakdown_percentages(self, advanced_box_service, basic_box_request):
        """Test cost breakdown percentage calculations."""
        sequence = ManufacturingSequence(
            stages=[ManufacturingStage.PRECISION_CUTTING],
            stage_instructions={ManufacturingStage.PRECISION_CUTTING: {"estimated_time": 30}},
            total_time_estimate=30.0,
            material_requirements={},
            quality_checkpoints=[],
            setup_time=10.0
        )

        cost_analysis = advanced_box_service._calculate_manufacturing_costs(
            sequence, {}, basic_box_request
        )

        breakdown = cost_analysis["cost_breakdown"]
        total_percentage = (breakdown["material_percentage"] +
                          breakdown["labor_percentage"] +
                          breakdown["machine_percentage"] +
                          breakdown["setup_percentage"])

        assert abs(total_percentage - 100.0) < 0.1  # Should sum to 100%


class TestSVGGeneration:
    """Test cases for enhanced SVG generation."""

    def test_enhanced_svg_generation(self, advanced_box_service, basic_box_request):
        """Test enhanced SVG generation with assembly marks."""
        panels = [{"name": "test_panel", "width": 100, "height": 50}]
        cut_paths = []
        assembly_instructions = [
            AssemblyStep(1, "Test step", ["panel1"], [], 5.0, 1)
        ]

        svg_content = advanced_box_service._generate_enhanced_svg(
            panels, cut_paths, assembly_instructions, basic_box_request
        )

        assert isinstance(svg_content, str)
        assert "<svg" in svg_content
        assert "assembly_marks" in svg_content
        assert "part_numbers" in svg_content
        assert "manufacturing_notes" in svg_content

    def test_svg_contains_assembly_information(self, advanced_box_service, basic_box_request):
        """Test that enhanced SVG contains assembly information."""
        panels = [{"name": "bottom"}, {"name": "top"}]

        svg_content = advanced_box_service._generate_enhanced_svg(
            panels, [], [], basic_box_request
        )

        # Parse SVG to verify structure
        try:
            root = ET.fromstring(svg_content)

            # Check for assembly marks layer
            assembly_layer = root.find(".//*[@id='assembly_marks']")
            assert assembly_layer is not None

            # Check for part numbering
            numbering_layer = root.find(".//*[@id='part_numbers']")
            assert numbering_layer is not None

            # Check for manufacturing notes
            notes_layer = root.find(".//*[@id='manufacturing_notes']")
            assert notes_layer is not None

        except ET.ParseError:
            pytest.fail("Generated SVG is not valid XML")


class TestIntegration:
    """Integration tests for complete advanced box workflow."""

    def test_complete_advanced_box_workflow(self, advanced_box_service, basic_box_request,
                                          piano_hinge_config, rectangular_divider_config):
        """Test complete workflow from request to production-ready output."""
        result = advanced_box_service.generate_advanced_box(
            basic_box_request,
            hinge_configs=[piano_hinge_config],
            divider_config=rectangular_divider_config
        )

        # Verify all components are present
        assert result["success"] is True
        assert result["production_ready"] is True

        # Check all advanced features
        assert result["advanced_features"]["hinges"] > 0
        assert result["advanced_features"]["dividers"] is True

        # Verify comprehensive outputs
        assert len(result["assembly_instructions"]) >= 5
        assert result["manufacturing_sequence"] is not None
        assert len(result["quality_control"]) > 0
        assert result["cost_analysis"] is not None
        assert result["enhanced_svg"] is not None

    def test_error_handling_invalid_parameters(self, advanced_box_service):
        """Test error handling for invalid parameters."""
        # Test with invalid dimensions
        invalid_request = BoxGenerationRequest(
            length=-10.0,  # Invalid negative dimension
            width=80.0,
            height=50.0,
            thickness=3.0,
            unit=BoxUnit.MM,
            joint_type=JointType.FINGER
        )

        result = advanced_box_service.generate_advanced_box(invalid_request)
        assert result["success"] is False
        assert "errors" in result

    def test_manufacturing_optimization(self, advanced_box_service, basic_box_request):
        """Test that manufacturing sequence includes optimization."""
        result = advanced_box_service.generate_advanced_box(basic_box_request)

        sequence = result["manufacturing_sequence"]

        # Verify optimization considerations
        stages = sequence["stages"]

        # Material prep should come first
        assert stages[0] == ManufacturingStage.MATERIAL_PREP.value

        # Quality check should be present
        assert ManufacturingStage.QUALITY_CHECK.value in stages

        # Assembly prep should come near the end
        assert ManufacturingStage.ASSEMBLY_PREP.value in stages[-2:]


# Utility functions for testing

def create_test_panels(count: int = 6) -> List[Dict[str, Any]]:
    """Create test panels for testing purposes."""
    return [
        {"name": f"panel_{i}", "width": 100, "height": 50, "thickness": 3}
        for i in range(count)
    ]


def validate_assembly_step(step: AssemblyStep) -> bool:
    """Validate that an assembly step has all required fields."""
    return (
        step.step_number > 0 and
        len(step.description) > 0 and
        isinstance(step.parts, list) and
        isinstance(step.tools_required, list) and
        step.estimated_time > 0 and
        1 <= step.difficulty <= 5 and
        isinstance(step.warnings, list)
    )


if __name__ == "__main__":
    pytest.main([__file__, "-v"])