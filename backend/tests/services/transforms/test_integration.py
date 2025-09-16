"""
Integration tests for the entire transformation system.
"""

import pytest
import numpy as np
import cv2
import tempfile
import os
from unittest.mock import patch

from app.services.transforms.base import TransformPipeline, TransformParams, load_image_from_path
from app.services.transforms.edge_detection import CannyEdgeDetection, EdgeDetectionParams
from app.services.transforms.line_art import PhotoToLineArt, LineArtParams
from app.services.transforms.halftone import FloydSteinbergDither, HalftoneParams
from app.services.transforms.contrast import CLAHE, ContrastParams
from app.services.transforms.laser_optimization import PowerLevelOptimization, LaserOptimizationParams


class TestTransformationIntegration:
    """Integration tests for complete transformation workflows."""

    def setup_method(self):
        """Set up test fixtures."""
        # Create test images
        self.test_image_simple = self._create_test_image_simple()
        self.test_image_complex = self._create_test_image_complex()
        self.test_image_photo = self._create_test_image_photo()

    def _create_test_image_simple(self) -> np.ndarray:
        """Create a simple test image with basic shapes."""
        image = np.ones((200, 200, 3), dtype=np.uint8) * 255

        # Add a black rectangle
        cv2.rectangle(image, (50, 50), (150, 150), (0, 0, 0), -1)

        # Add a white circle
        cv2.circle(image, (100, 100), 30, (255, 255, 255), -1)

        return image

    def _create_test_image_complex(self) -> np.ndarray:
        """Create a complex test image with gradients and textures."""
        image = np.zeros((200, 200, 3), dtype=np.uint8)

        # Create gradient background
        for y in range(200):
            for x in range(200):
                intensity = int((x + y) / 2 * 255 / 400)
                image[y, x] = [intensity, intensity, intensity]

        # Add some noise
        noise = np.random.randint(-30, 31, (200, 200, 3))
        image = np.clip(image.astype(np.int16) + noise, 0, 255).astype(np.uint8)

        # Add some shapes
        cv2.circle(image, (100, 100), 40, (255, 0, 0), 3)
        cv2.rectangle(image, (80, 80), (120, 120), (0, 255, 0), 2)

        return image

    def _create_test_image_photo(self) -> np.ndarray:
        """Create a photo-like test image."""
        image = np.zeros((200, 200, 3), dtype=np.uint8)

        # Create multiple regions with different intensities
        cv2.rectangle(image, (0, 0), (100, 100), (200, 200, 200), -1)  # Light gray
        cv2.rectangle(image, (100, 0), (200, 100), (100, 100, 100), -1)  # Medium gray
        cv2.rectangle(image, (0, 100), (100, 200), (50, 50, 50), -1)  # Dark gray
        cv2.rectangle(image, (100, 100), (200, 200), (150, 150, 150), -1)  # Light-medium gray

        # Add some detail
        for i in range(10):
            x = np.random.randint(0, 200)
            y = np.random.randint(0, 200)
            cv2.circle(image, (x, y), 5, (0, 0, 0), -1)

        return image

    def test_basic_edge_detection_workflow(self):
        """Test basic edge detection workflow."""
        transform = CannyEdgeDetection()
        params = EdgeDetectionParams(threshold_low=50, threshold_high=150)

        result = transform.apply(self.test_image_simple, params)

        assert result.success == True
        assert result.output_image is not None
        assert result.processing_time > 0
        assert "edge_pixels" in result.metadata
        assert result.metadata["edge_pixels"] > 0  # Should detect some edges

    def test_photo_to_line_art_workflow(self):
        """Test photo to line art conversion workflow."""
        transform = PhotoToLineArt()
        params = LineArtParams(
            detail_level=0.7,
            contrast_boost=1.3,
            edge_algorithm="canny"
        )

        result = transform.apply(self.test_image_photo, params)

        assert result.success == True
        assert result.output_image is not None
        assert result.metadata["algorithm"] == "photo_to_line_art"
        assert "line_density" in result.metadata

    def test_halftone_processing_workflow(self):
        """Test halftone processing workflow."""
        transform = FloydSteinbergDither()
        params = HalftoneParams(levels=4, noise_reduction=True)

        result = transform.apply(self.test_image_complex, params)

        assert result.success == True
        assert result.output_image is not None
        assert result.metadata["algorithm"] == "floyd_steinberg"
        assert "dither_ratio" in result.metadata

    def test_contrast_enhancement_workflow(self):
        """Test contrast enhancement workflow."""
        transform = CLAHE()
        params = ContrastParams(
            clip_limit=3.0,
            tile_grid_size=(4, 4),
            preserve_colors=True
        )

        result = transform.apply(self.test_image_complex, params)

        assert result.success == True
        assert result.output_image is not None
        assert result.metadata["algorithm"] == "clahe"
        assert "contrast_improvement" in result.metadata

    def test_laser_optimization_workflow(self):
        """Test laser optimization workflow."""
        transform = PowerLevelOptimization()
        params = LaserOptimizationParams(
            laser_type="co2",
            material="wood",
            power_levels=32,
            optimization_mode="quality"
        )

        result = transform.apply(self.test_image_photo, params)

        assert result.success == True
        assert result.output_image is not None
        assert result.metadata["algorithm"] == "power_level_optimization"
        assert "power_distribution" in result.metadata

    def test_multi_stage_pipeline(self):
        """Test a complete multi-stage processing pipeline."""
        pipeline = TransformPipeline()

        # Stage 1: Enhance contrast
        contrast_transform = CLAHE()
        contrast_params = ContrastParams(clip_limit=2.0, tile_grid_size=(8, 8))
        pipeline.add_transform(contrast_transform, contrast_params)

        # Stage 2: Convert to line art
        line_art_transform = PhotoToLineArt()
        line_art_params = LineArtParams(detail_level=0.6, edge_algorithm="canny")
        pipeline.add_transform(line_art_transform, line_art_params)

        # Stage 3: Apply halftone
        halftone_transform = FloydSteinbergDither()
        halftone_params = HalftoneParams(levels=8)
        pipeline.add_transform(halftone_transform, halftone_params)

        # Stage 4: Optimize for laser
        laser_transform = PowerLevelOptimization()
        laser_params = LaserOptimizationParams(
            laser_type="co2",
            material="wood",
            power_levels=16
        )
        pipeline.add_transform(laser_transform, laser_params)

        # Apply complete pipeline
        results = pipeline.apply_pipeline(self.test_image_complex)

        assert len(results) == 4
        assert all(result.success for result in results)

        # Verify each stage produced meaningful output
        for i, result in enumerate(results):
            assert result.output_image is not None
            assert result.processing_time > 0
            print(f"Stage {i+1}: {result.metadata.get('algorithm', 'unknown')} - "
                  f"{result.processing_time:.3f}s")

    def test_pipeline_preview_at_stages(self):
        """Test pipeline preview at different stages."""
        pipeline = TransformPipeline()

        # Add multiple transforms
        pipeline.add_transform(CannyEdgeDetection(), EdgeDetectionParams())
        pipeline.add_transform(PhotoToLineArt(), LineArtParams())

        # Test preview at each stage
        preview_0 = pipeline.get_preview(self.test_image_simple, 0)
        preview_1 = pipeline.get_preview(self.test_image_simple, 1)

        assert preview_0 is not None
        assert preview_1 is not None
        assert preview_0.shape == self.test_image_simple.shape[:2] or preview_0.shape == self.test_image_simple.shape
        assert preview_1.shape == self.test_image_simple.shape[:2] or preview_1.shape == self.test_image_simple.shape

    def test_pipeline_error_handling(self):
        """Test pipeline error handling with invalid parameters."""
        pipeline = TransformPipeline()

        # Add transform with invalid parameters
        invalid_params = EdgeDetectionParams(threshold_low=300.0)  # Invalid
        pipeline.add_transform(CannyEdgeDetection(), invalid_params)

        # Should handle error gracefully
        results = pipeline.apply_pipeline(self.test_image_simple)

        assert len(results) == 1
        assert results[0].success == False
        assert results[0].error_message is not None

    def test_parameter_validation_across_transforms(self):
        """Test parameter validation across different transforms."""
        # Test valid parameters for each transform type
        valid_params = [
            EdgeDetectionParams(threshold_low=50, threshold_high=150),
            LineArtParams(detail_level=0.5, line_thickness=2),
            HalftoneParams(levels=4, dot_size=6),
            ContrastParams(clip_limit=2.0, gamma=1.2),
            LaserOptimizationParams(dpi=300, power_levels=64)
        ]

        for params in valid_params:
            # Should not raise any exception
            params.validate()

    def test_memory_efficiency_large_pipeline(self):
        """Test memory efficiency with a large processing pipeline."""
        # Create a larger test image
        large_image = np.random.randint(0, 256, (500, 500, 3), dtype=np.uint8)

        pipeline = TransformPipeline()
        pipeline.add_transform(CLAHE(), ContrastParams())
        pipeline.add_transform(CannyEdgeDetection(), EdgeDetectionParams())
        pipeline.add_transform(FloydSteinbergDither(), HalftoneParams(levels=4))

        # Should complete without memory issues
        results = pipeline.apply_pipeline(large_image)

        assert len(results) == 3
        assert all(result.success for result in results)

        # Verify memory usage is reasonable (output images exist)
        for result in results:
            assert result.output_image is not None
            assert result.output_image.size > 0

    @patch('app.services.transforms.base.load_image_from_path')
    def test_file_io_integration(self, mock_load_image):
        """Test file I/O integration with transforms."""
        mock_load_image.return_value = self.test_image_simple

        # Test loading and processing
        image = load_image_from_path("/test/path.jpg")

        transform = CannyEdgeDetection()
        params = EdgeDetectionParams()
        result = transform.apply(image, params)

        assert result.success == True
        mock_load_image.assert_called_once_with("/test/path.jpg")

    def test_different_image_formats(self):
        """Test processing different image formats."""
        # Grayscale image
        gray_image = np.random.randint(0, 256, (100, 100), dtype=np.uint8)

        # RGB image
        rgb_image = np.random.randint(0, 256, (100, 100, 3), dtype=np.uint8)

        # Different aspect ratios
        wide_image = np.random.randint(0, 256, (100, 200, 3), dtype=np.uint8)
        tall_image = np.random.randint(0, 256, (200, 100, 3), dtype=np.uint8)

        transform = CannyEdgeDetection()
        params = EdgeDetectionParams()

        for test_image in [gray_image, rgb_image, wide_image, tall_image]:
            result = transform.apply(test_image, params)
            assert result.success == True
            assert result.output_image is not None

    def test_performance_benchmarking(self):
        """Test performance characteristics of transforms."""
        # Test processing times for different image sizes
        sizes = [(100, 100), (200, 200), (300, 300)]
        transform = CannyEdgeDetection()
        params = EdgeDetectionParams()

        processing_times = []

        for size in sizes:
            test_image = np.random.randint(0, 256, (*size, 3), dtype=np.uint8)
            result = transform.apply(test_image, params)

            assert result.success == True
            processing_times.append(result.processing_time)
            print(f"Size {size}: {result.processing_time:.3f}s")

        # Processing time should generally increase with image size
        # (though this is not guaranteed due to algorithm specifics)
        assert all(t > 0 for t in processing_times)

    def test_quality_assessment(self):
        """Test quality assessment of transformations."""
        # Create an image with known features
        test_image = np.ones((200, 200, 3), dtype=np.uint8) * 128

        # Add known edges
        cv2.rectangle(test_image, (50, 50), (150, 150), (0, 0, 0), 3)
        cv2.circle(test_image, (100, 100), 30, (255, 255, 255), 2)

        transform = CannyEdgeDetection()
        params = EdgeDetectionParams(threshold_low=50, threshold_high=150)
        result = transform.apply(test_image, params)

        assert result.success == True

        # Should detect a reasonable number of edge pixels
        edge_pixels = result.metadata["edge_pixels"]
        total_pixels = test_image.shape[0] * test_image.shape[1]
        edge_ratio = edge_pixels / total_pixels

        # Edge ratio should be reasonable (not too low, not too high)
        assert 0.01 < edge_ratio < 0.5  # Between 1% and 50%

    def test_metadata_consistency(self):
        """Test metadata consistency across transforms."""
        transforms_and_params = [
            (CannyEdgeDetection(), EdgeDetectionParams()),
            (PhotoToLineArt(), LineArtParams()),
            (FloydSteinbergDither(), HalftoneParams()),
            (CLAHE(), ContrastParams()),
            (PowerLevelOptimization(), LaserOptimizationParams())
        ]

        for transform, params in transforms_and_params:
            result = transform.apply(self.test_image_simple, params)

            assert result.success == True
            assert "algorithm" in result.metadata
            assert result.metadata["algorithm"] is not None
            assert result.processing_time > 0


if __name__ == "__main__":
    pytest.main([__file__, "-v"])