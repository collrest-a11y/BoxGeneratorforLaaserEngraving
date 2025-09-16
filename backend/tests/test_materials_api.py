"""
Tests for materials API endpoints.
"""
import pytest
from unittest.mock import AsyncMock, MagicMock, patch
from fastapi.testclient import TestClient
from sqlalchemy.ext.asyncio import AsyncSession

from app.main import app
from app.models.material import Material, CuttingParameter, EngravingParameter
from app.schemas.material import MaterialCategory, OptimizationTarget


@pytest.fixture
def client():
    """Test client for API testing."""
    return TestClient(app)


@pytest.fixture
def mock_db_session():
    """Mock database session."""
    return AsyncMock(spec=AsyncSession)


@pytest.fixture
def sample_materials():
    """Sample materials for testing."""
    return [
        Material(
            id=1,
            name="Plywood",
            category=MaterialCategory.WOOD,
            description="Standard plywood",
            density=650,
            is_custom=False,
            is_active=True
        ),
        Material(
            id=2,
            name="Acrylic",
            category=MaterialCategory.ACRYLIC,
            description="Clear acrylic",
            density=1180,
            is_custom=False,
            is_active=True
        ),
        Material(
            id=3,
            name="Custom Wood",
            category=MaterialCategory.WOOD,
            description="User custom wood",
            density=700,
            is_custom=True,
            created_by=1,
            is_active=True
        )
    ]


@pytest.fixture
def mock_current_user():
    """Mock current user."""
    user = MagicMock()
    user.id = 1
    return user


class TestMaterialListEndpoint:
    """Test material listing endpoint."""

    @patch("app.api.v1.materials.get_db")
    @patch("app.api.v1.materials.get_current_user")
    def test_list_materials_success(self, mock_auth, mock_get_db, client, mock_db_session, sample_materials):
        """Test successful material listing."""
        mock_get_db.return_value = mock_db_session
        mock_auth.return_value = None

        # Mock database query
        mock_result = MagicMock()
        mock_result.scalars.return_value.all.return_value = sample_materials[:2]  # Only public materials
        mock_db_session.execute.return_value = mock_result
        mock_db_session.scalar.return_value = 2  # Total count

        response = client.get("/api/v1/materials/")

        assert response.status_code == 200
        data = response.json()
        assert data["total"] == 2
        assert len(data["items"]) == 2
        assert data["items"][0]["name"] == "Plywood"

    @patch("app.api.v1.materials.get_db")
    @patch("app.api.v1.materials.get_current_user")
    def test_list_materials_with_category_filter(self, mock_auth, mock_get_db, client, mock_db_session, sample_materials):
        """Test material listing with category filter."""
        mock_get_db.return_value = mock_db_session
        mock_auth.return_value = None

        # Mock database query for wood materials
        wood_materials = [m for m in sample_materials if m.category == MaterialCategory.WOOD]
        mock_result = MagicMock()
        mock_result.scalars.return_value.all.return_value = wood_materials[:1]  # Only public wood
        mock_db_session.execute.return_value = mock_result
        mock_db_session.scalar.return_value = 1

        response = client.get("/api/v1/materials/?category=wood")

        assert response.status_code == 200
        data = response.json()
        assert data["total"] == 1
        assert data["items"][0]["category"] == "wood"

    @patch("app.api.v1.materials.get_db")
    @patch("app.api.v1.materials.get_current_user")
    def test_list_materials_with_search(self, mock_auth, mock_get_db, client, mock_db_session, sample_materials):
        """Test material listing with search filter."""
        mock_get_db.return_value = mock_db_session
        mock_auth.return_value = None

        # Mock database query for search
        searched_materials = [m for m in sample_materials if "ply" in m.name.lower()]
        mock_result = MagicMock()
        mock_result.scalars.return_value.all.return_value = searched_materials
        mock_db_session.execute.return_value = mock_result
        mock_db_session.scalar.return_value = len(searched_materials)

        response = client.get("/api/v1/materials/?search=ply")

        assert response.status_code == 200
        data = response.json()
        assert len(data["items"]) == 1
        assert "ply" in data["items"][0]["name"].lower()


class TestMaterialDetailEndpoint:
    """Test material detail endpoint."""

    @patch("app.api.v1.materials.get_db")
    @patch("app.api.v1.materials.get_current_user")
    def test_get_material_success(self, mock_auth, mock_get_db, client, mock_db_session, sample_materials):
        """Test successful material retrieval."""
        mock_get_db.return_value = mock_db_session
        mock_auth.return_value = None

        material = sample_materials[0]
        material.cutting_parameters = []
        material.engraving_parameters = []

        mock_result = MagicMock()
        mock_result.scalar_one_or_none.return_value = material
        mock_db_session.execute.return_value = mock_result

        response = client.get("/api/v1/materials/1")

        assert response.status_code == 200
        data = response.json()
        assert data["id"] == 1
        assert data["name"] == "Plywood"
        assert "cutting_parameters" in data
        assert "engraving_parameters" in data

    @patch("app.api.v1.materials.get_db")
    @patch("app.api.v1.materials.get_current_user")
    def test_get_material_not_found(self, mock_auth, mock_get_db, client, mock_db_session):
        """Test material not found."""
        mock_get_db.return_value = mock_db_session
        mock_auth.return_value = None

        mock_result = MagicMock()
        mock_result.scalar_one_or_none.return_value = None
        mock_db_session.execute.return_value = mock_result

        response = client.get("/api/v1/materials/999")

        assert response.status_code == 404

    @patch("app.api.v1.materials.get_db")
    @patch("app.api.v1.materials.get_current_user")
    def test_get_custom_material_access_denied(self, mock_auth, mock_get_db, client, mock_db_session, sample_materials):
        """Test access denied for other user's custom material."""
        mock_get_db.return_value = mock_db_session

        # Mock different user
        other_user = MagicMock()
        other_user.id = 2
        mock_auth.return_value = other_user

        # Custom material belongs to user 1
        custom_material = sample_materials[2]
        mock_result = MagicMock()
        mock_result.scalar_one_or_none.return_value = custom_material
        mock_db_session.execute.return_value = mock_result

        response = client.get("/api/v1/materials/3")

        assert response.status_code == 403


class TestMaterialCreateEndpoint:
    """Test material creation endpoint."""

    @patch("app.api.v1.materials.get_db")
    @patch("app.api.v1.materials.get_current_user")
    def test_create_material_success(self, mock_auth, mock_get_db, client, mock_db_session, mock_current_user):
        """Test successful material creation."""
        mock_get_db.return_value = mock_db_session
        mock_auth.return_value = mock_current_user

        # Mock no existing material with same name
        mock_db_session.scalar.return_value = None

        # Mock successful creation
        created_material = Material(
            id=4,
            name="Custom Bamboo",
            category=MaterialCategory.WOOD,
            description="Custom bamboo material",
            density=600,
            is_custom=True,
            created_by=1,
            is_active=True
        )
        mock_db_session.refresh = AsyncMock()

        material_data = {
            "name": "Custom Bamboo",
            "category": "wood",
            "description": "Custom bamboo material",
            "density": 600,
            "melting_point": 280,
            "thermal_conductivity": 0.13
        }

        # Mock the add operation to set the material's id
        def mock_add(material):
            material.id = 4
        mock_db_session.add.side_effect = mock_add

        response = client.post("/api/v1/materials/", json=material_data)

        assert response.status_code == 200
        data = response.json()
        assert data["name"] == "Custom Bamboo"
        assert data["is_custom"] is True
        assert data["created_by"] == 1

    @patch("app.api.v1.materials.get_db")
    @patch("app.api.v1.materials.get_current_user")
    def test_create_material_duplicate_name(self, mock_auth, mock_get_db, client, mock_db_session, mock_current_user):
        """Test material creation with duplicate name."""
        mock_get_db.return_value = mock_db_session
        mock_auth.return_value = mock_current_user

        # Mock existing material with same name
        existing_material = Material(id=1, name="Plywood")
        mock_db_session.scalar.return_value = existing_material

        material_data = {
            "name": "Plywood",
            "category": "wood",
            "description": "Duplicate name"
        }

        response = client.post("/api/v1/materials/", json=material_data)

        assert response.status_code == 422

    def test_create_material_unauthorized(self, client):
        """Test material creation without authentication."""
        material_data = {
            "name": "Custom Wood",
            "category": "wood"
        }

        response = client.post("/api/v1/materials/", json=material_data)

        assert response.status_code == 401


class TestLaserCalculationEndpoint:
    """Test laser calculation endpoint."""

    @patch("app.api.v1.materials.get_db")
    @patch("app.api.v1.materials.get_current_user")
    @patch("app.api.v1.materials.LaserCalculatorService")
    def test_calculate_cutting_parameters(self, mock_calculator_class, mock_auth, mock_get_db, client, mock_db_session):
        """Test cutting parameter calculation."""
        mock_get_db.return_value = mock_db_session
        mock_auth.return_value = None

        # Mock calculator service
        mock_calculator = MagicMock()
        mock_calculator_class.return_value = mock_calculator

        # Mock calculation result
        from app.schemas.material import CalculationResponse
        mock_result = CalculationResponse(
            material_name="Plywood",
            thickness=6.0,
            operation_type="cutting",
            power_percent=55,
            speed_mm_min=600,
            passes=1,
            kerf_width=0.16,
            kerf_compensation=0.08,
            estimated_time=2.5,
            quality_score=8.5,
            confidence=0.9,
            warnings=[],
            recommendations=[]
        )
        mock_calculator.calculate_parameters = AsyncMock(return_value=mock_result)

        request_data = {
            "material_id": 1,
            "thickness": 6.0,
            "operation_type": "cutting",
            "quality_priority": "balanced"
        }

        response = client.post("/api/v1/materials/calculate", json=request_data)

        assert response.status_code == 200
        data = response.json()
        assert data["material_name"] == "Plywood"
        assert data["power_percent"] == 55
        assert data["speed_mm_min"] == 600
        assert data["operation_type"] == "cutting"

    @patch("app.api.v1.materials.get_db")
    @patch("app.api.v1.materials.get_current_user")
    @patch("app.api.v1.materials.LaserCalculatorService")
    def test_calculate_engraving_parameters(self, mock_calculator_class, mock_auth, mock_get_db, client, mock_db_session):
        """Test engraving parameter calculation."""
        mock_get_db.return_value = mock_db_session
        mock_auth.return_value = None

        # Mock calculator service
        mock_calculator = MagicMock()
        mock_calculator_class.return_value = mock_calculator

        # Mock calculation result
        from app.schemas.material import CalculationResponse
        mock_result = CalculationResponse(
            material_name="Plywood",
            thickness=6.0,
            operation_type="engraving",
            power_percent=35,
            speed_mm_min=800,
            passes=1,
            line_spacing=0.12,
            overlap_percent=20,
            estimated_time=5.2,
            quality_score=7.8,
            confidence=0.85,
            warnings=[],
            recommendations=[]
        )
        mock_calculator.calculate_parameters = AsyncMock(return_value=mock_result)

        request_data = {
            "material_id": 1,
            "thickness": 6.0,
            "operation_type": "engraving",
            "target_depth": 0.2,
            "quality_priority": "quality"
        }

        response = client.post("/api/v1/materials/calculate", json=request_data)

        assert response.status_code == 200
        data = response.json()
        assert data["operation_type"] == "engraving"
        assert data["line_spacing"] == 0.12
        assert data["overlap_percent"] == 20

    @patch("app.api.v1.materials.get_db")
    @patch("app.api.v1.materials.get_current_user")
    @patch("app.api.v1.materials.LaserCalculatorService")
    def test_calculate_parameters_invalid_material(self, mock_calculator_class, mock_auth, mock_get_db, client, mock_db_session):
        """Test calculation with invalid material."""
        mock_get_db.return_value = mock_db_session
        mock_auth.return_value = None

        # Mock calculator service to raise error
        mock_calculator = MagicMock()
        mock_calculator_class.return_value = mock_calculator
        mock_calculator.calculate_parameters = AsyncMock(side_effect=ValueError("Material not found"))

        request_data = {
            "material_id": 999,
            "thickness": 6.0,
            "operation_type": "cutting"
        }

        response = client.post("/api/v1/materials/calculate", json=request_data)

        assert response.status_code == 422


class TestMultiPassCalculation:
    """Test multi-pass calculation endpoint."""

    @patch("app.api.v1.materials.get_db")
    @patch("app.api.v1.materials.LaserCalculatorService")
    def test_calculate_multi_pass_strategy(self, mock_calculator_class, mock_get_db, client, mock_db_session):
        """Test multi-pass strategy calculation."""
        mock_get_db.return_value = mock_db_session

        # Mock calculator service
        mock_calculator = MagicMock()
        mock_calculator_class.return_value = mock_calculator

        # Mock multi-pass result
        mock_result = {
            "passes": 3,
            "pass_depths": [5.0, 5.0, 5.0],
            "total_time_multiplier": 3.5,
            "cooling_time": 30,
            "strategy": "multi_pass",
            "recommendations": [
                "Cut 3 passes of 5.0mm each",
                "Allow 30s cooling between passes"
            ]
        }
        mock_calculator.calculate_multi_pass_strategy = AsyncMock(return_value=mock_result)

        response = client.post("/api/v1/materials/calculate/multi-pass?material_id=1&thickness=15.0")

        assert response.status_code == 200
        data = response.json()
        assert data["passes"] == 3
        assert data["strategy"] == "multi_pass"
        assert data["cooling_time"] == 30


class TestCostEstimation:
    """Test cost estimation endpoint."""

    @patch("app.api.v1.materials.get_db")
    @patch("app.api.v1.materials.LaserCalculatorService")
    def test_estimate_material_cost(self, mock_calculator_class, mock_get_db, client, mock_db_session):
        """Test material cost estimation."""
        mock_get_db.return_value = mock_db_session

        # Mock calculator service
        mock_calculator = MagicMock()
        mock_calculator_class.return_value = mock_calculator
        mock_calculator.estimate_material_cost = AsyncMock(return_value=12.50)

        response = client.get("/api/v1/materials/calculate/cost?material_id=1&area_used=100000")

        assert response.status_code == 200
        data = response.json()
        assert data["cost_available"] is True
        assert data["estimated_cost"] == 12.50
        assert data["area_used"] == 100000

    @patch("app.api.v1.materials.get_db")
    @patch("app.api.v1.materials.LaserCalculatorService")
    def test_estimate_cost_no_data(self, mock_calculator_class, mock_get_db, client, mock_db_session):
        """Test cost estimation when no cost data available."""
        mock_get_db.return_value = mock_db_session

        # Mock calculator service returning None
        mock_calculator = MagicMock()
        mock_calculator_class.return_value = mock_calculator
        mock_calculator.estimate_material_cost = AsyncMock(return_value=None)

        response = client.get("/api/v1/materials/calculate/cost?material_id=1&area_used=100000")

        assert response.status_code == 200
        data = response.json()
        assert data["cost_available"] is False
        assert "message" in data


class TestParameterEndpoints:
    """Test cutting and engraving parameter endpoints."""

    @patch("app.api.v1.materials.get_db")
    def test_get_cutting_parameters(self, mock_get_db, client, mock_db_session):
        """Test getting cutting parameters for a material."""
        mock_get_db.return_value = mock_db_session

        cutting_params = [
            CuttingParameter(
                id=1,
                material_id=1,
                thickness_min=3.0,
                thickness_max=6.0,
                power_percent=45,
                speed_mm_min=800,
                passes=1,
                kerf_width=0.15
            )
        ]

        mock_result = MagicMock()
        mock_result.scalars.return_value.all.return_value = cutting_params
        mock_db_session.execute.return_value = mock_result

        response = client.get("/api/v1/materials/1/cutting-parameters")

        assert response.status_code == 200
        data = response.json()
        assert len(data) == 1
        assert data[0]["power_percent"] == 45

    @patch("app.api.v1.materials.get_db")
    @patch("app.api.v1.materials.get_current_user")
    def test_create_cutting_parameter(self, mock_auth, mock_get_db, client, mock_db_session, mock_current_user, sample_materials):
        """Test creating cutting parameter."""
        mock_get_db.return_value = mock_db_session
        mock_auth.return_value = mock_current_user

        # Mock material exists
        mock_db_session.scalar.return_value = sample_materials[0]

        parameter_data = {
            "thickness_min": 3.0,
            "thickness_max": 6.0,
            "power_percent": 50,
            "speed_mm_min": 700,
            "passes": 1,
            "kerf_width": 0.16,
            "air_assist": True
        }

        # Mock the add operation
        mock_db_session.refresh = AsyncMock()

        response = client.post("/api/v1/materials/1/cutting-parameters", json=parameter_data)

        assert response.status_code == 200
        mock_db_session.add.assert_called_once()


class TestUtilityEndpoints:
    """Test utility endpoints."""

    def test_get_material_categories(self, client):
        """Test getting material categories."""
        response = client.get("/api/v1/materials/categories")

        assert response.status_code == 200
        categories = response.json()
        assert "wood" in categories
        assert "acrylic" in categories
        assert "metal" in categories

    def test_get_optimization_targets(self, client):
        """Test getting optimization targets."""
        response = client.get("/api/v1/materials/optimization-targets")

        assert response.status_code == 200
        targets = response.json()
        assert "speed" in targets
        assert "quality" in targets
        assert "balanced" in targets


class TestDatabaseSeeding:
    """Test database seeding endpoint."""

    @patch("app.api.v1.materials.get_db")
    @patch("app.api.v1.materials.get_current_user")
    @patch("app.api.v1.materials.seed_material_database")
    def test_seed_database_success(self, mock_seed, mock_auth, mock_get_db, client, mock_db_session, mock_current_user):
        """Test successful database seeding."""
        mock_get_db.return_value = mock_db_session
        mock_auth.return_value = mock_current_user

        # Mock seeding result
        mock_seed.return_value = {
            "total_materials": 15,
            "cutting_parameters": 45,
            "engraving_parameters": 25,
            "seeded_successfully": True
        }

        response = client.post("/api/v1/materials/seed-database")

        assert response.status_code == 200
        data = response.json()
        assert "15 materials" in data["message"]

    @patch("app.api.v1.materials.get_db")
    @patch("app.api.v1.materials.get_current_user")
    @patch("app.api.v1.materials.seed_material_database")
    def test_seed_database_failure(self, mock_seed, mock_auth, mock_get_db, client, mock_db_session, mock_current_user):
        """Test database seeding failure."""
        mock_get_db.return_value = mock_db_session
        mock_auth.return_value = mock_current_user

        # Mock seeding failure
        mock_seed.side_effect = Exception("Seeding failed")

        response = client.post("/api/v1/materials/seed-database")

        assert response.status_code == 500

    def test_seed_database_unauthorized(self, client):
        """Test database seeding without authentication."""
        response = client.post("/api/v1/materials/seed-database")

        assert response.status_code == 401


if __name__ == "__main__":
    pytest.main([__file__, "-v"])