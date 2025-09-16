"""
Prompt processing and optimization for laser engraving applications.
"""

import logging
import re
from typing import Dict, List, Optional, Tuple, Any
from dataclasses import dataclass
from enum import Enum

logger = logging.getLogger(__name__)


class LaserStyle(Enum):
    """Laser engraving style categories."""
    LINE_ART = "line_art"
    SILHOUETTE = "silhouette"
    HALFTONE = "halftone"
    DETAILED_ENGRAVING = "detailed_engraving"
    SIMPLE_LOGO = "simple_logo"
    DECORATIVE_PATTERN = "decorative_pattern"


@dataclass
class PromptTemplate:
    """Laser-optimized prompt template."""
    name: str
    description: str
    style: LaserStyle
    base_prompt: str
    positive_modifiers: List[str]
    negative_prompt: str
    recommended_params: Dict[str, Any]


class PromptProcessor:
    """
    Processes and optimizes prompts for laser engraving applications.
    """

    def __init__(self):
        self.laser_templates = self._initialize_templates()
        self.style_keywords = self._initialize_style_keywords()
        self.forbidden_words = self._initialize_forbidden_words()

    def _initialize_templates(self) -> Dict[str, PromptTemplate]:
        """Initialize laser-optimized prompt templates."""
        return {
            "line_art": PromptTemplate(
                name="Line Art",
                description="Clean line drawings perfect for laser engraving",
                style=LaserStyle.LINE_ART,
                base_prompt="clean line art drawing, simple lines, black and white, vector style",
                positive_modifiers=[
                    "thick lines", "bold outlines", "high contrast", "simple shapes",
                    "minimal detail", "vector graphics", "coloring book style",
                    "ink drawing", "technical illustration"
                ],
                negative_prompt="photorealistic, detailed textures, gradients, shadows, soft edges, blurred, noise, fine details, complex patterns",
                recommended_params={"guidance_scale": 8.0, "num_inference_steps": 25}
            ),

            "silhouette": PromptTemplate(
                name="Silhouette",
                description="Solid black silhouettes ideal for cutting",
                style=LaserStyle.SILHOUETTE,
                base_prompt="solid black silhouette, simple shape, high contrast",
                positive_modifiers=[
                    "solid black", "simple outline", "clean edges", "recognizable shape",
                    "minimal complexity", "bold form", "iconic shape"
                ],
                negative_prompt="detailed interior, patterns inside, gradients, multiple colors, internal lines, textures, shadows",
                recommended_params={"guidance_scale": 9.0, "num_inference_steps": 20}
            ),

            "halftone": PromptTemplate(
                name="Halftone Pattern",
                description="Dot pattern effects suitable for laser engraving",
                style=LaserStyle.HALFTONE,
                base_prompt="halftone pattern, dot matrix style, newspaper print effect",
                positive_modifiers=[
                    "dot pattern", "halftone dots", "screen print style", "retro poster",
                    "comic book style", "pop art", "ben-day dots"
                ],
                negative_prompt="solid colors, smooth gradients, photorealistic, fine lines, small details",
                recommended_params={"guidance_scale": 7.5, "num_inference_steps": 30}
            ),

            "detailed_engraving": PromptTemplate(
                name="Detailed Engraving",
                description="Detailed designs for fine laser engraving",
                style=LaserStyle.DETAILED_ENGRAVING,
                base_prompt="detailed engraving style, intricate patterns, ornate design",
                positive_modifiers=[
                    "engraving style", "etching", "woodcut", "intricate details",
                    "ornamental", "decorative borders", "classical design"
                ],
                negative_prompt="photorealistic, soft edges, blurred details, gradients, colors",
                recommended_params={"guidance_scale": 7.0, "num_inference_steps": 35}
            ),

            "simple_logo": PromptTemplate(
                name="Simple Logo",
                description="Clean, simple logos perfect for laser cutting",
                style=LaserStyle.SIMPLE_LOGO,
                base_prompt="simple logo design, minimal, clean, professional",
                positive_modifiers=[
                    "logo design", "minimal", "geometric", "simple shapes",
                    "brand mark", "icon", "symbol", "clean typography"
                ],
                negative_prompt="complex details, gradients, multiple colors, photorealistic, textures, shadows",
                recommended_params={"guidance_scale": 8.5, "num_inference_steps": 25}
            ),

            "decorative_pattern": PromptTemplate(
                name="Decorative Pattern",
                description="Repeating patterns for decorative laser work",
                style=LaserStyle.DECORATIVE_PATTERN,
                base_prompt="decorative pattern, repeating design, ornamental",
                positive_modifiers=[
                    "pattern", "repeating", "ornamental", "decorative border",
                    "geometric pattern", "floral pattern", "mandala", "symmetrical"
                ],
                negative_prompt="random, chaotic, photorealistic, gradients, complex shading",
                recommended_params={"guidance_scale": 7.5, "num_inference_steps": 30}
            )
        }

    def _initialize_style_keywords(self) -> Dict[LaserStyle, List[str]]:
        """Initialize keywords that indicate specific laser styles."""
        return {
            LaserStyle.LINE_ART: [
                "line art", "drawing", "sketch", "outline", "line drawing",
                "contour", "vector", "illustration"
            ],
            LaserStyle.SILHOUETTE: [
                "silhouette", "shadow", "outline", "shape", "profile",
                "black shape", "solid"
            ],
            LaserStyle.HALFTONE: [
                "halftone", "dots", "pattern", "screen print", "comic",
                "retro", "pop art"
            ],
            LaserStyle.DETAILED_ENGRAVING: [
                "engraving", "etching", "detailed", "intricate", "ornate",
                "decorative", "classical"
            ],
            LaserStyle.SIMPLE_LOGO: [
                "logo", "brand", "symbol", "icon", "mark", "emblem",
                "simple", "minimal"
            ],
            LaserStyle.DECORATIVE_PATTERN: [
                "pattern", "repeating", "border", "ornamental", "decorative",
                "mandala", "geometric"
            ]
        }

    def _initialize_forbidden_words(self) -> List[str]:
        """Words that should trigger warnings or modifications."""
        return [
            "photorealistic", "photograph", "3d render", "realistic",
            "soft", "blurred", "gradient", "smooth", "detailed texture",
            "fine details", "complex", "chaotic", "random", "noisy"
        ]

    def optimize_for_laser(self, prompt: str, style: Optional[LaserStyle] = None) -> Tuple[str, str]:
        """
        Optimize a prompt for laser engraving.

        Args:
            prompt: Original text prompt
            style: Desired laser style (auto-detected if not provided)

        Returns:
            Tuple of (optimized_prompt, negative_prompt)
        """
        # Clean and preprocess prompt
        cleaned_prompt = self._clean_prompt(prompt)

        # Auto-detect style if not provided
        if style is None:
            style = self._detect_style(cleaned_prompt)

        # Get template for the style
        template = self.laser_templates.get(style.value)
        if not template:
            # Default to line art
            template = self.laser_templates["line_art"]

        # Build optimized prompt
        optimized_prompt = self._build_optimized_prompt(cleaned_prompt, template)

        # Build negative prompt
        negative_prompt = self._build_negative_prompt(template)

        logger.info(f"Optimized prompt for {style.value}: {optimized_prompt[:100]}...")

        return optimized_prompt, negative_prompt

    def _clean_prompt(self, prompt: str) -> str:
        """Clean and normalize the input prompt."""
        # Remove extra whitespace
        cleaned = re.sub(r'\s+', ' ', prompt.strip())

        # Remove potentially problematic phrases
        for forbidden in self.forbidden_words:
            cleaned = re.sub(rf'\b{re.escape(forbidden)}\b', '', cleaned, flags=re.IGNORECASE)

        # Clean up any double spaces
        cleaned = re.sub(r'\s+', ' ', cleaned).strip()

        return cleaned

    def _detect_style(self, prompt: str) -> LaserStyle:
        """Auto-detect the appropriate laser style from prompt content."""
        prompt_lower = prompt.lower()

        # Count keyword matches for each style
        style_scores = {}
        for style, keywords in self.style_keywords.items():
            score = sum(1 for keyword in keywords if keyword in prompt_lower)
            style_scores[style] = score

        # Return style with highest score, default to line art
        if style_scores and max(style_scores.values()) > 0:
            return max(style_scores, key=style_scores.get)

        return LaserStyle.LINE_ART

    def _build_optimized_prompt(self, original_prompt: str, template: PromptTemplate) -> str:
        """Build the optimized prompt using template."""
        # Start with original prompt
        parts = [original_prompt]

        # Add template base if not already similar
        if not any(word in original_prompt.lower() for word in template.base_prompt.lower().split()):
            parts.append(template.base_prompt)

        # Add relevant positive modifiers
        for modifier in template.positive_modifiers[:3]:  # Limit to 3 modifiers
            if modifier not in original_prompt.lower():
                parts.append(modifier)

        return ", ".join(parts)

    def _build_negative_prompt(self, template: PromptTemplate) -> str:
        """Build comprehensive negative prompt."""
        base_negatives = [
            "low quality", "blurry", "bad anatomy", "worst quality",
            "low resolution", "jpeg artifacts", "signature", "watermark"
        ]

        return ", ".join(base_negatives + [template.negative_prompt])

    def generate_variations(self, base_prompt: str, count: int = 5) -> List[Dict[str, str]]:
        """
        Generate variations of a base prompt.

        Args:
            base_prompt: Base prompt to vary
            count: Number of variations to generate

        Returns:
            List of prompt variations with metadata
        """
        variations = []
        style = self._detect_style(base_prompt)

        # Get template
        template = self.laser_templates.get(style.value, self.laser_templates["line_art"])

        variation_modifiers = [
            "highly detailed",
            "simplified",
            "artistic",
            "technical drawing style",
            "bold design",
            "elegant",
            "modern style",
            "vintage style"
        ]

        for i in range(count):
            # Add different modifiers for variation
            modifier = variation_modifiers[i % len(variation_modifiers)]
            varied_prompt = f"{base_prompt}, {modifier}"

            optimized, negative = self.optimize_for_laser(varied_prompt, style)

            variations.append({
                "prompt": optimized,
                "negative_prompt": negative,
                "style": style.value,
                "modifier": modifier,
                "parameters": template.recommended_params.copy()
            })

        return variations

    def validate_prompt_safety(self, prompt: str) -> Tuple[bool, List[str]]:
        """
        Validate prompt for safety and appropriateness.

        Args:
            prompt: Prompt to validate

        Returns:
            Tuple of (is_safe, warnings)
        """
        warnings = []
        is_safe = True

        # Check for forbidden content (simplified - would use more sophisticated filtering)
        unsafe_keywords = [
            "violence", "weapon", "illegal", "inappropriate", "nsfw"
        ]

        prompt_lower = prompt.lower()
        for keyword in unsafe_keywords:
            if keyword in prompt_lower:
                warnings.append(f"Contains potentially unsafe content: {keyword}")
                is_safe = False

        # Check for laser-incompatible requests
        incompatible_keywords = [
            "photorealistic", "highly detailed photograph", "complex texture",
            "fine details", "smooth gradient"
        ]

        for keyword in incompatible_keywords:
            if keyword in prompt_lower:
                warnings.append(f"May not be suitable for laser engraving: {keyword}")

        return is_safe, warnings

    def get_style_recommendations(self, description: str) -> List[Dict[str, Any]]:
        """
        Get style recommendations based on project description.

        Args:
            description: Project description

        Returns:
            List of recommended styles with details
        """
        recommendations = []

        for style_name, template in self.laser_templates.items():
            # Simple keyword matching for recommendations
            relevance_score = 0
            for keyword in template.positive_modifiers:
                if keyword.lower() in description.lower():
                    relevance_score += 1

            if relevance_score > 0:
                recommendations.append({
                    "style": style_name,
                    "name": template.name,
                    "description": template.description,
                    "relevance_score": relevance_score,
                    "example_prompt": template.base_prompt
                })

        # Sort by relevance
        recommendations.sort(key=lambda x: x["relevance_score"], reverse=True)

        return recommendations[:3]  # Return top 3 recommendations

    def get_all_templates(self) -> Dict[str, Dict[str, Any]]:
        """Get all available prompt templates."""
        return {
            name: {
                "name": template.name,
                "description": template.description,
                "style": template.style.value,
                "base_prompt": template.base_prompt,
                "recommended_params": template.recommended_params
            }
            for name, template in self.laser_templates.items()
        }