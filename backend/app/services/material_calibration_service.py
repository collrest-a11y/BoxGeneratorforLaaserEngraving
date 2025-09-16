"""
Material calibration service for managing custom materials and parameter optimization.
"""
from typing import List, Dict, Any, Optional, Tuple
from datetime import datetime, timedelta
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, and_, or_, func
from dataclasses import dataclass

from ..models.material import Material, CuttingParameter, EngravingParameter, MaterialCalibration
from ..schemas.material import (
    MaterialCalibrationCreate, CalculationRequest, EdgeQuality,
    OptimizationTarget, MaterialCategory
)
from .laser_calculator import LaserCalculatorService


@dataclass
class CalibrationTestPattern:
    """Test pattern for material calibration."""
    name: str
    description: str
    svg_content: str
    test_parameters: Dict[str, Any]
    expected_results: Dict[str, Any]


@dataclass
class CalibrationRecommendation:
    """Recommendation based on calibration results."""
    parameter_type: str  # "cutting" or "engraving"
    current_values: Dict[str, float]
    recommended_values: Dict[str, float]
    confidence: float
    reasoning: str


class MaterialCalibrationService:
    """
    Service for managing material calibration workflows and parameter optimization.

    Provides test pattern generation, calibration data analysis, and
    automated parameter recommendations based on user feedback.
    """

    def __init__(self, db: AsyncSession):
        self.db = db
        self.calculator = LaserCalculatorService(db)

    async def generate_test_patterns(
        self,
        material_id: int,
        test_type: str = "both"  # "cutting", "engraving", or "both"
    ) -> List[CalibrationTestPattern]:
        """
        Generate standardized test patterns for material calibration.

        Args:
            material_id: ID of the material to calibrate
            test_type: Type of test patterns to generate

        Returns:
            List of test patterns with SVG content and parameters
        """
        material = await self._get_material(material_id)
        if not material:
            raise ValueError("Material not found")

        patterns = []

        if test_type in ["cutting", "both"]:
            patterns.extend(await self._generate_cutting_test_patterns(material))

        if test_type in ["engraving", "both"]:
            patterns.extend(await self._generate_engraving_test_patterns(material))

        return patterns

    async def _generate_cutting_test_patterns(self, material: Material) -> List[CalibrationTestPattern]:
        """Generate cutting test patterns for material calibration."""
        patterns = []

        # Test pattern 1: Power/Speed matrix
        power_speed_pattern = await self._create_power_speed_matrix_pattern(material)
        patterns.append(power_speed_pattern)

        # Test pattern 2: Kerf measurement
        kerf_pattern = await self._create_kerf_measurement_pattern(material)
        patterns.append(kerf_pattern)

        # Test pattern 3: Edge quality test
        edge_quality_pattern = await self._create_edge_quality_pattern(material)
        patterns.append(edge_quality_pattern)

        return patterns

    async def _generate_engraving_test_patterns(self, material: Material) -> List[CalibrationTestPattern]:
        """Generate engraving test patterns for material calibration."""
        patterns = []

        # Test pattern 1: Depth progression
        depth_pattern = await self._create_depth_progression_pattern(material)
        patterns.append(depth_pattern)

        # Test pattern 2: Line spacing test
        spacing_pattern = await self._create_line_spacing_pattern(material)
        patterns.append(spacing_pattern)

        # Test pattern 3: Power consistency test
        power_pattern = await self._create_power_consistency_pattern(material)
        patterns.append(power_pattern)

        return patterns

    async def _create_power_speed_matrix_pattern(self, material: Material) -> CalibrationTestPattern:
        """Create a power/speed matrix test pattern for cutting optimization."""

        # Get baseline parameters
        baseline_request = CalculationRequest(
            material_id=material.id,
            thickness=material.thickness_min or 3.0,
            operation_type="cutting",
            quality_priority=OptimizationTarget.BALANCED
        )

        baseline = await self.calculator.calculate_parameters(baseline_request)

        # Create power/speed variations
        power_range = [
            baseline.power_percent * 0.7,
            baseline.power_percent * 0.85,
            baseline.power_percent,
            baseline.power_percent * 1.15,
            baseline.power_percent * 1.3
        ]

        speed_range = [
            baseline.speed_mm_min * 0.7,
            baseline.speed_mm_min * 0.85,
            baseline.speed_mm_min,
            baseline.speed_mm_min * 1.15,
            baseline.speed_mm_min * 1.3
        ]

        # Generate SVG content
        svg_content = self._generate_matrix_svg(power_range, speed_range)

        return CalibrationTestPattern(
            name="Power/Speed Matrix Test",
            description="Grid of rectangles testing different power and speed combinations",
            svg_content=svg_content,
            test_parameters={
                "power_range": power_range,
                "speed_range": speed_range,
                "shape": "rectangle",
                "size": "10x10mm"
            },
            expected_results={
                "optimal_power": baseline.power_percent,
                "optimal_speed": baseline.speed_mm_min,
                "cut_quality_zones": "center_optimal"
            }
        )

    async def _create_kerf_measurement_pattern(self, material: Material) -> CalibrationTestPattern:
        """Create a pattern for measuring kerf width accurately."""

        svg_content = """
        <svg width="50" height="50" viewBox="0 0 50 50" xmlns="http://www.w3.org/2000/svg">
            <!-- Kerf measurement squares -->
            <rect x="5" y="5" width="10" height="10" fill="none" stroke="red" stroke-width="0.1"/>
            <rect x="20" y="5" width="20" height="10" fill="none" stroke="red" stroke-width="0.1"/>
            <rect x="5" y="20" width="35" height="20" fill="none" stroke="red" stroke-width="0.1"/>

            <!-- Reference lines for measurement -->
            <line x1="0" y1="25" x2="50" y2="25" stroke="blue" stroke-width="0.05"/>
            <line x1="25" y1="0" x2="25" y2="50" stroke="blue" stroke-width="0.05"/>

            <!-- Measurement marks -->
            <text x="10" y="48" font-size="2" fill="black">10mm</text>
            <text x="30" y="48" font-size="2" fill="black">20mm</text>
            <text x="22.5" y="48" font-size="2" fill="black">35mm</text>
        </svg>
        """

        return CalibrationTestPattern(
            name="Kerf Measurement Test",
            description="Precise squares for measuring kerf width",
            svg_content=svg_content,
            test_parameters={
                "shapes": ["10x10mm", "20x10mm", "35x20mm"],
                "measurement_method": "caliper",
                "expected_kerf": 0.15
            },
            expected_results={
                "kerf_consistency": ">95%",
                "dimensional_accuracy": "±0.1mm"
            }
        )

    async def _create_edge_quality_pattern(self, material: Material) -> CalibrationTestPattern:
        """Create a pattern for evaluating edge quality."""

        svg_content = """
        <svg width="60" height="40" viewBox="0 0 60 40" xmlns="http://www.w3.org/2000/svg">
            <!-- Straight lines -->
            <line x1="5" y1="5" x2="25" y2="5" stroke="red" stroke-width="0.1"/>
            <line x1="5" y1="10" x2="25" y2="10" stroke="red" stroke-width="0.1"/>

            <!-- Curves -->
            <path d="M 30 5 Q 40 10 50 5" fill="none" stroke="red" stroke-width="0.1"/>
            <circle cx="40" cy="20" r="8" fill="none" stroke="red" stroke-width="0.1"/>

            <!-- Fine details -->
            <path d="M 5 25 L 10 30 L 15 25 L 20 30 L 25 25" fill="none" stroke="red" stroke-width="0.1"/>

            <!-- Text for inspection -->
            <text x="30" y="35" font-size="3" fill="black">EDGE TEST</text>
        </svg>
        """

        return CalibrationTestPattern(
            name="Edge Quality Test",
            description="Various shapes to evaluate cutting edge quality",
            svg_content=svg_content,
            test_parameters={
                "shapes": ["straight_lines", "curves", "circles", "fine_details"],
                "evaluation_criteria": ["smoothness", "perpendicularity", "charring"]
            },
            expected_results={
                "edge_smoothness": "minimal_roughness",
                "corner_quality": "sharp_90_degrees",
                "char_level": "minimal"
            }
        )

    async def _create_depth_progression_pattern(self, material: Material) -> CalibrationTestPattern:
        """Create a pattern for testing engraving depth progression."""

        svg_content = """
        <svg width="80" height="30" viewBox="0 0 80 30" xmlns="http://www.w3.org/2000/svg">
            <!-- Depth test rectangles -->
            <rect x="5" y="5" width="10" height="20" fill="red" opacity="0.2"/>
            <rect x="20" y="5" width="10" height="20" fill="red" opacity="0.4"/>
            <rect x="35" y="5" width="10" height="20" fill="red" opacity="0.6"/>
            <rect x="50" y="5" width="10" height="20" fill="red" opacity="0.8"/>
            <rect x="65" y="5" width="10" height="20" fill="red" opacity="1.0"/>

            <!-- Depth labels -->
            <text x="8" y="28" font-size="2" fill="black">0.1</text>
            <text x="23" y="28" font-size="2" fill="black">0.2</text>
            <text x="38" y="28" font-size="2" fill="black">0.3</text>
            <text x="53" y="28" font-size="2" fill="black">0.4</text>
            <text x="68" y="28" font-size="2" fill="black">0.5</text>
        </svg>
        """

        return CalibrationTestPattern(
            name="Depth Progression Test",
            description="Rectangles at increasing engraving depths",
            svg_content=svg_content,
            test_parameters={
                "depths": [0.1, 0.2, 0.3, 0.4, 0.5],
                "power_progression": "linear",
                "measurement_tool": "depth_gauge"
            },
            expected_results={
                "depth_accuracy": "±0.05mm",
                "depth_consistency": "uniform_across_area"
            }
        )

    async def _create_line_spacing_pattern(self, material: Material) -> CalibrationTestPattern:
        """Create a pattern for testing optimal line spacing."""

        svg_content = """
        <svg width="60" height="40" viewBox="0 0 60 40" xmlns="http://www.w3.org/2000/svg">
            <!-- Different line spacing samples -->
            <g id="spacing_05">
                <rect x="5" y="5" width="10" height="8" fill="red" opacity="0.3"/>
                <text x="6" y="16" font-size="1.5" fill="black">0.05</text>
            </g>
            <g id="spacing_10">
                <rect x="20" y="5" width="10" height="8" fill="red" opacity="0.3"/>
                <text x="21" y="16" font-size="1.5" fill="black">0.10</text>
            </g>
            <g id="spacing_15">
                <rect x="35" y="5" width="10" height="8" fill="red" opacity="0.3"/>
                <text x="36" y="16" font-size="1.5" fill="black">0.15</text>
            </g>
            <g id="spacing_20">
                <rect x="5" y="22" width="10" height="8" fill="red" opacity="0.3"/>
                <text x="6" y="33" font-size="1.5" fill="black">0.20</text>
            </g>
            <g id="spacing_25">
                <rect x="20" y="22" width="10" height="8" fill="red" opacity="0.3"/>
                <text x="21" y="33" font-size="1.5" fill="black">0.25</text>
            </g>
            <g id="spacing_30">
                <rect x="35" y="22" width="10" height="8" fill="red" opacity="0.3"/>
                <text x="36" y="33" font-size="1.5" fill="black">0.30</text>
            </g>
        </svg>
        """

        return CalibrationTestPattern(
            name="Line Spacing Test",
            description="Different line spacing patterns for optimal surface finish",
            svg_content=svg_content,
            test_parameters={
                "line_spacing": [0.05, 0.10, 0.15, 0.20, 0.25, 0.30],
                "evaluation": "visual_uniformity",
                "optimal_range": "0.10-0.15"
            },
            expected_results={
                "surface_uniformity": "smooth_consistent",
                "line_visibility": "minimal_ridges"
            }
        )

    async def _create_power_consistency_pattern(self, material: Material) -> CalibrationTestPattern:
        """Create a pattern for testing power consistency in engraving."""

        svg_content = """
        <svg width="50" height="50" viewBox="0 0 50 50" xmlns="http://www.w3.org/2000/svg">
            <!-- Grid pattern for consistency testing -->
            <defs>
                <pattern id="grid" width="5" height="5" patternUnits="userSpaceOnUse">
                    <path d="M 5 0 L 0 0 0 5" fill="none" stroke="red" stroke-width="0.1"/>
                </pattern>
            </defs>

            <!-- Large area fill -->
            <rect x="5" y="5" width="40" height="40" fill="url(#grid)" opacity="0.5"/>

            <!-- Test squares at corners and center -->
            <rect x="5" y="5" width="5" height="5" fill="red" opacity="0.7"/>
            <rect x="40" y="5" width="5" height="5" fill="red" opacity="0.7"/>
            <rect x="22.5" y="22.5" width="5" height="5" fill="red" opacity="0.7"/>
            <rect x="5" y="40" width="5" height="5" fill="red" opacity="0.7"/>
            <rect x="40" y="40" width="5" height="5" fill="red" opacity="0.7"/>
        </svg>
        """

        return CalibrationTestPattern(
            name="Power Consistency Test",
            description="Large area pattern to test power consistency across the bed",
            svg_content=svg_content,
            test_parameters={
                "test_areas": ["corners", "center", "edges"],
                "consistency_metric": "depth_variation",
                "acceptable_variation": "±5%"
            },
            expected_results={
                "depth_consistency": "uniform_across_bed",
                "power_variation": "<5%"
            }
        )

    def _generate_matrix_svg(self, power_range: List[float], speed_range: List[float]) -> str:
        """Generate SVG content for power/speed matrix test."""

        svg_width = len(speed_range) * 12 + 10
        svg_height = len(power_range) * 12 + 10

        svg_content = f'<svg width="{svg_width}" height="{svg_height}" '
        svg_content += f'viewBox="0 0 {svg_width} {svg_height}" xmlns="http://www.w3.org/2000/svg">\n'

        # Generate grid of test rectangles
        for i, power in enumerate(power_range):
            for j, speed in enumerate(speed_range):
                x = j * 12 + 5
                y = i * 12 + 5

                svg_content += f'<rect x="{x}" y="{y}" width="10" height="10" '
                svg_content += f'fill="none" stroke="red" stroke-width="0.1" '
                svg_content += f'data-power="{power:.1f}" data-speed="{speed:.0f}"/>\n'

                # Add labels
                if i == 0:  # Speed labels at top
                    svg_content += f'<text x="{x+5}" y="{y-1}" font-size="1.5" '
                    svg_content += f'text-anchor="middle" fill="blue">{speed:.0f}</text>\n'

                if j == 0:  # Power labels at left
                    svg_content += f'<text x="{x-2}" y="{y+5}" font-size="1.5" '
                    svg_content += f'text-anchor="end" fill="blue">{power:.1f}</text>\n'

        svg_content += '</svg>'
        return svg_content

    async def analyze_calibration_results(
        self,
        material_id: int,
        calibration_data: List[Dict[str, Any]]
    ) -> List[CalibrationRecommendation]:
        """
        Analyze calibration test results and generate parameter recommendations.

        Args:
            material_id: ID of the material being calibrated
            calibration_data: List of calibration test results

        Returns:
            List of recommendations for parameter adjustments
        """
        recommendations = []

        # Group calibration data by test type
        cutting_tests = [data for data in calibration_data if data.get("test_type") == "cutting"]
        engraving_tests = [data for data in calibration_data if data.get("test_type") == "engraving"]

        if cutting_tests:
            cutting_rec = await self._analyze_cutting_calibration(material_id, cutting_tests)
            recommendations.extend(cutting_rec)

        if engraving_tests:
            engraving_rec = await self._analyze_engraving_calibration(material_id, engraving_tests)
            recommendations.extend(engraving_rec)

        return recommendations

    async def _analyze_cutting_calibration(
        self,
        material_id: int,
        cutting_tests: List[Dict[str, Any]]
    ) -> List[CalibrationRecommendation]:
        """Analyze cutting calibration results."""
        recommendations = []

        # Find best performing parameters
        best_quality = None
        best_params = None

        for test in cutting_tests:
            if test.get("cut_quality") and test.get("parameters"):
                quality_score = self._quality_to_score(test["cut_quality"])
                if best_quality is None or quality_score > best_quality:
                    best_quality = quality_score
                    best_params = test["parameters"]

        if best_params:
            # Get current parameters for comparison
            current_params = await self._get_current_cutting_parameters(material_id)

            recommendation = CalibrationRecommendation(
                parameter_type="cutting",
                current_values=current_params,
                recommended_values=best_params,
                confidence=0.8 if len(cutting_tests) >= 3 else 0.6,
                reasoning=f"Based on {len(cutting_tests)} test(s), optimal quality achieved with these parameters"
            )
            recommendations.append(recommendation)

        return recommendations

    async def _analyze_engraving_calibration(
        self,
        material_id: int,
        engraving_tests: List[Dict[str, Any]]
    ) -> List[CalibrationRecommendation]:
        """Analyze engraving calibration results."""
        recommendations = []

        # Analyze depth accuracy
        depth_tests = [test for test in engraving_tests if "depth_achieved" in test]

        if depth_tests:
            # Calculate depth accuracy correlation
            best_correlation = None
            best_params = None

            for test in depth_tests:
                target_depth = test.get("target_depth", 0)
                achieved_depth = test.get("depth_achieved", 0)
                accuracy = 1 - abs(target_depth - achieved_depth) / target_depth if target_depth > 0 else 0

                if best_correlation is None or accuracy > best_correlation:
                    best_correlation = accuracy
                    best_params = test.get("parameters", {})

            if best_params:
                current_params = await self._get_current_engraving_parameters(material_id)

                recommendation = CalibrationRecommendation(
                    parameter_type="engraving",
                    current_values=current_params,
                    recommended_values=best_params,
                    confidence=best_correlation,
                    reasoning=f"Depth accuracy of {best_correlation*100:.1f}% achieved with these parameters"
                )
                recommendations.append(recommendation)

        return recommendations

    def _quality_to_score(self, quality: str) -> float:
        """Convert quality rating to numerical score."""
        quality_scores = {
            "poor": 2,
            "fair": 5,
            "good": 7,
            "excellent": 10
        }
        return quality_scores.get(quality.lower(), 0)

    async def apply_calibration_recommendations(
        self,
        material_id: int,
        recommendations: List[CalibrationRecommendation],
        user_id: int
    ) -> Dict[str, Any]:
        """
        Apply calibration recommendations to material parameters.

        Args:
            material_id: Material ID
            recommendations: List of calibration recommendations
            user_id: User applying the recommendations

        Returns:
            Dictionary with application results
        """
        results = {
            "applied_recommendations": 0,
            "created_parameters": [],
            "updated_parameters": [],
            "errors": []
        }

        for rec in recommendations:
            try:
                if rec.parameter_type == "cutting":
                    await self._apply_cutting_recommendation(material_id, rec, user_id)
                    results["applied_recommendations"] += 1
                elif rec.parameter_type == "engraving":
                    await self._apply_engraving_recommendation(material_id, rec, user_id)
                    results["applied_recommendations"] += 1

            except Exception as e:
                results["errors"].append(f"Failed to apply {rec.parameter_type} recommendation: {str(e)}")

        await self.db.commit()
        return results

    async def _apply_cutting_recommendation(
        self,
        material_id: int,
        recommendation: CalibrationRecommendation,
        user_id: int
    ) -> None:
        """Apply cutting parameter recommendation."""
        params = recommendation.recommended_values

        cutting_param = CuttingParameter(
            material_id=material_id,
            thickness_min=params.get("thickness", 3.0),
            thickness_max=params.get("thickness", 3.0),
            power_percent=params.get("power", 50),
            speed_mm_min=params.get("speed", 500),
            passes=params.get("passes", 1),
            kerf_width=params.get("kerf_width", 0.15),
            kerf_compensation=params.get("kerf_compensation", 0.075),
            edge_quality=EdgeQuality.GOOD,
            tested_by=user_id,
            test_notes=f"Calibrated parameters (confidence: {recommendation.confidence:.1%})"
        )

        self.db.add(cutting_param)

    async def _apply_engraving_recommendation(
        self,
        material_id: int,
        recommendation: CalibrationRecommendation,
        user_id: int
    ) -> None:
        """Apply engraving parameter recommendation."""
        params = recommendation.recommended_values

        engraving_param = EngravingParameter(
            material_id=material_id,
            depth_target=params.get("depth", 0.1),
            power_percent=params.get("power", 30),
            speed_mm_min=params.get("speed", 800),
            passes=params.get("passes", 1),
            line_spacing=params.get("line_spacing", 0.1),
            overlap_percent=params.get("overlap", 20),
            tested_by=user_id,
            test_notes=f"Calibrated parameters (confidence: {recommendation.confidence:.1%})"
        )

        self.db.add(engraving_param)

    async def get_calibration_history(
        self,
        material_id: int,
        user_id: Optional[int] = None,
        limit: int = 10
    ) -> List[Dict[str, Any]]:
        """Get calibration history for a material."""
        query = select(MaterialCalibration).where(
            MaterialCalibration.material_id == material_id
        )

        if user_id:
            query = query.where(MaterialCalibration.user_id == user_id)

        query = query.order_by(MaterialCalibration.created_at.desc()).limit(limit)

        result = await self.db.execute(query)
        calibrations = result.scalars().all()

        return [
            {
                "id": cal.id,
                "thickness_tested": cal.thickness_tested,
                "power_tested": cal.power_tested,
                "speed_tested": cal.speed_tested,
                "cut_quality": cal.cut_quality,
                "kerf_measured": cal.kerf_measured,
                "notes": cal.notes,
                "created_at": cal.created_at,
                "verified": cal.verified_by_admin
            }
            for cal in calibrations
        ]

    async def _get_material(self, material_id: int) -> Optional[Material]:
        """Get material by ID."""
        stmt = select(Material).where(Material.id == material_id)
        result = await self.db.execute(stmt)
        return result.scalar_one_or_none()

    async def _get_current_cutting_parameters(self, material_id: int) -> Dict[str, float]:
        """Get current cutting parameters for material."""
        stmt = select(CuttingParameter).where(
            CuttingParameter.material_id == material_id
        ).order_by(CuttingParameter.created_at.desc()).limit(1)

        result = await self.db.execute(stmt)
        param = result.scalar_one_or_none()

        if param:
            return {
                "power": param.power_percent,
                "speed": param.speed_mm_min,
                "passes": param.passes,
                "kerf_width": param.kerf_width
            }
        return {"power": 50, "speed": 500, "passes": 1, "kerf_width": 0.15}

    async def _get_current_engraving_parameters(self, material_id: int) -> Dict[str, float]:
        """Get current engraving parameters for material."""
        stmt = select(EngravingParameter).where(
            EngravingParameter.material_id == material_id
        ).order_by(EngravingParameter.created_at.desc()).limit(1)

        result = await self.db.execute(stmt)
        param = result.scalar_one_or_none()

        if param:
            return {
                "power": param.power_percent,
                "speed": param.speed_mm_min,
                "depth": param.depth_target,
                "line_spacing": param.line_spacing
            }
        return {"power": 30, "speed": 800, "depth": 0.1, "line_spacing": 0.1}