"""
Tests for box generation API endpoints.
"""
import pytest
from unittest.mock import AsyncMock, Mock, patch
from fastapi.testclient import TestClient
from httpx import ASGITransport, AsyncClient

from app.main import app
from app.models.box import BoxDesign, BoxTemplate
from app.schemas.box import JointType, BoxUnit


class TestBoxAPI:
    """Test cases for box generation API endpoints."""

    def setup_method(self):
        """Set up test fixtures."""
        self.client = TestClient(app)

    @pytest.fixture
    def mock_current_user(self):
        """Mock current user for authentication."""
        mock_user = Mock()
        mock_user.id = 1
        mock_user.email = "test@example.com"
        return mock_user

    @pytest.fixture
    def box_design_data(self):
        """Sample box design data."""
        return {
            "name": "Test Box",
            "description": "A test box design",
            "length": 100,
            "width": 80,
            "height": 60,
            "thickness": 3,
            "unit": "mm",
            "joint_type": "finger",
            "kerf_width": 0.1,
            "margin": 5.0,
        }

    @pytest.fixture
    def box_template_data(self):
        """Sample box template data."""
        return {
            "name": "Test Template",
            "description": "A test template",
            "category": "basic",
            "parameters": {
                "length": {"default": 100, "min": 20, "max": 500},
                "width": {"default": 80, "min": 20, "max": 500},
                "height": {"default": 60, "min": 10, "max": 300},
                "thickness": {"default": 3, "min": 1, "max": 20},
            },
            "joint_config": {
                "type": "finger",
                "finger_width": "auto",
                "kerf_width": 0.1,
                "margin": 5,
            },
            "is_public": True,
        }

    def test_generate_box_success(self, box_design_data):
        """Test successful box generation."""
        generation_request = {
            **box_design_data,
            "export_format": ["svg"],
            "optimization_level": 1,
        }

        with patch("app.api.v1.boxes.BoxGeneratorService") as mock_service_class:
            mock_service = mock_service_class.return_value
            mock_service.generate_box.return_value = {
                "success": True,
                "svg_content": "<svg>test</svg>",
                "panels": [],
                "cut_stats": {},
                "warnings": [],
            }

            with patch("app.auth.dependencies.CurrentUser", return_value=Mock(id=1)):
                response = self.client.post(
                    "/api/v1/boxes/generate",
                    json=generation_request,
                    headers={"Authorization": "Bearer test-token"}
                )

            assert response.status_code == 200
            data = response.json()
            assert data["success"] is True
            assert "svg_content" in data

    def test_generate_box_validation_error(self, box_design_data):
        """Test box generation with validation errors."""
        # Invalid dimensions
        generation_request = {
            **box_design_data,
            "length": 5,  # Too small
            "width": 5,   # Too small
        }

        with patch("app.api.v1.boxes.BoxGeneratorService") as mock_service_class:
            mock_service = mock_service_class.return_value
            mock_service.generate_box.return_value = {
                "success": False,
                "errors": ["Length must be at least 10mm", "Width must be at least 10mm"],
                "warnings": [],
            }

            with patch("app.auth.dependencies.CurrentUser", return_value=Mock(id=1)):
                response = self.client.post(
                    "/api/v1/boxes/generate",
                    json=generation_request,
                    headers={"Authorization": "Bearer test-token"}
                )

            assert response.status_code == 200
            data = response.json()
            assert data["success"] is False
            assert len(data["errors"]) > 0

    def test_validate_box_parameters(self, box_design_data):
        """Test box parameter validation endpoint."""
        validation_request = {
            "length": box_design_data["length"],
            "width": box_design_data["width"],
            "height": box_design_data["height"],
            "thickness": box_design_data["thickness"],
            "unit": box_design_data["unit"],
            "joint_type": box_design_data["joint_type"],
            "kerf_width": box_design_data["kerf_width"],
            "margin": box_design_data["margin"],
        }

        with patch("app.api.v1.boxes.BoxGeneratorService") as mock_service_class:
            mock_service = mock_service_class.return_value
            mock_service.validate_parameters.return_value = {
                "is_valid": True,
                "errors": [],
                "warnings": [],
                "estimated_material": {"area_mm2": 50000},
                "estimated_cut_time": 15.5,
            }

            with patch("app.auth.dependencies.CurrentUser", return_value=Mock(id=1)):
                response = self.client.post(
                    "/api/v1/boxes/validate",
                    json=validation_request,
                    headers={"Authorization": "Bearer test-token"}
                )

            assert response.status_code == 200
            data = response.json()
            assert data["is_valid"] is True
            assert "estimated_material" in data

    def test_generate_box_preview(self, box_design_data):
        """Test box preview generation."""
        preview_request = {
            **box_design_data,
            "include_3d_data": True,
            "preview_quality": 1,
        }

        with patch("app.api.v1.boxes.BoxGeneratorService") as mock_service_class:
            mock_service = mock_service_class.return_value
            mock_service.generate_preview.return_value = {
                "preview_svg": "<svg>preview</svg>",
                "mesh_data": {"vertices": [], "faces": []},
                "dimensions_summary": {
                    "interior_length": 100,
                    "interior_width": 80,
                    "interior_height": 60,
                },
                "material_usage": {"total_area": 50000, "panel_count": 6},
            }

            with patch("app.auth.dependencies.CurrentUser", return_value=Mock(id=1)):
                response = self.client.post(
                    "/api/v1/boxes/preview",
                    json=preview_request,
                    headers={"Authorization": "Bearer test-token"}
                )

            assert response.status_code == 200
            data = response.json()
            assert "preview_svg" in data
            assert "mesh_data" in data
            assert "dimensions_summary" in data

    def test_list_templates_public(self):
        """Test listing public templates."""
        with patch("app.api.v1.boxes.BoxTemplateService") as mock_service_class:
            mock_service = mock_service_class.return_value
            mock_templates = [
                BoxTemplate(
                    id=1,
                    name="Basic Box",
                    category="basic",
                    is_public=True,
                    parameters={},
                    joint_config={},
                ),
                BoxTemplate(
                    id=2,
                    name="Storage Box",
                    category="storage",
                    is_public=True,
                    parameters={},
                    joint_config={},
                ),
            ]
            mock_service.get_public_templates = AsyncMock(return_value=mock_templates)

            response = self.client.get("/api/v1/boxes/templates")

            assert response.status_code == 200
            data = response.json()
            assert len(data) == 2
            assert data[0]["name"] == "Basic Box"
            assert data[1]["name"] == "Storage Box"

    def test_get_template_by_id(self):
        """Test getting a specific template."""
        mock_template = BoxTemplate(
            id=1,
            name="Test Template",
            description="Test description",
            category="test",
            parameters={"length": {"default": 100}},
            joint_config={"type": "finger"},
            is_public=True,
        )

        with patch("app.api.v1.boxes.BoxTemplateService") as mock_service_class:
            mock_service = mock_service_class.return_value
            mock_service.get_template = AsyncMock(return_value=mock_template)

            response = self.client.get("/api/v1/boxes/templates/1")

            assert response.status_code == 200
            data = response.json()
            assert data["id"] == 1
            assert data["name"] == "Test Template"

    def test_get_template_not_found(self):
        """Test getting non-existent template."""
        with patch("app.api.v1.boxes.BoxTemplateService") as mock_service_class:
            mock_service = mock_service_class.return_value
            mock_service.get_template = AsyncMock(return_value=None)

            response = self.client.get("/api/v1/boxes/templates/999")

            assert response.status_code == 404

    def test_create_template(self, box_template_data, mock_current_user):
        """Test creating a new template."""
        mock_template = BoxTemplate(
            id=1,
            name=box_template_data["name"],
            description=box_template_data["description"],
            category=box_template_data["category"],
            parameters=box_template_data["parameters"],
            joint_config=box_template_data["joint_config"],
            is_public=box_template_data["is_public"],
            created_by_id=1,
        )

        with patch("app.api.v1.boxes.BoxTemplateService") as mock_service_class:
            mock_service = mock_service_class.return_value
            mock_service.create_template = AsyncMock(return_value=mock_template)

            with patch("app.auth.dependencies.CurrentUser", return_value=mock_current_user):
                response = self.client.post(
                    "/api/v1/boxes/templates",
                    json=box_template_data,
                    headers={"Authorization": "Bearer test-token"}
                )

            assert response.status_code == 201
            data = response.json()
            assert data["name"] == box_template_data["name"]

    def test_apply_template(self):
        """Test applying a template."""
        expected_result = {
            "template_id": 1,
            "template_name": "Basic Box",
            "parameters": {
                "length": 150,  # Custom override
                "width": 80,    # Default
                "height": 60,   # Default
            },
            "joint_config": {"type": "finger"},
        }

        with patch("app.api.v1.boxes.BoxTemplateService") as mock_service_class:
            mock_service = mock_service_class.return_value
            mock_service.apply_template_to_design = AsyncMock(return_value=expected_result)

            custom_params = {"length": 150}
            response = self.client.post(
                "/api/v1/boxes/templates/1/apply",
                json=custom_params
            )

            assert response.status_code == 200
            data = response.json()
            assert data["template_id"] == 1
            assert data["parameters"]["length"] == 150

    def test_export_template(self):
        """Test exporting a template."""
        export_data = {
            "name": "Basic Box",
            "description": "Simple box",
            "category": "basic",
            "parameters": {"length": {"default": 100}},
            "joint_config": {"type": "finger"},
            "version": "1.0",
            "exported_at": "2024-01-01T12:00:00",
        }

        with patch("app.api.v1.boxes.BoxTemplateService") as mock_service_class:
            mock_service = mock_service_class.return_value
            mock_service.export_template = AsyncMock(return_value=export_data)

            response = self.client.get("/api/v1/boxes/templates/1/export")

            assert response.status_code == 200
            data = response.json()
            assert data["name"] == "Basic Box"
            assert data["version"] == "1.0"

    def test_import_template(self, mock_current_user):
        """Test importing a template."""
        import_data = {
            "name": "Imported Box",
            "parameters": {"length": {"default": 120}},
            "joint_config": {"type": "dado"},
        }

        mock_template = BoxTemplate(
            id=1,
            name="Imported Box",
            parameters=import_data["parameters"],
            joint_config=import_data["joint_config"],
            created_by_id=1,
        )

        with patch("app.api.v1.boxes.BoxTemplateService") as mock_service_class:
            mock_service = mock_service_class.return_value
            mock_service.import_template = AsyncMock(return_value=mock_template)

            with patch("app.auth.dependencies.CurrentUser", return_value=mock_current_user):
                response = self.client.post(
                    "/api/v1/boxes/templates/import",
                    json=import_data,
                    headers={"Authorization": "Bearer test-token"}
                )

            assert response.status_code == 200
            data = response.json()
            assert data["name"] == "Imported Box"

    def test_get_template_categories(self):
        """Test getting template categories."""
        categories = [
            {"name": "basic", "display_name": "Basic Boxes", "count": 5},
            {"name": "storage", "display_name": "Storage", "count": 3},
        ]

        with patch("app.api.v1.boxes.BoxTemplateService") as mock_service_class:
            mock_service = mock_service_class.return_value
            mock_service.get_template_categories = AsyncMock(return_value=categories)

            response = self.client.get("/api/v1/boxes/templates/categories")

            assert response.status_code == 200
            data = response.json()
            assert len(data) == 2
            assert data[0]["name"] == "basic"
            assert data[0]["count"] == 5

    def test_unauthorized_access(self):
        """Test API access without authentication."""
        response = self.client.post("/api/v1/boxes/generate", json={})
        # This would return 401 or 403 depending on auth implementation
        # For now, just check it's not 200
        assert response.status_code != 200

    @pytest.mark.parametrize("joint_type", ["finger", "dado", "rabbet", "butt"])
    def test_different_joint_types(self, joint_type, box_design_data):
        """Test generation with different joint types."""
        generation_request = {
            **box_design_data,
            "joint_type": joint_type,
        }

        with patch("app.api.v1.boxes.BoxGeneratorService") as mock_service_class:
            mock_service = mock_service_class.return_value
            mock_service.generate_box.return_value = {
                "success": True,
                "svg_content": f"<svg>{joint_type}</svg>",
                "panels": [],
                "cut_stats": {},
                "warnings": [],
            }

            with patch("app.auth.dependencies.CurrentUser", return_value=Mock(id=1)):
                response = self.client.post(
                    "/api/v1/boxes/generate",
                    json=generation_request,
                    headers={"Authorization": "Bearer test-token"}
                )

            assert response.status_code == 200
            data = response.json()
            assert data["success"] is True

    @pytest.mark.parametrize("unit", ["mm", "cm", "inch"])
    def test_different_units(self, unit, box_design_data):
        """Test generation with different units."""
        generation_request = {
            **box_design_data,
            "unit": unit,
        }

        with patch("app.api.v1.boxes.BoxGeneratorService") as mock_service_class:
            mock_service = mock_service_class.return_value
            mock_service.generate_box.return_value = {
                "success": True,
                "svg_content": f"<svg>{unit}</svg>",
                "panels": [],
                "cut_stats": {},
                "warnings": [],
            }

            with patch("app.auth.dependencies.CurrentUser", return_value=Mock(id=1)):
                response = self.client.post(
                    "/api/v1/boxes/generate",
                    json=generation_request,
                    headers={"Authorization": "Bearer test-token"}
                )

            assert response.status_code == 200
            data = response.json()
            assert data["success"] is True

    def test_filter_templates_by_category(self):
        """Test filtering templates by category."""
        mock_templates = [
            BoxTemplate(id=1, name="Storage Box", category="storage", is_public=True),
        ]

        with patch("app.api.v1.boxes.BoxTemplateService") as mock_service_class:
            mock_service = mock_service_class.return_value
            mock_service.get_public_templates = AsyncMock(return_value=mock_templates)

            response = self.client.get("/api/v1/boxes/templates?category=storage")

            assert response.status_code == 200
            data = response.json()
            assert len(data) == 1
            assert data[0]["category"] == "storage"

    def test_search_templates(self):
        """Test searching templates by name/description."""
        mock_templates = [
            BoxTemplate(id=1, name="Jewelry Box", description="For jewelry", is_public=True),
        ]

        with patch("app.api.v1.boxes.BoxTemplateService") as mock_service_class:
            mock_service = mock_service_class.return_value
            mock_service.get_public_templates = AsyncMock(return_value=mock_templates)

            response = self.client.get("/api/v1/boxes/templates?search=jewelry")

            assert response.status_code == 200
            data = response.json()
            assert len(data) == 1
            assert "jewelry" in data[0]["name"].lower()

    def test_pagination_templates(self):
        """Test template pagination."""
        mock_templates = [BoxTemplate(id=i, name=f"Box {i}", is_public=True) for i in range(1, 11)]

        with patch("app.api.v1.boxes.BoxTemplateService") as mock_service_class:
            mock_service = mock_service_class.return_value
            mock_service.get_public_templates = AsyncMock(return_value=mock_templates[:5])

            response = self.client.get("/api/v1/boxes/templates?limit=5&offset=0")

            assert response.status_code == 200
            data = response.json()
            assert len(data) <= 5