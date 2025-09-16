"""
Calibration workflow service for managing material testing and parameter validation.
Provides guided workflows for adding new materials and optimizing cutting parameters.
"""
import asyncio
from datetime import datetime, timedelta
from typing import Dict, List, Optional, Tuple, Any
from dataclasses import dataclass, asdict
from enum import Enum

from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, and_, desc
from sqlalchemy.orm import selectinload

from ..models.material import Material, CuttingParameter, EngravingParameter
from ..models.calibration import CalibrationTest, TestPattern, QualityPrediction, TestStatus
from .test_pattern_generator import TestPatternLibrary, PatternConfig


class WorkflowStep(Enum):
    """Calibration workflow steps."""
    MATERIAL_INFO = "material_info"
    PATTERN_SELECTION = "pattern_selection"
    PARAMETER_ESTIMATION = "parameter_estimation"
    TEST_EXECUTION = "test_execution"
    RESULT_ANALYSIS = "result_analysis"
    PARAMETER_REFINEMENT = "parameter_refinement"
    VALIDATION = "validation"
    APPROVAL = "approval"


class CalibrationStatus(Enum):
    """Overall calibration status."""
    NOT_STARTED = "not_started"
    IN_PROGRESS = "in_progress"
    NEEDS_REVIEW = "needs_review"
    COMPLETED = "completed"
    FAILED = "failed"


@dataclass
class CalibrationSession:
    """Represents an active calibration session."""
    id: str
    material_id: int
    user_id: int
    current_step: WorkflowStep
    status: CalibrationStatus
    created_at: datetime
    updated_at: datetime
    data: Dict[str, Any]  # Session data storage


@dataclass
class ParameterRecommendation:
    """Recommended laser parameters for a material."""
    power_percent: float
    speed_mm_min: float
    passes: int
    kerf_estimate: float
    confidence: float
    source: str  # "algorithm", "similar_material", "user_input"


@dataclass
class TestResult:
    """Results from a calibration test."""
    test_id: int
    success: bool
    quality_score: float
    measured_kerf: Optional[float]
    measured_depth: Optional[float]
    issues: List[str]
    recommendations: List[str]


class CalibrationWorkflowService:
    """Manages material calibration workflows."""

    def __init__(self, db: AsyncSession):
        self.db = db
        self.pattern_library = TestPatternLibrary()
        self.active_sessions: Dict[str, CalibrationSession] = {}

    async def start_material_calibration(self, material_id: int, user_id: int) -> CalibrationSession:
        """Start a new material calibration workflow."""
        # Check if material exists
        material = await self.db.get(Material, material_id)
        if not material:
            raise ValueError(f"Material with id {material_id} not found")

        # Create new calibration session
        session_id = f"cal_{material_id}_{user_id}_{int(datetime.now().timestamp())}"
        session = CalibrationSession(
            id=session_id,
            material_id=material_id,
            user_id=user_id,
            current_step=WorkflowStep.MATERIAL_INFO,
            status=CalibrationStatus.IN_PROGRESS,
            created_at=datetime.now(),
            updated_at=datetime.now(),
            data={"material_name": material.name, "material_category": material.category}
        )

        self.active_sessions[session_id] = session
        return session

    async def get_workflow_guidance(self, session_id: str) -> Dict[str, Any]:
        """Get current step guidance and next actions for the workflow."""
        if session_id not in self.active_sessions:
            raise ValueError(f"Calibration session {session_id} not found")

        session = self.active_sessions[session_id]
        step = session.current_step

        guidance = {
            "session_id": session_id,
            "current_step": step.value,
            "status": session.status.value,
            "progress_percentage": self._calculate_progress(step),
            "instructions": self._get_step_instructions(step),
            "required_data": self._get_required_data(step),
            "next_actions": self._get_next_actions(step, session),
            "estimated_time": self._get_estimated_time(step)
        }

        return guidance

    async def process_step_data(self, session_id: str, step_data: Dict[str, Any]) -> Dict[str, Any]:
        """Process data for the current workflow step and advance if complete."""
        if session_id not in self.active_sessions:
            raise ValueError(f"Calibration session {session_id} not found")

        session = self.active_sessions[session_id]
        step = session.current_step

        # Validate and process step data
        validation_result = await self._validate_step_data(step, step_data)
        if not validation_result["valid"]:
            return {
                "success": False,
                "errors": validation_result["errors"],
                "current_step": step.value
            }

        # Update session data
        session.data.update(step_data)
        session.updated_at = datetime.now()

        # Process step-specific logic
        result = await self._process_step_logic(session, step, step_data)

        # Advance to next step if current step is complete
        if result.get("advance_step", False):
            next_step = self._get_next_step(step)
            if next_step:
                session.current_step = next_step
                result["next_step"] = next_step.value

        return result

    async def generate_test_pattern(self, session_id: str, pattern_type: str) -> str:
        """Generate test pattern SVG for the calibration session."""
        if session_id not in self.active_sessions:
            raise ValueError(f"Calibration session {session_id} not found")

        session = self.active_sessions[session_id]
        material_thickness = session.data.get("thickness", 3.0)
        kerf_offset = session.data.get("estimated_kerf", 0.0)

        try:
            svg_content = self.pattern_library.generate_pattern(
                pattern_type, material_thickness, kerf_offset
            )

            # Store pattern info in session
            session.data["current_pattern"] = {
                "type": pattern_type,
                "thickness": material_thickness,
                "kerf_offset": kerf_offset,
                "generated_at": datetime.now().isoformat()
            }

            return svg_content
        except Exception as e:
            raise ValueError(f"Failed to generate test pattern: {str(e)}")

    async def estimate_initial_parameters(self, session_id: str) -> ParameterRecommendation:
        """Estimate initial laser parameters for the material."""
        if session_id not in self.active_sessions:
            raise ValueError(f"Calibration session {session_id} not found")

        session = self.active_sessions[session_id]
        material = await self.db.get(Material, session.material_id)

        # Try to find similar materials for reference
        similar_params = await self._find_similar_material_parameters(
            material.category,
            session.data.get("thickness", 3.0),
            session.data.get("density"),
            session.data.get("hardness")
        )

        if similar_params:
            recommendation = ParameterRecommendation(
                power_percent=similar_params["power"],
                speed_mm_min=similar_params["speed"],
                passes=similar_params["passes"],
                kerf_estimate=similar_params["kerf"],
                confidence=0.8,
                source="similar_material"
            )
        else:
            # Use algorithmic estimation
            recommendation = await self._algorithmic_parameter_estimation(material, session.data)

        # Store recommendation in session
        session.data["parameter_recommendation"] = asdict(recommendation)
        return recommendation

    async def record_test_results(self, session_id: str, test_results: Dict[str, Any]) -> TestResult:
        """Record the results of a calibration test."""
        if session_id not in self.active_sessions:
            raise ValueError(f"Calibration session {session_id} not found")

        session = self.active_sessions[session_id]

        # Create calibration test record
        test = CalibrationTest(
            material_id=session.material_id,
            user_id=session.user_id,
            test_name=f"Calibration_{session.id}_{len(session.data.get('test_results', [])) + 1}",
            test_type=test_results.get("test_type", "cutting"),
            status=TestStatus.COMPLETED.value,
            thickness_tested=test_results["thickness"],
            power_used=test_results["power_percent"],
            speed_used=test_results["speed_mm_min"],
            passes_used=test_results.get("passes", 1),
            actual_kerf_width=test_results.get("measured_kerf"),
            actual_depth=test_results.get("measured_depth"),
            edge_quality_score=test_results.get("edge_quality_score"),
            overall_success_rating=test_results.get("overall_rating"),
            cut_through_success=test_results.get("cut_success", False),
            issues_encountered=test_results.get("issues"),
            parameter_recommendations=test_results.get("recommendations"),
            test_date=datetime.now()
        )

        self.db.add(test)
        await self.db.commit()
        await self.db.refresh(test)

        # Analyze results and provide feedback
        result = TestResult(
            test_id=test.id,
            success=test.cut_through_success,
            quality_score=test.overall_success_rating or 0.0,
            measured_kerf=test.actual_kerf_width,
            measured_depth=test.actual_depth,
            issues=test.issues_encountered.split(", ") if test.issues_encountered else [],
            recommendations=test.parameter_recommendations.split(", ") if test.parameter_recommendations else []
        )

        # Store in session
        if "test_results" not in session.data:
            session.data["test_results"] = []
        session.data["test_results"].append(asdict(result))

        return result

    async def finalize_calibration(self, session_id: str) -> Dict[str, Any]:
        """Finalize the calibration and create optimized parameters."""
        if session_id not in self.active_sessions:
            raise ValueError(f"Calibration session {session_id} not found")

        session = self.active_sessions[session_id]
        test_results = session.data.get("test_results", [])

        if not test_results:
            raise ValueError("No test results available for calibration")

        # Find best performing parameters
        best_result = max(test_results, key=lambda x: x["quality_score"])

        # Create optimized cutting parameters
        cutting_param = CuttingParameter(
            material_id=session.material_id,
            thickness_min=session.data["thickness"] - 0.5,
            thickness_max=session.data["thickness"] + 0.5,
            power_percent=best_result["power_percent"] if "power_percent" in best_result else session.data["parameter_recommendation"]["power_percent"],
            speed_mm_min=best_result["speed_mm_min"] if "speed_mm_min" in best_result else session.data["parameter_recommendation"]["speed_mm_min"],
            passes=best_result.get("passes", 1),
            kerf_width=best_result.get("measured_kerf", session.data["parameter_recommendation"]["kerf_estimate"]),
            edge_quality="excellent" if best_result["quality_score"] > 8 else "good" if best_result["quality_score"] > 6 else "fair",
            test_date=datetime.now(),
            tested_by=session.user_id,
            test_notes=f"Calibrated via workflow session {session_id}"
        )

        self.db.add(cutting_param)
        await self.db.commit()

        # Update session status
        session.status = CalibrationStatus.COMPLETED
        session.current_step = WorkflowStep.APPROVAL

        return {
            "success": True,
            "parameter_id": cutting_param.id,
            "final_parameters": {
                "power_percent": cutting_param.power_percent,
                "speed_mm_min": cutting_param.speed_mm_min,
                "passes": cutting_param.passes,
                "kerf_width": cutting_param.kerf_width
            },
            "quality_score": best_result["quality_score"]
        }

    # Helper methods

    def _calculate_progress(self, current_step: WorkflowStep) -> int:
        """Calculate workflow progress percentage."""
        steps = list(WorkflowStep)
        current_index = steps.index(current_step)
        return int((current_index / len(steps)) * 100)

    def _get_step_instructions(self, step: WorkflowStep) -> str:
        """Get instructions for the current workflow step."""
        instructions = {
            WorkflowStep.MATERIAL_INFO: "Provide material properties including thickness, density, and any special characteristics.",
            WorkflowStep.PATTERN_SELECTION: "Choose an appropriate test pattern based on your testing objectives.",
            WorkflowStep.PARAMETER_ESTIMATION: "Review estimated parameters and adjust if needed based on your experience.",
            WorkflowStep.TEST_EXECUTION: "Cut the test pattern using the recommended parameters and observe the results.",
            WorkflowStep.RESULT_ANALYSIS: "Measure the test results and provide quality ratings for the cuts.",
            WorkflowStep.PARAMETER_REFINEMENT: "Adjust parameters based on test results and run additional tests if needed.",
            WorkflowStep.VALIDATION: "Perform final validation tests to confirm parameter accuracy.",
            WorkflowStep.APPROVAL: "Review and approve the final parameters for addition to the material database."
        }
        return instructions.get(step, "Follow the workflow guidance.")

    def _get_required_data(self, step: WorkflowStep) -> List[str]:
        """Get required data fields for the current step."""
        required_data = {
            WorkflowStep.MATERIAL_INFO: ["thickness", "density", "color", "supplier"],
            WorkflowStep.PATTERN_SELECTION: ["pattern_type", "test_objectives"],
            WorkflowStep.PARAMETER_ESTIMATION: ["confirm_parameters"],
            WorkflowStep.TEST_EXECUTION: ["test_completed"],
            WorkflowStep.RESULT_ANALYSIS: ["edge_quality_score", "cut_success", "measured_kerf"],
            WorkflowStep.PARAMETER_REFINEMENT: ["refinement_needed"],
            WorkflowStep.VALIDATION: ["validation_passed"],
            WorkflowStep.APPROVAL: ["approved"]
        }
        return required_data.get(step, [])

    def _get_next_actions(self, step: WorkflowStep, session: CalibrationSession) -> List[str]:
        """Get next available actions for the current step."""
        actions = {
            WorkflowStep.MATERIAL_INFO: ["Enter material properties", "Upload material datasheet"],
            WorkflowStep.PATTERN_SELECTION: ["Select test pattern", "Preview pattern"],
            WorkflowStep.PARAMETER_ESTIMATION: ["Review parameters", "Modify parameters", "Generate test pattern"],
            WorkflowStep.TEST_EXECUTION: ["Download test pattern", "Record test completion"],
            WorkflowStep.RESULT_ANALYSIS: ["Enter measurements", "Upload test photos", "Rate quality"],
            WorkflowStep.PARAMETER_REFINEMENT: ["Adjust parameters", "Run additional test", "Proceed to validation"],
            WorkflowStep.VALIDATION: ["Run validation test", "Confirm results"],
            WorkflowStep.APPROVAL: ["Approve parameters", "Reject and restart"]
        }
        return actions.get(step, [])

    def _get_estimated_time(self, step: WorkflowStep) -> str:
        """Get estimated time for completing the current step."""
        times = {
            WorkflowStep.MATERIAL_INFO: "5-10 minutes",
            WorkflowStep.PATTERN_SELECTION: "5 minutes",
            WorkflowStep.PARAMETER_ESTIMATION: "5 minutes",
            WorkflowStep.TEST_EXECUTION: "15-30 minutes",
            WorkflowStep.RESULT_ANALYSIS: "10-15 minutes",
            WorkflowStep.PARAMETER_REFINEMENT: "20-40 minutes",
            WorkflowStep.VALIDATION: "15-20 minutes",
            WorkflowStep.APPROVAL: "5 minutes"
        }
        return times.get(step, "Variable")

    def _get_next_step(self, current_step: WorkflowStep) -> Optional[WorkflowStep]:
        """Get the next step in the workflow."""
        steps = list(WorkflowStep)
        current_index = steps.index(current_step)
        if current_index < len(steps) - 1:
            return steps[current_index + 1]
        return None

    async def _validate_step_data(self, step: WorkflowStep, data: Dict[str, Any]) -> Dict[str, Any]:
        """Validate data for a specific workflow step."""
        errors = []

        if step == WorkflowStep.MATERIAL_INFO:
            if not data.get("thickness") or data["thickness"] <= 0:
                errors.append("Material thickness must be greater than 0")
            if data.get("density") and data["density"] <= 0:
                errors.append("Material density must be greater than 0")

        elif step == WorkflowStep.PATTERN_SELECTION:
            if not data.get("pattern_type"):
                errors.append("Test pattern type is required")
            if data.get("pattern_type") not in self.pattern_library.get_pattern_templates():
                errors.append("Invalid test pattern type")

        elif step == WorkflowStep.RESULT_ANALYSIS:
            if data.get("edge_quality_score") is not None:
                if not 0 <= data["edge_quality_score"] <= 10:
                    errors.append("Edge quality score must be between 0 and 10")

        return {"valid": len(errors) == 0, "errors": errors}

    async def _process_step_logic(self, session: CalibrationSession, step: WorkflowStep, data: Dict[str, Any]) -> Dict[str, Any]:
        """Process step-specific logic."""
        result = {"success": True, "advance_step": False}

        if step == WorkflowStep.MATERIAL_INFO:
            # Material info is complete, advance to pattern selection
            result["advance_step"] = True

        elif step == WorkflowStep.PATTERN_SELECTION:
            # Pattern selected, advance to parameter estimation
            result["advance_step"] = True

        elif step == WorkflowStep.PARAMETER_ESTIMATION:
            # Generate initial parameters and advance
            recommendation = await self.estimate_initial_parameters(session.id)
            result["parameters"] = asdict(recommendation)
            result["advance_step"] = True

        elif step == WorkflowStep.TEST_EXECUTION:
            if data.get("test_completed"):
                result["advance_step"] = True

        elif step == WorkflowStep.RESULT_ANALYSIS:
            # Analyze results and decide if refinement is needed
            quality_score = data.get("edge_quality_score", 0)
            if quality_score >= 7:
                result["advance_step"] = True
                result["skip_refinement"] = True
            else:
                result["needs_refinement"] = True

        return result

    async def _find_similar_material_parameters(self, category: str, thickness: float,
                                              density: Optional[float] = None,
                                              hardness: Optional[float] = None) -> Optional[Dict[str, float]]:
        """Find parameters from similar materials."""
        query = select(CuttingParameter).join(Material).where(
            and_(
                Material.category == category,
                CuttingParameter.thickness_min <= thickness,
                CuttingParameter.thickness_max >= thickness
            )
        ).order_by(desc(CuttingParameter.test_date)).limit(5)

        result = await self.db.execute(query)
        parameters = result.scalars().all()

        if parameters:
            # Average the parameters from similar materials
            avg_power = sum(p.power_percent for p in parameters) / len(parameters)
            avg_speed = sum(p.speed_mm_min for p in parameters) / len(parameters)
            avg_kerf = sum(p.kerf_width for p in parameters) / len(parameters)
            avg_passes = round(sum(p.passes for p in parameters) / len(parameters))

            return {
                "power": avg_power,
                "speed": avg_speed,
                "passes": avg_passes,
                "kerf": avg_kerf
            }

        return None

    async def _algorithmic_parameter_estimation(self, material: Material, session_data: Dict[str, Any]) -> ParameterRecommendation:
        """Estimate parameters using algorithms when no similar materials exist."""
        thickness = session_data.get("thickness", 3.0)
        category = material.category

        # Basic algorithmic estimation based on material category and thickness
        if category == "wood":
            base_power = min(60 + thickness * 5, 95)
            base_speed = max(1000 - thickness * 100, 200)
        elif category == "acrylic":
            base_power = min(50 + thickness * 8, 90)
            base_speed = max(1200 - thickness * 120, 300)
        elif category == "metal":
            base_power = min(80 + thickness * 10, 100)
            base_speed = max(500 - thickness * 50, 100)
        else:  # Default for unknown materials
            base_power = min(70 + thickness * 7, 95)
            base_speed = max(800 - thickness * 80, 200)

        kerf_estimate = 0.1 + thickness * 0.02

        return ParameterRecommendation(
            power_percent=base_power,
            speed_mm_min=base_speed,
            passes=1 if thickness <= 10 else 2,
            kerf_estimate=kerf_estimate,
            confidence=0.6,
            source="algorithm"
        )