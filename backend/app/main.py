"""Main FastAPI application with comprehensive API documentation."""

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.openapi.docs import get_swagger_ui_html, get_redoc_html
from fastapi.openapi.utils import get_openapi
from contextlib import asynccontextmanager

from .core.middleware import setup_middleware
from .core.rate_limiting import setup_rate_limiting, cleanup_rate_limiting, RateLimitMiddleware
from .core.csrf_protection import setup_csrf_middleware
from .core.security import setup_security_managers, cleanup_security_managers
from .core.input_security import setup_input_security_middleware
from .core.audit_logging import setup_audit_logging, cleanup_audit_logging
from .core.validation import setup_validation_middleware
from .core.auth_hardening import setup_authentication_hardening, cleanup_authentication_hardening
from .core.config import settings

# Version and metadata
API_VERSION = "1.0.0"
TITLE = "Laser Engraving Suite API"
DESCRIPTION = """
## Laser Engraving Suite Backend API

A comprehensive API for managing laser engraving projects, box generation, and file processing.

### Features

* **User Management**: Authentication and user profiles
* **Project Management**: Create and manage laser cutting projects
* **Box Generation**: Parametric box design with customizable dimensions
* **File Processing**: Import/export SVG, DXF, and G-code files
* **Material Database**: Optimized settings for different materials
* **3D Visualization**: Generate preview data for frontend rendering

### Authentication

Most endpoints require authentication using JWT tokens:

```
Authorization: Bearer <your-jwt-token>
```

### Response Format

All API responses follow a consistent format:

```json
{
  "success": true,
  "data": { ... },
  "message": "Optional message",
  "errors": []
}
```

### Error Handling

Errors are returned with appropriate HTTP status codes and detailed messages:

- `400 Bad Request`: Invalid input data
- `401 Unauthorized`: Missing or invalid authentication
- `403 Forbidden`: Insufficient permissions
- `404 Not Found`: Resource not found
- `422 Unprocessable Entity`: Validation errors
- `500 Internal Server Error`: Server-side errors

### Rate Limiting

API requests are rate-limited to prevent abuse:

- **Authenticated users**: 1000 requests per hour
- **Anonymous users**: 100 requests per hour

### Pagination

List endpoints support pagination with query parameters:

- `page`: Page number (default: 1)
- `size`: Items per page (default: 20, max: 100)
- `sort`: Sort field and direction (e.g., `created_at:desc`)

"""

@asynccontextmanager
async def lifespan(app: FastAPI):
    """Application lifespan manager for startup and shutdown events."""
    # Startup
    await setup_rate_limiting()
    await setup_security_managers()
    await setup_audit_logging()
    await setup_authentication_hardening()

    yield

    # Shutdown
    await cleanup_rate_limiting()
    await cleanup_security_managers()
    await cleanup_audit_logging()
    await cleanup_authentication_hardening()


# Create FastAPI app with enhanced documentation
app = FastAPI(
    lifespan=lifespan,
    title=TITLE,
    description=DESCRIPTION,
    version=API_VERSION,
    terms_of_service="https://example.com/terms/",
    contact={
        "name": "Laser Engraving Suite Support",
        "url": "https://example.com/contact/",
        "email": "support@example.com",
    },
    license_info={
        "name": "MIT License",
        "url": "https://opensource.org/licenses/MIT",
    },
    openapi_url="/api/v1/openapi.json",
    docs_url=None,  # Disable default docs to customize
    redoc_url=None,  # Disable default redoc to customize
)

# Setup all middleware (includes CORS, security headers, logging, error handling)
setup_middleware(app)

# Setup rate limiting middleware
if settings.RATE_LIMIT_ENABLED:
    app.add_middleware(RateLimitMiddleware, redis_url=settings.REDIS_URL)

# Setup CSRF protection middleware
setup_csrf_middleware(app, secret_key=settings.SECRET_KEY, redis_url=settings.REDIS_URL)

# Setup input security middleware (SQL injection and XSS protection)
setup_input_security_middleware(
    app,
    enable_sql_injection_protection=True,
    enable_xss_protection=True,
    strict_mode=settings.ENVIRONMENT == 'production'
)

# Setup input validation middleware
setup_validation_middleware(app, strict_validation=True)


def custom_openapi():
    """Generate custom OpenAPI schema with enhanced documentation."""
    if app.openapi_schema:
        return app.openapi_schema

    openapi_schema = get_openapi(
        title=TITLE,
        version=API_VERSION,
        description=DESCRIPTION,
        routes=app.routes,
        tags=[
            {
                "name": "Authentication",
                "description": "User authentication and authorization endpoints",
            },
            {
                "name": "Users",
                "description": "User management and profile operations",
            },
            {
                "name": "Projects",
                "description": "Project creation, management, and collaboration",
            },
            {
                "name": "Box Generation",
                "description": "Parametric box design and generation",
            },
            {
                "name": "Files",
                "description": "File upload, processing, and export operations",
            },
            {
                "name": "Image Processing",
                "description": "Image upload, transformation, and optimization for laser engraving",
            },
            {
                "name": "AI Generation",
                "description": "AI image generation, optimization, and model management",
            },
            {
                "name": "Materials",
                "description": "Material database and cutting parameters",
            },
            {
                "name": "Health",
                "description": "API health checks and system status",
            },
        ],
    )

    # Add security schemes
    openapi_schema["components"]["securitySchemes"] = {
        "BearerAuth": {
            "type": "http",
            "scheme": "bearer",
            "bearerFormat": "JWT",
            "description": "JWT token obtained from login endpoint",
        }
    }

    # Add common response schemas
    openapi_schema["components"]["schemas"].update({
        "ErrorResponse": {
            "type": "object",
            "properties": {
                "success": {"type": "boolean", "example": False},
                "message": {"type": "string", "example": "Error message"},
                "errors": {
                    "type": "array",
                    "items": {"type": "string"},
                    "example": ["Validation error details"]
                }
            }
        },
        "SuccessResponse": {
            "type": "object",
            "properties": {
                "success": {"type": "boolean", "example": True},
                "message": {"type": "string", "example": "Operation successful"},
                "data": {"type": "object", "description": "Response data"}
            }
        }
    })

    app.openapi_schema = openapi_schema
    return app.openapi_schema


app.openapi = custom_openapi

# Include API routers
from .api.v1.auth import router as auth_router
from .api.v1.boxes import router as box_router
from .api.v1.images import router as image_router
from .api.v1.materials import router as materials_router
from .api.v1.ai import router as ai_router

app.include_router(auth_router, prefix="/api/v1")
app.include_router(box_router, prefix="/api/v1")
app.include_router(image_router, prefix="/api/v1")
app.include_router(materials_router, prefix="/api/v1")
app.include_router(ai_router, prefix="/api/v1")


@app.get("/docs", include_in_schema=False)
async def custom_swagger_ui_html():
    """Custom Swagger UI with enhanced styling."""
    return get_swagger_ui_html(
        openapi_url=app.openapi_url,
        title=f"{TITLE} - Documentation",
        swagger_js_url="https://cdn.jsdelivr.net/npm/swagger-ui-dist@5/swagger-ui-bundle.js",
        swagger_css_url="https://cdn.jsdelivr.net/npm/swagger-ui-dist@5/swagger-ui.css",
        swagger_favicon_url="/favicon.ico",
    )


@app.get("/redoc", include_in_schema=False)
async def redoc_html():
    """Custom ReDoc documentation."""
    return get_redoc_html(
        openapi_url=app.openapi_url,
        title=f"{TITLE} - ReDoc",
        redoc_js_url="https://cdn.jsdelivr.net/npm/redoc@2.1.0/bundles/redoc.standalone.js",
        redoc_favicon_url="/favicon.ico",
    )


@app.get("/", tags=["Health"])
async def root():
    """Root endpoint with API information."""
    return {
        "success": True,
        "message": "Laser Engraving Suite API",
        "version": API_VERSION,
        "documentation": {
            "swagger_ui": "/docs",
            "redoc": "/redoc",
            "openapi_json": "/api/v1/openapi.json"
        }
    }


@app.get("/health", tags=["Health"])
async def health_check():
    """Health check endpoint for monitoring."""
    return {
        "success": True,
        "status": "healthy",
        "version": API_VERSION,
        "timestamp": "2024-01-01T00:00:00Z"  # This would be dynamic
    }


# Example endpoints with proper documentation
@app.get("/api/v1/projects", tags=["Projects"])
async def list_projects(
    page: int = 1,
    size: int = 20,
    sort: str = "created_at:desc"
):
    """
    List user projects with pagination.

    - **page**: Page number (default: 1)
    - **size**: Items per page (default: 20, max: 100)
    - **sort**: Sort field and direction (e.g., 'name:asc', 'created_at:desc')

    Returns a paginated list of projects with metadata.
    """
    return {
        "success": True,
        "data": {
            "projects": [],
            "pagination": {
                "page": page,
                "size": size,
                "total": 0,
                "pages": 0
            }
        }
    }


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)