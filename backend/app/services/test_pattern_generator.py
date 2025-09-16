"""
Test pattern generation service for laser calibration.
Generates standardized SVG patterns for material testing and parameter validation.
"""
import math
from typing import Dict, List, Optional, Tuple
from dataclasses import dataclass
from xml.etree.ElementTree import Element, SubElement, tostring
import xml.etree.ElementTree as ET


@dataclass
class PatternConfig:
    """Configuration for test pattern generation."""
    width_mm: float
    height_mm: float
    material_thickness: float
    kerf_offset: float = 0.0
    stroke_width: float = 0.1  # SVG stroke width for visibility


class TestPatternGenerator:
    """Generates standardized test patterns for laser calibration."""

    def __init__(self):
        self.svg_namespace = "http://www.w3.org/2000/svg"

    def create_svg_root(self, config: PatternConfig) -> Element:
        """Create the root SVG element with proper dimensions."""
        root = Element("svg")
        root.set("xmlns", self.svg_namespace)
        root.set("width", f"{config.width_mm}mm")
        root.set("height", f"{config.height_mm}mm")
        root.set("viewBox", f"0 0 {config.width_mm} {config.height_mm}")
        root.set("version", "1.1")

        # Add metadata
        metadata = SubElement(root, "metadata")
        metadata.text = f"Laser test pattern - Material thickness: {config.material_thickness}mm"

        # Add styles for laser cutting
        style = SubElement(root, "style")
        style.text = """
        .cut { fill: none; stroke: red; stroke-width: 0.1; }
        .engrave { fill: none; stroke: blue; stroke-width: 0.1; }
        .mark { fill: none; stroke: green; stroke-width: 0.05; }
        """

        return root

    def generate_kerf_test_pattern(self, config: PatternConfig) -> str:
        """
        Generate a kerf width test pattern with various sized slots and tabs.
        Tests kerf compensation by cutting slots of different widths.
        """
        root = self.create_svg_root(config)

        # Test squares with different slot widths
        slot_widths = [0.1, 0.15, 0.2, 0.25, 0.3, 0.35, 0.4, 0.5]
        square_size = 10.0
        spacing = 12.0

        start_x = 5.0
        start_y = 5.0

        for i, slot_width in enumerate(slot_widths):
            x = start_x + (i % 4) * spacing
            y = start_y + (i // 4) * spacing

            # Create test square with central slot
            group = SubElement(root, "g")
            group.set("id", f"kerf_test_{i+1}")

            # Outer square
            rect = SubElement(group, "rect")
            rect.set("x", str(x))
            rect.set("y", str(y))
            rect.set("width", str(square_size))
            rect.set("height", str(square_size))
            rect.set("class", "cut")

            # Central vertical slot
            slot_x = x + (square_size - slot_width) / 2
            slot_y = y + 2
            slot_height = square_size - 4

            slot = SubElement(group, "rect")
            slot.set("x", str(slot_x))
            slot.set("y", str(slot_y))
            slot.set("width", str(slot_width))
            slot.set("height", str(slot_height))
            slot.set("class", "cut")

            # Label
            text = SubElement(group, "text")
            text.set("x", str(x + square_size/2))
            text.set("y", str(y - 1))
            text.set("text-anchor", "middle")
            text.set("font-size", "1.5")
            text.set("class", "mark")
            text.text = f"{slot_width:.2f}mm"

        # Add measurement guide
        self._add_measurement_guides(root, config)

        return ET.tostring(root, encoding='unicode')

    def generate_cutting_speed_test(self, config: PatternConfig) -> str:
        """
        Generate a cutting speed test pattern with circles of increasing complexity.
        Tests how well the laser handles different cutting speeds and accelerations.
        """
        root = self.create_svg_root(config)

        # Test circles with different complexities
        circle_configs = [
            {"radius": 5, "segments": 8, "label": "Simple"},
            {"radius": 4, "segments": 16, "label": "Medium"},
            {"radius": 3, "segments": 32, "label": "Complex"},
            {"radius": 2, "segments": 64, "label": "Very Complex"}
        ]

        start_x = 15.0
        start_y = 15.0
        spacing = 25.0

        for i, circle_config in enumerate(circle_configs):
            x = start_x + (i % 2) * spacing
            y = start_y + (i // 2) * spacing

            group = SubElement(root, "g")
            group.set("id", f"speed_test_{i+1}")

            # Create segmented circle for speed testing
            self._create_segmented_circle(group, x, y, circle_config["radius"],
                                        circle_config["segments"])

            # Add label
            text = SubElement(group, "text")
            text.set("x", str(x))
            text.set("y", str(y + circle_config["radius"] + 3))
            text.set("text-anchor", "middle")
            text.set("font-size", "2")
            text.set("class", "mark")
            text.text = circle_config["label"]

        return ET.tostring(root, encoding='unicode')

    def generate_engraving_depth_test(self, config: PatternConfig) -> str:
        """
        Generate an engraving depth test pattern with various densities and patterns.
        Tests engraving depth consistency and quality.
        """
        root = self.create_svg_root(config)

        # Test patterns with different line densities
        densities = [0.1, 0.15, 0.2, 0.25, 0.3]  # line spacing in mm
        pattern_size = 10.0
        spacing = 12.0

        start_x = 5.0
        start_y = 5.0

        for i, density in enumerate(densities):
            x = start_x + (i % 3) * spacing
            y = start_y + (i // 3) * spacing

            group = SubElement(root, "g")
            group.set("id", f"engrave_test_{i+1}")

            # Create hatching pattern
            self._create_hatch_pattern(group, x, y, pattern_size, pattern_size, density)

            # Border for reference
            border = SubElement(group, "rect")
            border.set("x", str(x))
            border.set("y", str(y))
            border.set("width", str(pattern_size))
            border.set("height", str(pattern_size))
            border.set("class", "cut")

            # Label
            text = SubElement(group, "text")
            text.set("x", str(x + pattern_size/2))
            text.set("y", str(y - 1))
            text.set("text-anchor", "middle")
            text.set("font-size", "1.5")
            text.set("class", "mark")
            text.text = f"{density:.2f}mm"

        return ET.tostring(root, encoding='unicode')

    def generate_comprehensive_test(self, config: PatternConfig) -> str:
        """
        Generate a comprehensive test pattern combining multiple test types.
        Includes cutting, engraving, and precision tests in one pattern.
        """
        # Increase pattern size for comprehensive test
        config.width_mm = 80.0
        config.height_mm = 60.0

        root = self.create_svg_root(config)

        # Section 1: Kerf tests (top left)
        kerf_group = SubElement(root, "g")
        kerf_group.set("id", "kerf_section")
        kerf_group.set("transform", "translate(5, 5)")

        slot_widths = [0.1, 0.15, 0.2, 0.25]
        for i, width in enumerate(slot_widths):
            x = i * 8
            y = 0
            self._create_kerf_test_square(kerf_group, x, y, 6, width)

        # Section 2: Circle precision tests (top right)
        circle_group = SubElement(root, "g")
        circle_group.set("id", "precision_section")
        circle_group.set("transform", "translate(45, 5)")

        radii = [1, 2, 3, 4]
        for i, radius in enumerate(radii):
            x = (i % 2) * 15 + radius
            y = (i // 2) * 15 + radius
            circle = SubElement(circle_group, "circle")
            circle.set("cx", str(x))
            circle.set("cy", str(y))
            circle.set("r", str(radius))
            circle.set("class", "cut")

        # Section 3: Engraving tests (bottom)
        engrave_group = SubElement(root, "g")
        engrave_group.set("id", "engrave_section")
        engrave_group.set("transform", "translate(5, 35)")

        densities = [0.1, 0.15, 0.2, 0.25, 0.3]
        for i, density in enumerate(densities):
            x = i * 12
            y = 0
            self._create_hatch_pattern(engrave_group, x, y, 10, 10, density)

        # Add calibration rulers
        self._add_calibration_rulers(root, config)

        # Add test information
        self._add_test_info(root, config)

        return ET.tostring(root, encoding='unicode')

    def _create_segmented_circle(self, parent: Element, cx: float, cy: float,
                                radius: float, segments: int) -> None:
        """Create a circle made of line segments for speed testing."""
        angle_step = 2 * math.pi / segments

        for i in range(segments):
            start_angle = i * angle_step
            end_angle = (i + 1) * angle_step

            x1 = cx + radius * math.cos(start_angle)
            y1 = cy + radius * math.sin(start_angle)
            x2 = cx + radius * math.cos(end_angle)
            y2 = cy + radius * math.sin(end_angle)

            line = SubElement(parent, "line")
            line.set("x1", str(x1))
            line.set("y1", str(y1))
            line.set("x2", str(x2))
            line.set("y2", str(y2))
            line.set("class", "cut")

    def _create_hatch_pattern(self, parent: Element, x: float, y: float,
                             width: float, height: float, spacing: float) -> None:
        """Create a hatching pattern for engraving tests."""
        # Horizontal lines
        current_y = y + spacing
        while current_y < y + height:
            line = SubElement(parent, "line")
            line.set("x1", str(x))
            line.set("y1", str(current_y))
            line.set("x2", str(x + width))
            line.set("y2", str(current_y))
            line.set("class", "engrave")
            current_y += spacing

        # Vertical lines for crosshatch
        current_x = x + spacing
        while current_x < x + width:
            line = SubElement(parent, "line")
            line.set("x1", str(current_x))
            line.set("y1", str(y))
            line.set("x2", str(current_x))
            line.set("y2", str(y + height))
            line.set("class", "engrave")
            current_x += spacing

    def _create_kerf_test_square(self, parent: Element, x: float, y: float,
                                size: float, slot_width: float) -> None:
        """Create a single kerf test square."""
        # Outer square
        rect = SubElement(parent, "rect")
        rect.set("x", str(x))
        rect.set("y", str(y))
        rect.set("width", str(size))
        rect.set("height", str(size))
        rect.set("class", "cut")

        # Central slot
        slot_x = x + (size - slot_width) / 2
        slot_y = y + 1
        slot_height = size - 2

        slot = SubElement(parent, "rect")
        slot.set("x", str(slot_x))
        slot.set("y", str(slot_y))
        slot.set("width", str(slot_width))
        slot.set("height", str(slot_height))
        slot.set("class", "cut")

    def _add_measurement_guides(self, root: Element, config: PatternConfig) -> None:
        """Add measurement guides and rulers to the pattern."""
        # Add corner registration marks
        mark_size = 1.0
        positions = [(0, 0), (config.width_mm - mark_size, 0),
                    (0, config.height_mm - mark_size),
                    (config.width_mm - mark_size, config.height_mm - mark_size)]

        for x, y in positions:
            group = SubElement(root, "g")
            group.set("class", "registration")

            # Cross mark
            h_line = SubElement(group, "line")
            h_line.set("x1", str(x))
            h_line.set("y1", str(y + mark_size/2))
            h_line.set("x2", str(x + mark_size))
            h_line.set("y2", str(y + mark_size/2))
            h_line.set("class", "mark")

            v_line = SubElement(group, "line")
            v_line.set("x1", str(x + mark_size/2))
            v_line.set("y1", str(y))
            v_line.set("x2", str(x + mark_size/2))
            v_line.set("y2", str(y + mark_size))
            v_line.set("class", "mark")

    def _add_calibration_rulers(self, root: Element, config: PatternConfig) -> None:
        """Add precision rulers for measurement."""
        # Bottom ruler
        ruler_y = config.height_mm - 5
        for i in range(0, int(config.width_mm), 5):
            line = SubElement(root, "line")
            line.set("x1", str(i))
            line.set("y1", str(ruler_y))
            line.set("x2", str(i))
            line.set("y2", str(ruler_y + 2))
            line.set("class", "mark")

            if i % 10 == 0:
                text = SubElement(root, "text")
                text.set("x", str(i))
                text.set("y", str(ruler_y + 4))
                text.set("font-size", "1.5")
                text.set("class", "mark")
                text.text = str(i)

    def _add_test_info(self, root: Element, config: PatternConfig) -> None:
        """Add test information and instructions."""
        info_group = SubElement(root, "g")
        info_group.set("id", "test_info")

        lines = [
            f"Material Thickness: {config.material_thickness}mm",
            f"Pattern Size: {config.width_mm}x{config.height_mm}mm",
            "Kerf Tests: Top Left (0.1-0.25mm slots)",
            "Precision: Top Right (1-4mm circles)",
            "Engraving: Bottom (0.1-0.3mm spacing)"
        ]

        for i, line in enumerate(lines):
            text = SubElement(info_group, "text")
            text.set("x", "5")
            text.set("y", str(config.height_mm - 15 + i * 2))
            text.set("font-size", "1.5")
            text.set("class", "mark")
            text.text = line


class TestPatternLibrary:
    """Library of standard test patterns with predefined configurations."""

    def __init__(self):
        self.generator = TestPatternGenerator()

    def get_pattern_templates(self) -> Dict[str, Dict]:
        """Get all available pattern templates with their configurations."""
        return {
            "kerf_basic": {
                "name": "Basic Kerf Test",
                "description": "Simple kerf width measurement pattern",
                "dimensions": {"width": 50, "height": 30},
                "objectives": ["kerf_measurement", "slot_fitting"],
                "material_categories": ["wood", "acrylic", "metal"],
                "thickness_range": {"min": 1.0, "max": 25.0}
            },
            "speed_precision": {
                "name": "Speed and Precision Test",
                "description": "Tests cutting speed and precision with complex shapes",
                "dimensions": {"width": 60, "height": 40},
                "objectives": ["speed_optimization", "precision_cutting", "acceleration_tuning"],
                "material_categories": ["wood", "acrylic"],
                "thickness_range": {"min": 1.0, "max": 15.0}
            },
            "engraving_depth": {
                "name": "Engraving Depth Calibration",
                "description": "Various engraving patterns for depth calibration",
                "dimensions": {"width": 70, "height": 50},
                "objectives": ["depth_control", "surface_quality", "line_spacing"],
                "material_categories": ["wood", "acrylic", "leather"],
                "thickness_range": {"min": 2.0, "max": 20.0}
            },
            "comprehensive": {
                "name": "Comprehensive Material Test",
                "description": "Complete material testing pattern",
                "dimensions": {"width": 80, "height": 60},
                "objectives": ["kerf_measurement", "precision_cutting", "engraving_quality", "parameter_optimization"],
                "material_categories": ["wood", "acrylic", "metal", "fabric"],
                "thickness_range": {"min": 1.0, "max": 25.0}
            }
        }

    def generate_pattern(self, pattern_type: str, material_thickness: float,
                        kerf_offset: float = 0.0) -> str:
        """Generate a specific test pattern."""
        templates = self.get_pattern_templates()

        if pattern_type not in templates:
            raise ValueError(f"Unknown pattern type: {pattern_type}")

        template = templates[pattern_type]
        config = PatternConfig(
            width_mm=template["dimensions"]["width"],
            height_mm=template["dimensions"]["height"],
            material_thickness=material_thickness,
            kerf_offset=kerf_offset
        )

        if pattern_type == "kerf_basic":
            return self.generator.generate_kerf_test_pattern(config)
        elif pattern_type == "speed_precision":
            return self.generator.generate_cutting_speed_test(config)
        elif pattern_type == "engraving_depth":
            return self.generator.generate_engraving_depth_test(config)
        elif pattern_type == "comprehensive":
            return self.generator.generate_comprehensive_test(config)
        else:
            raise ValueError(f"Pattern generation not implemented for: {pattern_type}")