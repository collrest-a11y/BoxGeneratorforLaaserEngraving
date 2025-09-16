"""
Style transformation engine for image processing.

This package provides advanced image processing algorithms specifically
optimized for laser engraving applications.
"""

from .base import BaseTransform, TransformResult, TransformParams
from .edge_detection import EdgeDetectionTransform, CannyEdgeDetection, SobelEdgeDetection
from .line_art import LineArtTransform, PhotoToLineArt
from .halftone import HalftoneTransform, FloydSteinbergDither, AtkinsonDither
from .silhouette import SilhouetteTransform, BackgroundRemoval
from .contrast import ContrastTransform, HistogramEqualization, CLAHE
from .laser_optimization import LaserOptimization, PowerLevelOptimization

__all__ = [
    # Base classes
    "BaseTransform",
    "TransformResult",
    "TransformParams",

    # Edge detection
    "EdgeDetectionTransform",
    "CannyEdgeDetection",
    "SobelEdgeDetection",

    # Line art conversion
    "LineArtTransform",
    "PhotoToLineArt",

    # Halftone and dithering
    "HalftoneTransform",
    "FloydSteinbergDither",
    "AtkinsonDither",

    # Silhouette extraction
    "SilhouetteTransform",
    "BackgroundRemoval",

    # Contrast optimization
    "ContrastTransform",
    "HistogramEqualization",
    "CLAHE",

    # Laser optimization
    "LaserOptimization",
    "PowerLevelOptimization",
]