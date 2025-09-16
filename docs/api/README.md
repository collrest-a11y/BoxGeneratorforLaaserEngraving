# API Documentation

This directory contains comprehensive documentation for the Laser Engraving Suite API.

## 📋 Quick Links

- **Interactive API Docs**: http://localhost:8000/docs (Swagger UI)
- **Alternative API Docs**: http://localhost:8000/redoc (ReDoc)
- **OpenAPI Schema**: http://localhost:8000/api/v1/openapi.json

## 📖 Documentation Structure

- [`authentication.md`](./authentication.md) - Authentication and authorization
- [`endpoints/`](./endpoints/) - Detailed endpoint documentation
- [`schemas/`](./schemas/) - Request/response schemas
- [`examples/`](./examples/) - Code examples and use cases
- [`postman/`](./postman/) - Postman collection for testing

## 🚀 Getting Started

### 1. Authentication

Most API endpoints require authentication. First, obtain a JWT token:

```bash
curl -X POST "http://localhost:8000/api/v1/auth/login" \
  -H "Content-Type: application/json" \
  -d '{
    "email": "user@example.com",
    "password": "your_password"
  }'
```

### 2. Using the Token

Include the token in the Authorization header:

```bash
curl -X GET "http://localhost:8000/api/v1/projects" \
  -H "Authorization: Bearer YOUR_JWT_TOKEN"
```

### 3. Response Format

All API responses follow this format:

```json
{
  "success": true,
  "data": { ... },
  "message": "Optional message",
  "errors": []
}
```

## 📊 API Status Codes

| Code | Description |
|------|-------------|
| 200  | Success |
| 201  | Created |
| 400  | Bad Request |
| 401  | Unauthorized |
| 403  | Forbidden |
| 404  | Not Found |
| 422  | Validation Error |
| 500  | Internal Server Error |

## 🔧 Development Tools

### Testing with curl

```bash
# Health check
curl http://localhost:8000/health

# Get API info
curl http://localhost:8000/

# List projects (requires auth)
curl -H "Authorization: Bearer YOUR_TOKEN" \
  http://localhost:8000/api/v1/projects
```

### Testing with HTTPie

```bash
# Install HTTPie
pip install httpie

# Health check
http GET localhost:8000/health

# Login
http POST localhost:8000/api/v1/auth/login \
  email=user@example.com password=your_password

# List projects
http GET localhost:8000/api/v1/projects \
  Authorization:"Bearer YOUR_TOKEN"
```

### Postman Collection

Import the Postman collection from [`postman/laser-engraving-api.json`](./postman/laser-engraving-api.json) for easy testing.

## 🏷️ API Versioning

The API uses URL path versioning:

- Current version: `v1`
- Base URL: `http://localhost:8000/api/v1/`

Future versions will be available at `/api/v2/`, etc.

## 📝 Rate Limiting

API requests are rate-limited:

- **Authenticated users**: 1000 requests per hour
- **Anonymous users**: 100 requests per hour

Rate limit headers are included in responses:

```
X-RateLimit-Limit: 1000
X-RateLimit-Remaining: 999
X-RateLimit-Reset: 1640995200
```

## 🔍 Pagination

List endpoints support pagination:

```
GET /api/v1/projects?page=1&size=20&sort=created_at:desc
```

Response includes pagination metadata:

```json
{
  "success": true,
  "data": {
    "projects": [...],
    "pagination": {
      "page": 1,
      "size": 20,
      "total": 100,
      "pages": 5,
      "has_next": true,
      "has_prev": false
    }
  }
}
```

## 🚨 Error Handling

Errors include detailed information:

```json
{
  "success": false,
  "message": "Validation failed",
  "errors": [
    "Email is required",
    "Password must be at least 8 characters"
  ]
}
```

## 🔧 SDK and Client Libraries

Client libraries are available for popular languages:

- **JavaScript/TypeScript**: `npm install @laser-engraving/api-client`
- **Python**: `pip install laser-engraving-client`
- **Go**: `go get github.com/laser-engraving/go-client`

## 📞 Support

- **Issues**: [GitHub Issues](https://github.com/your-org/laser-engraving-suite/issues)
- **Documentation**: [Full Documentation](../README.md)
- **Email**: support@example.com