"""
Tests for edge detection algorithms.
"""

import pytest
import numpy as np
import cv2
from unittest.mock import patch

from app.services.transforms.edge_detection import (
    EdgeDetectionParams, EdgeDetectionTransform, CannyEdgeDetection,
    SobelEdgeDetection, RobertsEdgeDetection, LaplacianEdgeDetection
)
from app.services.transforms.base import TransformType


class TestEdgeDetectionParams:
    """Test EdgeDetectionParams class."""

    def test_init_with_defaults(self):
        """Test initialization with default parameters."""
        params = EdgeDetectionParams()

        assert params.threshold_low == 50.0
        assert params.threshold_high == 150.0
        assert params.kernel_size == 3
        assert params.sigma == 1.0
        assert params.invert == False
        assert params.line_thickness == 1

    def test_init_with_custom_params(self):
        """Test initialization with custom parameters."""
        params = EdgeDetectionParams(
            threshold_low=30.0,
            threshold_high=200.0,
            kernel_size=5,
            sigma=2.0,
            invert=True,
            line_thickness=2
        )

        assert params.threshold_low == 30.0
        assert params.threshold_high == 200.0
        assert params.kernel_size == 5
        assert params.sigma == 2.0
        assert params.invert == True
        assert params.line_thickness == 2

    def test_validate_success(self):
        """Test successful parameter validation."""
        params = EdgeDetectionParams(
            threshold_low=50.0,
            threshold_high=150.0,
            kernel_size=5,
            sigma=1.5,
            line_thickness=2
        )

        # Should not raise any exception
        params.validate()

    def test_validate_threshold_low_invalid(self):
        """Test validation with invalid threshold_low."""
        params = EdgeDetectionParams(threshold_low=-10.0)
        with pytest.raises(ValueError, match="threshold_low must be between 0 and 255"):
            params.validate()

        params = EdgeDetectionParams(threshold_low=300.0)
        with pytest.raises(ValueError, match="threshold_low must be between 0 and 255"):
            params.validate()

    def test_validate_threshold_high_invalid(self):
        """Test validation with invalid threshold_high."""
        params = EdgeDetectionParams(threshold_high=-10.0)
        with pytest.raises(ValueError, match="threshold_high must be between 0 and 255"):
            params.validate()

        params = EdgeDetectionParams(threshold_high=300.0)
        with pytest.raises(ValueError, match="threshold_high must be between 0 and 255"):
            params.validate()

    def test_validate_threshold_order_invalid(self):
        """Test validation with invalid threshold order."""
        params = EdgeDetectionParams(threshold_low=150.0, threshold_high=100.0)
        with pytest.raises(ValueError, match="threshold_low must be less than threshold_high"):
            params.validate()

    def test_validate_kernel_size_invalid(self):
        """Test validation with invalid kernel_size."""
        params = EdgeDetectionParams(kernel_size=2)
        with pytest.raises(ValueError, match="kernel_size must be an odd number >= 3"):
            params.validate()

        params = EdgeDetectionParams(kernel_size=4)  # Even number
        with pytest.raises(ValueError, match="kernel_size must be an odd number >= 3"):
            params.validate()

    def test_validate_sigma_invalid(self):
        """Test validation with invalid sigma."""
        params = EdgeDetectionParams(sigma=0.0)
        with pytest.raises(ValueError, match="sigma must be positive"):
            params.validate()

        params = EdgeDetectionParams(sigma=-1.0)
        with pytest.raises(ValueError, match="sigma must be positive"):
            params.validate()

    def test_validate_line_thickness_invalid(self):
        """Test validation with invalid line_thickness."""
        params = EdgeDetectionParams(line_thickness=0)
        with pytest.raises(ValueError, match="line_thickness must be >= 1"):
            params.validate()


class TestCannyEdgeDetection:
    """Test CannyEdgeDetection class."""

    def setup_method(self):
        """Set up test fixtures."""
        self.transform = CannyEdgeDetection()
        self.test_image_gray = np.random.randint(0, 256, (100, 100), dtype=np.uint8)
        self.test_image_color = np.random.randint(0, 256, (100, 100, 3), dtype=np.uint8)
        self.params = EdgeDetectionParams()

    def test_init(self):
        """Test transform initialization."""
        assert self.transform.transform_type == TransformType.EDGE_DETECTION
        assert self.transform.name == "CannyEdgeDetection"

    def test_get_parameter_schema(self):
        """Test parameter schema generation."""
        schema = self.transform.get_parameter_schema()

        assert schema["type"] == "object"
        assert "properties" in schema
        assert "threshold_low" in schema["properties"]
        assert "threshold_high" in schema["properties"]
        assert "kernel_size" in schema["properties"]
        assert "sigma" in schema["properties"]

    @patch('cv2.Canny')
    @patch('cv2.cvtColor')
    @patch('cv2.GaussianBlur')
    def test_apply_grayscale_image(self, mock_blur, mock_cvtColor, mock_canny):
        """Test applying Canny detection to grayscale image."""
        mock_blur.return_value = self.test_image_gray
        mock_edges = np.random.randint(0, 2, (100, 100), dtype=np.uint8) * 255
        mock_canny.return_value = mock_edges

        result = self.transform.apply(self.test_image_gray, self.params)

        assert result.success == True
        assert result.transform_type == TransformType.EDGE_DETECTION
        assert result.output_image is not None
        assert result.processing_time > 0
        mock_canny.assert_called_once()

    @patch('cv2.Canny')
    @patch('cv2.cvtColor')
    @patch('cv2.GaussianBlur')
    def test_apply_color_image(self, mock_blur, mock_cvtColor, mock_canny):
        """Test applying Canny detection to color image."""
        mock_cvtColor.return_value = self.test_image_gray  # Convert to grayscale
        mock_blur.return_value = self.test_image_gray
        mock_edges = np.random.randint(0, 2, (100, 100), dtype=np.uint8) * 255
        mock_canny.return_value = mock_edges
        mock_cvtColor.side_effect = [self.test_image_gray, self.test_image_color]  # BGR->GRAY, GRAY->BGR

        result = self.transform.apply(self.test_image_color, self.params)

        assert result.success == True
        assert result.output_image.shape == self.test_image_color.shape

    @patch('cv2.Canny')
    @patch('cv2.cvtColor')
    @patch('cv2.GaussianBlur')
    @patch('cv2.dilate')
    def test_apply_with_line_thickness(self, mock_dilate, mock_blur, mock_cvtColor, mock_canny):
        """Test applying Canny detection with line thickness."""
        params = EdgeDetectionParams(line_thickness=3)
        mock_blur.return_value = self.test_image_gray
        mock_edges = np.random.randint(0, 2, (100, 100), dtype=np.uint8) * 255
        mock_canny.return_value = mock_edges
        mock_dilate.return_value = mock_edges

        result = self.transform.apply(self.test_image_gray, params)

        assert result.success == True
        mock_dilate.assert_called_once()

    @patch('cv2.Canny')
    @patch('cv2.cvtColor')
    @patch('cv2.GaussianBlur')
    @patch('cv2.bitwise_not')
    def test_apply_with_invert(self, mock_invert, mock_blur, mock_cvtColor, mock_canny):
        """Test applying Canny detection with invert."""
        params = EdgeDetectionParams(invert=True)
        mock_blur.return_value = self.test_image_gray
        mock_edges = np.random.randint(0, 2, (100, 100), dtype=np.uint8) * 255
        mock_canny.return_value = mock_edges
        mock_invert.return_value = 255 - mock_edges

        result = self.transform.apply(self.test_image_gray, params)

        assert result.success == True
        mock_invert.assert_called_once()

    def test_apply_invalid_image(self):
        """Test applying to invalid image."""
        result = self.transform.apply(None, self.params)

        assert result.success == False
        assert "Invalid input image" in result.error_message

    def test_apply_invalid_params(self):
        """Test applying with invalid parameters."""
        invalid_params = EdgeDetectionParams(threshold_low=300.0)  # Invalid

        result = self.transform.apply(self.test_image_gray, invalid_params)

        assert result.success == False
        assert "threshold_low must be between 0 and 255" in result.error_message

    def test_preview(self):
        """Test preview generation."""
        with patch.object(self.transform, 'apply') as mock_apply:
            mock_result = type('MockResult', (), {
                'success': True,
                'preview_image': self.test_image_gray
            })()
            mock_apply.return_value = mock_result

            preview = self.transform.preview(self.test_image_gray, self.params)

            assert np.array_equal(preview, self.test_image_gray)

    def test_metadata_generation(self):
        """Test metadata generation in result."""
        with patch('cv2.Canny') as mock_canny:
            with patch('cv2.cvtColor') as mock_cvtColor:
                with patch('cv2.GaussianBlur') as mock_blur:
                    mock_blur.return_value = self.test_image_gray
                    mock_edges = np.zeros((100, 100), dtype=np.uint8)
                    mock_edges[40:60, 40:60] = 255  # Create some edges
                    mock_canny.return_value = mock_edges

                    result = self.transform.apply(self.test_image_gray, self.params)

                    assert result.success == True
                    assert "algorithm" in result.metadata
                    assert result.metadata["algorithm"] == "canny"
                    assert "edge_pixels" in result.metadata
                    assert "edge_density" in result.metadata
                    assert result.metadata["edge_pixels"] == 400  # 20x20 square


class TestSobelEdgeDetection:
    """Test SobelEdgeDetection class."""

    def setup_method(self):
        """Set up test fixtures."""
        self.transform = SobelEdgeDetection()
        self.test_image_gray = np.random.randint(0, 256, (100, 100), dtype=np.uint8)
        self.params = EdgeDetectionParams()

    def test_init(self):
        """Test transform initialization."""
        assert self.transform.transform_type == TransformType.EDGE_DETECTION
        assert self.transform.name == "SobelEdgeDetection"

    @patch('cv2.Sobel')
    @patch('cv2.cvtColor')
    @patch('cv2.GaussianBlur')
    @patch('cv2.threshold')
    def test_apply_success(self, mock_threshold, mock_blur, mock_cvtColor, mock_sobel):
        """Test applying Sobel detection successfully."""
        mock_blur.return_value = self.test_image_gray
        mock_sobel_x = np.random.random((100, 100)).astype(np.float64)
        mock_sobel_y = np.random.random((100, 100)).astype(np.float64)
        mock_sobel.side_effect = [mock_sobel_x, mock_sobel_y]

        mock_edges = np.random.randint(0, 2, (100, 100), dtype=np.uint8) * 255
        mock_threshold.return_value = (127, mock_edges)

        result = self.transform.apply(self.test_image_gray, self.params)

        assert result.success == True
        assert result.metadata["algorithm"] == "sobel"
        assert mock_sobel.call_count == 2  # Called for X and Y gradients

    def test_preview(self):
        """Test preview generation."""
        with patch.object(self.transform, 'apply') as mock_apply:
            mock_result = type('MockResult', (), {
                'success': True,
                'preview_image': self.test_image_gray
            })()
            mock_apply.return_value = mock_result

            preview = self.transform.preview(self.test_image_gray, self.params)

            assert np.array_equal(preview, self.test_image_gray)


class TestRobertsEdgeDetection:
    """Test RobertsEdgeDetection class."""

    def setup_method(self):
        """Set up test fixtures."""
        self.transform = RobertsEdgeDetection()
        self.test_image_gray = np.random.randint(0, 256, (100, 100), dtype=np.uint8)
        self.params = EdgeDetectionParams()

    def test_init(self):
        """Test transform initialization."""
        assert self.transform.transform_type == TransformType.EDGE_DETECTION
        assert self.transform.name == "RobertsEdgeDetection"

    @patch('skimage.filters.roberts')
    @patch('cv2.cvtColor')
    @patch('cv2.GaussianBlur')
    @patch('cv2.threshold')
    def test_apply_success(self, mock_threshold, mock_blur, mock_cvtColor, mock_roberts):
        """Test applying Roberts detection successfully."""
        mock_blur.return_value = self.test_image_gray
        mock_roberts_result = np.random.random((100, 100)).astype(np.float64)
        mock_roberts.return_value = mock_roberts_result

        mock_edges = np.random.randint(0, 2, (100, 100), dtype=np.uint8) * 255
        mock_threshold.return_value = (127, mock_edges)

        result = self.transform.apply(self.test_image_gray, self.params)

        assert result.success == True
        assert result.metadata["algorithm"] == "roberts"
        mock_roberts.assert_called_once()


class TestLaplacianEdgeDetection:
    """Test LaplacianEdgeDetection class."""

    def setup_method(self):
        """Set up test fixtures."""
        self.transform = LaplacianEdgeDetection()
        self.test_image_gray = np.random.randint(0, 256, (100, 100), dtype=np.uint8)
        self.params = EdgeDetectionParams()

    def test_init(self):
        """Test transform initialization."""
        assert self.transform.transform_type == TransformType.EDGE_DETECTION
        assert self.transform.name == "LaplacianEdgeDetection"

    @patch('cv2.Laplacian')
    @patch('cv2.cvtColor')
    @patch('cv2.GaussianBlur')
    @patch('cv2.threshold')
    def test_apply_success(self, mock_threshold, mock_blur, mock_cvtColor, mock_laplacian):
        """Test applying Laplacian detection successfully."""
        mock_blur.return_value = self.test_image_gray
        mock_laplacian_result = np.random.random((100, 100)).astype(np.float64)
        mock_laplacian.return_value = mock_laplacian_result

        mock_edges = np.random.randint(0, 2, (100, 100), dtype=np.uint8) * 255
        mock_threshold.return_value = (127, mock_edges)

        result = self.transform.apply(self.test_image_gray, self.params)

        assert result.success == True
        assert result.metadata["algorithm"] == "laplacian"
        mock_laplacian.assert_called_once()


if __name__ == "__main__":
    pytest.main([__file__])