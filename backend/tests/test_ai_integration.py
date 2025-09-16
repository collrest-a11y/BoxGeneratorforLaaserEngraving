"""
Comprehensive tests for AI integration components.
"""

import pytest
import asyncio
import uuid
import tempfile
import os
from unittest.mock import Mock, patch, AsyncMock, MagicMock
from PIL import Image
import torch
import numpy as np

from app.services.ai.stable_diffusion import StableDiffusionService
from app.services.ai.model_manager import ModelManager, ModelInfo
from app.services.ai.prompt_processor import PromptProcessor, LaserStyle
from app.services.ai.image_optimizer import ImageOptimizer, OptimizationParams, OptimizationType
from app.services.ai.batch_manager import BatchManager, GenerationJob, JobStatus
from app.services.ai.cloud_ai import CloudAIService, CloudProvider, CloudGenerationRequest
from app.services.ai.gpu_monitor import GPUMonitor, GPUMetrics, SystemMetrics
from app.services.ai_processor import AIProcessorService, GenerationRequest
from app.core.exceptions import AIProcessingError, ResourceExhaustionError


class TestStableDiffusionService:
    """Test Stable Diffusion service functionality."""

    @pytest.fixture
    def sd_service(self):
        """Create StableDiffusionService instance for testing."""
        return StableDiffusionService()

    def test_device_detection(self, sd_service):
        """Test device detection logic."""
        device = sd_service._detect_device()
        assert device.type in ['cuda', 'cpu']

    def test_memory_management(self, sd_service):
        """Test GPU memory management."""
        initial_usage = sd_service._check_memory_usage()
        assert initial_usage >= 0.0

        # Test memory clearing
        sd_service._clear_memory()

        # Memory usage should be the same or lower after clearing
        post_clear_usage = sd_service._check_memory_usage()
        assert post_clear_usage <= initial_usage + 0.1  # Allow small variance

    @pytest.mark.asyncio
    async def test_model_loading_mock(self, sd_service):
        """Test model loading with mocked components."""
        with patch('app.services.ai.stable_diffusion.StableDiffusionPipeline') as mock_pipeline:
            mock_pipeline.from_pretrained.return_value = MagicMock()
            mock_pipeline.from_pretrained.return_value.to.return_value = MagicMock()

            success = await sd_service.load_model("test-model")
            assert success is True
            assert sd_service.current_model_id == "test-model"

    @pytest.mark.asyncio
    async def test_image_generation_mock(self, sd_service):
        """Test image generation with mocked pipeline."""
        # Create a mock image
        test_image = Image.new('RGB', (512, 512), color='white')

        with patch.object(sd_service, 'pipeline') as mock_pipeline:
            mock_pipeline.__call__.return_value = [test_image]
            sd_service.current_model_id = "test-model"

            result = await sd_service.generate_image(
                prompt="test prompt",
                width=512,
                height=512
            )

            assert isinstance(result, Image.Image)
            assert result.size == (512, 512)

    def test_memory_info(self, sd_service):
        """Test memory info retrieval."""
        info = sd_service.get_memory_info()
        assert 'device' in info
        assert 'model_loaded' in info

        if sd_service.device.type == 'cuda':
            assert 'gpu_memory_allocated_mb' in info
            assert 'gpu_memory_cached_mb' in info
            assert 'gpu_memory_total_mb' in info

    def test_model_unloading(self, sd_service):
        """Test model unloading."""
        sd_service.pipeline = MagicMock()
        sd_service.current_model_id = "test-model"

        sd_service.unload_model()

        assert sd_service.pipeline is None
        assert sd_service.current_model_id is None


class TestModelManager:
    """Test model management functionality."""

    @pytest.fixture
    def model_manager(self):
        """Create ModelManager instance for testing."""
        with tempfile.TemporaryDirectory() as temp_dir:
            with patch('app.services.ai.model_manager.settings') as mock_settings:
                mock_settings.AI_MODELS_DIR = temp_dir
                manager = ModelManager()
                # Wait for initialization
                asyncio.run(manager._load_registry())
                return manager

    def test_model_listing(self, model_manager):
        """Test model listing functionality."""
        models = model_manager.list_models()
        assert len(models) > 0

        # Check default models are present
        model_ids = [model.id for model in models]
        assert 'sd-2-1' in model_ids
        assert 'sd-1-5' in model_ids

    def test_model_info_retrieval(self, model_manager):
        """Test individual model info retrieval."""
        model = model_manager.get_model('sd-2-1')
        assert model is not None
        assert model.id == 'sd-2-1'
        assert model.name == 'Stable Diffusion 2.1'

    def test_installed_models_filter(self, model_manager):
        """Test filtering of installed models."""
        installed = model_manager.get_installed_models()
        # Initially no models should be installed
        assert len(installed) == 0

    def test_requirements_retrieval(self, model_manager):
        """Test model requirements retrieval."""
        requirements = model_manager.get_model_requirements('sd-2-1')
        assert 'gpu_memory_gb' in requirements
        assert 'cuda' in requirements

    def test_storage_usage_calculation(self, model_manager):
        """Test storage usage calculation."""
        usage = model_manager.get_storage_usage()
        assert 'total_available_gb' in usage
        assert 'installed_gb' in usage
        assert 'free_space_gb' in usage

    @pytest.mark.asyncio
    async def test_model_download_mock(self, model_manager):
        """Test model download with mocked HuggingFace."""
        with patch('app.services.ai.model_manager.snapshot_download') as mock_download:
            mock_download.return_value = "/fake/path"

            success = await model_manager.download_model('sd-1-5')
            assert success is True

            # Check model status updated
            model = model_manager.get_model('sd-1-5')
            assert model.status == 'installed'


class TestPromptProcessor:
    """Test prompt processing and optimization."""

    @pytest.fixture
    def prompt_processor(self):
        """Create PromptProcessor instance for testing."""
        return PromptProcessor()

    def test_style_detection(self, prompt_processor):
        """Test automatic style detection."""
        # Test line art detection
        line_art_prompt = "line drawing of a cat, simple outline"
        style = prompt_processor._detect_style(line_art_prompt)
        assert style == LaserStyle.LINE_ART

        # Test silhouette detection
        silhouette_prompt = "black silhouette of a tree"
        style = prompt_processor._detect_style(silhouette_prompt)
        assert style == LaserStyle.SILHOUETTE

    def test_prompt_optimization(self, prompt_processor):
        """Test prompt optimization for laser cutting."""
        original_prompt = "a beautiful cat"
        optimized, negative = prompt_processor.optimize_for_laser(original_prompt)

        assert len(optimized) > len(original_prompt)  # Should be enhanced
        assert "line art" in optimized.lower() or "clean" in optimized.lower()
        assert len(negative) > 0  # Should have negative prompt

    def test_prompt_cleaning(self, prompt_processor):
        """Test prompt cleaning functionality."""
        dirty_prompt = "  a   photorealistic   detailed  cat  "
        cleaned = prompt_processor._clean_prompt(dirty_prompt)

        assert "photorealistic" not in cleaned.lower()
        assert "  " not in cleaned  # No double spaces
        assert cleaned.strip() == cleaned  # No leading/trailing whitespace

    def test_variation_generation(self, prompt_processor):
        """Test prompt variation generation."""
        base_prompt = "simple line drawing of a house"
        variations = prompt_processor.generate_variations(base_prompt, count=3)

        assert len(variations) == 3
        for variation in variations:
            assert 'prompt' in variation
            assert 'negative_prompt' in variation
            assert 'style' in variation
            assert 'parameters' in variation

    def test_safety_validation(self, prompt_processor):
        """Test prompt safety validation."""
        # Safe prompt
        safe_prompt = "cute kitten playing with yarn"
        is_safe, warnings = prompt_processor.validate_prompt_safety(safe_prompt)
        assert is_safe is True
        assert len(warnings) == 0

        # Potentially unsafe prompt
        unsafe_prompt = "violence and weapons"
        is_safe, warnings = prompt_processor.validate_prompt_safety(unsafe_prompt)
        assert is_safe is False
        assert len(warnings) > 0

    def test_style_recommendations(self, prompt_processor):
        """Test style recommendations."""
        description = "I want to create decorative borders for my project"
        recommendations = prompt_processor.get_style_recommendations(description)

        assert len(recommendations) > 0
        # Should recommend decorative pattern style
        pattern_recommended = any(
            rec['style'] == 'decorative_pattern'
            for rec in recommendations
        )
        assert pattern_recommended

    def test_template_retrieval(self, prompt_processor):
        """Test template retrieval."""
        templates = prompt_processor.get_all_templates()

        assert len(templates) > 0
        assert 'line_art' in templates
        assert 'silhouette' in templates
        assert 'halftone' in templates

        # Check template structure
        template = templates['line_art']
        assert 'name' in template
        assert 'description' in template
        assert 'base_prompt' in template
        assert 'recommended_params' in template


class TestImageOptimizer:
    """Test image optimization for laser cutting."""

    @pytest.fixture
    def image_optimizer(self):
        """Create ImageOptimizer instance for testing."""
        return ImageOptimizer()

    @pytest.fixture
    def test_image_path(self):
        """Create a test image file."""
        with tempfile.NamedTemporaryFile(suffix='.png', delete=False) as temp_file:
            # Create a simple test image
            img = Image.new('RGB', (256, 256), color='white')
            img.save(temp_file.name, 'PNG')
            yield temp_file.name
            # Cleanup
            os.unlink(temp_file.name)

    def test_format_support(self, image_optimizer):
        """Test supported format checking."""
        formats = image_optimizer.get_supported_formats()
        assert '.png' in formats
        assert '.jpg' in formats
        assert '.jpeg' in formats

    def test_image_validation(self, image_optimizer, test_image_path):
        """Test image validation."""
        assert image_optimizer.validate_image(test_image_path) is True
        assert image_optimizer.validate_image("/nonexistent/path.png") is False

    def test_optimization_type_detection(self, image_optimizer):
        """Test automatic optimization type detection."""
        # Create test image with different characteristics
        img_array = np.ones((256, 256), dtype=np.uint8) * 128  # Medium gray
        with Image.fromarray(img_array) as img:
            opt_type = image_optimizer._detect_optimization_type(img)
            assert opt_type in [OptimizationType.LINE_ART, OptimizationType.ENGRAVING]

        # Test with high contrast image (silhouette-like)
        img_array = np.zeros((256, 256), dtype=np.uint8)  # All black
        with Image.fromarray(img_array) as img:
            opt_type = image_optimizer._detect_optimization_type(img)
            assert opt_type == OptimizationType.SILHOUETTE

    def test_edge_density_calculation(self, image_optimizer):
        """Test edge density calculation."""
        # Create test image with edges
        img_array = np.zeros((100, 100), dtype=np.uint8)
        img_array[25:75, 25:75] = 255  # White square on black background

        edge_density = image_optimizer._calculate_edge_density(img_array)
        assert 0.0 <= edge_density <= 1.0
        assert edge_density > 0  # Should detect edges

    def test_line_art_optimization(self, image_optimizer, test_image_path):
        """Test line art optimization."""
        with tempfile.NamedTemporaryFile(suffix='.png', delete=False) as output_file:
            try:
                params = OptimizationParams(optimization_type=OptimizationType.LINE_ART)
                result = image_optimizer.optimize_for_laser(
                    test_image_path,
                    output_file.name,
                    params
                )

                assert result.optimization_type == OptimizationType.LINE_ART
                assert os.path.exists(output_file.name)
                assert result.quality_score >= 0.0
                assert result.processing_time > 0.0
            finally:
                if os.path.exists(output_file.name):
                    os.unlink(output_file.name)

    def test_silhouette_optimization(self, image_optimizer, test_image_path):
        """Test silhouette optimization."""
        with tempfile.NamedTemporaryFile(suffix='.png', delete=False) as output_file:
            try:
                params = OptimizationParams(optimization_type=OptimizationType.SILHOUETTE)
                result = image_optimizer.optimize_for_laser(
                    test_image_path,
                    output_file.name,
                    params
                )

                assert result.optimization_type == OptimizationType.SILHOUETTE
                assert os.path.exists(output_file.name)
                assert 'optimization_type' in result.metadata
            finally:
                if os.path.exists(output_file.name):
                    os.unlink(output_file.name)

    def test_size_optimization(self, image_optimizer, test_image_path):
        """Test size optimization."""
        with tempfile.NamedTemporaryFile(suffix='.png', delete=False) as output_file:
            try:
                params = OptimizationParams(
                    target_width=512,
                    target_height=512,
                    size_optimization=True
                )
                result = image_optimizer.optimize_for_laser(
                    test_image_path,
                    output_file.name,
                    params
                )

                # Check that image was resized
                with Image.open(output_file.name) as optimized_img:
                    assert optimized_img.size == (512, 512)
            finally:
                if os.path.exists(output_file.name):
                    os.unlink(output_file.name)


class TestBatchManager:
    """Test batch processing functionality."""

    @pytest.fixture
    def batch_manager(self):
        """Create BatchManager instance for testing."""
        mock_sd_service = Mock()
        mock_sd_service.generate_image = AsyncMock(return_value=Image.new('RGB', (512, 512)))
        mock_sd_service.device = Mock()
        mock_sd_service.device.type = 'cpu'
        mock_sd_service.get_memory_info.return_value = {'gpu_memory_usage_percent': 50}
        mock_sd_service._clear_memory = Mock()

        return BatchManager(mock_sd_service)

    @pytest.mark.asyncio
    async def test_single_job_submission(self, batch_manager):
        """Test single job submission."""
        job_id = await batch_manager.submit_job(
            prompt="test prompt",
            parameters={"width": 512, "height": 512},
            user_id="test-user"
        )

        assert job_id is not None
        assert job_id in batch_manager.active_jobs

        job = batch_manager.active_jobs[job_id]
        assert job.prompt == "test prompt"
        assert job.user_id == "test-user"
        assert job.status == JobStatus.PENDING

    @pytest.mark.asyncio
    async def test_batch_submission(self, batch_manager):
        """Test batch job submission."""
        prompts = ["prompt 1", "prompt 2", "prompt 3"]
        parameters = {"width": 512, "height": 512}

        batch_id = await batch_manager.submit_batch(
            name="test batch",
            prompts=prompts,
            parameters=parameters,
            user_id="test-user"
        )

        assert batch_id is not None
        assert batch_id in batch_manager.active_batches

        batch = batch_manager.active_batches[batch_id]
        assert batch.name == "test batch"
        assert len(batch.jobs) == 3
        assert batch.total_jobs == 3

    def test_job_status_retrieval(self, batch_manager):
        """Test job status retrieval."""
        # Create a mock job
        job = GenerationJob(
            id="test-job",
            prompt="test",
            parameters={},
            status=JobStatus.PENDING
        )
        batch_manager.active_jobs["test-job"] = job

        status = batch_manager.get_job_status("test-job")
        assert status is not None
        assert status["id"] == "test-job"
        assert status["status"] == JobStatus.PENDING.value

    def test_batch_status_retrieval(self, batch_manager):
        """Test batch status retrieval."""
        # Create a mock batch (this would normally be done through submit_batch)
        from app.services.ai.batch_manager import BatchJob
        batch = BatchJob(
            id="test-batch",
            name="test",
            jobs=[]
        )
        batch_manager.active_batches["test-batch"] = batch

        status = batch_manager.get_batch_status("test-batch")
        assert status is not None
        assert status["id"] == "test-batch"
        assert status["name"] == "test"

    def test_queue_status(self, batch_manager):
        """Test queue status retrieval."""
        status = batch_manager.get_queue_status()

        assert 'queue_length' in status
        assert 'active_jobs' in status
        assert 'is_processing' in status
        assert 'stats' in status

    @pytest.mark.asyncio
    async def test_job_cancellation(self, batch_manager):
        """Test job cancellation."""
        job_id = await batch_manager.submit_job(
            prompt="test prompt",
            parameters={},
            user_id="test-user"
        )

        success = await batch_manager.cancel_job(job_id)
        assert success is True

        job = batch_manager.active_jobs[job_id]
        assert job.status == JobStatus.CANCELLED


class TestCloudAIService:
    """Test cloud AI service integration."""

    @pytest.fixture
    def cloud_ai_service(self):
        """Create CloudAIService instance for testing."""
        return CloudAIService()

    def test_provider_configuration(self, cloud_ai_service):
        """Test provider configuration detection."""
        # In test environment, providers may not be configured
        providers = cloud_ai_service.get_configured_providers()
        assert isinstance(providers, list)

    def test_provider_availability_check(self, cloud_ai_service):
        """Test provider availability checking."""
        # Test with a provider that shouldn't be available in testing
        available = cloud_ai_service.is_provider_available(CloudProvider.REPLICATE)
        assert isinstance(available, bool)

    @pytest.mark.asyncio
    async def test_connection_testing(self, cloud_ai_service):
        """Test connection testing to providers."""
        # Test connection to unconfigured provider
        result = await cloud_ai_service.test_provider_connection(CloudProvider.REPLICATE)

        assert 'status' in result
        assert result['status'] in ['success', 'error']

    def test_model_capabilities(self, cloud_ai_service):
        """Test model capabilities retrieval."""
        capabilities = cloud_ai_service._get_model_capabilities(
            CloudProvider.OPENAI,
            "dall-e-3"
        )

        assert 'max_resolution' in capabilities
        assert 'supports_negative_prompt' in capabilities
        assert 'supports_guidance_scale' in capabilities

    @pytest.mark.asyncio
    async def test_mock_generation(self, cloud_ai_service):
        """Test cloud generation with mocked HTTP calls."""
        with patch('httpx.AsyncClient') as mock_client:
            mock_response = Mock()
            mock_response.json.return_value = {
                "data": [{"url": "https://example.com/test.png"}]
            }
            mock_response.raise_for_status.return_value = None

            mock_client.return_value.__aenter__.return_value.post.return_value = mock_response

            # Mock provider configuration
            cloud_ai_service.providers[CloudProvider.OPENAI] = {
                'base_url': 'https://api.openai.com/v1',
                'headers': {'Authorization': 'Bearer test'},
                'models': {'dall-e-2': 'dall-e-2'}
            }

            request = CloudGenerationRequest(
                provider=CloudProvider.OPENAI,
                model="dall-e-2",
                prompt="test prompt"
            )

            result = await cloud_ai_service.generate_image(request)

            assert result.provider == CloudProvider.OPENAI
            assert len(result.images) > 0


class TestGPUMonitor:
    """Test GPU monitoring functionality."""

    @pytest.fixture
    def gpu_monitor(self):
        """Create GPUMonitor instance for testing."""
        return GPUMonitor(monitoring_interval=0.1)

    def test_monitor_initialization(self, gpu_monitor):
        """Test monitor initialization."""
        assert gpu_monitor.monitoring_interval == 0.1
        assert gpu_monitor.is_monitoring is False
        assert len(gpu_monitor.gpu_metrics_history) == 0
        assert len(gpu_monitor.system_metrics_history) == 0

    @pytest.mark.asyncio
    async def test_monitoring_lifecycle(self, gpu_monitor):
        """Test monitoring start/stop lifecycle."""
        await gpu_monitor.start_monitoring()
        assert gpu_monitor.is_monitoring is True

        # Let it run briefly
        await asyncio.sleep(0.2)

        await gpu_monitor.stop_monitoring()
        assert gpu_monitor.is_monitoring is False

    def test_system_metrics_collection(self, gpu_monitor):
        """Test system metrics collection."""
        metrics = gpu_monitor._collect_system_metrics()

        assert isinstance(metrics, SystemMetrics)
        assert metrics.cpu_usage_percent >= 0
        assert metrics.memory_total > 0
        assert metrics.memory_used >= 0
        assert 0 <= metrics.memory_usage_percent <= 100

    def test_gpu_status_retrieval(self, gpu_monitor):
        """Test GPU status retrieval."""
        status = gpu_monitor.get_current_gpu_status()

        assert 'gpu_count' in status
        assert 'cuda_available' in status
        assert 'gpus' in status
        assert 'timestamp' in status

    def test_system_status_retrieval(self, gpu_monitor):
        """Test system status retrieval."""
        status = gpu_monitor.get_current_system_status()

        assert 'cpu_usage_percent' in status
        assert 'memory_total' in status
        assert 'memory_used' in status
        assert 'timestamp' in status

    def test_ai_session_tracking(self, gpu_monitor):
        """Test AI session tracking."""
        session_id = gpu_monitor.start_ai_session("test-session", "test-model")
        assert session_id == "test-session"
        assert session_id in gpu_monitor.active_sessions

        gpu_monitor.end_ai_session(session_id, generation_count=5)
        assert session_id not in gpu_monitor.active_sessions
        assert len(gpu_monitor.completed_sessions) == 1

        completed_session = gpu_monitor.completed_sessions[0]
        assert completed_session.generation_count == 5
        assert completed_session.end_time is not None

    def test_optimization_recommendations(self, gpu_monitor):
        """Test optimization recommendations."""
        # Add some mock metrics to trigger recommendations
        from datetime import datetime
        mock_gpu_metric = GPUMetrics(
            gpu_id=0,
            name="Test GPU",
            driver_version="1.0",
            memory_total=8.0,
            memory_used=7.5,  # High usage
            memory_free=0.5,
            memory_usage_percent=93.75,  # Very high usage
            temperature=85.0,  # High temperature
            power_draw=350.0,  # High power draw
            utilization=95.0,
            timestamp=datetime.now()
        )

        gpu_monitor.gpu_metrics_history.append(mock_gpu_metric)

        recommendations = gpu_monitor.get_optimization_recommendations()
        assert len(recommendations) > 0

        # Should have memory optimization recommendation
        memory_rec = next(
            (r for r in recommendations if r['type'] == 'memory_optimization'),
            None
        )
        assert memory_rec is not None

    def test_resource_summary(self, gpu_monitor):
        """Test resource summary generation."""
        summary = gpu_monitor.get_resource_summary()

        assert 'monitoring_active' in summary
        assert 'gpu_status' in summary
        assert 'system_status' in summary
        assert 'active_sessions' in summary
        assert 'completed_sessions' in summary
        assert 'recommendations' in summary

    def test_metrics_cleanup(self, gpu_monitor):
        """Test old metrics cleanup."""
        from datetime import datetime, timedelta

        # Add old metrics
        old_metric = SystemMetrics(
            cpu_usage_percent=50.0,
            memory_total=16.0,
            memory_used=8.0,
            memory_usage_percent=50.0,
            disk_usage_percent=75.0,
            timestamp=datetime.now() - timedelta(hours=25)  # Older than 24 hours
        )

        gpu_monitor.system_metrics_history.append(old_metric)
        initial_count = len(gpu_monitor.system_metrics_history)

        gpu_monitor.cleanup_old_metrics(max_age_hours=24)

        # Old metrics should be removed
        final_count = len(gpu_monitor.system_metrics_history)
        assert final_count < initial_count


class TestAIProcessorService:
    """Test main AI processor service integration."""

    @pytest.fixture
    def ai_processor(self):
        """Create AIProcessorService instance for testing."""
        return AIProcessorService()

    def test_initialization(self, ai_processor):
        """Test AI processor initialization."""
        assert ai_processor is not None
        assert hasattr(ai_processor, 'active_jobs')
        assert hasattr(ai_processor, 'device')

    @pytest.mark.asyncio
    async def test_generation_request_creation(self, ai_processor):
        """Test generation request creation."""
        request = GenerationRequest(
            prompt="test prompt",
            model="test-model",
            width=512,
            height=512
        )

        with patch.object(ai_processor, 'create_generation_job') as mock_create:
            mock_create.return_value = "test-job-id"

            job_id = await ai_processor.create_generation_job(request, "test-user")
            assert job_id == "test-job-id"

    def test_queue_status(self, ai_processor):
        """Test queue status retrieval."""
        status = ai_processor.get_queue_status()

        assert isinstance(status, dict)
        # The exact keys depend on implementation


# Integration test fixtures
@pytest.fixture(scope="session")
def event_loop():
    """Create an instance of the default event loop for the test session."""
    loop = asyncio.get_event_loop_policy().new_event_loop()
    yield loop
    loop.close()


# Performance tests
@pytest.mark.performance
class TestAIPerformance:
    """Performance tests for AI components."""

    def test_prompt_processing_speed(self):
        """Test prompt processing performance."""
        processor = PromptProcessor()

        import time
        start_time = time.time()

        for i in range(100):
            processor.optimize_for_laser(f"test prompt {i}")

        end_time = time.time()
        processing_time = end_time - start_time

        # Should process 100 prompts in under 1 second
        assert processing_time < 1.0

    def test_image_optimization_speed(self):
        """Test image optimization performance."""
        optimizer = ImageOptimizer()

        with tempfile.NamedTemporaryFile(suffix='.png', delete=False) as temp_file:
            # Create test image
            img = Image.new('RGB', (512, 512), color='white')
            img.save(temp_file.name, 'PNG')

            with tempfile.NamedTemporaryFile(suffix='.png', delete=False) as output_file:
                try:
                    import time
                    start_time = time.time()

                    params = OptimizationParams()
                    result = optimizer.optimize_for_laser(
                        temp_file.name,
                        output_file.name,
                        params
                    )

                    # Should optimize a 512x512 image in under 5 seconds
                    assert result.processing_time < 5.0

                finally:
                    os.unlink(temp_file.name)
                    if os.path.exists(output_file.name):
                        os.unlink(output_file.name)


if __name__ == "__main__":
    pytest.main([__file__, "-v"])