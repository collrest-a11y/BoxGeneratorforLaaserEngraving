# Laser Engraving Suite

A comprehensive full-stack application for generating and managing laser engraving projects, featuring parametric box generation, design visualization, and automated CAM workflows.

## 🚀 Features

- **Parametric Box Generator**: Create custom boxes with precise measurements
- **Real-time 3D Visualization**: Preview designs before cutting
- **Material Database**: Optimized settings for different materials
- **File Export**: Support for SVG, DXF, and G-code formats
- **Project Management**: Save and organize multiple designs
- **User Authentication**: Secure user accounts and project sharing

## 🏗️ Architecture

This is a modern full-stack application built with:

### Frontend
- **Next.js 14+** with TypeScript
- **Tailwind CSS** for responsive design
- **Three.js** for 3D visualization
- **Zustand** for state management
- **React Hook Form + Zod** for form validation

### Backend
- **FastAPI** with Python 3.11+
- **PostgreSQL** database with SQLAlchemy ORM
- **Alembic** for database migrations
- **JWT authentication**
- **S3-compatible storage** for file management

### Infrastructure
- **Docker & Docker Compose** for development
- **GitHub Actions** for CI/CD
- **Production-ready** deployment configurations

## 📋 Prerequisites

Before you begin, ensure you have the following installed:

- **Node.js 18+** and npm
- **Python 3.11+** and pip
- **Docker** and Docker Compose
- **PostgreSQL** (or use Docker)
- **Git**

## 🛠️ Quick Start

### 1. Clone the Repository

```bash
git clone <repository-url>
cd BoxGeneratorforLaaserEngraving
```

### 2. Environment Setup

Copy the environment template and configure your settings:

```bash
cp .env.example .env
```

Edit `.env` with your specific configuration:

```env
# Database
DATABASE_URL=postgresql://user:password@localhost:5432/laser_engraving
POSTGRES_USER=laser_user
POSTGRES_PASSWORD=your_secure_password
POSTGRES_DB=laser_engraving

# Backend
BACKEND_SECRET_KEY=your-secret-key-here
BACKEND_CORS_ORIGINS=http://localhost:3000

# Frontend
NEXT_PUBLIC_API_URL=http://localhost:8000

# Storage (MinIO for local development)
MINIO_ROOT_USER=admin
MINIO_ROOT_PASSWORD=password123
S3_ENDPOINT=http://localhost:9000
S3_ACCESS_KEY=admin
S3_SECRET_KEY=password123
S3_BUCKET_NAME=laser-engraving
```

### 3. Start with Docker (Recommended)

```bash
# Start all services
docker-compose up -d

# View logs
docker-compose logs -f

# Stop services
docker-compose down
```

This will start:
- Frontend at http://localhost:3000
- Backend API at http://localhost:8000
- PostgreSQL database at localhost:5432
- MinIO storage at http://localhost:9000

### 4. Manual Setup (Alternative)

#### Backend Setup

```bash
cd backend

# Create virtual environment
python -m venv venv
source venv/bin/activate  # On Windows: venv\Scripts\activate

# Install dependencies
pip install -r requirements.txt

# Run database migrations
alembic upgrade head

# Start the server
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

#### Frontend Setup

```bash
cd frontend

# Install dependencies
npm install

# Start development server
npm run dev
```

## 🧪 Testing

### Running Tests

```bash
# Backend tests
cd backend
pytest

# Frontend tests
cd frontend
npm test

# Run all tests with coverage
npm run test:coverage
```

### Test Coverage

- Minimum 80% coverage required for all new code
- Integration tests for all API endpoints
- Component tests for all React components
- E2E tests for critical user flows

## 🔧 Development

### Project Structure

```
laser-engraving-suite/
├── frontend/                 # Next.js application
│   ├── components/          # React components
│   ├── pages/               # Next.js pages
│   ├── hooks/               # Custom React hooks
│   ├── store/               # Zustand stores
│   ├── utils/               # Utility functions
│   └── types/               # TypeScript types
├── backend/                  # FastAPI application
│   ├── app/
│   │   ├── api/             # API routes
│   │   ├── core/            # Core functionality
│   │   ├── db/              # Database models
│   │   ├── schemas/         # Pydantic schemas
│   │   └── services/        # Business logic
│   ├── alembic/             # Database migrations
│   └── tests/               # Backend tests
├── database/                 # Database scripts
├── docker/                   # Docker configurations
├── docs/                     # Documentation
└── infrastructure/           # Deployment configs
```

### Code Quality

This project uses automated code quality tools:

- **ESLint** and **Prettier** for JavaScript/TypeScript
- **Black** and **mypy** for Python
- **Pre-commit hooks** for automated checks
- **Husky** for Git hooks

### Git Workflow

1. Create feature branch from `main`
2. Make changes with descriptive commits
3. Run tests locally: `npm run test:all`
4. Push and create Pull Request
5. Ensure CI passes before merging

## 📖 API Documentation

### Interactive API Docs

- **Swagger UI**: http://localhost:8000/docs
- **ReDoc**: http://localhost:8000/redoc

### Key Endpoints

```
POST   /api/v1/auth/login           # User authentication
GET    /api/v1/projects             # List user projects
POST   /api/v1/projects             # Create new project
GET    /api/v1/projects/{id}        # Get project details
PUT    /api/v1/projects/{id}        # Update project
DELETE /api/v1/projects/{id}        # Delete project
POST   /api/v1/generate/box         # Generate box design
POST   /api/v1/export/svg           # Export as SVG
POST   /api/v1/export/dxf           # Export as DXF
POST   /api/v1/export/gcode         # Export as G-code
```

## 🚀 Deployment

### Environment Configurations

- **Development**: Local with hot reload
- **Staging**: Docker containers with test data
- **Production**: Kubernetes with proper secrets

### CI/CD Pipeline

The GitHub Actions pipeline automatically:

1. **Test**: Runs all tests on pull requests
2. **Build**: Creates Docker images for both frontend and backend
3. **Security**: Scans for vulnerabilities
4. **Deploy**: Deploys to staging on main branch
5. **Production**: Manual approval required for production deployment

### Production Deployment

```bash
# Build production images
docker-compose -f docker-compose.prod.yml build

# Deploy to production
docker-compose -f docker-compose.prod.yml up -d

# Run database migrations
docker-compose exec backend alembic upgrade head
```

## 🤝 Contributing

We welcome contributions! Please follow these steps:

1. **Fork** the repository
2. **Create** a feature branch (`git checkout -b feature/amazing-feature`)
3. **Commit** your changes (`git commit -m 'Add amazing feature'`)
4. **Push** to the branch (`git push origin feature/amazing-feature`)
5. **Open** a Pull Request

### Development Guidelines

- Follow existing code style and conventions
- Add tests for new functionality
- Update documentation as needed
- Ensure all CI checks pass
- Write clear, descriptive commit messages

## 📄 License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.

## 🆘 Support

- **Documentation**: Check the [docs/](docs/) directory
- **Issues**: Report bugs via GitHub Issues
- **Discussions**: Use GitHub Discussions for questions

## 🔗 Related Projects

- [OpenSCAD](https://openscad.org/) - Programmable 3D CAD modeller
- [FreeCAD](https://www.freecadweb.org/) - Open source 3D CAD modeller
- [LaserWeb](https://laserweb.yurl.ch/) - Laser cutting software

---

Made with ❤️ for the maker community