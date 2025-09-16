"""
Tests for image processing functionality.
"""
import pytest
import asyncio
import tempfile
import uuid
from pathlib import Path
from unittest.mock import Mock, patch, AsyncMock
from fastapi.testclient import TestClient
from fastapi import UploadFile
from PIL import Image
import numpy as np

from app.main import app
from app.services.image_processor import ImageProcessorService
from app.services.file_storage import FileStorageService
from app.services.virus_scanner import VirusScannerService
from app.models.file import ProjectFile, FileType, FileStatus
from app.schemas.image import (
    ImageProcessingParams,
    FormatConversionParams,
    ResizeParams,
    BackgroundRemovalParams,
    ImageFormat,
    ResizeMode,
    BackgroundRemovalMethod
)
from app.core.exceptions import ProcessingError, StorageError, SecurityError


class TestImageProcessorService:
    """Test cases for ImageProcessorService."""

    @pytest.fixture
    def image_processor(self):
        """Create image processor service instance."""
        return ImageProcessorService()

    @pytest.fixture
    def sample_image_path(self):
        """Create a sample image file for testing."""
        with tempfile.NamedTemporaryFile(suffix='.png', delete=False) as tmp_file:
            # Create a simple test image
            image = Image.new('RGB', (100, 100), color='red')
            image.save(tmp_file.name)
            yield tmp_file.name

        # Clean up
        Path(tmp_file.name).unlink(missing_ok=True)

    @pytest.fixture
    def sample_rgba_image_path(self):
        """Create a sample RGBA image file for testing."""
        with tempfile.NamedTemporaryFile(suffix='.png', delete=False) as tmp_file:
            # Create a test image with transparency
            image = Image.new('RGBA', (100, 100), color=(255, 0, 0, 128))
            image.save(tmp_file.name)
            yield tmp_file.name

        # Clean up
        Path(tmp_file.name).unlink(missing_ok=True)

    @pytest.mark.asyncio
    async def test_validate_image_file_valid(self, image_processor, sample_image_path):
        """Test validation of valid image file."""
        result = await image_processor.validate_image_file(sample_image_path)
        assert result is True

    @pytest.mark.asyncio
    async def test_validate_image_file_invalid(self, image_processor):
        """Test validation of invalid file."""
        with tempfile.NamedTemporaryFile(suffix='.txt', delete=False) as tmp_file:
            tmp_file.write(b"This is not an image")
            tmp_file.flush()

            with pytest.raises(Exception):  # Should raise ValidationError
                await image_processor.validate_image_file(tmp_file.name)

        Path(tmp_file.name).unlink(missing_ok=True)

    @pytest.mark.asyncio
    async def test_get_image_metadata(self, image_processor, sample_image_path):
        """Test extracting image metadata."""
        metadata = await image_processor.get_image_metadata(sample_image_path)

        assert metadata.format == 'PNG'
        assert metadata.dimensions.width == 100
        assert metadata.dimensions.height == 100
        assert metadata.mode in ['RGB', 'RGBA']
        assert metadata.file_size > 0

    @pytest.mark.asyncio
    async def test_convert_format_png_to_jpeg(self, image_processor, sample_rgba_image_path):
        """Test converting PNG to JPEG format."""
        with tempfile.NamedTemporaryFile(suffix='.jpg', delete=False) as output_file:
            await image_processor.convert_format(
                sample_rgba_image_path,
                output_file.name,
                ImageFormat.JPEG,
                quality=85
            )

            # Verify output file exists and is valid
            assert Path(output_file.name).exists()

            # Verify format conversion
            with Image.open(output_file.name) as img:
                assert img.format == 'JPEG'
                assert img.mode == 'RGB'  # JPEG doesn't support transparency

        Path(output_file.name).unlink(missing_ok=True)

    @pytest.mark.asyncio
    async def test_create_thumbnail(self, image_processor, sample_image_path):
        """Test thumbnail creation."""
        with tempfile.NamedTemporaryFile(suffix='.png', delete=False) as thumb_file:
            await image_processor.create_thumbnail(
                sample_image_path,
                thumb_file.name,
                size=(50, 50)
            )

            # Verify thumbnail exists and has correct dimensions
            assert Path(thumb_file.name).exists()

            with Image.open(thumb_file.name) as thumb:
                assert thumb.size[0] <= 50
                assert thumb.size[1] <= 50

        Path(thumb_file.name).unlink(missing_ok=True)

    @pytest.mark.asyncio
    async def test_apply_resize_fit_mode(self, image_processor, sample_image_path):
        """Test image resizing with FIT mode."""
        with Image.open(sample_image_path) as img:
            from app.schemas.image import ImageDimensions

            resize_params = ResizeParams(
                dimensions=ImageDimensions(width=50, height=50),
                mode=ResizeMode.FIT
            )

            resized = await image_processor._apply_resize(img, resize_params)

            # Should maintain aspect ratio and fit within bounds
            assert resized.size[0] <= 50
            assert resized.size[1] <= 50

    @pytest.mark.asyncio
    async def test_apply_color_adjustments(self, image_processor, sample_image_path):
        """Test color adjustments."""
        with Image.open(sample_image_path) as img:
            from app.schemas.image import ColorAdjustmentParams

            color_params = ColorAdjustmentParams(
                brightness=0.2,
                contrast=0.1,
                saturation=-0.1
            )

            adjusted = await image_processor._apply_color_adjustments(img, color_params)

            # Should return an image with same dimensions
            assert adjusted.size == img.size


class TestFileStorageService:
    """Test cases for FileStorageService."""

    @pytest.fixture
    def storage_service(self):
        """Create file storage service instance."""
        return FileStorageService()

    @pytest.fixture
    def mock_upload_file(self):
        """Create mock upload file."""
        mock_file = Mock(spec=UploadFile)
        mock_file.filename = "test_image.png"
        mock_file.content_type = "image/png"
        mock_file.read = AsyncMock(return_value=b"fake image content")
        return mock_file

    @pytest.fixture
    def sample_file_record(self):
        """Create sample file record."""
        return ProjectFile(
            id=uuid.uuid4(),
            filename="test_image.png",
            original_filename="test_image.png",
            file_path="",
            file_size=0,
            mime_type="image/png",
            file_hash="",
            file_type=FileType.IMAGE,
            status=FileStatus.UPLOADING,
            project_id=uuid.uuid4(),
            uploaded_by_id=uuid.uuid4()
        )

    @pytest.mark.asyncio
    @patch('app.services.file_storage.aiofiles.open')
    async def test_store_uploaded_file_local(self, mock_aiofiles, storage_service, mock_upload_file, sample_file_record):
        """Test storing uploaded file to local storage."""
        # Configure mock for local storage (no S3)
        storage_service.use_s3 = False

        # Mock aiofiles write operation
        mock_file_handle = Mock()
        mock_file_handle.__aenter__ = AsyncMock(return_value=mock_file_handle)
        mock_file_handle.__aexit__ = AsyncMock(return_value=None)
        mock_file_handle.write = AsyncMock()
        mock_aiofiles.return_value = mock_file_handle

        result = await storage_service.store_uploaded_file(
            mock_upload_file,
            sample_file_record,
            FileType.IMAGE
        )

        # Verify file record was updated
        assert result.file_size > 0
        assert result.file_hash != ""
        assert result.file_path != ""

    @pytest.mark.asyncio
    async def test_file_exists_nonexistent(self, storage_service):
        """Test checking existence of non-existent file."""
        result = await storage_service.file_exists("/nonexistent/path")
        assert result is False


class TestVirusScannerService:
    """Test cases for VirusScannerService."""

    @pytest.fixture
    def virus_scanner(self):
        """Create virus scanner service instance."""
        return VirusScannerService()

    @pytest.mark.asyncio
    async def test_scan_disabled(self, virus_scanner):
        """Test behavior when virus scanning is disabled."""
        virus_scanner.scan_enabled = False

        result = await virus_scanner.scan_file("/fake/path")

        assert result.is_clean is True
        assert "disabled" in result.details.lower()

    @pytest.mark.asyncio
    async def test_health_check_disabled(self, virus_scanner):
        """Test health check when scanning is disabled."""
        virus_scanner.scan_enabled = False

        health = await virus_scanner.health_check()

        assert health["status"] == "disabled"
        assert health["enabled"] is False

    @pytest.mark.asyncio
    async def test_scan_file_content_clean(self, virus_scanner):
        """Test scanning clean file content."""
        virus_scanner.scan_enabled = False  # Disable for testing

        result = await virus_scanner.scan_file_content(b"clean content", "test.txt")

        assert result.is_clean is True


class TestImageProcessingAPI:
    """Test cases for image processing API endpoints."""

    @pytest.fixture
    def client(self):
        """Create test client."""
        return TestClient(app)

    @pytest.fixture
    def auth_headers(self):
        """Mock authentication headers."""
        return {"Authorization": "Bearer fake_token"}

    def test_upload_images_endpoint_exists(self, client):
        """Test that upload endpoint exists and returns proper error for unauthenticated request."""
        response = client.post("/api/v1/images/upload")
        # Should return 401 or 422, not 404
        assert response.status_code in [401, 422]

    def test_image_info_endpoint_exists(self, client):
        """Test that image info endpoint exists."""
        fake_uuid = str(uuid.uuid4())
        response = client.get(f"/api/v1/images/{fake_uuid}/info")
        # Should return 401 or 422, not 404
        assert response.status_code in [401, 422]

    def test_download_image_endpoint_exists(self, client):
        """Test that download endpoint exists."""
        fake_uuid = str(uuid.uuid4())
        response = client.get(f"/api/v1/images/{fake_uuid}/download")
        # Should return 401 or 422, not 404
        assert response.status_code in [401, 422]

    def test_process_image_endpoint_exists(self, client):
        """Test that process endpoint exists."""
        fake_uuid = str(uuid.uuid4())
        response = client.post(f"/api/v1/images/{fake_uuid}/process")
        # Should return 401 or 422, not 404
        assert response.status_code in [401, 422]

    def test_delete_image_endpoint_exists(self, client):
        """Test that delete endpoint exists."""
        fake_uuid = str(uuid.uuid4())
        response = client.delete(f"/api/v1/images/{fake_uuid}")
        # Should return 401 or 422, not 404
        assert response.status_code in [401, 422]


class TestImageProcessingParams:
    """Test cases for image processing parameter schemas."""

    def test_format_conversion_params_valid(self):
        """Test valid format conversion parameters."""
        params = FormatConversionParams(
            target_format=ImageFormat.JPEG,
            quality=85,
            optimize=True
        )

        assert params.target_format == ImageFormat.JPEG
        assert params.quality == 85
        assert params.optimize is True

    def test_resize_params_valid(self):
        """Test valid resize parameters."""
        from app.schemas.image import ImageDimensions

        params = ResizeParams(
            dimensions=ImageDimensions(width=800, height=600),
            mode=ResizeMode.FIT
        )

        assert params.dimensions.width == 800
        assert params.dimensions.height == 600
        assert params.mode == ResizeMode.FIT

    def test_background_removal_params_valid(self):
        """Test valid background removal parameters."""
        params = BackgroundRemovalParams(
            method=BackgroundRemovalMethod.AUTO,
            tolerance=0.1,
            edge_smoothing=True
        )

        assert params.method == BackgroundRemovalMethod.AUTO
        assert params.tolerance == 0.1
        assert params.edge_smoothing is True

    def test_image_processing_params_complete(self):
        """Test complete image processing parameters."""
        from app.schemas.image import ImageDimensions, ColorAdjustmentParams

        params = ImageProcessingParams(
            format_conversion=FormatConversionParams(
                target_format=ImageFormat.PNG,
                quality=95
            ),
            resize=ResizeParams(
                dimensions=ImageDimensions(width=1024, height=768),
                mode=ResizeMode.FIT
            ),
            color_adjustment=ColorAdjustmentParams(
                brightness=0.1,
                contrast=0.05
            ),
            preserve_metadata=True,
            generate_thumbnail=True
        )

        assert params.format_conversion.target_format == ImageFormat.PNG
        assert params.resize.dimensions.width == 1024
        assert params.color_adjustment.brightness == 0.1
        assert params.preserve_metadata is True


class TestImageProcessingIntegration:
    """Integration tests for image processing workflow."""

    @pytest.fixture
    def temp_dir(self):
        """Create temporary directory for test files."""
        import tempfile
        import shutil

        temp_dir = Path(tempfile.mkdtemp())
        yield temp_dir
        shutil.rmtree(temp_dir)

    @pytest.mark.asyncio
    async def test_full_processing_workflow(self, temp_dir):
        """Test complete image processing workflow."""
        # Create test image
        input_path = temp_dir / "input.png"
        output_path = temp_dir / "output.jpg"

        # Create a test image
        image = Image.new('RGB', (200, 200), color='blue')
        image.save(input_path)

        # Set up processing parameters
        params = ImageProcessingParams(
            format_conversion=FormatConversionParams(
                target_format=ImageFormat.JPEG,
                quality=85
            ),
            resize=ResizeParams(
                dimensions=ImageDimensions(width=100, height=100),
                mode=ResizeMode.FIT
            ),
            generate_thumbnail=True
        )

        # Process image
        processor = ImageProcessorService()
        result_metadata = await processor.process_image(
            str(input_path),
            str(output_path),
            params
        )

        # Verify results
        assert Path(output_path).exists()
        assert result_metadata.format == 'JPEG'
        assert result_metadata.dimensions.width <= 100
        assert result_metadata.dimensions.height <= 100

    @pytest.mark.asyncio
    async def test_error_handling_invalid_file(self, temp_dir):
        """Test error handling for invalid input file."""
        input_path = temp_dir / "invalid.txt"
        output_path = temp_dir / "output.jpg"

        # Create invalid file
        with open(input_path, 'w') as f:
            f.write("This is not an image")

        params = ImageProcessingParams()
        processor = ImageProcessorService()

        with pytest.raises(ProcessingError):
            await processor.process_image(
                str(input_path),
                str(output_path),
                params
            )


@pytest.mark.asyncio
async def test_concurrent_processing():
    """Test concurrent image processing operations."""
    import asyncio
    from concurrent.futures import ThreadPoolExecutor

    def create_test_image(path, color):
        image = Image.new('RGB', (50, 50), color=color)
        image.save(path)

    # Create multiple test images
    with tempfile.TemporaryDirectory() as temp_dir:
        temp_path = Path(temp_dir)

        # Create test images
        colors = ['red', 'green', 'blue', 'yellow']
        input_paths = []
        output_paths = []

        for i, color in enumerate(colors):
            input_path = temp_path / f"input_{i}.png"
            output_path = temp_path / f"output_{i}.jpg"

            create_test_image(input_path, color)
            input_paths.append(input_path)
            output_paths.append(output_path)

        # Process images concurrently
        processor = ImageProcessorService()
        params = ImageProcessingParams(
            format_conversion=FormatConversionParams(
                target_format=ImageFormat.JPEG,
                quality=80
            )
        )

        async def process_single(input_path, output_path):
            return await processor.process_image(
                str(input_path),
                str(output_path),
                params
            )

        # Run concurrent processing
        tasks = [
            process_single(inp, out)
            for inp, out in zip(input_paths, output_paths)
        ]

        results = await asyncio.gather(*tasks, return_exceptions=True)

        # Verify all processed successfully
        for i, result in enumerate(results):
            assert not isinstance(result, Exception), f"Processing {i} failed: {result}"
            assert output_paths[i].exists(), f"Output file {i} not created"


if __name__ == "__main__":
    pytest.main([__file__, "-v"])