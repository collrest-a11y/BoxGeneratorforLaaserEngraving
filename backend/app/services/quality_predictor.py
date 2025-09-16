"""
Quality prediction and feedback system for laser cutting operations.
Provides advanced quality prediction algorithms and continuous improvement through user feedback.
"""
import numpy as np
from typing import Dict, List, Optional, Tuple, Any
from dataclasses import dataclass, asdict
from datetime import datetime, timedelta
from enum import Enum
import json

from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, and_, func, desc, or_
from sqlalchemy.orm import selectinload

from ..models.material import Material, CuttingParameter, EngravingParameter
from ..models.calibration import CalibrationTest, QualityPrediction


class PredictionModel(Enum):
    """Quality prediction model types."""
    PHYSICS_BASED = "physics_based"
    STATISTICAL = "statistical"
    MACHINE_LEARNING = "machine_learning"
    HYBRID = "hybrid"


class QualityMetric(Enum):
    """Quality metrics for prediction."""
    OVERALL_QUALITY = "overall_quality"
    EDGE_SMOOTHNESS = "edge_smoothness"
    CUT_ACCURACY = "cut_accuracy"
    KERF_CONSISTENCY = "kerf_consistency"
    SURFACE_FINISH = "surface_finish"
    DIMENSIONAL_ACCURACY = "dimensional_accuracy"


@dataclass
class QualityPredictionResult:
    """Result of quality prediction."""
    overall_score: float  # 0-10
    confidence: float  # 0-1
    individual_metrics: Dict[str, float]
    risk_factors: Dict[str, float]
    recommendations: List[str]
    model_used: PredictionModel
    prediction_basis: str  # description of what the prediction is based on


@dataclass
class FeedbackData:
    """User feedback on prediction accuracy."""
    prediction_id: int
    actual_quality: float
    actual_metrics: Dict[str, float]
    user_notes: str
    images: List[str]  # file paths to result images
    measurement_data: Dict[str, Any]


class QualityPredictionService:
    """Advanced quality prediction and feedback system."""

    def __init__(self, db: AsyncSession):
        self.db = db
        self.physics_model = PhysicsBasedPredictor()
        self.statistical_model = StatisticalPredictor(db)
        self.ml_model = MachineLearningPredictor(db)
        self.feedback_processor = FeedbackProcessor(db)

    async def predict_quality(self, material_id: int, thickness: float,
                            power_percent: float, speed_mm_min: float,
                            passes: int = 1, model_type: PredictionModel = PredictionModel.HYBRID) -> QualityPredictionResult:
        """Predict cutting quality using specified model."""

        material = await self.db.get(Material, material_id)
        if not material:
            raise ValueError("Material not found")

        # Select prediction model
        if model_type == PredictionModel.PHYSICS_BASED:
            result = await self.physics_model.predict(material, thickness, power_percent, speed_mm_min, passes)
        elif model_type == PredictionModel.STATISTICAL:
            result = await self.statistical_model.predict(material, thickness, power_percent, speed_mm_min, passes)
        elif model_type == PredictionModel.MACHINE_LEARNING:
            result = await self.ml_model.predict(material, thickness, power_percent, speed_mm_min, passes)
        else:  # HYBRID
            result = await self._hybrid_prediction(material, thickness, power_percent, speed_mm_min, passes)

        # Store prediction for feedback tracking
        prediction_record = QualityPrediction(
            material_id=material_id,
            thickness=thickness,
            power_percent=power_percent,
            speed_mm_min=speed_mm_min,
            passes=passes,
            predicted_cut_quality=result.overall_score,
            predicted_edge_smoothness=result.individual_metrics.get("edge_smoothness"),
            predicted_cut_time=self._estimate_cut_time(thickness, speed_mm_min, passes),
            fire_risk_score=result.risk_factors.get("fire_risk", 0),
            warping_risk_score=result.risk_factors.get("warping_risk", 0),
            incomplete_cut_risk=result.risk_factors.get("incomplete_cut_risk", 0),
            confidence_score=result.confidence,
            prediction_model_version=result.model_used.value
        )

        self.db.add(prediction_record)
        await self.db.commit()
        await self.db.refresh(prediction_record)

        result.prediction_id = prediction_record.id
        return result

    async def submit_feedback(self, prediction_id: int, feedback: FeedbackData) -> Dict[str, Any]:
        """Submit user feedback on prediction accuracy."""

        # Get the original prediction
        prediction = await self.db.get(QualityPrediction, prediction_id)
        if not prediction:
            raise ValueError("Prediction not found")

        # Update prediction with actual results
        prediction.actual_quality_score = feedback.actual_quality
        prediction.actual_kerf_width = feedback.actual_metrics.get("kerf_width")
        prediction.prediction_accuracy = self._calculate_prediction_accuracy(
            prediction.predicted_cut_quality, feedback.actual_quality
        )

        await self.db.commit()

        # Process feedback for model improvement
        improvement_data = await self.feedback_processor.process_feedback(prediction, feedback)

        # Update model weights if significant deviation found
        if improvement_data["accuracy_deviation"] > 2.0:
            await self._update_model_weights(prediction, feedback, improvement_data)

        return {
            "feedback_processed": True,
            "prediction_accuracy": prediction.prediction_accuracy,
            "model_improvement": improvement_data,
            "recommendations": improvement_data.get("recommendations", [])
        }

    async def get_quality_trends(self, material_id: Optional[int] = None,
                               time_range_days: int = 30) -> Dict[str, Any]:
        """Get quality prediction trends and accuracy metrics."""

        start_date = datetime.now() - timedelta(days=time_range_days)

        # Build query
        query = select(QualityPrediction).where(QualityPrediction.created_at >= start_date)
        if material_id:
            query = query.where(QualityPrediction.material_id == material_id)

        result = await self.db.execute(query.order_by(desc(QualityPrediction.created_at)))
        predictions = result.scalars().all()

        if not predictions:
            return {"error": "No prediction data available for the specified period"}

        # Calculate trends
        trends = {
            "total_predictions": len(predictions),
            "average_predicted_quality": np.mean([p.predicted_cut_quality for p in predictions if p.predicted_cut_quality]),
            "average_confidence": np.mean([p.confidence_score for p in predictions if p.confidence_score]),
            "model_accuracy": self._calculate_overall_accuracy(predictions),
            "quality_distribution": self._analyze_quality_distribution(predictions),
            "accuracy_by_model": self._analyze_accuracy_by_model(predictions),
            "improvement_over_time": self._analyze_improvement_trend(predictions)
        }

        return trends

    async def optimize_for_target_quality(self, material_id: int, thickness: float,
                                        target_quality: float, constraints: Dict[str, Any] = None) -> Dict[str, Any]:
        """Find optimal parameters to achieve target quality score."""

        material = await self.db.get(Material, material_id)
        if not material:
            raise ValueError("Material not found")

        constraints = constraints or {}
        min_power = constraints.get("min_power", 10)
        max_power = constraints.get("max_power", 95)
        min_speed = constraints.get("min_speed", 100)
        max_speed = constraints.get("max_speed", 3000)
        max_passes = constraints.get("max_passes", 3)

        # Grid search optimization
        best_params = None
        best_quality_diff = float('inf')
        optimization_results = []

        power_range = np.linspace(min_power, max_power, 10)
        speed_range = np.linspace(min_speed, max_speed, 10)
        pass_range = range(1, max_passes + 1)

        for power in power_range:
            for speed in speed_range:
                for passes in pass_range:
                    # Predict quality for these parameters
                    prediction = await self.predict_quality(
                        material_id, thickness, power, speed, passes
                    )

                    quality_diff = abs(prediction.overall_score - target_quality)

                    optimization_results.append({
                        "power": power,
                        "speed": speed,
                        "passes": passes,
                        "predicted_quality": prediction.overall_score,
                        "quality_difference": quality_diff,
                        "confidence": prediction.confidence
                    })

                    if quality_diff < best_quality_diff:
                        best_quality_diff = quality_diff
                        best_params = {
                            "power": power,
                            "speed": speed,
                            "passes": passes,
                            "predicted_quality": prediction.overall_score,
                            "confidence": prediction.confidence
                        }

        # Sort results by quality difference
        optimization_results.sort(key=lambda x: x["quality_difference"])

        return {
            "target_quality": target_quality,
            "best_parameters": best_params,
            "quality_difference": best_quality_diff,
            "alternative_options": optimization_results[:5],  # Top 5 alternatives
            "optimization_notes": f"Optimized for quality score of {target_quality}"
        }

    async def analyze_parameter_sensitivity(self, material_id: int, thickness: float,
                                          base_power: float, base_speed: float) -> Dict[str, Any]:
        """Analyze sensitivity of quality to parameter changes."""

        sensitivity_analysis = {
            "power_sensitivity": {},
            "speed_sensitivity": {},
            "combined_effects": {}
        }

        # Test power variations
        power_variations = [base_power * 0.8, base_power * 0.9, base_power, base_power * 1.1, base_power * 1.2]
        power_results = []

        for power in power_variations:
            if 1 <= power <= 100:  # Valid power range
                prediction = await self.predict_quality(material_id, thickness, power, base_speed)
                power_results.append({
                    "power": power,
                    "quality": prediction.overall_score,
                    "change_from_base": prediction.overall_score - (await self.predict_quality(material_id, thickness, base_power, base_speed)).overall_score
                })

        sensitivity_analysis["power_sensitivity"]["results"] = power_results
        sensitivity_analysis["power_sensitivity"]["sensitivity_score"] = self._calculate_sensitivity_score(power_results)

        # Test speed variations
        speed_variations = [base_speed * 0.8, base_speed * 0.9, base_speed, base_speed * 1.1, base_speed * 1.2]
        speed_results = []

        for speed in speed_variations:
            if 50 <= speed <= 5000:  # Valid speed range
                prediction = await self.predict_quality(material_id, thickness, base_power, speed)
                speed_results.append({
                    "speed": speed,
                    "quality": prediction.overall_score,
                    "change_from_base": prediction.overall_score - (await self.predict_quality(material_id, thickness, base_power, base_speed)).overall_score
                })

        sensitivity_analysis["speed_sensitivity"]["results"] = speed_results
        sensitivity_analysis["speed_sensitivity"]["sensitivity_score"] = self._calculate_sensitivity_score(speed_results)

        return sensitivity_analysis

    # Helper methods

    async def _hybrid_prediction(self, material: Material, thickness: float,
                               power: float, speed: float, passes: int) -> QualityPredictionResult:
        """Combine multiple prediction models for best accuracy."""

        # Get predictions from all models
        physics_result = await self.physics_model.predict(material, thickness, power, speed, passes)
        statistical_result = await self.statistical_model.predict(material, thickness, power, speed, passes)
        ml_result = await self.ml_model.predict(material, thickness, power, speed, passes)

        # Weight predictions based on model confidence and historical accuracy
        weights = {
            "physics": 0.3,
            "statistical": 0.4,
            "ml": 0.3
        }

        # Adjust weights based on data availability
        test_count = await self._get_test_data_count(material.id, thickness)
        if test_count < 5:
            weights["physics"] = 0.6  # Rely more on physics when data is sparse
            weights["statistical"] = 0.2
            weights["ml"] = 0.2

        # Combine predictions
        combined_score = (
            physics_result.overall_score * weights["physics"] +
            statistical_result.overall_score * weights["statistical"] +
            ml_result.overall_score * weights["ml"]
        )

        combined_confidence = (
            physics_result.confidence * weights["physics"] +
            statistical_result.confidence * weights["statistical"] +
            ml_result.confidence * weights["ml"]
        )

        # Combine individual metrics
        combined_metrics = {}
        for metric in physics_result.individual_metrics:
            combined_metrics[metric] = (
                physics_result.individual_metrics[metric] * weights["physics"] +
                statistical_result.individual_metrics.get(metric, 5.0) * weights["statistical"] +
                ml_result.individual_metrics.get(metric, 5.0) * weights["ml"]
            )

        # Combine risk factors
        combined_risks = {}
        for risk in physics_result.risk_factors:
            combined_risks[risk] = max(
                physics_result.risk_factors[risk],
                statistical_result.risk_factors.get(risk, 0),
                ml_result.risk_factors.get(risk, 0)
            )

        # Combine recommendations
        all_recommendations = (
            physics_result.recommendations +
            statistical_result.recommendations +
            ml_result.recommendations
        )
        unique_recommendations = list(set(all_recommendations))

        return QualityPredictionResult(
            overall_score=combined_score,
            confidence=combined_confidence,
            individual_metrics=combined_metrics,
            risk_factors=combined_risks,
            recommendations=unique_recommendations,
            model_used=PredictionModel.HYBRID,
            prediction_basis=f"Hybrid model combining physics ({weights['physics']:.1%}), statistical ({weights['statistical']:.1%}), and ML ({weights['ml']:.1%}) predictions"
        )

    def _estimate_cut_time(self, thickness: float, speed: float, passes: int) -> float:
        """Estimate cutting time for a standard 100mm cut length."""
        cut_length = 100.0  # mm
        time_per_pass = (cut_length / speed) * 60  # convert to seconds
        return time_per_pass * passes

    def _calculate_prediction_accuracy(self, predicted: float, actual: float) -> float:
        """Calculate prediction accuracy (0-1 scale)."""
        if predicted is None or actual is None:
            return 0.0

        max_difference = 10.0  # Maximum possible difference on 0-10 scale
        difference = abs(predicted - actual)
        accuracy = max(0.0, 1.0 - (difference / max_difference))
        return accuracy

    async def _update_model_weights(self, prediction: QualityPrediction,
                                  feedback: FeedbackData, improvement_data: Dict[str, Any]) -> None:
        """Update model weights based on feedback."""
        # This would implement adaptive model weight updating
        # For now, just log the need for improvement
        print(f"Model weight update needed for prediction {prediction.id}")
        print(f"Accuracy deviation: {improvement_data['accuracy_deviation']}")

    def _calculate_overall_accuracy(self, predictions: List[QualityPrediction]) -> float:
        """Calculate overall model accuracy from predictions with actual results."""
        accurate_predictions = [p for p in predictions if p.prediction_accuracy is not None]
        if not accurate_predictions:
            return 0.0

        return np.mean([p.prediction_accuracy for p in accurate_predictions])

    def _analyze_quality_distribution(self, predictions: List[QualityPrediction]) -> Dict[str, int]:
        """Analyze distribution of predicted quality scores."""
        quality_ranges = {
            "excellent (8-10)": 0,
            "good (6-8)": 0,
            "fair (4-6)": 0,
            "poor (0-4)": 0
        }

        for prediction in predictions:
            if prediction.predicted_cut_quality:
                score = prediction.predicted_cut_quality
                if score >= 8:
                    quality_ranges["excellent (8-10)"] += 1
                elif score >= 6:
                    quality_ranges["good (6-8)"] += 1
                elif score >= 4:
                    quality_ranges["fair (4-6)"] += 1
                else:
                    quality_ranges["poor (0-4)"] += 1

        return quality_ranges

    def _analyze_accuracy_by_model(self, predictions: List[QualityPrediction]) -> Dict[str, float]:
        """Analyze prediction accuracy by model type."""
        model_accuracy = {}

        for prediction in predictions:
            model = prediction.prediction_model_version
            if model not in model_accuracy:
                model_accuracy[model] = []

            if prediction.prediction_accuracy is not None:
                model_accuracy[model].append(prediction.prediction_accuracy)

        # Calculate average accuracy for each model
        for model in model_accuracy:
            if model_accuracy[model]:
                model_accuracy[model] = np.mean(model_accuracy[model])
            else:
                model_accuracy[model] = 0.0

        return model_accuracy

    def _analyze_improvement_trend(self, predictions: List[QualityPrediction]) -> Dict[str, Any]:
        """Analyze improvement trend over time."""
        # Sort predictions by date
        sorted_predictions = sorted(predictions, key=lambda p: p.created_at)

        # Split into early and late periods
        mid_point = len(sorted_predictions) // 2
        early_predictions = sorted_predictions[:mid_point]
        late_predictions = sorted_predictions[mid_point:]

        early_accuracy = self._calculate_overall_accuracy(early_predictions)
        late_accuracy = self._calculate_overall_accuracy(late_predictions)

        improvement = late_accuracy - early_accuracy

        return {
            "early_period_accuracy": early_accuracy,
            "late_period_accuracy": late_accuracy,
            "improvement": improvement,
            "trend": "improving" if improvement > 0.05 else "stable" if abs(improvement) <= 0.05 else "declining"
        }

    def _calculate_sensitivity_score(self, results: List[Dict[str, float]]) -> float:
        """Calculate parameter sensitivity score."""
        if len(results) < 2:
            return 0.0

        quality_changes = [abs(r["change_from_base"]) for r in results if r["change_from_base"] != 0]
        if not quality_changes:
            return 0.0

        return np.mean(quality_changes)

    async def _get_test_data_count(self, material_id: int, thickness: float) -> int:
        """Get count of test data points for a material and thickness range."""
        thickness_tolerance = 1.0

        query = select(func.count(CalibrationTest.id)).where(
            and_(
                CalibrationTest.material_id == material_id,
                CalibrationTest.thickness_tested >= thickness - thickness_tolerance,
                CalibrationTest.thickness_tested <= thickness + thickness_tolerance,
                CalibrationTest.status == "completed"
            )
        )

        result = await self.db.execute(query)
        return result.scalar() or 0


class PhysicsBasedPredictor:
    """Physics-based quality prediction model."""

    async def predict(self, material: Material, thickness: float, power: float, speed: float, passes: int) -> QualityPredictionResult:
        """Predict quality using physics-based calculations."""

        # Calculate energy density
        energy_density = (power / 100) * (1000 / speed)  # Energy per unit length

        # Thermal calculations
        thermal_load = energy_density * thickness

        # Base quality score from energy density matching
        optimal_energy = thickness * 15  # Heuristic for optimal energy
        energy_ratio = energy_density / optimal_energy

        if 0.8 <= energy_ratio <= 1.2:
            base_quality = 8.5 - abs(energy_ratio - 1.0) * 5
        else:
            base_quality = max(2.0, 8.5 - abs(energy_ratio - 1.0) * 10)

        # Individual metrics
        metrics = {
            "edge_smoothness": base_quality - (2 if speed > 2000 else 0),
            "cut_accuracy": base_quality - (1 if thermal_load > 50 else 0),
            "kerf_consistency": base_quality - (1.5 if energy_ratio > 1.5 or energy_ratio < 0.5 else 0),
            "surface_finish": base_quality - (1 if thermal_load > 40 else 0)
        }

        # Risk factors
        risks = {
            "fire_risk": min(10, max(0, thermal_load / 10)),
            "warping_risk": min(10, max(0, (thermal_load - 20) / 5)),
            "incomplete_cut_risk": min(10, max(0, (20 - energy_density) / 3))
        }

        # Recommendations
        recommendations = []
        if energy_ratio < 0.8:
            recommendations.append("Increase power or decrease speed for better cut through")
        elif energy_ratio > 1.2:
            recommendations.append("Decrease power or increase speed to reduce thermal damage")

        if thermal_load > 40:
            recommendations.append("Consider multiple passes to reduce thermal stress")

        return QualityPredictionResult(
            overall_score=base_quality,
            confidence=0.7,  # Physics models have moderate confidence
            individual_metrics=metrics,
            risk_factors=risks,
            recommendations=recommendations,
            model_used=PredictionModel.PHYSICS_BASED,
            prediction_basis="Physics-based thermal and energy density calculations"
        )


class StatisticalPredictor:
    """Statistical prediction model based on historical data."""

    def __init__(self, db: AsyncSession):
        self.db = db

    async def predict(self, material: Material, thickness: float, power: float, speed: float, passes: int) -> QualityPredictionResult:
        """Predict quality using statistical analysis of historical data."""

        # Get similar test results
        similar_tests = await self._get_similar_tests(material.id, thickness, power, speed)

        if not similar_tests:
            # No data available - return conservative prediction
            return QualityPredictionResult(
                overall_score=5.0,
                confidence=0.3,
                individual_metrics={"edge_smoothness": 5.0, "cut_accuracy": 5.0},
                risk_factors={"fire_risk": 3.0, "warping_risk": 3.0},
                recommendations=["No historical data available - proceed with caution"],
                model_used=PredictionModel.STATISTICAL,
                prediction_basis="No historical data available"
            )

        # Calculate weighted averages
        weights = []
        qualities = []

        for test in similar_tests:
            # Calculate similarity weight
            power_diff = abs(test.power_used - power) / 100.0
            speed_diff = abs(test.speed_used - speed) / 3000.0
            thickness_diff = abs(test.thickness_tested - thickness) / 10.0

            weight = 1.0 / (1.0 + power_diff + speed_diff + thickness_diff)
            weights.append(weight)
            qualities.append(test.overall_success_rating or 5.0)

        predicted_quality = np.average(qualities, weights=weights)
        confidence = min(0.9, 0.5 + len(similar_tests) * 0.05)  # Higher confidence with more data

        # Calculate individual metrics from test data
        metrics = {}
        if any(t.edge_quality_score for t in similar_tests):
            edge_scores = [t.edge_quality_score or 5.0 for t in similar_tests]
            metrics["edge_smoothness"] = np.average(edge_scores, weights=weights)

        # Risk assessment based on past failures
        fire_incidents = sum(1 for t in similar_tests if "fire" in (t.issues_encountered or "").lower())
        warping_incidents = sum(1 for t in similar_tests if "warp" in (t.issues_encountered or "").lower())

        risks = {
            "fire_risk": min(10, fire_incidents * 2),
            "warping_risk": min(10, warping_incidents * 2),
            "incomplete_cut_risk": 10 - predicted_quality
        }

        recommendations = []
        if predicted_quality < 6:
            recommendations.append("Historical data suggests these parameters may produce poor results")
        if fire_incidents > 0:
            recommendations.append("Previous tests showed fire risk with similar parameters")

        return QualityPredictionResult(
            overall_score=predicted_quality,
            confidence=confidence,
            individual_metrics=metrics,
            risk_factors=risks,
            recommendations=recommendations,
            model_used=PredictionModel.STATISTICAL,
            prediction_basis=f"Based on {len(similar_tests)} similar historical tests"
        )

    async def _get_similar_tests(self, material_id: int, thickness: float, power: float, speed: float) -> List[CalibrationTest]:
        """Get historically similar tests."""
        power_tolerance = 20
        speed_tolerance = 500
        thickness_tolerance = 2.0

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
        ).order_by(CalibrationTest.test_date.desc()).limit(20)

        result = await self.db.execute(query)
        return result.scalars().all()


class MachineLearningPredictor:
    """Machine learning-based prediction model."""

    def __init__(self, db: AsyncSession):
        self.db = db

    async def predict(self, material: Material, thickness: float, power: float, speed: float, passes: int) -> QualityPredictionResult:
        """Predict quality using ML algorithms (simplified implementation)."""

        # This is a simplified ML model - in production would use actual ML libraries
        # For now, implement a regression-like approach

        # Feature engineering
        features = {
            "power": power,
            "speed": speed,
            "thickness": thickness,
            "passes": passes,
            "energy_density": (power / 100) * (1000 / speed),
            "thermal_load": (power / 100) * (1000 / speed) * thickness,
            "material_density": material.density or 500,  # default if unknown
        }

        # Simple polynomial regression approximation
        predicted_score = self._ml_regression(features)

        # Feature importance analysis for recommendations
        recommendations = self._analyze_feature_importance(features, predicted_score)

        return QualityPredictionResult(
            overall_score=predicted_score,
            confidence=0.6,  # ML models can have higher confidence with more training data
            individual_metrics={"edge_smoothness": predicted_score * 0.9},
            risk_factors={"fire_risk": max(0, features["thermal_load"] / 10)},
            recommendations=recommendations,
            model_used=PredictionModel.MACHINE_LEARNING,
            prediction_basis="ML model based on feature engineering and regression"
        )

    def _ml_regression(self, features: Dict[str, float]) -> float:
        """Simplified ML regression model."""
        # Coefficients derived from theoretical understanding
        score = 5.0  # Base score

        # Power influence (optimal around 60-80%)
        power_optimal = 70
        power_deviation = abs(features["power"] - power_optimal) / power_optimal
        score -= power_deviation * 3

        # Speed influence (material dependent)
        optimal_speed = 1000 - features["thickness"] * 50
        speed_deviation = abs(features["speed"] - optimal_speed) / optimal_speed
        score -= speed_deviation * 2

        # Thermal load penalty
        if features["thermal_load"] > 30:
            score -= (features["thermal_load"] - 30) * 0.1

        # Multiple passes bonus for thick materials
        if features["thickness"] > 8 and features["passes"] > 1:
            score += 0.5

        return max(0, min(10, score))

    def _analyze_feature_importance(self, features: Dict[str, float], predicted_score: float) -> List[str]:
        """Analyze feature importance and generate recommendations."""
        recommendations = []

        if predicted_score < 6:
            if features["thermal_load"] > 40:
                recommendations.append("ML model suggests reducing thermal load")
            if features["energy_density"] < 10:
                recommendations.append("ML model suggests increasing energy density")

        return recommendations


class FeedbackProcessor:
    """Processes user feedback to improve prediction models."""

    def __init__(self, db: AsyncSession):
        self.db = db

    async def process_feedback(self, prediction: QualityPrediction, feedback: FeedbackData) -> Dict[str, Any]:
        """Process user feedback and calculate improvement metrics."""

        accuracy_deviation = abs(prediction.predicted_cut_quality - feedback.actual_quality)

        improvement_data = {
            "accuracy_deviation": accuracy_deviation,
            "feedback_quality": self._assess_feedback_quality(feedback),
            "model_adjustment_needed": accuracy_deviation > 2.0,
            "recommendations": []
        }

        if accuracy_deviation > 2.0:
            improvement_data["recommendations"].append("Significant prediction error detected - model retraining recommended")

        # Analyze systematic biases
        systematic_bias = await self._detect_systematic_bias(prediction.material_id, prediction.prediction_model_version)
        if systematic_bias:
            improvement_data["systematic_bias"] = systematic_bias
            improvement_data["recommendations"].append("Systematic bias detected in model predictions")

        return improvement_data

    def _assess_feedback_quality(self, feedback: FeedbackData) -> str:
        """Assess the quality and completeness of user feedback."""
        quality_indicators = 0

        if feedback.actual_quality is not None:
            quality_indicators += 1
        if feedback.actual_metrics:
            quality_indicators += len(feedback.actual_metrics)
        if feedback.user_notes:
            quality_indicators += 1
        if feedback.images:
            quality_indicators += len(feedback.images)

        if quality_indicators >= 5:
            return "high"
        elif quality_indicators >= 3:
            return "medium"
        else:
            return "low"

    async def _detect_systematic_bias(self, material_id: int, model_version: str) -> Optional[Dict[str, float]]:
        """Detect systematic bias in model predictions."""

        # Get recent predictions with feedback for this material and model
        query = select(QualityPrediction).where(
            and_(
                QualityPrediction.material_id == material_id,
                QualityPrediction.prediction_model_version == model_version,
                QualityPrediction.prediction_accuracy.isnot(None)
            )
        ).order_by(desc(QualityPrediction.created_at)).limit(20)

        result = await self.db.execute(query)
        predictions = result.scalars().all()

        if len(predictions) < 5:
            return None

        # Calculate average bias
        prediction_errors = []
        for pred in predictions:
            if pred.actual_quality_score is not None:
                error = pred.predicted_cut_quality - pred.actual_quality_score
                prediction_errors.append(error)

        if prediction_errors:
            avg_bias = np.mean(prediction_errors)
            bias_std = np.std(prediction_errors)

            if abs(avg_bias) > 1.0:  # Significant bias threshold
                return {
                    "average_bias": avg_bias,
                    "bias_std_dev": bias_std,
                    "sample_size": len(prediction_errors)
                }

        return None