"""
AI-Assisted Result Curation and Ranking System.

Intelligently ranks and curates AI-generated images based on laser cutting suitability,
aesthetic quality, and user preferences. Uses computer vision and machine learning
techniques to automatically select the best results.
"""

import logging
import numpy as np
from typing import List, Dict, Any, Tuple, Optional
from dataclasses import dataclass
from enum import Enum
from pathlib import Path
from PIL import Image
import cv2
import torch
from torchvision import transforms

from ..core.config import get_settings
from ..core.exceptions import ProcessingError
from .ai.image_optimizer import ImageOptimizer

logger = logging.getLogger(__name__)
settings = get_settings()


class CurationCriteria(Enum):
    """Criteria for image curation."""
    LASER_SUITABILITY = "laser_suitability"
    AESTHETIC_QUALITY = "aesthetic_quality"
    PROMPT_ADHERENCE = "prompt_adherence"
    TECHNICAL_QUALITY = "technical_quality"
    USER_PREFERENCE = "user_preference"


@dataclass
class QualityMetrics:
    """Image quality assessment metrics."""
    sharpness_score: float
    contrast_score: float
    edge_density: float
    noise_level: float
    composition_score: float
    laser_compatibility: float
    overall_score: float


@dataclass
class CurationResult:
    """Result of image curation process."""
    image_path: str
    rank: int
    quality_metrics: QualityMetrics
    suitability_score: float
    reasons: List[str]
    recommendations: List[str]


class AIImageCurator:
    """
    AI-powered image curation and ranking system for laser engraving applications.
    """

    def __init__(self):
        """Initialize the AI image curator."""
        self.image_optimizer = ImageOptimizer()

        # Quality assessment weights for different criteria
        self.criteria_weights = {
            CurationCriteria.LASER_SUITABILITY: 0.35,
            CurationCriteria.AESTHETIC_QUALITY: 0.25,
            CurationCriteria.PROMPT_ADHERENCE: 0.20,
            CurationCriteria.TECHNICAL_QUALITY: 0.15,
            CurationCriteria.USER_PREFERENCE: 0.05
        }

        # Initialize image preprocessing pipeline
        self.preprocess = transforms.Compose([
            transforms.Resize((224, 224)),
            transforms.ToTensor(),
            transforms.Normalize(mean=[0.485, 0.456, 0.406], std=[0.229, 0.224, 0.225])
        ])

        logger.info("AI Image Curator initialized")

    async def curate_images(
        self,
        image_paths: List[str],
        prompt: str,
        laser_type: str = "engraving",
        material_type: str = "wood",
        user_preferences: Optional[Dict[str, Any]] = None
    ) -> List[CurationResult]:
        """
        Curate and rank a list of images based on quality and laser suitability.

        Args:
            image_paths: List of image file paths to evaluate
            prompt: Original prompt used for generation
            laser_type: Type of laser operation
            material_type: Target material type
            user_preferences: User preference data

        Returns:
            List of CurationResult objects ranked by suitability
        """
        try:
            results = []

            for image_path in image_paths:
                if not Path(image_path).exists():
                    logger.warning(f"Image not found: {image_path}")
                    continue

                # Assess image quality
                metrics = await self._assess_image_quality(image_path)

                # Calculate laser suitability
                laser_score = await self._assess_laser_suitability(
                    image_path, laser_type, material_type
                )

                # Calculate prompt adherence
                prompt_score = await self._assess_prompt_adherence(image_path, prompt)

                # Apply user preferences if available
                preference_score = 0.5  # Default neutral score
                if user_preferences:
                    preference_score = await self._apply_user_preferences(
                        image_path, user_preferences
                    )

                # Calculate overall suitability score
                suitability_score = (
                    metrics.laser_compatibility * self.criteria_weights[CurationCriteria.LASER_SUITABILITY] +
                    metrics.overall_score * self.criteria_weights[CurationCriteria.AESTHETIC_QUALITY] +
                    prompt_score * self.criteria_weights[CurationCriteria.PROMPT_ADHERENCE] +
                    metrics.overall_score * self.criteria_weights[CurationCriteria.TECHNICAL_QUALITY] +
                    preference_score * self.criteria_weights[CurationCriteria.USER_PREFERENCE]
                )

                # Generate reasons and recommendations
                reasons = self._generate_quality_reasons(metrics, laser_score)
                recommendations = self._generate_recommendations(
                    metrics, laser_type, material_type
                )

                result = CurationResult(
                    image_path=image_path,
                    rank=0,  # Will be set after sorting
                    quality_metrics=metrics,
                    suitability_score=suitability_score,
                    reasons=reasons,
                    recommendations=recommendations
                )

                results.append(result)

            # Sort by suitability score and assign ranks
            results.sort(key=lambda x: x.suitability_score, reverse=True)
            for i, result in enumerate(results):
                result.rank = i + 1

            logger.info(f"Curated {len(results)} images, top score: {results[0].suitability_score:.3f}")

            return results

        except Exception as e:
            logger.error(f"Image curation failed: {str(e)}")
            raise ProcessingError(f"Failed to curate images: {str(e)}")

    async def _assess_image_quality(self, image_path: str) -> QualityMetrics:
        """Assess technical quality of an image."""
        try:
            with Image.open(image_path) as img:
                # Convert to array for processing
                img_array = np.array(img.convert('L'))  # Grayscale for most metrics
                img_color = np.array(img.convert('RGB'))

            # Calculate sharpness using Laplacian variance
            sharpness = cv2.Laplacian(img_array, cv2.CV_64F).var()
            sharpness_score = min(1.0, sharpness / 1000.0)  # Normalize

            # Calculate contrast using standard deviation
            contrast = np.std(img_array) / 255.0
            contrast_score = min(1.0, contrast * 2.0)  # Normalize

            # Calculate edge density
            edges = cv2.Canny(img_array, 50, 150)
            edge_density = np.sum(edges > 0) / edges.size

            # Calculate noise level (higher = more noise, lower score)
            noise = np.std(cv2.GaussianBlur(img_array, (5, 5), 0) - img_array)
            noise_level = 1.0 - min(1.0, noise / 50.0)  # Invert and normalize

            # Assess composition using rule of thirds
            composition_score = self._assess_composition(img_array)

            # Calculate laser compatibility
            laser_compatibility = self._assess_laser_compatibility(img_array)

            # Calculate overall score
            overall_score = np.mean([
                sharpness_score, contrast_score, edge_density,
                noise_level, composition_score, laser_compatibility
            ])

            return QualityMetrics(
                sharpness_score=sharpness_score,
                contrast_score=contrast_score,
                edge_density=edge_density,
                noise_level=noise_level,
                composition_score=composition_score,
                laser_compatibility=laser_compatibility,
                overall_score=overall_score
            )

        except Exception as e:
            logger.error(f"Quality assessment failed for {image_path}: {e}")
            # Return default metrics on error
            return QualityMetrics(0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5)

    def _assess_composition(self, img_array: np.ndarray) -> float:
        """Assess image composition using rule of thirds and balance."""
        try:
            rows, cols = img_array.shape

            # Rule of thirds grid points
            third_rows = [rows // 3, 2 * rows // 3]
            third_cols = [cols // 3, 2 * cols // 3]

            # Calculate average intensity at rule of thirds intersections
            interest_points = []
            for r in third_rows:
                for c in third_cols:
                    if 0 <= r < rows and 0 <= c < cols:
                        # Sample 5x5 area around intersection
                        r_start = max(0, r - 2)
                        r_end = min(rows, r + 3)
                        c_start = max(0, c - 2)
                        c_end = min(cols, c + 3)

                        region = img_array[r_start:r_end, c_start:c_end]
                        interest_points.append(np.mean(region))

            # Good composition has varied intensity at rule of thirds points
            if interest_points:
                composition_score = np.std(interest_points) / 255.0
                return min(1.0, composition_score * 2.0)

            return 0.5  # Default if calculation fails

        except Exception:
            return 0.5

    def _assess_laser_compatibility(self, img_array: np.ndarray) -> float:
        """Assess how well the image is suited for laser processing."""
        try:
            # High contrast is good for laser
            contrast_score = np.std(img_array) / 255.0

            # Clear edges are important
            edges = cv2.Canny(img_array, 50, 150)
            edge_score = np.sum(edges > 0) / edges.size

            # Avoid too much fine detail (problematic for laser)
            high_freq = cv2.Laplacian(img_array, cv2.CV_64F)
            detail_penalty = min(1.0, np.std(high_freq) / 1000.0)

            # Binary-like images are ideal for laser cutting
            # Calculate how close image is to binary (black/white only)
            hist, _ = np.histogram(img_array, bins=256, range=(0, 256))
            # Weight histogram towards edges (0 and 255)
            edge_weights = np.concatenate([np.linspace(1, 0, 128), np.linspace(0, 1, 128)])
            binary_score = np.sum(hist * edge_weights) / np.sum(hist)

            # Combine scores
            laser_score = (
                contrast_score * 0.3 +
                edge_score * 0.3 +
                (1.0 - detail_penalty) * 0.2 +
                binary_score * 0.2
            )

            return min(1.0, laser_score)

        except Exception:
            return 0.5

    async def _assess_laser_suitability(
        self,
        image_path: str,
        laser_type: str,
        material_type: str
    ) -> float:
        """Assess specific laser operation suitability."""
        try:
            with Image.open(image_path) as img:
                img_array = np.array(img.convert('L'))

            base_score = self._assess_laser_compatibility(img_array)

            # Adjust score based on laser type
            if laser_type == "cutting":
                # Cutting prefers simple outlines
                edges = cv2.Canny(img_array, 100, 200)
                outline_ratio = np.sum(edges > 0) / edges.size
                # Prefer moderate edge density (not too complex, not too simple)
                if 0.05 <= outline_ratio <= 0.15:
                    base_score *= 1.2
                else:
                    base_score *= 0.8

            elif laser_type == "engraving":
                # Engraving can handle more detail
                detail_score = cv2.Laplacian(img_array, cv2.CV_64F).var() / 1000.0
                base_score *= (1.0 + min(0.5, detail_score))

            # Adjust for material
            if material_type == "wood":
                # Wood handles broader features better
                kernel = np.ones((3, 3), np.uint8)
                processed = cv2.morphologyEx(img_array, cv2.MORPH_CLOSE, kernel)
                if np.allclose(img_array, processed, atol=10):
                    base_score *= 1.1

            return min(1.0, base_score)

        except Exception:
            return 0.5

    async def _assess_prompt_adherence(self, image_path: str, prompt: str) -> float:
        """Assess how well image matches the prompt (simplified implementation)."""
        try:
            # This is a simplified version - in a full implementation,
            # you would use CLIP or similar models to compare image and text

            # For now, use basic heuristics
            prompt_lower = prompt.lower()

            with Image.open(image_path) as img:
                img_array = np.array(img.convert('L'))

            # Simple keyword-based assessment
            score = 0.5  # Base score

            # Check for keywords that suggest specific image characteristics
            if any(word in prompt_lower for word in ['simple', 'minimal', 'clean']):
                # Prefer images with less complexity
                complexity = cv2.Laplacian(img_array, cv2.CV_64F).var() / 1000.0
                if complexity < 0.5:
                    score += 0.2

            if any(word in prompt_lower for word in ['detailed', 'intricate', 'complex']):
                # Prefer images with more detail
                complexity = cv2.Laplacian(img_array, cv2.CV_64F).var() / 1000.0
                if complexity > 0.5:
                    score += 0.2

            if any(word in prompt_lower for word in ['high contrast', 'black and white', 'bold']):
                # Prefer high contrast images
                contrast = np.std(img_array) / 255.0
                if contrast > 0.5:
                    score += 0.2

            return min(1.0, max(0.0, score))

        except Exception:
            return 0.5

    async def _apply_user_preferences(
        self,
        image_path: str,
        preferences: Dict[str, Any]
    ) -> float:
        """Apply user preferences to scoring (simplified implementation)."""
        try:
            score = 0.5  # Base score

            # Example preference application
            if 'preferred_contrast' in preferences:
                with Image.open(image_path) as img:
                    img_array = np.array(img.convert('L'))
                    contrast = np.std(img_array) / 255.0

                    target_contrast = preferences['preferred_contrast']
                    contrast_diff = abs(contrast - target_contrast)
                    score += (1.0 - contrast_diff) * 0.3

            if 'preferred_complexity' in preferences:
                with Image.open(image_path) as img:
                    img_array = np.array(img.convert('L'))
                    complexity = cv2.Laplacian(img_array, cv2.CV_64F).var() / 1000.0

                    target_complexity = preferences['preferred_complexity']
                    complexity_diff = abs(complexity - target_complexity)
                    score += (1.0 - complexity_diff) * 0.2

            return min(1.0, max(0.0, score))

        except Exception:
            return 0.5

    def _generate_quality_reasons(self, metrics: QualityMetrics, laser_score: float) -> List[str]:
        """Generate human-readable reasons for quality assessment."""
        reasons = []

        if metrics.sharpness_score > 0.7:
            reasons.append("Image has excellent sharpness and detail clarity")
        elif metrics.sharpness_score < 0.3:
            reasons.append("Image appears blurry or lacks sharpness")

        if metrics.contrast_score > 0.7:
            reasons.append("High contrast makes it ideal for laser processing")
        elif metrics.contrast_score < 0.3:
            reasons.append("Low contrast may result in poor laser definition")

        if metrics.edge_density > 0.1:
            reasons.append("Good edge definition for precise laser cutting")
        elif metrics.edge_density < 0.05:
            reasons.append("Limited edge definition may affect cutting precision")

        if laser_score > 0.8:
            reasons.append("Excellent suitability for laser processing")
        elif laser_score < 0.4:
            reasons.append("May require optimization for laser compatibility")

        if metrics.composition_score > 0.6:
            reasons.append("Well-composed image with good visual balance")

        return reasons

    def _generate_recommendations(
        self,
        metrics: QualityMetrics,
        laser_type: str,
        material_type: str
    ) -> List[str]:
        """Generate recommendations for improving laser compatibility."""
        recommendations = []

        if metrics.contrast_score < 0.5:
            recommendations.append("Consider increasing contrast for better laser definition")

        if metrics.sharpness_score < 0.4:
            recommendations.append("Apply sharpening filter to improve edge clarity")

        if metrics.laser_compatibility < 0.6:
            if laser_type == "cutting":
                recommendations.append("Simplify design to focus on main cutting lines")
            elif laser_type == "engraving":
                recommendations.append("Optimize detail levels for engraving resolution")

        if material_type == "wood" and metrics.edge_density > 0.15:
            recommendations.append("Consider simplifying fine details for wood engraving")

        if material_type == "acrylic" and metrics.contrast_score < 0.7:
            recommendations.append("Increase contrast for better acrylic engraving results")

        if not recommendations:
            recommendations.append("Image is well-optimized for laser processing")

        return recommendations

    async def select_best_images(
        self,
        curation_results: List[CurationResult],
        count: int = 3
    ) -> List[CurationResult]:
        """
        Select the best images from curation results.

        Args:
            curation_results: List of curation results
            count: Number of best images to select

        Returns:
            List of best images
        """
        # Results are already sorted by suitability score
        return curation_results[:count]

    async def get_diversity_selection(
        self,
        curation_results: List[CurationResult],
        count: int = 3
    ) -> List[CurationResult]:
        """
        Select diverse images to provide variety.

        Args:
            curation_results: List of curation results
            count: Number of diverse images to select

        Returns:
            List of diverse images
        """
        if len(curation_results) <= count:
            return curation_results

        selected = [curation_results[0]]  # Start with best image

        for _ in range(count - 1):
            best_candidate = None
            max_diversity = -1

            for candidate in curation_results:
                if candidate in selected:
                    continue

                # Calculate diversity score (simplified)
                diversity = 0
                for selected_img in selected:
                    # Use quality metrics as diversity features
                    metrics_diff = abs(
                        candidate.quality_metrics.contrast_score -
                        selected_img.quality_metrics.contrast_score
                    ) + abs(
                        candidate.quality_metrics.edge_density -
                        selected_img.quality_metrics.edge_density
                    )
                    diversity += metrics_diff

                if diversity > max_diversity:
                    max_diversity = diversity
                    best_candidate = candidate

            if best_candidate:
                selected.append(best_candidate)

        return selected


# Global instance
ai_curator = AIImageCurator()