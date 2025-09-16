"""
Additional calibration endpoints for the materials API.
"""
from typing import List, Dict, Any, Optional
from fastapi import APIRouter, Depends, Query
from sqlalchemy.ext.asyncio import AsyncSession

from ...core.exceptions import ValidationError
from ...db.database import get_db
from ...auth.dependencies import get_current_user
from ...models.user import User
from ...services.material_calibration_service import MaterialCalibrationService, CalibrationRecommendation

router = APIRouter()


# Material calibration endpoints
@router.get("/{material_id}/test-patterns", response_model=List[Dict[str, Any]])
async def generate_test_patterns(
    material_id: int,
    test_type: str = Query("both", description="Type of patterns: cutting, engraving, or both"),
    db: AsyncSession = Depends(get_db)
) -> List[Dict[str, Any]]:
    """
    Generate standardized test patterns for material calibration.

    Returns SVG patterns with embedded parameters for testing laser settings.
    """
    calibration_service = MaterialCalibrationService(db)

    try:
        patterns = await calibration_service.generate_test_patterns(material_id, test_type)
        return [
            {
                "name": pattern.name,
                "description": pattern.description,
                "svg_content": pattern.svg_content,
                "test_parameters": pattern.test_parameters,
                "expected_results": pattern.expected_results
            }
            for pattern in patterns
        ]
    except ValueError as e:
        raise ValidationError(str(e))


@router.post("/{material_id}/analyze-calibration", response_model=List[Dict[str, Any]])
async def analyze_calibration_results(
    material_id: int,
    calibration_data: List[Dict[str, Any]],
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user)
) -> List[Dict[str, Any]]:
    """
    Analyze calibration test results and generate parameter recommendations.

    Takes calibration test results and returns optimized parameter suggestions.
    """
    calibration_service = MaterialCalibrationService(db)

    try:
        recommendations = await calibration_service.analyze_calibration_results(
            material_id, calibration_data
        )
        return [
            {
                "parameter_type": rec.parameter_type,
                "current_values": rec.current_values,
                "recommended_values": rec.recommended_values,
                "confidence": rec.confidence,
                "reasoning": rec.reasoning
            }
            for rec in recommendations
        ]
    except ValueError as e:
        raise ValidationError(str(e))


@router.post("/{material_id}/apply-calibration", response_model=Dict[str, Any])
async def apply_calibration_recommendations(
    material_id: int,
    recommendations: List[Dict[str, Any]],
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user)
) -> Dict[str, Any]:
    """
    Apply calibration recommendations to material parameters.

    Creates new parameter sets based on calibration results.
    """
    calibration_service = MaterialCalibrationService(db)

    # Convert dict recommendations back to dataclass format
    rec_objects = [
        CalibrationRecommendation(
            parameter_type=rec["parameter_type"],
            current_values=rec["current_values"],
            recommended_values=rec["recommended_values"],
            confidence=rec["confidence"],
            reasoning=rec["reasoning"]
        )
        for rec in recommendations
    ]

    try:
        results = await calibration_service.apply_calibration_recommendations(
            material_id, rec_objects, current_user.id
        )
        return results
    except ValueError as e:
        raise ValidationError(str(e))


@router.get("/{material_id}/calibration-history", response_model=List[Dict[str, Any]])
async def get_calibration_history(
    material_id: int,
    limit: int = Query(10, ge=1, le=50, description="Number of calibration records to return"),
    db: AsyncSession = Depends(get_db),
    current_user: Optional[User] = Depends(get_current_user)
) -> List[Dict[str, Any]]:
    """
    Get calibration history for a material.

    Returns recent calibration attempts and their results.
    """
    calibration_service = MaterialCalibrationService(db)

    try:
        user_id = current_user.id if current_user else None
        history = await calibration_service.get_calibration_history(
            material_id, user_id, limit
        )
        return history
    except ValueError as e:
        raise ValidationError(str(e))