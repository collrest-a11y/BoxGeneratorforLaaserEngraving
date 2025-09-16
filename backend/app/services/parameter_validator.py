"""
Parameter validation and testing algorithms for laser cutting parameters.
Provides scientific validation of laser parameters and quality prediction algorithms.
"""
import math
import numpy as np
from typing import Dict, List, Tuple, Optional, Any
from dataclasses import dataclass
from enum import Enum
from datetime import datetime

from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, and_, func
from sqlalchemy.orm import selectinload

from ..models.material import Material, CuttingParameter, EngravingParameter
from ..models.calibration import CalibrationTest, QualityPrediction


class ValidationLevel(Enum):
    """Validation strictness levels."""
    BASIC = "basic"
    INTERMEDIATE = "intermediate"
    STRICT = "strict"
    SCIENTIFIC = "scientific"


class ParameterStatus(Enum):
    """Parameter validation status."""
    VALID = "valid"
    WARNING = "warning"
    INVALID = "invalid"
    UNTESTED = "untested"


@dataclass
class ValidationResult:
    """Result of parameter validation."""
    status: ParameterStatus
    confidence: float  # 0-1
    issues: List[str]
    warnings: List[str]
    recommendations: List[str]
    quality_prediction: Optional[float]  # 0-10
    safety_score: float  # 0-10


@dataclass
class ParameterBounds:
    """Safe parameter bounds for a material type."""
    min_power: float
    max_power: float
    min_speed: float
    max_speed: float
    max_passes: int
    thermal_limit: float  # max power/speed ratio for thermal management


class ParameterValidator:
    """Validates laser cutting parameters using scientific algorithms."""

    def __init__(self, db: AsyncSession):
        self.db = db
        self.validation_rules = self._initialize_validation_rules()
        self.thermal_models = self._initialize_thermal_models()

    async def validate_cutting_parameters(self, material_id: int, thickness: float,
                                        power_percent: float, speed_mm_min: float,
                                        passes: int = 1, validation_level: ValidationLevel = ValidationLevel.INTERMEDIATE) -> ValidationResult:
        """Validate cutting parameters for a specific material and thickness."""

        # Get material properties
        material = await self.db.get(Material, material_id, options=[selectinload(Material.cutting_parameters)])
        if not material:
            return ValidationResult(
                status=ParameterStatus.INVALID,
                confidence=0.0,
                issues=["Material not found"],
                warnings=[],
                recommendations=[],
                quality_prediction=None,
                safety_score=0.0
            )

        # Get historical test data for this material
        test_data = await self._get_test_data(material_id, thickness)

        # Perform validation checks
        validation_result = await self._perform_validation_checks(
            material, thickness, power_percent, speed_mm_min, passes,
            test_data, validation_level
        )

        return validation_result

    async def predict_cut_quality(self, material_id: int, thickness: float,
                                power_percent: float, speed_mm_min: float,
                                passes: int = 1) -> Dict[str, float]:
        """Predict cut quality metrics for given parameters."""

        material = await self.db.get(Material, material_id)
        if not material:
            raise ValueError("Material not found")

        # Get similar test results for prediction
        similar_tests = await self._get_similar_tests(material_id, thickness, power_percent, speed_mm_min)

        if similar_tests:
            # Use machine learning-like approach with weighted averages
            prediction = await self._ml_quality_prediction(similar_tests, power_percent, speed_mm_min, passes)
        else:
            # Use physics-based modeling
            prediction = await self._physics_quality_prediction(material, thickness, power_percent, speed_mm_min, passes)

        return prediction

    async def optimize_parameters(self, material_id: int, thickness: float,
                                optimization_target: str = "balanced") -> Dict[str, Any]:
        """Optimize parameters for a specific target (speed, quality, or balanced)."""

        material = await self.db.get(Material, material_id)
        if not material:
            raise ValueError("Material not found")

        # Get parameter bounds
        bounds = await self._get_parameter_bounds(material, thickness)

        # Perform optimization based on target
        if optimization_target == "speed":
            optimized = await self._optimize_for_speed(material, thickness, bounds)
        elif optimization_target == "quality":
            optimized = await self._optimize_for_quality(material, thickness, bounds)
        else:  # balanced
            optimized = await self._optimize_balanced(material, thickness, bounds)

        # Validate optimized parameters
        validation = await self.validate_cutting_parameters(
            material_id, thickness, optimized["power"], optimized["speed"], optimized["passes"]
        )

        return {
            "optimized_parameters": optimized,
            "validation": validation,
            "optimization_target": optimization_target,
            "expected_quality": optimized.get("predicted_quality", 0.0)
        }

    async def assess_parameter_safety(self, material_id: int, thickness: float,
                                    power_percent: float, speed_mm_min: float) -> Dict[str, Any]:
        """Assess safety risks of proposed parameters."""

        material = await self.db.get(Material, material_id)
        if not material:
            raise ValueError("Material not found")

        safety_assessment = {
            "overall_risk": "low",
            "risk_score": 0.0,  # 0-10 scale
            "fire_risk": 0.0,
            "toxic_fume_risk": 0.0,
            "thermal_damage_risk": 0.0,
            "equipment_damage_risk": 0.0,
            "warnings": [],
            "safety_recommendations": []
        }

        # Calculate thermal load
        thermal_load = (power_percent / 100) * (1000 / speed_mm_min) * thickness

        # Fire risk assessment
        fire_risk = await self._assess_fire_risk(material, power_percent, speed_mm_min, thermal_load)
        safety_assessment["fire_risk"] = fire_risk

        # Toxic fume assessment
        fume_risk = await self._assess_fume_risk(material, thermal_load)
        safety_assessment["toxic_fume_risk"] = fume_risk

        # Thermal damage assessment
        thermal_risk = await self._assess_thermal_damage_risk(material, thermal_load, thickness)
        safety_assessment["thermal_damage_risk"] = thermal_risk

        # Equipment damage assessment
        equipment_risk = await self._assess_equipment_risk(power_percent, speed_mm_min)
        safety_assessment["equipment_damage_risk"] = equipment_risk

        # Calculate overall risk
        risk_factors = [fire_risk, fume_risk, thermal_risk, equipment_risk]
        safety_assessment["risk_score"] = max(risk_factors)

        if safety_assessment["risk_score"] > 7:
            safety_assessment["overall_risk"] = "high"
        elif safety_assessment["risk_score"] > 4:
            safety_assessment["overall_risk"] = "medium"

        # Generate warnings and recommendations
        await self._generate_safety_warnings(safety_assessment, material)

        return safety_assessment

    async def calculate_parameter_interpolation(self, material_id: int, target_thickness: float) -> Dict[str, Any]:
        """Interpolate parameters for thickness values between tested points."""

        # Get existing parameters for this material
        query = select(CuttingParameter).where(CuttingParameter.material_id == material_id).order_by(CuttingParameter.thickness_min)
        result = await self.db.execute(query)
        existing_params = result.scalars().all()

        if not existing_params:
            return {"error": "No existing parameters found for interpolation"}

        # Find bracketing parameters
        lower_param = None
        upper_param = None

        for param in existing_params:
            if param.thickness_max < target_thickness:
                lower_param = param
            elif param.thickness_min > target_thickness and upper_param is None:
                upper_param = param
                break

        if not lower_param and not upper_param:
            return {"error": "Target thickness outside available range"}

        # Perform interpolation
        if lower_param and upper_param:
            # Linear interpolation between two points
            interpolated = await self._linear_interpolation(lower_param, upper_param, target_thickness)
        elif lower_param:
            # Extrapolation from lower bound
            interpolated = await self._extrapolate_from_lower(lower_param, target_thickness)
        else:
            # Extrapolation from upper bound
            interpolated = await self._extrapolate_from_upper(upper_param, target_thickness)

        # Validate interpolated parameters
        validation = await self.validate_cutting_parameters(
            material_id, target_thickness, interpolated["power"], interpolated["speed"], interpolated["passes"]
        )

        return {
            "interpolated_parameters": interpolated,
            "validation": validation,
            "interpolation_method": interpolated.get("method", "unknown"),
            "confidence": interpolated.get("confidence", 0.5)
        }

    # Helper methods for validation algorithms

    def _initialize_validation_rules(self) -> Dict[str, Any]:
        """Initialize validation rules based on laser physics and safety."""
        return {
            "power_limits": {"min": 1.0, "max": 100.0},
            "speed_limits": {"min": 50.0, "max": 5000.0},
            "pass_limits": {"min": 1, "max": 10},
            "thermal_safety": {
                "max_power_density": 100.0,  # W/cm²
                "max_thermal_load": 50.0,    # arbitrary units
                "cooling_time_factor": 1.5    # seconds per mm²
            },
            "material_specific": {
                "wood": {"max_power": 90, "max_speed": 3000, "fire_threshold": 0.8},
                "acrylic": {"max_power": 95, "max_speed": 2000, "fire_threshold": 0.6},
                "metal": {"max_power": 100, "max_speed": 1000, "fire_threshold": 1.0}
            }
        }

    def _initialize_thermal_models(self) -> Dict[str, Any]:
        """Initialize thermal modeling parameters."""
        return {
            "heat_diffusion": {
                "wood": {"alpha": 0.12, "k": 0.15},      # thermal diffusivity, conductivity
                "acrylic": {"alpha": 0.09, "k": 0.19},
                "metal": {"alpha": 20.0, "k": 50.0}
            },
            "absorption": {
                "wood": 0.8, "acrylic": 0.3, "metal": 0.9
            }
        }

    async def _get_test_data(self, material_id: int, thickness: float) -> List[CalibrationTest]:
        """Get historical test data for validation."""
        thickness_tolerance = 1.0  # ±1mm tolerance

        query = select(CalibrationTest).where(
            and_(
                CalibrationTest.material_id == material_id,
                CalibrationTest.thickness_tested >= thickness - thickness_tolerance,
                CalibrationTest.thickness_tested <= thickness + thickness_tolerance,
                CalibrationTest.status == "completed"
            )
        ).order_by(CalibrationTest.test_date.desc()).limit(20)

        result = await self.db.execute(query)
        return result.scalars().all()

    async def _perform_validation_checks(self, material: Material, thickness: float,
                                       power: float, speed: float, passes: int,
                                       test_data: List[CalibrationTest],
                                       level: ValidationLevel) -> ValidationResult:
        """Perform comprehensive parameter validation."""

        issues = []
        warnings = []
        recommendations = []
        confidence = 1.0

        # Basic range checks
        if power < 1 or power > 100:
            issues.append(f"Power {power}% is outside valid range (1-100%)")
        if speed < 50 or speed > 5000:
            issues.append(f"Speed {speed}mm/min is outside valid range (50-5000 mm/min)")
        if passes < 1 or passes > 10:
            issues.append(f"Number of passes {passes} is outside valid range (1-10)")

        # Thermal safety checks
        thermal_load = (power / 100) * (1000 / speed) * thickness
        if thermal_load > 50:
            warnings.append(f"High thermal load ({thermal_load:.1f}) may cause warping or burning")
            confidence *= 0.8

        # Material-specific checks
        material_rules = self.validation_rules["material_specific"].get(material.category, {})
        if material_rules:
            if power > material_rules.get("max_power", 100):
                warnings.append(f"Power exceeds recommended maximum for {material.category}")
            if speed > material_rules.get("max_speed", 5000):
                warnings.append(f"Speed exceeds recommended maximum for {material.category}")

        # Historical data validation
        if test_data:
            similar_power = [t for t in test_data if abs(t.power_used - power) < 10]
            similar_speed = [t for t in test_data if abs(t.speed_used - speed) < 200]

            if similar_power:
                avg_quality = sum(t.overall_success_rating or 5 for t in similar_power) / len(similar_power)
                if avg_quality < 5:
                    warnings.append("Similar power settings have shown poor results in the past")
                    confidence *= 0.7

            if not similar_power and not similar_speed:
                warnings.append("No historical data available for similar parameters")
                confidence *= 0.6

        # Physics-based validation
        power_density = (power / 100) * 100 / (thickness * 0.1)  # Approximate beam interaction
        if power_density > 1000:
            issues.append("Power density too high - risk of material damage")

        # Generate recommendations
        if thermal_load > 30:
            recommendations.append("Consider reducing power or increasing speed to reduce thermal load")
        if len(test_data) < 3:
            recommendations.append("Limited historical data - consider running calibration tests")

        # Determine overall status
        if issues:
            status = ParameterStatus.INVALID
            confidence = 0.0
        elif len(warnings) > 2:
            status = ParameterStatus.WARNING
            confidence *= 0.5
        else:
            status = ParameterStatus.VALID

        # Calculate quality prediction
        quality_prediction = await self._calculate_quality_prediction(
            material, thickness, power, speed, passes, test_data
        )

        # Calculate safety score
        safety_score = await self._calculate_safety_score(material, power, speed, thermal_load)

        return ValidationResult(
            status=status,
            confidence=confidence,
            issues=issues,
            warnings=warnings,
            recommendations=recommendations,
            quality_prediction=quality_prediction,
            safety_score=safety_score
        )

    async def _calculate_quality_prediction(self, material: Material, thickness: float,
                                          power: float, speed: float, passes: int,
                                          test_data: List[CalibrationTest]) -> Optional[float]:
        """Calculate predicted cut quality based on parameters and historical data."""

        if not test_data:
            # Use physics-based estimation
            optimal_power = 60 + thickness * 5  # Rough heuristic
            optimal_speed = 1000 - thickness * 50

            power_deviation = abs(power - optimal_power) / optimal_power
            speed_deviation = abs(speed - optimal_speed) / optimal_speed

            quality = 8.0 - (power_deviation + speed_deviation) * 5
            return max(0, min(10, quality))

        # Use weighted average of similar tests
        weights = []
        qualities = []

        for test in test_data:
            if test.overall_success_rating is not None:
                power_diff = abs(test.power_used - power) / power
                speed_diff = abs(test.speed_used - speed) / speed

                weight = 1.0 / (1.0 + power_diff + speed_diff)
                weights.append(weight)
                qualities.append(test.overall_success_rating)

        if weights:
            weighted_avg = sum(w * q for w, q in zip(weights, qualities)) / sum(weights)
            return weighted_avg

        return None

    async def _calculate_safety_score(self, material: Material, power: float,
                                     speed: float, thermal_load: float) -> float:
        """Calculate safety score (10 = very safe, 0 = dangerous)."""

        score = 10.0

        # Thermal safety
        if thermal_load > 40:
            score -= 3
        elif thermal_load > 20:
            score -= 1

        # Material-specific safety
        if material.toxic_fumes:
            score -= 1
        if material.fire_risk == "high":
            score -= 2
        elif material.fire_risk == "medium":
            score -= 1

        # Power level safety
        if power > 90:
            score -= 1
        elif power > 95:
            score -= 2

        return max(0, score)

    async def _get_similar_tests(self, material_id: int, thickness: float,
                               power: float, speed: float) -> List[CalibrationTest]:
        """Get test results with similar parameters."""

        power_tolerance = 15  # ±15%
        speed_tolerance = 300  # ±300 mm/min
        thickness_tolerance = 1.0  # ±1mm

        query = select(CalibrationTest).where(
            and_(
                CalibrationTest.material_id == material_id,
                CalibrationTest.thickness_tested >= thickness - thickness_tolerance,
                CalibrationTest.thickness_tested <= thickness + thickness_tolerance,
                CalibrationTest.power_used >= power - power_tolerance,
                CalibrationTest.power_used <= power + power_tolerance,
                CalibrationTest.speed_used >= speed - speed_tolerance,
                CalibrationTest.speed_used <= speed + speed_tolerance,
                CalibrationTest.status == "completed"
            )
        ).order_by(CalibrationTest.test_date.desc()).limit(10)

        result = await self.db.execute(query)
        return result.scalars().all()

    async def _ml_quality_prediction(self, similar_tests: List[CalibrationTest],
                                   power: float, speed: float, passes: int) -> Dict[str, float]:
        """Use machine learning approach for quality prediction."""

        # Simple weighted k-nearest neighbors approach
        predictions = {
            "overall_quality": 5.0,
            "edge_quality": 5.0,
            "kerf_accuracy": 5.0,
            "surface_finish": 5.0
        }

        if not similar_tests:
            return predictions

        # Calculate weights based on parameter similarity
        weights = []
        for test in similar_tests:
            power_sim = 1.0 - abs(test.power_used - power) / 100.0
            speed_sim = 1.0 - abs(test.speed_used - speed) / 5000.0
            weight = (power_sim + speed_sim) / 2.0
            weights.append(max(0.1, weight))

        # Weighted predictions
        if any(t.overall_success_rating for t in similar_tests):
            ratings = [t.overall_success_rating or 5.0 for t in similar_tests]
            predictions["overall_quality"] = sum(w * r for w, r in zip(weights, ratings)) / sum(weights)

        if any(t.edge_quality_score for t in similar_tests):
            edge_scores = [t.edge_quality_score or 5.0 for t in similar_tests]
            predictions["edge_quality"] = sum(w * s for w, s in zip(weights, edge_scores)) / sum(weights)

        # Additional predictions based on kerf measurements, surface finish, etc.
        # would be implemented here with more sophisticated ML models

        return predictions

    async def _physics_quality_prediction(self, material: Material, thickness: float,
                                        power: float, speed: float, passes: int) -> Dict[str, float]:
        """Use physics-based models for quality prediction."""

        # Get thermal properties
        thermal_data = self.thermal_models["heat_diffusion"].get(material.category, {"alpha": 0.1, "k": 0.2})
        absorption = self.thermal_models["absorption"].get(material.category, 0.5)

        # Calculate heat input
        heat_input = (power / 100) * absorption * (1000 / speed)  # Energy per unit length

        # Estimate temperature rise (simplified)
        temp_rise = heat_input / (thermal_data["k"] * thickness)

        # Quality predictions based on temperature and cutting physics
        predictions = {
            "overall_quality": 8.0,
            "edge_quality": 8.0,
            "kerf_accuracy": 7.0,
            "surface_finish": 7.0
        }

        # Adjust based on thermal effects
        if temp_rise > 500:  # Arbitrary threshold
            predictions["overall_quality"] -= 2
            predictions["edge_quality"] -= 3
        elif temp_rise > 300:
            predictions["overall_quality"] -= 1
            predictions["edge_quality"] -= 1

        # Adjust based on speed (too fast = poor cut, too slow = burn)
        optimal_speed = 1000 - thickness * 50  # Heuristic
        speed_ratio = speed / optimal_speed

        if speed_ratio > 2:
            predictions["overall_quality"] -= 2
            predictions["kerf_accuracy"] -= 1
        elif speed_ratio < 0.5:
            predictions["surface_finish"] -= 2

        # Ensure values stay in valid range
        for key in predictions:
            predictions[key] = max(0, min(10, predictions[key]))

        return predictions

    async def _get_parameter_bounds(self, material: Material, thickness: float) -> ParameterBounds:
        """Get safe parameter bounds for optimization."""

        category_rules = self.validation_rules["material_specific"].get(material.category, {})

        return ParameterBounds(
            min_power=max(10, thickness * 2),
            max_power=min(category_rules.get("max_power", 95), 95),
            min_speed=max(100, 5000 - thickness * 200),
            max_speed=min(category_rules.get("max_speed", 3000), 3000),
            max_passes=2 if thickness > 10 else 1,
            thermal_limit=category_rules.get("fire_threshold", 0.8) * 30
        )

    async def _optimize_for_speed(self, material: Material, thickness: float,
                                bounds: ParameterBounds) -> Dict[str, Any]:
        """Optimize parameters for maximum cutting speed."""

        # For speed optimization, use higher power and higher speed
        optimized_power = min(bounds.max_power * 0.9, 90)
        optimized_speed = bounds.max_speed * 0.8
        optimized_passes = 1

        # Ensure thermal limits are respected
        thermal_load = (optimized_power / 100) * (1000 / optimized_speed) * thickness
        if thermal_load > bounds.thermal_limit:
            optimized_speed = (optimized_power / 100) * (1000 * thickness) / bounds.thermal_limit

        return {
            "power": optimized_power,
            "speed": optimized_speed,
            "passes": optimized_passes,
            "predicted_quality": 6.5,  # Speed optimization typically reduces quality
            "optimization_notes": "Optimized for maximum cutting speed"
        }

    async def _optimize_for_quality(self, material: Material, thickness: float,
                                  bounds: ParameterBounds) -> Dict[str, Any]:
        """Optimize parameters for maximum cut quality."""

        # For quality optimization, use moderate power and slower speed
        optimized_power = (bounds.min_power + bounds.max_power) * 0.6
        optimized_speed = (bounds.min_speed + bounds.max_speed) * 0.4
        optimized_passes = bounds.max_passes if thickness > 8 else 1

        return {
            "power": optimized_power,
            "speed": optimized_speed,
            "passes": optimized_passes,
            "predicted_quality": 8.5,
            "optimization_notes": "Optimized for maximum cut quality"
        }

    async def _optimize_balanced(self, material: Material, thickness: float,
                               bounds: ParameterBounds) -> Dict[str, Any]:
        """Optimize parameters for balanced speed and quality."""

        # Balanced optimization uses moderate values
        optimized_power = (bounds.min_power + bounds.max_power) * 0.7
        optimized_speed = (bounds.min_speed + bounds.max_speed) * 0.6
        optimized_passes = 1 if thickness <= 6 else 2

        return {
            "power": optimized_power,
            "speed": optimized_speed,
            "passes": optimized_passes,
            "predicted_quality": 7.5,
            "optimization_notes": "Balanced optimization for speed and quality"
        }

    async def _linear_interpolation(self, lower_param: CuttingParameter,
                                  upper_param: CuttingParameter, target_thickness: float) -> Dict[str, Any]:
        """Perform linear interpolation between two parameter sets."""

        # Calculate interpolation factor
        thickness_range = upper_param.thickness_min - lower_param.thickness_max
        if thickness_range <= 0:
            thickness_range = 1.0  # Avoid division by zero

        factor = (target_thickness - lower_param.thickness_max) / thickness_range
        factor = max(0.0, min(1.0, factor))  # Clamp to [0,1]

        # Interpolate parameters
        interpolated_power = lower_param.power_percent + factor * (upper_param.power_percent - lower_param.power_percent)
        interpolated_speed = lower_param.speed_mm_min + factor * (upper_param.speed_mm_min - lower_param.speed_mm_min)
        interpolated_passes = round(lower_param.passes + factor * (upper_param.passes - lower_param.passes))

        return {
            "power": interpolated_power,
            "speed": interpolated_speed,
            "passes": max(1, interpolated_passes),
            "method": "linear_interpolation",
            "confidence": 0.8 - abs(factor - 0.5) * 0.4  # Higher confidence near center
        }

    async def _extrapolate_from_lower(self, lower_param: CuttingParameter, target_thickness: float) -> Dict[str, Any]:
        """Extrapolate parameters from lower thickness bound."""

        thickness_diff = target_thickness - lower_param.thickness_max
        thickness_factor = thickness_diff / lower_param.thickness_max

        # Conservative extrapolation - increase power and decrease speed
        extrapolated_power = min(95, lower_param.power_percent * (1 + thickness_factor * 0.3))
        extrapolated_speed = max(100, lower_param.speed_mm_min * (1 - thickness_factor * 0.2))
        extrapolated_passes = lower_param.passes + (1 if thickness_diff > 5 else 0)

        return {
            "power": extrapolated_power,
            "speed": extrapolated_speed,
            "passes": extrapolated_passes,
            "method": "extrapolation_from_lower",
            "confidence": max(0.3, 0.7 - thickness_factor * 0.5)
        }

    async def _extrapolate_from_upper(self, upper_param: CuttingParameter, target_thickness: float) -> Dict[str, Any]:
        """Extrapolate parameters from upper thickness bound."""

        thickness_diff = upper_param.thickness_min - target_thickness
        thickness_factor = thickness_diff / upper_param.thickness_min

        # Conservative extrapolation - decrease power and increase speed
        extrapolated_power = max(10, upper_param.power_percent * (1 - thickness_factor * 0.2))
        extrapolated_speed = min(3000, upper_param.speed_mm_min * (1 + thickness_factor * 0.3))
        extrapolated_passes = max(1, upper_param.passes - 1)

        return {
            "power": extrapolated_power,
            "speed": extrapolated_speed,
            "passes": extrapolated_passes,
            "method": "extrapolation_from_upper",
            "confidence": max(0.3, 0.7 - thickness_factor * 0.5)
        }

    # Safety assessment helper methods

    async def _assess_fire_risk(self, material: Material, power: float, speed: float, thermal_load: float) -> float:
        """Assess fire risk based on material and parameters."""
        base_risk = {"low": 1, "medium": 4, "high": 7}.get(material.fire_risk, 4)

        # Increase risk with high thermal load
        if thermal_load > 40:
            base_risk += 2
        elif thermal_load > 20:
            base_risk += 1

        # High power increases risk
        if power > 90:
            base_risk += 1

        return min(10, base_risk)

    async def _assess_fume_risk(self, material: Material, thermal_load: float) -> float:
        """Assess toxic fume risk."""
        if not material.toxic_fumes:
            return 1.0

        base_risk = 5.0 if material.toxic_fumes else 1.0

        # Higher thermal load increases fume production
        if thermal_load > 30:
            base_risk += 2
        elif thermal_load > 15:
            base_risk += 1

        return min(10, base_risk)

    async def _assess_thermal_damage_risk(self, material: Material, thermal_load: float, thickness: float) -> float:
        """Assess risk of thermal damage to material."""
        base_risk = 2.0

        # Thin materials are more susceptible to thermal damage
        if thickness < 2:
            base_risk += 2
        elif thickness < 1:
            base_risk += 3

        # High thermal load increases risk
        if thermal_load > 35:
            base_risk += 3
        elif thermal_load > 20:
            base_risk += 1

        return min(10, base_risk)

    async def _assess_equipment_risk(self, power: float, speed: float) -> float:
        """Assess risk of equipment damage."""
        risk = 1.0

        # Very high power can damage optics
        if power > 95:
            risk += 2

        # Very high speeds can cause mechanical stress
        if speed > 4000:
            risk += 1

        # Very low speeds with high power can overheat
        if power > 80 and speed < 200:
            risk += 2

        return min(10, risk)

    async def _generate_safety_warnings(self, assessment: Dict[str, Any], material: Material) -> None:
        """Generate safety warnings and recommendations."""

        if assessment["fire_risk"] > 6:
            assessment["warnings"].append("High fire risk - ensure proper ventilation and fire suppression")
            assessment["safety_recommendations"].append("Reduce power or increase cutting speed")

        if assessment["toxic_fume_risk"] > 6:
            assessment["warnings"].append("High toxic fume risk - ensure adequate ventilation")
            assessment["safety_recommendations"].append("Use fume extraction system")

        if assessment["thermal_damage_risk"] > 6:
            assessment["warnings"].append("Risk of material warping or burn damage")
            assessment["safety_recommendations"].append("Use multiple passes with lower power")

        if assessment["equipment_damage_risk"] > 6:
            assessment["warnings"].append("Risk of equipment damage from extreme parameters")
            assessment["safety_recommendations"].append("Reduce power or moderate cutting speed")