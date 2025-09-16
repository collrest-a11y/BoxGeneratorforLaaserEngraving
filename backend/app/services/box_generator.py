"""
Core box generation service with parametric design algorithms.
Handles joint calculations, material compensation, and SVG generation.
"""
import math
from typing import Dict, List, Tuple, Optional, Any
from dataclasses import dataclass
from enum import Enum
import xml.etree.ElementTree as ET
from xml.dom import minidom

from ..models.box import JointType, BoxUnit
from ..schemas.box import (
    BoxGenerationRequest,
    BoxValidationRequest,
    BoxPreviewRequest,
)


@dataclass
class Point:
    """2D point for geometric calculations."""
    x: float
    y: float

    def __add__(self, other: 'Point') -> 'Point':
        return Point(self.x + other.x, self.y + other.y)

    def __sub__(self, other: 'Point') -> 'Point':
        return Point(self.x - other.x, self.y - other.y)

    def __mul__(self, scalar: float) -> 'Point':
        return Point(self.x * scalar, self.y * scalar)


@dataclass
class Panel:
    """Represents a single box panel with cut patterns."""
    name: str
    width: float
    height: float
    thickness: float
    joint_edges: Dict[str, str]  # top, bottom, left, right
    cuts: List[List[Point]]
    position: Point = Point(0, 0)
    rotation: float = 0.0


class CutType(str, Enum):
    """Types of cuts for laser processing."""
    CUT = "cut"
    SCORE = "score"
    MARK = "mark"
    ENGRAVE = "engrave"


@dataclass
class CutPath:
    """Represents a cutting path with metadata."""
    points: List[Point]
    cut_type: CutType
    layer: str
    closed: bool = True


class BoxGeneratorService:
    """
    Advanced box generation service with parametric algorithms.
    Supports multiple joint types, material compensation, and optimization.
    """

    # Unit conversion factors to millimeters
    UNIT_CONVERSIONS = {
        BoxUnit.MM: 1.0,
        BoxUnit.CM: 10.0,
        BoxUnit.INCH: 25.4,
    }

    def __init__(self):
        self.tolerance = 0.001  # Geometric tolerance in mm

    def validate_parameters(self, request: BoxValidationRequest) -> Dict[str, Any]:
        """
        Validate box parameters and return validation results.
        """
        errors = []
        warnings = []

        # Convert dimensions to mm for validation
        scale = self.UNIT_CONVERSIONS[request.unit]
        length_mm = request.length * scale
        width_mm = request.width * scale
        height_mm = request.height * scale
        thickness_mm = request.thickness * scale

        # Basic dimension validation
        if length_mm < 10:
            errors.append("Length must be at least 10mm")
        if width_mm < 10:
            errors.append("Width must be at least 10mm")
        if height_mm < 5:
            errors.append("Height must be at least 5mm")
        if thickness_mm < 0.5:
            errors.append("Material thickness must be at least 0.5mm")
        if thickness_mm > 20:
            warnings.append("Material thickness over 20mm may cause joint issues")

        # Joint-specific validations
        if request.joint_type == JointType.FINGER:
            min_finger_count = 3
            if request.finger_width:
                finger_count_length = length_mm / (request.finger_width * 2)
                finger_count_width = width_mm / (request.finger_width * 2)
                if finger_count_length < min_finger_count:
                    errors.append(f"Finger width too large for length dimension")
                if finger_count_width < min_finger_count:
                    errors.append(f"Finger width too large for width dimension")

        # Material usage estimation
        total_area = self._calculate_material_usage(request)

        # Estimated cut time (rough calculation)
        perimeter = 2 * (length_mm + width_mm + height_mm)
        estimated_cut_time = perimeter / 100  # Rough estimate: 100mm/min

        return {
            "is_valid": len(errors) == 0,
            "errors": errors,
            "warnings": warnings,
            "estimated_material": {
                "area_mm2": total_area,
                "area_in2": total_area / (25.4 ** 2),
            },
            "estimated_cut_time": estimated_cut_time,
        }

    def generate_box(self, request: BoxGenerationRequest) -> Dict[str, Any]:
        """
        Generate a complete box design with all panels and cut paths.
        """
        # Validate parameters first
        validation = self.validate_parameters(request)
        if not validation["is_valid"]:
            return {
                "success": False,
                "errors": validation["errors"],
                "warnings": validation["warnings"],
            }

        # Convert all dimensions to mm for internal calculations
        scale = self.UNIT_CONVERSIONS[request.unit]
        dims = self._normalize_dimensions(request, scale)

        # Calculate joint parameters
        joint_params = self._calculate_joint_parameters(dims, request)

        # Generate panels with joint compensation
        panels = self._generate_panels(dims, joint_params, request)

        # Generate cut paths for each panel
        cut_paths = []
        for panel in panels:
            paths = self._generate_panel_cuts(panel, joint_params, request)
            cut_paths.extend(paths)

        # Optimize cut order if requested
        if request.cut_optimization:
            cut_paths = self._optimize_cut_order(cut_paths)

        # Generate SVG output
        svg_content = self._generate_svg(panels, cut_paths, request)

        # Calculate statistics
        stats = self._calculate_cut_stats(panels, cut_paths)

        return {
            "success": True,
            "svg_content": svg_content,
            "panels": [self._panel_to_dict(panel) for panel in panels],
            "cut_stats": stats,
            "warnings": validation["warnings"],
        }

    def generate_preview(self, request: BoxPreviewRequest) -> Dict[str, Any]:
        """
        Generate preview data for real-time visualization.
        """
        # Convert dimensions
        scale = self.UNIT_CONVERSIONS[request.unit]
        dims = self._normalize_dimensions(request, scale)

        # Calculate joint parameters
        joint_params = self._calculate_joint_parameters(dims, request)

        # Generate basic panels (simplified for preview)
        panels = self._generate_panels(dims, joint_params, request)

        # Generate simplified SVG for 2D preview
        preview_svg = self._generate_preview_svg(panels)

        # Calculate final dimensions after joint compensation
        final_dims = self._calculate_final_dimensions(dims, joint_params)

        # Generate 3D mesh data if requested
        mesh_data = None
        if request.include_3d_data:
            mesh_data = self._generate_3d_mesh_data(dims, joint_params)

        return {
            "preview_svg": preview_svg,
            "mesh_data": mesh_data,
            "dimensions_summary": final_dims,
            "material_usage": {
                "total_area": self._calculate_material_usage(request),
                "panel_count": len(panels),
            },
        }

    def _normalize_dimensions(self, request, scale: float) -> Dict[str, float]:
        """Convert request dimensions to normalized format in mm."""
        return {
            "length": request.length * scale,
            "width": request.width * scale,
            "height": request.height * scale,
            "thickness": request.thickness * scale,
            "kerf": request.kerf_width * scale,
            "margin": request.margin * scale,
        }

    def _calculate_joint_parameters(self, dims: Dict[str, float], request) -> Dict[str, Any]:
        """
        Calculate joint-specific parameters for precise fitting.
        """
        params = {
            "joint_type": request.joint_type,
            "kerf_compensation": dims["kerf"] / 2,  # Half kerf on each side
        }

        if request.joint_type == JointType.FINGER:
            # Calculate optimal finger width if not specified
            if request.finger_width:
                finger_width = request.finger_width * self.UNIT_CONVERSIONS[request.unit]
            else:
                # Auto-calculate finger width for optimal appearance
                finger_width = self._calculate_optimal_finger_width(dims)

            params.update({
                "finger_width": finger_width,
                "finger_count_length": self._calculate_finger_count(dims["length"], finger_width),
                "finger_count_width": self._calculate_finger_count(dims["width"], finger_width),
                "finger_count_height": self._calculate_finger_count(dims["height"], finger_width),
            })

        elif request.joint_type == JointType.DADO:
            params.update({
                "dado_depth": dims["thickness"] * 0.5,  # Half thickness
                "dado_width": dims["thickness"] + params["kerf_compensation"],
            })

        elif request.joint_type == JointType.RABBET:
            params.update({
                "rabbet_depth": dims["thickness"],
                "rabbet_width": dims["thickness"],
            })

        return params

    def _calculate_optimal_finger_width(self, dims: Dict[str, float]) -> float:
        """
        Calculate optimal finger width based on box dimensions.
        Aims for aesthetically pleasing proportions.
        """
        # Use the smallest dimension to determine finger size
        min_dim = min(dims["length"], dims["width"], dims["height"])

        # Target 5-9 fingers on the smallest edge
        target_fingers = 7
        base_finger_width = min_dim / (target_fingers * 2)

        # Round to nice increments
        if base_finger_width <= 2:
            return max(1.0, round(base_finger_width * 2) / 2)  # Round to 0.5mm
        elif base_finger_width <= 10:
            return round(base_finger_width)  # Round to 1mm
        else:
            return round(base_finger_width / 5) * 5  # Round to 5mm

    def _calculate_finger_count(self, dimension: float, finger_width: float) -> int:
        """
        Calculate the number of fingers for a given dimension.
        Ensures odd number for proper corner joints.
        """
        finger_count = round(dimension / (finger_width * 2))
        # Ensure odd number and minimum of 3
        if finger_count % 2 == 0:
            finger_count += 1
        return max(3, finger_count)

    def _generate_panels(self, dims: Dict[str, float], joint_params: Dict[str, Any], request) -> List[Panel]:
        """
        Generate all box panels with proper joint compensation.
        """
        panels = []
        t = dims["thickness"]
        kc = joint_params["kerf_compensation"]

        # Calculate compensated dimensions
        # Interior dimensions remain as specified
        interior_length = dims["length"]
        interior_width = dims["width"]
        interior_height = dims["height"]

        if request.joint_type == JointType.FINGER:
            # Top and bottom panels (full size)
            top_panel = Panel(
                name="top",
                width=interior_length + 2 * t,
                height=interior_width + 2 * t,
                thickness=t,
                joint_edges={},
                cuts=[],
            )

            bottom_panel = Panel(
                name="bottom",
                width=interior_length + 2 * t,
                height=interior_width + 2 * t,
                thickness=t,
                joint_edges={},
                cuts=[],
            )

            # Front and back panels
            front_panel = Panel(
                name="front",
                width=interior_length,
                height=interior_height,
                thickness=t,
                joint_edges={"left": "finger", "right": "finger", "top": "slot", "bottom": "slot"},
                cuts=[],
            )

            back_panel = Panel(
                name="back",
                width=interior_length,
                height=interior_height,
                thickness=t,
                joint_edges={"left": "finger", "right": "finger", "top": "slot", "bottom": "slot"},
                cuts=[],
            )

            # Left and right panels
            left_panel = Panel(
                name="left",
                width=interior_width,
                height=interior_height,
                thickness=t,
                joint_edges={"front": "slot", "back": "slot", "top": "slot", "bottom": "slot"},
                cuts=[],
            )

            right_panel = Panel(
                name="right",
                width=interior_width,
                height=interior_height,
                thickness=t,
                joint_edges={"front": "slot", "back": "slot", "top": "slot", "bottom": "slot"},
                cuts=[],
            )

            panels = [top_panel, bottom_panel, front_panel, back_panel, left_panel, right_panel]

        else:
            # For simpler joints, generate basic panels
            panels = self._generate_basic_panels(dims, joint_params)

        return panels

    def _generate_basic_panels(self, dims: Dict[str, float], joint_params: Dict[str, Any]) -> List[Panel]:
        """Generate basic panels for non-finger joints."""
        t = dims["thickness"]

        panels = [
            Panel("top", dims["length"] + 2*t, dims["width"] + 2*t, t, {}, []),
            Panel("bottom", dims["length"] + 2*t, dims["width"] + 2*t, t, {}, []),
            Panel("front", dims["length"], dims["height"], t, {}, []),
            Panel("back", dims["length"], dims["height"], t, {}, []),
            Panel("left", dims["width"], dims["height"], t, {}, []),
            Panel("right", dims["width"], dims["height"], t, {}, []),
        ]

        return panels

    def _generate_panel_cuts(self, panel: Panel, joint_params: Dict[str, Any], request) -> List[CutPath]:
        """
        Generate cut paths for a specific panel including joints.
        """
        cuts = []

        # Panel outline
        outline = self._generate_panel_outline(panel, joint_params)
        cuts.append(CutPath(outline, CutType.CUT, "cuts", closed=True))

        # Joint cuts
        if request.joint_type == JointType.FINGER:
            joint_cuts = self._generate_finger_joints(panel, joint_params)
            cuts.extend(joint_cuts)

        # Assembly marks if requested
        if request.include_assembly_marks:
            marks = self._generate_assembly_marks(panel)
            cuts.extend(marks)

        return cuts

    def _generate_panel_outline(self, panel: Panel, joint_params: Dict[str, Any]) -> List[Point]:
        """Generate the basic rectangular outline of a panel."""
        return [
            Point(0, 0),
            Point(panel.width, 0),
            Point(panel.width, panel.height),
            Point(0, panel.height),
        ]

    def _generate_finger_joints(self, panel: Panel, joint_params: Dict[str, Any]) -> List[CutPath]:
        """Generate finger joint cuts for a panel."""
        cuts = []
        finger_width = joint_params["finger_width"]
        thickness = panel.thickness

        # Generate finger cuts based on panel edge configuration
        for edge, joint_type in panel.joint_edges.items():
            if joint_type == "finger":
                finger_cuts = self._generate_finger_edge(panel, edge, finger_width, thickness)
                cuts.extend(finger_cuts)
            elif joint_type == "slot":
                slot_cuts = self._generate_slot_edge(panel, edge, finger_width, thickness)
                cuts.extend(slot_cuts)

        return cuts

    def _generate_finger_edge(self, panel: Panel, edge: str, finger_width: float, thickness: float) -> List[CutPath]:
        """Generate finger protrusions for an edge."""
        cuts = []
        # Implementation would generate the finger pattern
        # This is a simplified version - full implementation would handle:
        # - Proper finger spacing calculation
        # - Corner coordination between adjacent panels
        # - Kerf compensation
        return cuts

    def _generate_slot_edge(self, panel: Panel, edge: str, finger_width: float, thickness: float) -> List[CutPath]:
        """Generate finger slots for an edge."""
        cuts = []
        # Implementation would generate the slot pattern to match fingers
        return cuts

    def _generate_assembly_marks(self, panel: Panel) -> List[CutPath]:
        """Generate assembly reference marks."""
        marks = []
        # Small reference marks for assembly guidance
        mark_size = 2.0

        # Corner marks
        corners = [
            Point(5, 5),
            Point(panel.width - 5, 5),
            Point(panel.width - 5, panel.height - 5),
            Point(5, panel.height - 5),
        ]

        for corner in corners:
            mark_path = [
                Point(corner.x - mark_size/2, corner.y),
                Point(corner.x + mark_size/2, corner.y),
                Point(corner.x, corner.y),
                Point(corner.x, corner.y - mark_size/2),
                Point(corner.x, corner.y + mark_size/2),
            ]
            marks.append(CutPath(mark_path, CutType.MARK, "marks", closed=False))

        return marks

    def _optimize_cut_order(self, cut_paths: List[CutPath]) -> List[CutPath]:
        """
        Optimize cutting order for efficiency and quality.
        Generally: marks first, then interior cuts, then outlines.
        """
        # Sort by cut type priority
        priority_order = {
            CutType.MARK: 0,
            CutType.ENGRAVE: 1,
            CutType.SCORE: 2,
            CutType.CUT: 3,
        }

        return sorted(cut_paths, key=lambda path: priority_order[path.cut_type])

    def _generate_svg(self, panels: List[Panel], cut_paths: List[CutPath], request) -> str:
        """
        Generate SVG content for laser cutting.
        """
        # Calculate layout dimensions
        layout = self._calculate_panel_layout(panels)
        svg_width = layout["width"] + 2 * request.margin
        svg_height = layout["height"] + 2 * request.margin

        # Create SVG root element
        root = ET.Element("svg", {
            "width": f"{svg_width}mm",
            "height": f"{svg_height}mm",
            "viewBox": f"0 0 {svg_width} {svg_height}",
            "xmlns": "http://www.w3.org/2000/svg",
        })

        # Add metadata
        title = ET.SubElement(root, "title")
        title.text = f"Box Design - {request.length}x{request.width}x{request.height}{request.unit.value}"

        # Add style definitions
        style = ET.SubElement(root, "style")
        style.text = """
        .cut { fill: none; stroke: #000000; stroke-width: 0.1mm; }
        .score { fill: none; stroke: #ff0000; stroke-width: 0.05mm; }
        .mark { fill: none; stroke: #0000ff; stroke-width: 0.025mm; }
        .engrave { fill: none; stroke: #00ff00; stroke-width: 0.025mm; }
        """

        # Group by layer
        layers = {}
        for path in cut_paths:
            if path.layer not in layers:
                layers[path.layer] = ET.SubElement(root, "g", {"id": path.layer})

        # Add paths to appropriate layers
        current_x = request.margin
        current_y = request.margin

        for i, panel in enumerate(panels):
            panel_group = ET.SubElement(layers.get("cuts", root), "g", {
                "id": f"panel_{panel.name}",
                "transform": f"translate({current_x}, {current_y})",
            })

            # Add panel outline
            outline_path = self._points_to_svg_path(self._generate_panel_outline(panel, {}))
            ET.SubElement(panel_group, "path", {
                "d": outline_path,
                "class": "cut",
            })

            # Update position for next panel
            current_x += panel.width + 10  # 10mm spacing
            if current_x + panel.width > svg_width - request.margin:
                current_x = request.margin
                current_y += max(p.height for p in panels) + 10

        # Convert to string
        return self._prettify_svg(root)

    def _generate_preview_svg(self, panels: List[Panel]) -> str:
        """Generate simplified SVG for preview purposes."""
        # Simplified version of _generate_svg for faster rendering
        root = ET.Element("svg", {
            "width": "400",
            "height": "300",
            "viewBox": "0 0 400 300",
            "xmlns": "http://www.w3.org/2000/svg",
        })

        # Simple layout
        x_offset = 10
        for panel in panels:
            rect = ET.SubElement(root, "rect", {
                "x": str(x_offset),
                "y": "10",
                "width": str(min(60, panel.width / 2)),
                "height": str(min(40, panel.height / 2)),
                "fill": "none",
                "stroke": "black",
                "stroke-width": "1",
            })
            x_offset += 70

        return self._prettify_svg(root)

    def _calculate_panel_layout(self, panels: List[Panel]) -> Dict[str, float]:
        """Calculate optimal layout for panels."""
        # Simple row layout for now
        total_width = sum(panel.width for panel in panels) + len(panels) * 10
        max_height = max(panel.height for panel in panels) if panels else 0

        return {
            "width": total_width,
            "height": max_height,
        }

    def _points_to_svg_path(self, points: List[Point]) -> str:
        """Convert list of points to SVG path data."""
        if not points:
            return ""

        path_data = f"M {points[0].x:.3f} {points[0].y:.3f}"
        for point in points[1:]:
            path_data += f" L {point.x:.3f} {point.y:.3f}"
        path_data += " Z"  # Close path

        return path_data

    def _prettify_svg(self, element: ET.Element) -> str:
        """Format SVG for readability."""
        rough_string = ET.tostring(element, 'unicode')
        reparsed = minidom.parseString(rough_string)
        return reparsed.toprettyxml(indent="  ")

    def _calculate_final_dimensions(self, dims: Dict[str, float], joint_params: Dict[str, Any]) -> Dict[str, float]:
        """Calculate final box dimensions after joint compensation."""
        return {
            "interior_length": dims["length"],
            "interior_width": dims["width"],
            "interior_height": dims["height"],
            "exterior_length": dims["length"] + 2 * dims["thickness"],
            "exterior_width": dims["width"] + 2 * dims["thickness"],
            "exterior_height": dims["height"] + dims["thickness"],
        }

    def _generate_3d_mesh_data(self, dims: Dict[str, float], joint_params: Dict[str, Any]) -> Dict[str, Any]:
        """Generate 3D mesh data for visualization."""
        # Simplified box mesh for preview
        vertices = []
        faces = []

        # Generate vertices for a simple box
        l, w, h = dims["length"], dims["width"], dims["height"]
        t = dims["thickness"]

        # This would generate proper 3D mesh data
        # For now, return placeholder structure
        return {
            "vertices": vertices,
            "faces": faces,
            "material": "wood",
        }

    def _calculate_material_usage(self, request) -> float:
        """Calculate total material area needed."""
        scale = self.UNIT_CONVERSIONS[request.unit]
        length = request.length * scale
        width = request.width * scale
        height = request.height * scale
        thickness = request.thickness * scale

        # Basic calculation: sum of all panel areas
        top_bottom_area = 2 * (length + 2*thickness) * (width + 2*thickness)
        sides_area = 2 * length * height + 2 * width * height

        return top_bottom_area + sides_area

    def _calculate_cut_stats(self, panels: List[Panel], cut_paths: List[CutPath]) -> Dict[str, Any]:
        """Calculate cutting statistics."""
        total_cut_length = 0
        cut_counts = {}

        for path in cut_paths:
            # Calculate path length
            length = 0
            for i in range(len(path.points) - 1):
                p1, p2 = path.points[i], path.points[i + 1]
                length += math.sqrt((p2.x - p1.x)**2 + (p2.y - p1.y)**2)

            total_cut_length += length
            cut_counts[path.cut_type.value] = cut_counts.get(path.cut_type.value, 0) + 1

        return {
            "total_cut_length_mm": total_cut_length,
            "panel_count": len(panels),
            "cut_path_count": len(cut_paths),
            "cut_type_counts": cut_counts,
        }

    def _panel_to_dict(self, panel: Panel) -> Dict[str, Any]:
        """Convert panel object to dictionary for serialization."""
        return {
            "name": panel.name,
            "width": panel.width,
            "height": panel.height,
            "thickness": panel.thickness,
            "joint_edges": panel.joint_edges,
            "position": {"x": panel.position.x, "y": panel.position.y},
            "rotation": panel.rotation,
        }