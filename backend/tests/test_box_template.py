"""
Tests for box template service.
"""
import pytest
from unittest.mock import AsyncMock, Mock, patch
from sqlalchemy.ext.asyncio import AsyncSession

from app.services.box_template import BoxTemplateService
from app.models.box import BoxTemplate, JointType
from app.schemas.box import BoxTemplateCreate, BoxTemplateUpdate


class TestBoxTemplateService:
    """Test cases for BoxTemplateService."""

    def setup_method(self):
        """Set up test fixtures."""
        self.mock_db = AsyncMock(spec=AsyncSession)
        self.service = BoxTemplateService(self.mock_db)

    @pytest.mark.asyncio
    async def test_create_template(self):
        """Test template creation."""
        template_data = BoxTemplateCreate(
            name="Test Template",
            description="A test template",
            category="test",
            parameters={
                "length": {"default": 100, "min": 10, "max": 500},
                "width": {"default": 80, "min": 10, "max": 500},
                "height": {"default": 60, "min": 5, "max": 300},
                "thickness": {"default": 3, "min": 1, "max": 20},
            },
            joint_config={
                "type": "finger",
                "finger_width": "auto",
                "kerf_width": 0.1,
                "margin": 5,
            },
            is_public=True,
        )

        # Mock database operations
        self.mock_db.add = Mock()
        self.mock_db.commit = AsyncMock()
        self.mock_db.refresh = AsyncMock()

        result = await self.service.create_template(template_data, created_by_id=1)

        # Verify template creation
        assert isinstance(result, BoxTemplate)
        assert result.name == "Test Template"
        assert result.description == "A test template"
        assert result.category == "test"
        assert result.is_public is True
        assert result.created_by_id == 1

        # Verify database operations
        self.mock_db.add.assert_called_once()
        self.mock_db.commit.assert_called_once()
        self.mock_db.refresh.assert_called_once()

    @pytest.mark.asyncio
    async def test_get_template_found(self):
        """Test getting an existing template."""
        mock_template = BoxTemplate(
            id=1,
            name="Test Template",
            description="Test description",
            category="test",
            parameters={"length": {"default": 100}},
            joint_config={"type": "finger"},
            is_public=True,
        )

        # Mock database query
        mock_result = Mock()
        mock_result.scalar_one_or_none.return_value = mock_template
        self.mock_db.execute = AsyncMock(return_value=mock_result)

        result = await self.service.get_template(1)

        assert result == mock_template
        self.mock_db.execute.assert_called_once()

    @pytest.mark.asyncio
    async def test_get_template_not_found(self):
        """Test getting a non-existent template."""
        mock_result = Mock()
        mock_result.scalar_one_or_none.return_value = None
        self.mock_db.execute = AsyncMock(return_value=mock_result)

        result = await self.service.get_template(999)

        assert result is None
        self.mock_db.execute.assert_called_once()

    @pytest.mark.asyncio
    async def test_get_public_templates(self):
        """Test getting public templates."""
        mock_templates = [
            BoxTemplate(id=1, name="Template 1", category="basic", is_public=True),
            BoxTemplate(id=2, name="Template 2", category="basic", is_public=True),
        ]

        mock_result = Mock()
        mock_result.scalars.return_value.all.return_value = mock_templates
        self.mock_db.execute = AsyncMock(return_value=mock_result)

        result = await self.service.get_public_templates(limit=10, offset=0)

        assert len(result) == 2
        assert all(template.is_public for template in result)
        self.mock_db.execute.assert_called_once()

    @pytest.mark.asyncio
    async def test_get_public_templates_with_category_filter(self):
        """Test getting public templates filtered by category."""
        mock_templates = [
            BoxTemplate(id=1, name="Storage Box", category="storage", is_public=True),
        ]

        mock_result = Mock()
        mock_result.scalars.return_value.all.return_value = mock_templates
        self.mock_db.execute = AsyncMock(return_value=mock_result)

        result = await self.service.get_public_templates(
            category="storage", limit=10, offset=0
        )

        assert len(result) == 1
        assert result[0].category == "storage"
        self.mock_db.execute.assert_called_once()

    @pytest.mark.asyncio
    async def test_get_public_templates_with_search(self):
        """Test getting public templates with search filter."""
        mock_templates = [
            BoxTemplate(id=1, name="Jewelry Box", description="For jewelry", is_public=True),
        ]

        mock_result = Mock()
        mock_result.scalars.return_value.all.return_value = mock_templates
        self.mock_db.execute = AsyncMock(return_value=mock_result)

        result = await self.service.get_public_templates(
            search="jewelry", limit=10, offset=0
        )

        assert len(result) == 1
        assert "jewelry" in result[0].name.lower()
        self.mock_db.execute.assert_called_once()

    @pytest.mark.asyncio
    async def test_get_user_templates(self):
        """Test getting templates by user."""
        mock_templates = [
            BoxTemplate(id=1, name="My Template", created_by_id=1, is_public=False),
            BoxTemplate(id=2, name="Public Template", created_by_id=2, is_public=True),
        ]

        mock_result = Mock()
        mock_result.scalars.return_value.all.return_value = mock_templates
        self.mock_db.execute = AsyncMock(return_value=mock_result)

        result = await self.service.get_user_templates(
            user_id=1, include_public=True, limit=10, offset=0
        )

        assert len(result) == 2
        self.mock_db.execute.assert_called_once()

    @pytest.mark.asyncio
    async def test_update_template_success(self):
        """Test successful template update."""
        mock_template = BoxTemplate(
            id=1,
            name="Old Name",
            description="Old description",
            created_by_id=1,
            is_public=False,
        )

        # Mock get_template to return the template
        self.service.get_template = AsyncMock(return_value=mock_template)
        self.mock_db.commit = AsyncMock()
        self.mock_db.refresh = AsyncMock()

        update_data = BoxTemplateUpdate(
            name="New Name",
            description="New description",
        )

        result = await self.service.update_template(1, update_data, user_id=1)

        assert result == mock_template
        assert result.name == "New Name"
        assert result.description == "New description"
        self.mock_db.commit.assert_called_once()
        self.mock_db.refresh.assert_called_once()

    @pytest.mark.asyncio
    async def test_update_template_not_found(self):
        """Test updating non-existent template."""
        self.service.get_template = AsyncMock(return_value=None)

        update_data = BoxTemplateUpdate(name="New Name")
        result = await self.service.update_template(999, update_data, user_id=1)

        assert result is None

    @pytest.mark.asyncio
    async def test_update_template_unauthorized(self):
        """Test updating template by non-owner."""
        mock_template = BoxTemplate(
            id=1,
            name="Template",
            created_by_id=1,  # Owned by user 1
            is_public=False,
        )

        self.service.get_template = AsyncMock(return_value=mock_template)

        update_data = BoxTemplateUpdate(name="New Name")
        result = await self.service.update_template(1, update_data, user_id=2)  # User 2 trying to update

        assert result is None

    @pytest.mark.asyncio
    async def test_delete_template_success(self):
        """Test successful template deletion."""
        mock_template = BoxTemplate(id=1, name="Template", created_by_id=1)

        self.service.get_template = AsyncMock(return_value=mock_template)
        self.mock_db.delete = AsyncMock()
        self.mock_db.commit = AsyncMock()

        result = await self.service.delete_template(1, user_id=1)

        assert result is True
        self.mock_db.delete.assert_called_once_with(mock_template)
        self.mock_db.commit.assert_called_once()

    @pytest.mark.asyncio
    async def test_delete_template_not_found(self):
        """Test deleting non-existent template."""
        self.service.get_template = AsyncMock(return_value=None)

        result = await self.service.delete_template(999, user_id=1)

        assert result is False

    @pytest.mark.asyncio
    async def test_delete_template_unauthorized(self):
        """Test deleting template by non-owner."""
        mock_template = BoxTemplate(id=1, created_by_id=1)
        self.service.get_template = AsyncMock(return_value=mock_template)

        result = await self.service.delete_template(1, user_id=2)  # Different user

        assert result is False

    @pytest.mark.asyncio
    async def test_get_template_categories(self):
        """Test getting template categories."""
        # Mock database queries for each category
        mock_results = [Mock() for _ in range(5)]
        for mock_result in mock_results:
            mock_result.scalars.return_value.all.return_value = []

        self.mock_db.execute = AsyncMock(side_effect=mock_results)

        categories = await self.service.get_template_categories()

        assert len(categories) == 5
        assert all("name" in cat for cat in categories)
        assert all("display_name" in cat for cat in categories)
        assert all("count" in cat for cat in categories)

        # Check that we have expected categories
        category_names = [cat["name"] for cat in categories]
        assert "basic" in category_names
        assert "storage" in category_names
        assert "display" in category_names

    @pytest.mark.asyncio
    async def test_apply_template_to_design(self):
        """Test applying template to design."""
        mock_template = BoxTemplate(
            id=1,
            name="Test Template",
            parameters={
                "length": {"default": 100, "min": 50, "max": 200},
                "width": {"default": 80, "min": 40, "max": 160},
                "height": {"default": 60, "min": 30, "max": 120},
            },
            joint_config={"type": "finger", "kerf_width": 0.1},
        )

        self.service.get_template = AsyncMock(return_value=mock_template)

        custom_parameters = {"length": 150, "width": 90}

        result = await self.service.apply_template_to_design(
            template_id=1, custom_parameters=custom_parameters
        )

        assert result["template_id"] == 1
        assert result["template_name"] == "Test Template"
        assert result["parameters"]["length"] == 150  # Custom override
        assert result["parameters"]["width"] == 90    # Custom override
        assert result["parameters"]["height"] == 60   # Default value
        assert result["joint_config"]["type"] == "finger"

    @pytest.mark.asyncio
    async def test_apply_template_parameter_validation(self):
        """Test parameter validation when applying template."""
        mock_template = BoxTemplate(
            id=1,
            parameters={
                "length": {"default": 100, "min": 50, "max": 200},
            },
        )

        self.service.get_template = AsyncMock(return_value=mock_template)

        # Test parameter below minimum
        with pytest.raises(ValueError, match="below minimum"):
            await self.service.apply_template_to_design(
                template_id=1, custom_parameters={"length": 30}
            )

        # Test parameter above maximum
        with pytest.raises(ValueError, match="above maximum"):
            await self.service.apply_template_to_design(
                template_id=1, custom_parameters={"length": 300}
            )

    @pytest.mark.asyncio
    async def test_apply_template_not_found(self):
        """Test applying non-existent template."""
        self.service.get_template = AsyncMock(return_value=None)

        with pytest.raises(ValueError, match="Template .* not found"):
            await self.service.apply_template_to_design(template_id=999)

    @pytest.mark.asyncio
    async def test_export_template(self):
        """Test template export."""
        from datetime import datetime

        mock_template = BoxTemplate(
            id=1,
            name="Export Template",
            description="For export",
            category="test",
            parameters={"length": {"default": 100}},
            joint_config={"type": "finger"},
            is_public=True,
            updated_at=datetime(2024, 1, 1, 12, 0, 0),
        )

        self.service.get_template = AsyncMock(return_value=mock_template)

        result = await self.service.export_template(1)

        assert result["name"] == "Export Template"
        assert result["description"] == "For export"
        assert result["category"] == "test"
        assert result["parameters"] == {"length": {"default": 100}}
        assert result["joint_config"] == {"type": "finger"}
        assert result["version"] == "1.0"
        assert "exported_at" in result

    @pytest.mark.asyncio
    async def test_export_template_not_public(self):
        """Test exporting non-public template."""
        mock_template = BoxTemplate(id=1, is_public=False)
        self.service.get_template = AsyncMock(return_value=mock_template)

        with pytest.raises(ValueError, match="not public"):
            await self.service.export_template(1)

    @pytest.mark.asyncio
    async def test_import_template(self):
        """Test template import."""
        template_data = {
            "name": "Imported Template",
            "description": "Imported from JSON",
            "category": "imported",
            "parameters": {"length": {"default": 120}},
            "joint_config": {"type": "dado"},
        }

        self.mock_db.add = Mock()
        self.mock_db.commit = AsyncMock()
        self.mock_db.refresh = AsyncMock()

        result = await self.service.import_template(template_data, user_id=1)

        assert isinstance(result, BoxTemplate)
        assert result.name == "Imported Template"
        assert result.description == "Imported from JSON"
        assert result.category == "imported"
        assert result.is_public is False  # Imported templates are private
        assert result.created_by_id == 1

        self.mock_db.add.assert_called_once()
        self.mock_db.commit.assert_called_once()

    @pytest.mark.asyncio
    async def test_import_template_missing_fields(self):
        """Test importing template with missing required fields."""
        template_data = {
            "name": "Incomplete Template",
            # Missing parameters and joint_config
        }

        with pytest.raises(ValueError, match="Missing required field"):
            await self.service.import_template(template_data, user_id=1)

    @pytest.mark.asyncio
    async def test_create_default_templates(self):
        """Test creating default system templates."""
        # Mock that no templates exist yet
        mock_results = [Mock() for _ in range(5)]
        for mock_result in mock_results:
            mock_result.scalar_one_or_none.return_value = None

        self.mock_db.execute = AsyncMock(side_effect=mock_results)
        self.mock_db.add = Mock()
        self.mock_db.commit = AsyncMock()

        result = await self.service.create_default_templates()

        assert len(result) == 5  # Should create 5 default templates
        assert all(isinstance(template, BoxTemplate) for template in result)
        assert all(template.is_public for template in result)
        assert all(template.created_by_id is None for template in result)

        # Verify database operations
        assert self.mock_db.add.call_count == 5
        self.mock_db.commit.assert_called_once()

    @pytest.mark.asyncio
    async def test_create_default_templates_already_exist(self):
        """Test creating default templates when they already exist."""
        # Mock that all templates already exist
        mock_template = BoxTemplate(id=1, name="Simple Box")
        mock_results = [Mock() for _ in range(5)]
        for mock_result in mock_results:
            mock_result.scalar_one_or_none.return_value = mock_template

        self.mock_db.execute = AsyncMock(side_effect=mock_results)
        self.mock_db.add = Mock()
        self.mock_db.commit = AsyncMock()

        result = await self.service.create_default_templates()

        assert len(result) == 0  # No new templates created
        self.mock_db.add.assert_not_called()
        self.mock_db.commit.assert_not_called()