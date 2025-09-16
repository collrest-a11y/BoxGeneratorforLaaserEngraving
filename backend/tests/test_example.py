"""Example tests to verify pytest setup."""

import pytest
from fastapi.testclient import TestClient


def test_basic_math():
    """Test basic functionality to verify pytest is working."""
    assert 1 + 1 == 2
    assert 2 * 3 == 6


def test_string_operations():
    """Test string operations."""
    test_string = "Laser Engraving Suite"
    assert "Laser" in test_string
    assert test_string.lower() == "laser engraving suite"
    assert len(test_string) == 21


@pytest.mark.asyncio
async def test_async_operation():
    """Test async functionality."""
    async def async_add(a: int, b: int) -> int:
        return a + b

    result = await async_add(5, 3)
    assert result == 8


def test_with_sample_data(sample_user_data, sample_project_data):
    """Test using fixture data."""
    assert sample_user_data["email"] == "test@example.com"
    assert sample_project_data["name"] == "Test Box Project"
    assert sample_project_data["box_width"] == 100.0


@pytest.mark.unit
def test_unit_test_marker():
    """Example of a unit test with marker."""
    result = {"status": "success", "data": [1, 2, 3]}
    assert result["status"] == "success"
    assert len(result["data"]) == 3


@pytest.mark.integration
def test_integration_test_marker():
    """Example of an integration test with marker."""
    # This would normally test integration between components
    components = ["api", "database", "storage"]
    assert all(component in ["api", "database", "storage", "cache"] for component in components)


class TestProjectCalculations:
    """Test class for project-related calculations."""

    def test_box_volume_calculation(self):
        """Test box volume calculation."""
        width, height, depth = 10, 5, 8
        volume = width * height * depth
        assert volume == 400

    def test_material_usage_calculation(self):
        """Test material usage calculation."""
        # Simple calculation for testing
        box_dimensions = {"width": 100, "height": 50, "depth": 75}
        material_thickness = 3.0

        # Calculate surface area (simplified)
        surfaces = 6  # Number of surfaces
        total_area = (
            2 * (box_dimensions["width"] * box_dimensions["height"]) +
            2 * (box_dimensions["width"] * box_dimensions["depth"]) +
            2 * (box_dimensions["height"] * box_dimensions["depth"])
        )

        expected_area = 2 * (100 * 50) + 2 * (100 * 75) + 2 * (50 * 75)
        assert total_area == expected_area
        assert total_area == 32500