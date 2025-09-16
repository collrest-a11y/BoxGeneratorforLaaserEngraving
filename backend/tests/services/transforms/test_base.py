"""
Tests for base transformation classes and utilities.
"""

import pytest
import numpy as np
import cv2
from unittest.mock import Mock, patch

from app.services.transforms.base import (
    BaseTransform, TransformParams, TransformResult, TransformType,
    ProcessingStatus, TransformPipeline, load_image_from_path,
    save_image_to_path, convert_image_format
)


class TestTransformParams:
    """Test TransformParams class."""

    def test_init_with_defaults(self):
        """Test initialization with default parameters."""
        params = TransformParams()

        assert params.quality == 1.0
        assert params.preserve_aspect_ratio == True
        assert params.output_format == "PNG"
        assert params.additional_params == {}

    def test_init_with_custom_params(self):
        """Test initialization with custom parameters."""
        params = TransformParams(
            quality=0.8,
            preserve_aspect_ratio=False,
            output_format="JPG",
            additional_params={"test": "value"}
        )

        assert params.quality == 0.8
        assert params.preserve_aspect_ratio == False
        assert params.output_format == "JPG"
        assert params.additional_params == {"test": "value"}

    def test_quality_validation(self):
        """Test quality parameter validation."""
        # Valid quality values
        TransformParams(quality=0.1)
        TransformParams(quality=1.0)
        TransformParams(quality=0.5)

        # Invalid quality values
        with pytest.raises(ValueError, match="Quality must be between 0.1 and 1.0"):
            TransformParams(quality=0.05)

        with pytest.raises(ValueError, match="Quality must be between 0.1 and 1.0"):
            TransformParams(quality=1.5)

    def test_output_format_validation(self):
        """Test output format validation."""
        # Valid formats
        for fmt in ["PNG", "JPG", "JPEG", "SVG", "BMP"]:
            TransformParams(output_format=fmt)

        # Invalid format
        with pytest.raises(ValueError, match="Unsupported output format"):
            TransformParams(output_format="INVALID")


class TestTransformResult:
    """Test TransformResult class."""

    def test_init_with_required_params(self):
        """Test initialization with required parameters."""
        result = TransformResult(
            success=True,
            transform_id="test-id",
            transform_type=TransformType.EDGE_DETECTION,
            input_image_path="/test/path"
        )

        assert result.success == True
        assert result.transform_id == "test-id"
        assert result.transform_type == TransformType.EDGE_DETECTION
        assert result.input_image_path == "/test/path"
        assert result.output_image is None
        assert result.processing_time == 0.0
        assert result.metadata == {}

    def test_transform_id_generation(self):
        """Test automatic transform ID generation."""
        result = TransformResult(
            success=True,
            transform_type=TransformType.LINE_ART,
            input_image_path="/test/path"
        )

        # Should have generated a UUID
        assert result.transform_id is not None
        assert len(result.transform_id) == 36  # UUID length


class MockTransform(BaseTransform):
    """Mock transform for testing BaseTransform."""

    def __init__(self):
        super().__init__(TransformType.EDGE_DETECTION)

    def apply(self, image: np.ndarray, params: TransformParams) -> TransformResult:
        """Mock apply method."""
        return TransformResult(
            success=True,
            transform_type=self.transform_type,
            input_image_path="",
            output_image=image,
            processing_time=0.1
        )

    def preview(self, image: np.ndarray, params: TransformParams) -> np.ndarray:
        """Mock preview method."""
        return image

    def get_parameter_schema(self):
        """Mock parameter schema."""
        return {"type": "object", "properties": {}}


class TestBaseTransform:
    """Test BaseTransform base class."""

    def setup_method(self):
        """Set up test fixtures."""
        self.transform = MockTransform()
        self.test_image_gray = np.random.randint(0, 256, (100, 100), dtype=np.uint8)
        self.test_image_color = np.random.randint(0, 256, (100, 100, 3), dtype=np.uint8)
        self.params = TransformParams()

    def test_init(self):
        """Test transform initialization."""
        assert self.transform.transform_type == TransformType.EDGE_DETECTION
        assert self.transform.name == "MockTransform"
        assert self.transform.version == "1.0.0"
        assert self.transform.status == ProcessingStatus.PENDING

    def test_validate_image_valid(self):
        """Test image validation with valid images."""
        assert self.transform.validate_image(self.test_image_gray) == True
        assert self.transform.validate_image(self.test_image_color) == True

    def test_validate_image_invalid(self):
        """Test image validation with invalid images."""
        assert self.transform.validate_image(None) == False
        assert self.transform.validate_image("not an array") == False
        assert self.transform.validate_image(np.array([1, 2, 3])) == False  # 1D array
        assert self.transform.validate_image(np.random.randint(0, 256, (10, 10, 5), dtype=np.uint8)) == False  # 5 channels

    def test_preprocess_image_rgba_to_bgr(self):
        """Test preprocessing RGBA image to BGR."""
        rgba_image = np.random.randint(0, 256, (50, 50, 4), dtype=np.uint8)
        processed = self.transform.preprocess_image(rgba_image)

        assert processed.shape == (50, 50, 3)  # Should be BGR now

    def test_preprocess_image_float_to_uint8(self):
        """Test preprocessing float image to uint8."""
        float_image = np.random.random((50, 50)).astype(np.float32)
        processed = self.transform.preprocess_image(float_image)

        assert processed.dtype == np.uint8
        assert np.max(processed) <= 255

    def test_postprocess_image_quality_reduction(self):
        """Test postprocessing with quality reduction."""
        params = TransformParams(quality=0.5)
        processed = self.transform.postprocess_image(self.test_image_color, params)

        assert processed.shape == self.test_image_color.shape
        assert processed.dtype == np.uint8

    def test_create_preview(self):
        """Test preview creation."""
        large_image = np.random.randint(0, 256, (1000, 1000, 3), dtype=np.uint8)
        preview = self.transform.create_preview(large_image, max_size=(256, 256))

        assert preview.shape[0] <= 256
        assert preview.shape[1] <= 256

    def test_create_preview_no_upscale(self):
        """Test that preview doesn't upscale small images."""
        small_image = np.random.randint(0, 256, (100, 100, 3), dtype=np.uint8)
        preview = self.transform.create_preview(small_image, max_size=(256, 256))

        assert preview.shape == small_image.shape  # Should not be upscaled

    def test_get_transform_info(self):
        """Test getting transform information."""
        info = self.transform.get_transform_info()

        assert info["name"] == "MockTransform"
        assert info["type"] == "edge_detection"
        assert info["version"] == "1.0.0"
        assert info["status"] == "pending"
        assert "parameter_schema" in info


class TestTransformPipeline:
    """Test TransformPipeline class."""

    def setup_method(self):
        """Set up test fixtures."""
        self.pipeline = TransformPipeline()
        self.transform1 = MockTransform()
        self.transform2 = MockTransform()
        self.test_image = np.random.randint(0, 256, (100, 100, 3), dtype=np.uint8)
        self.params = TransformParams()

    def test_add_transform(self):
        """Test adding transforms to pipeline."""
        self.pipeline.add_transform(self.transform1, self.params)
        self.pipeline.add_transform(self.transform2, self.params)

        assert len(self.pipeline.transforms) == 2

    def test_apply_pipeline_success(self):
        """Test applying pipeline successfully."""
        self.pipeline.add_transform(self.transform1, self.params)
        self.pipeline.add_transform(self.transform2, self.params)

        results = self.pipeline.apply_pipeline(self.test_image)

        assert len(results) == 2
        assert all(result.success for result in results)

    def test_apply_pipeline_with_stop_index(self):
        """Test applying pipeline with stop index."""
        self.pipeline.add_transform(self.transform1, self.params)
        self.pipeline.add_transform(self.transform2, self.params)

        results = self.pipeline.apply_pipeline(self.test_image, stop_at_index=1)

        assert len(results) == 1

    def test_get_preview(self):
        """Test getting preview at specific index."""
        self.pipeline.add_transform(self.transform1, self.params)

        preview = self.pipeline.get_preview(self.test_image, 0)

        assert preview is not None
        assert preview.shape == self.test_image.shape

    def test_get_preview_invalid_index(self):
        """Test getting preview with invalid index."""
        self.pipeline.add_transform(self.transform1, self.params)

        preview = self.pipeline.get_preview(self.test_image, 5)

        assert preview is None

    def test_clear_pipeline(self):
        """Test clearing pipeline."""
        self.pipeline.add_transform(self.transform1, self.params)
        self.pipeline.add_transform(self.transform2, self.params)

        self.pipeline.clear()

        assert len(self.pipeline.transforms) == 0
        assert len(self.pipeline.results) == 0


class TestUtilityFunctions:
    """Test utility functions."""

    def setup_method(self):
        """Set up test fixtures."""
        self.test_image = np.random.randint(0, 256, (100, 100, 3), dtype=np.uint8)

    @patch('cv2.imread')
    def test_load_image_from_path_opencv(self, mock_imread):
        """Test loading image with OpenCV."""
        mock_imread.return_value = self.test_image

        result = load_image_from_path("/test/path.jpg")

        assert np.array_equal(result, self.test_image)
        mock_imread.assert_called_once_with("/test/path.jpg")

    @patch('cv2.imread')
    @patch('PIL.Image.open')
    def test_load_image_from_path_pil_fallback(self, mock_pil_open, mock_imread):
        """Test loading image with PIL fallback."""
        mock_imread.return_value = None  # OpenCV fails

        mock_pil_image = Mock()
        mock_pil_image.__array__ = Mock(return_value=self.test_image[:, :, ::-1])  # RGB format
        mock_pil_open.return_value = mock_pil_image

        with patch('numpy.array', return_value=self.test_image[:, :, ::-1]):
            with patch('cv2.cvtColor', return_value=self.test_image):
                result = load_image_from_path("/test/path.jpg")

        mock_pil_open.assert_called_once_with("/test/path.jpg")

    @patch('cv2.imread')
    def test_load_image_from_path_failure(self, mock_imread):
        """Test loading image failure."""
        mock_imread.return_value = None

        with patch('PIL.Image.open', side_effect=Exception("File not found")):
            with pytest.raises(ValueError, match="Cannot load image"):
                load_image_from_path("/nonexistent/path.jpg")

    @patch('cv2.imwrite')
    def test_save_image_to_path_success(self, mock_imwrite):
        """Test saving image successfully."""
        mock_imwrite.return_value = True

        result = save_image_to_path(self.test_image, "/test/output.jpg")

        assert result == True
        mock_imwrite.assert_called_once_with("/test/output.jpg", self.test_image)

    @patch('cv2.imwrite')
    def test_save_image_to_path_failure(self, mock_imwrite):
        """Test saving image failure."""
        mock_imwrite.side_effect = Exception("Write error")

        result = save_image_to_path(self.test_image, "/test/output.jpg")

        assert result == False

    def test_convert_image_format_bgr_to_rgb(self):
        """Test converting BGR to RGB."""
        bgr_image = np.random.randint(0, 256, (50, 50, 3), dtype=np.uint8)

        with patch('cv2.cvtColor') as mock_cvtColor:
            mock_cvtColor.return_value = bgr_image[:, :, ::-1]  # Simulate conversion

            result = convert_image_format(bgr_image, "RGB")

            mock_cvtColor.assert_called_once_with(bgr_image, cv2.COLOR_BGR2RGB)

    def test_convert_image_format_same_format(self):
        """Test converting to same format."""
        bgr_image = np.random.randint(0, 256, (50, 50, 3), dtype=np.uint8)

        result = convert_image_format(bgr_image, "BGR")

        assert np.array_equal(result, bgr_image)

    def test_convert_image_format_invalid_conversion(self):
        """Test invalid format conversion."""
        bgr_image = np.random.randint(0, 256, (50, 50, 3), dtype=np.uint8)

        with pytest.raises(ValueError, match="Cannot convert"):
            convert_image_format(bgr_image, "INVALID")


if __name__ == "__main__":
    pytest.main([__file__])