"""
Comprehensive test suite for AI Processing Pipeline & Optimization (Stream B).
Tests all components of the AI processing system including prompt optimization,
image generation, laser optimization, history management, and curation.
"""

import pytest
import asyncio
import tempfile
import numpy as np
from pathlib import Path
from PIL import Image
from datetime import datetime
from unittest.mock import Mock, patch, AsyncMock

from backend.app.services.ai_processor import (
    AIProcessorService,
    GenerationRequest,
    GenerationStatus,
    LaserOptimizationParams
)
from backend.app.services.ai_history import AIHistoryManager, GenerationHistoryEntry
from backend.app.services.ai_curator import AIImageCurator, CurationCriteria
from backend.app.services.ai.prompt_processor import PromptProcessor, LaserStyle
from backend.app.services.ai.image_optimizer import ImageOptimizer, OptimizationParams, OptimizationType
from backend.app.services.ai.batch_manager import BatchManager
from backend.app.services.ai.model_manager import ModelManager
from backend.app.core.exceptions import ProcessingError, AIProcessingError


@pytest.fixture
def sample_image():
    """Create a sample test image."""
    # Create a simple 512x512 test image
    img = Image.new('RGB', (512, 512), color='white')
    # Add some basic content for testing
    pixels = np.array(img)
    # Add a black rectangle in the center
    pixels[200:300, 200:300] = [0, 0, 0]
    # Add some edges
    pixels[100:150, 100:400] = [0, 0, 0]
    pixels[350:400, 100:400] = [0, 0, 0]

    return Image.fromarray(pixels)


@pytest.fixture
def temp_image_file(sample_image):
    """Create a temporary image file."""
    with tempfile.NamedTemporaryFile(suffix='.png', delete=False) as tmp:
        sample_image.save(tmp.name, 'PNG')
        yield tmp.name

    # Cleanup
    Path(tmp.name).unlink(missing_ok=True)


@pytest.fixture
def ai_processor():
    """Initialize AI processor service."""
    return AIProcessorService()


@pytest.fixture
def prompt_processor():
    """Initialize prompt processor."""
    return PromptProcessor()


@pytest.fixture
def image_optimizer():
    """Initialize image optimizer."""
    return ImageOptimizer()


@pytest.fixture
def ai_history_manager():
    """Initialize AI history manager with temporary database."""
    with tempfile.TemporaryDirectory() as temp_dir:
        # Mock the settings to use temp directory
        with patch('backend.app.services.ai_history.settings') as mock_settings:
            mock_settings.DATA_DIR = temp_dir
            manager = AIHistoryManager()
            yield manager


@pytest.fixture
def ai_curator():
    """Initialize AI image curator."""
    return AIImageCurator()


class TestPromptProcessor:
    """Test prompt processing and optimization."""

    def test_optimize_for_laser_basic(self, prompt_processor):
        """Test basic laser prompt optimization."""
        prompt = "a simple drawing of a cat"
        optimized, negative = prompt_processor.optimize_for_laser(prompt)

        assert optimized != prompt
        assert "high contrast" in optimized or "clean lines" in optimized
        assert len(negative) > 0
        assert "photorealistic" in negative

    def test_style_detection(self, prompt_processor):
        """Test automatic style detection."""
        test_cases = [
            ("silhouette of a tree", LaserStyle.SILHOUETTE),
            ("line art drawing of a house", LaserStyle.LINE_ART),
            ("halftone pattern design", LaserStyle.HALFTONE),
            ("detailed engraving pattern", LaserStyle.DETAILED_ENGRAVING),
            ("simple logo design", LaserStyle.SIMPLE_LOGO),
        ]

        for prompt, expected_style in test_cases:
            detected_style = prompt_processor._detect_style(prompt)
            assert detected_style == expected_style

    def test_generate_variations(self, prompt_processor):
        """Test prompt variation generation."""
        base_prompt = "geometric pattern"
        variations = prompt_processor.generate_variations(base_prompt, count=3)

        assert len(variations) == 3
        assert all('prompt' in var for var in variations)
        assert all('negative_prompt' in var for var in variations)
        assert all('style' in var for var in variations)

        # Each variation should be different
        prompts = [var['prompt'] for var in variations]
        assert len(set(prompts)) == len(prompts)

    def test_prompt_safety_validation(self, prompt_processor):
        """Test prompt safety validation."""
        safe_prompt = "beautiful landscape design"
        is_safe, warnings = prompt_processor.validate_prompt_safety(safe_prompt)
        assert is_safe
        assert len(warnings) == 0

        # Test with potentially unsafe content
        unsafe_prompt = "photorealistic detailed texture"
        is_safe, warnings = prompt_processor.validate_prompt_safety(unsafe_prompt)
        assert len(warnings) > 0

    def test_style_recommendations(self, prompt_processor):
        """Test style recommendation system."""
        description = "I want to create a simple icon for my business logo"
        recommendations = prompt_processor.get_style_recommendations(description)

        assert len(recommendations) > 0
        assert any(rec['style'] == 'simple_logo' for rec in recommendations)


class TestImageOptimizer:
    """Test image optimization for laser processing."""

    def test_basic_optimization(self, image_optimizer, temp_image_file):
        """Test basic laser optimization."""
        with tempfile.NamedTemporaryFile(suffix='.png', delete=False) as output_file:
            params = OptimizationParams(
                optimization_type=OptimizationType.LINE_ART,
                contrast_boost=1.5,
                edge_enhancement=True
            )

            result = image_optimizer.optimize_for_laser(
                temp_image_file,
                output_file.name,
                params
            )

            assert Path(output_file.name).exists()
            assert result.processing_time > 0
            assert 0 <= result.quality_score <= 1

            # Cleanup
            Path(output_file.name).unlink(missing_ok=True)

    def test_optimization_types(self, image_optimizer, temp_image_file):
        """Test different optimization types."""
        optimization_types = [
            OptimizationType.LINE_ART,
            OptimizationType.SILHOUETTE,
            OptimizationType.ENGRAVING,
            OptimizationType.CUTTING
        ]

        for opt_type in optimization_types:
            with tempfile.NamedTemporaryFile(suffix='.png', delete=False) as output_file:
                params = OptimizationParams(optimization_type=opt_type)

                result = image_optimizer.optimize_for_laser(
                    temp_image_file,
                    output_file.name,
                    params
                )

                assert Path(output_file.name).exists()
                assert result.optimization_type == opt_type

                # Cleanup
                Path(output_file.name).unlink(missing_ok=True)

    def test_auto_optimization_detection(self, image_optimizer, sample_image):
        """Test automatic optimization type detection."""
        # Create different types of test images
        test_cases = [
            (self._create_silhouette_image(), OptimizationType.SILHOUETTE),
            (self._create_line_art_image(), OptimizationType.LINE_ART),
            (self._create_detailed_image(), OptimizationType.ENGRAVING)
        ]

        for test_img, expected_type in test_cases:
            detected_type = image_optimizer._detect_optimization_type(test_img)
            # AUTO detection should work reasonably well
            assert detected_type in [expected_type, OptimizationType.LINE_ART]  # Line art is fallback

    def test_artistic_style_transfer(self, image_optimizer, sample_image):
        """Test artistic style transfer."""
        styles = ['sketch', 'woodcut', 'crosshatch']

        for style in styles:
            result = image_optimizer.apply_artistic_style_transfer(sample_image, style)
            assert isinstance(result, Image.Image)
            assert result.size == sample_image.size

    def test_image_validation(self, image_optimizer, temp_image_file):
        """Test image validation."""
        # Valid image
        assert image_optimizer.validate_image(temp_image_file)

        # Invalid path
        assert not image_optimizer.validate_image("/nonexistent/path.png")

    @staticmethod
    def _create_silhouette_image():
        """Create a silhouette-like test image."""
        img = np.ones((100, 100), dtype=np.uint8) * 255
        img[20:80, 20:80] = 0  # Large black area
        return Image.fromarray(img)

    @staticmethod
    def _create_line_art_image():
        """Create a line art-like test image."""
        img = np.ones((100, 100), dtype=np.uint8) * 255
        # Add some lines
        img[20, :] = 0
        img[:, 20] = 0
        img[80, :] = 0
        img[:, 80] = 0
        return Image.fromarray(img)

    @staticmethod
    def _create_detailed_image():
        """Create a detailed test image."""
        img = np.random.randint(0, 256, (100, 100), dtype=np.uint8)
        return Image.fromarray(img)


class TestAIProcessor:
    """Test main AI processor service."""

    @pytest.mark.asyncio
    async def test_prompt_optimization(self, ai_processor):
        """Test prompt optimization through AI processor."""
        prompt = "simple cat drawing"
        optimized, negative = await ai_processor.optimize_prompt_for_laser(prompt)

        assert optimized != prompt
        assert len(optimized) > len(prompt)
        assert len(negative) > 0

    @pytest.mark.asyncio
    async def test_generation_job_creation(self, ai_processor):
        """Test AI generation job creation."""
        request = GenerationRequest(
            prompt="test prompt",
            width=512,
            height=512,
            num_inference_steps=10
        )

        job_id = await ai_processor.create_generation_job(request, user_id="test_user")

        assert job_id is not None
        assert len(job_id) > 0

        # Check job status
        job = await ai_processor.get_job_status(job_id)
        assert job is not None
        assert job.status == GenerationStatus.PENDING

    @pytest.mark.asyncio
    async def test_laser_optimization_integration(self, ai_processor, temp_image_file):
        """Test laser optimization through AI processor."""
        with tempfile.NamedTemporaryFile(suffix='.png', delete=False) as output_file:
            params = LaserOptimizationParams()

            metadata = await ai_processor.optimize_for_laser_cutting(
                temp_image_file,
                output_file.name,
                params
            )

            assert Path(output_file.name).exists()
            assert metadata is not None

            # Cleanup
            Path(output_file.name).unlink(missing_ok=True)

    @pytest.mark.asyncio
    async def test_batch_job_creation(self, ai_processor):
        """Test batch job creation."""
        prompts = ["test prompt 1", "test prompt 2", "test prompt 3"]
        base_request = GenerationRequest(prompt="", width=256, height=256)

        job_ids = await ai_processor.create_batch_job(prompts, base_request, "test_user")

        assert len(job_ids) == len(prompts)
        assert all(isinstance(job_id, str) for job_id in job_ids)

    def test_available_models(self, ai_processor):
        """Test getting available AI models."""
        models = ai_processor.get_available_models()
        assert len(models) > 0
        assert all('id' in model for model in models)
        assert all('name' in model for model in models)

    def test_prompt_templates(self, ai_processor):
        """Test prompt template retrieval."""
        templates = ai_processor.get_prompt_templates()
        assert len(templates) > 0
        assert isinstance(templates, dict)


class TestAIHistoryManager:
    """Test AI generation history management."""

    @pytest.mark.asyncio
    async def test_add_generation(self, ai_history_manager):
        """Test adding generation to history."""
        entry_id = await ai_history_manager.add_generation(
            user_id="test_user",
            prompt="test prompt",
            model_id="test_model",
            parameters={"width": 512, "height": 512},
            image_paths=["/path/to/image.png"],
            quality_score=0.8,
            generation_time=15.5,
            laser_type="engraving",
            material_type="wood"
        )

        assert entry_id is not None
        assert len(entry_id) > 0

    @pytest.mark.asyncio
    async def test_get_user_history(self, ai_history_manager):
        """Test retrieving user history."""
        # Add some test entries
        for i in range(5):
            await ai_history_manager.add_generation(
                user_id="test_user",
                prompt=f"test prompt {i}",
                model_id="test_model",
                parameters={"width": 512, "height": 512},
                image_paths=[f"/path/to/image{i}.png"],
                quality_score=0.7 + i * 0.05,
                generation_time=10.0 + i,
                laser_type="engraving",
                material_type="wood"
            )

        history = await ai_history_manager.get_user_history("test_user", limit=3)

        assert len(history) == 3
        assert all(isinstance(entry, GenerationHistoryEntry) for entry in history)
        assert all(entry.user_id == "test_user" for entry in history)

    @pytest.mark.asyncio
    async def test_search_history(self, ai_history_manager):
        """Test history search functionality."""
        # Add test entry
        await ai_history_manager.add_generation(
            user_id="test_user",
            prompt="cat drawing laser engraving",
            model_id="test_model",
            parameters={},
            image_paths=["/path/to/cat.png"],
            quality_score=0.8,
            generation_time=15.0
        )

        results = await ai_history_manager.search_history("test_user", "cat")

        assert len(results) > 0
        assert any("cat" in entry.prompt.lower() for entry in results)

    @pytest.mark.asyncio
    async def test_update_entry(self, ai_history_manager):
        """Test updating history entries."""
        entry_id = await ai_history_manager.add_generation(
            user_id="test_user",
            prompt="test prompt",
            model_id="test_model",
            parameters={},
            image_paths=["/test.png"],
            quality_score=0.5,
            generation_time=10.0
        )

        success = await ai_history_manager.update_entry(
            entry_id,
            "test_user",
            {"rating": 5, "is_favorite": True, "notes": "Great result!"}
        )

        assert success

    @pytest.mark.asyncio
    async def test_user_stats(self, ai_history_manager):
        """Test user statistics generation."""
        # Add multiple entries
        for i in range(10):
            await ai_history_manager.add_generation(
                user_id="test_user",
                prompt=f"prompt {i}",
                model_id=f"model_{i % 3}",
                parameters={},
                image_paths=[f"/test{i}.png"],
                quality_score=0.5 + i * 0.05,
                generation_time=10.0 + i,
                laser_type="engraving" if i % 2 == 0 else "cutting"
            )

        stats = await ai_history_manager.get_user_stats("test_user")

        assert stats.total_generations == 10
        assert stats.successful_generations > 0
        assert stats.average_quality_score > 0
        assert len(stats.favorite_models) > 0
        assert len(stats.popular_styles) > 0


class TestAIImageCurator:
    """Test AI image curation and ranking."""

    @pytest.mark.asyncio
    async def test_image_curation(self, ai_curator, temp_image_file):
        """Test basic image curation."""
        # Create multiple test images
        test_images = [temp_image_file]

        # Add more test images
        for i in range(2):
            img = Image.new('RGB', (256, 256), color=(i * 50, i * 50, i * 50))
            with tempfile.NamedTemporaryFile(suffix='.png', delete=False) as tmp:
                img.save(tmp.name, 'PNG')
                test_images.append(tmp.name)

        try:
            results = await ai_curator.curate_images(
                test_images,
                prompt="test image",
                laser_type="engraving",
                material_type="wood"
            )

            assert len(results) == len(test_images)
            assert all(result.rank > 0 for result in results)
            assert all(0 <= result.suitability_score <= 1 for result in results)

            # Results should be sorted by rank
            ranks = [result.rank for result in results]
            assert ranks == sorted(ranks)

        finally:
            # Cleanup temporary files
            for img_path in test_images[1:]:  # Skip the first one (fixture handles it)
                Path(img_path).unlink(missing_ok=True)

    @pytest.mark.asyncio
    async def test_quality_assessment(self, ai_curator, sample_image):
        """Test image quality assessment."""
        with tempfile.NamedTemporaryFile(suffix='.png', delete=False) as tmp:
            sample_image.save(tmp.name, 'PNG')

            try:
                metrics = await ai_curator._assess_image_quality(tmp.name)

                assert 0 <= metrics.sharpness_score <= 1
                assert 0 <= metrics.contrast_score <= 1
                assert 0 <= metrics.edge_density <= 1
                assert 0 <= metrics.noise_level <= 1
                assert 0 <= metrics.composition_score <= 1
                assert 0 <= metrics.laser_compatibility <= 1
                assert 0 <= metrics.overall_score <= 1

            finally:
                Path(tmp.name).unlink(missing_ok=True)

    @pytest.mark.asyncio
    async def test_best_selection(self, ai_curator):
        """Test selecting best images from curation results."""
        from backend.app.services.ai_curator import CurationResult, QualityMetrics

        # Create mock curation results
        results = []
        for i in range(5):
            metrics = QualityMetrics(
                sharpness_score=0.5 + i * 0.1,
                contrast_score=0.6 + i * 0.05,
                edge_density=0.3,
                noise_level=0.8,
                composition_score=0.7,
                laser_compatibility=0.5 + i * 0.1,
                overall_score=0.6 + i * 0.08
            )

            result = CurationResult(
                image_path=f"/test{i}.png",
                rank=i + 1,
                quality_metrics=metrics,
                suitability_score=0.5 + i * 0.1,
                reasons=[f"Reason {i}"],
                recommendations=[f"Recommendation {i}"]
            )
            results.append(result)

        best_results = await ai_curator.select_best_images(results, count=3)

        assert len(best_results) == 3
        assert all(result.rank <= 3 for result in best_results)

    @pytest.mark.asyncio
    async def test_diversity_selection(self, ai_curator):
        """Test diverse image selection."""
        from backend.app.services.ai_curator import CurationResult, QualityMetrics

        # Create mock results with different characteristics
        results = []
        for i in range(5):
            metrics = QualityMetrics(
                sharpness_score=0.3 + i * 0.15,  # Vary characteristics
                contrast_score=0.8 - i * 0.1,
                edge_density=0.2 + i * 0.1,
                noise_level=0.9 - i * 0.1,
                composition_score=0.5 + (i % 2) * 0.3,
                laser_compatibility=0.4 + i * 0.1,
                overall_score=0.6
            )

            result = CurationResult(
                image_path=f"/test{i}.png",
                rank=i + 1,
                quality_metrics=metrics,
                suitability_score=0.8 - i * 0.05,  # Best first
                reasons=[],
                recommendations=[]
            )
            results.append(result)

        diverse_results = await ai_curator.get_diversity_selection(results, count=3)

        assert len(diverse_results) == 3
        # Should include the best result
        assert diverse_results[0].rank == 1


class TestIntegrationWorkflow:
    """Test complete AI processing workflow integration."""

    @pytest.mark.asyncio
    async def test_end_to_end_workflow(self, ai_processor, ai_history_manager, ai_curator):
        """Test complete workflow from prompt to curated results."""

        # Step 1: Create generation job
        request = GenerationRequest(
            prompt="simple geometric pattern for laser cutting",
            width=256,
            height=256,
            num_inference_steps=5,  # Fast for testing
            laser_type="cutting",
            material_type="wood",
            optimize_for_laser=True
        )

        job_id = await ai_processor.create_generation_job(request, "test_user")
        assert job_id is not None

        # Step 2: Simulate generation completion with mock images
        test_images = []
        for i in range(3):
            img = Image.new('RGB', (256, 256), color=(i * 80, i * 80, i * 80))
            with tempfile.NamedTemporaryFile(suffix='.png', delete=False) as tmp:
                img.save(tmp.name, 'PNG')
                test_images.append(tmp.name)

        try:
            # Step 3: Add to history
            history_id = await ai_history_manager.add_generation(
                user_id="test_user",
                prompt=request.prompt,
                model_id="test_model",
                parameters={"width": request.width, "height": request.height},
                image_paths=test_images,
                quality_score=0.75,
                generation_time=20.0,
                laser_type=request.laser_type,
                material_type=request.material_type
            )

            assert history_id is not None

            # Step 4: Curate results
            curation_results = await ai_curator.curate_images(
                test_images,
                request.prompt,
                request.laser_type,
                request.material_type
            )

            assert len(curation_results) == len(test_images)
            assert all(result.suitability_score > 0 for result in curation_results)

            # Step 5: Select best results
            best_results = await ai_curator.select_best_images(curation_results, count=2)
            assert len(best_results) == 2

        finally:
            # Cleanup
            for img_path in test_images:
                Path(img_path).unlink(missing_ok=True)

    @pytest.mark.asyncio
    async def test_error_handling(self, ai_processor):
        """Test error handling in AI processing pipeline."""
        # Test invalid generation request
        with pytest.raises(ProcessingError):
            await ai_processor.optimize_for_laser_cutting(
                "/nonexistent/path.png",
                "/output/path.png",
                LaserOptimizationParams()
            )

    @pytest.mark.asyncio
    async def test_concurrent_processing(self, ai_processor):
        """Test concurrent job processing."""
        # Create multiple jobs concurrently
        tasks = []
        for i in range(3):
            request = GenerationRequest(
                prompt=f"test prompt {i}",
                width=128,
                height=128
            )
            task = ai_processor.create_generation_job(request, f"user_{i}")
            tasks.append(task)

        job_ids = await asyncio.gather(*tasks)

        assert len(job_ids) == 3
        assert all(job_id is not None for job_id in job_ids)
        assert len(set(job_ids)) == 3  # All unique


@pytest.mark.performance
class TestPerformanceMetrics:
    """Test performance characteristics of AI processing pipeline."""

    @pytest.mark.asyncio
    async def test_optimization_performance(self, image_optimizer, sample_image):
        """Test image optimization performance."""
        import time

        with tempfile.NamedTemporaryFile(suffix='.png', delete=False) as input_file:
            with tempfile.NamedTemporaryFile(suffix='.png', delete=False) as output_file:
                sample_image.save(input_file.name, 'PNG')

                params = OptimizationParams(optimization_type=OptimizationType.LINE_ART)

                start_time = time.time()
                result = image_optimizer.optimize_for_laser(
                    input_file.name,
                    output_file.name,
                    params
                )
                end_time = time.time()

                # Should complete within reasonable time
                assert end_time - start_time < 10.0  # 10 seconds max
                assert result.processing_time > 0

                # Cleanup
                Path(input_file.name).unlink(missing_ok=True)
                Path(output_file.name).unlink(missing_ok=True)

    @pytest.mark.asyncio
    async def test_history_query_performance(self, ai_history_manager):
        """Test history query performance with large dataset."""
        # Add many entries
        for i in range(100):
            await ai_history_manager.add_generation(
                user_id="perf_test_user",
                prompt=f"performance test prompt {i}",
                model_id=f"model_{i % 5}",
                parameters={},
                image_paths=[f"/test{i}.png"],
                quality_score=0.5,
                generation_time=10.0
            )

        import time

        start_time = time.time()
        history = await ai_history_manager.get_user_history("perf_test_user", limit=50)
        end_time = time.time()

        assert len(history) == 50
        assert end_time - start_time < 1.0  # Should be fast


if __name__ == "__main__":
    # Run specific test categories
    pytest.main([
        __file__,
        "-v",
        "--tb=short",
        "-m", "not performance"  # Exclude performance tests by default
    ])