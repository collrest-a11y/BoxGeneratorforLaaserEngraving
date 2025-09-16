# Makefile for Laser Engraving Suite Development

.PHONY: help start stop restart logs clean build test lint format install setup production

# Default target
help:
	@echo "Laser Engraving Suite Development Commands"
	@echo "=========================================="
	@echo ""
	@echo "Setup Commands:"
	@echo "  make setup          - Initial project setup"
	@echo "  make install        - Install dependencies"
	@echo ""
	@echo "Development Commands:"
	@echo "  make start          - Start development environment"
	@echo "  make stop           - Stop all services"
	@echo "  make restart        - Restart all services"
	@echo "  make logs           - Follow logs from all services"
	@echo "  make logs-frontend  - Follow frontend logs only"
	@echo "  make logs-backend   - Follow backend logs only"
	@echo ""
	@echo "Database Commands:"
	@echo "  make db-migrate     - Run database migrations"
	@echo "  make db-reset       - Reset database with fresh data"
	@echo "  make db-shell       - Open PostgreSQL shell"
	@echo ""
	@echo "Testing Commands:"
	@echo "  make test           - Run all tests"
	@echo "  make test-frontend  - Run frontend tests"
	@echo "  make test-backend   - Run backend tests"
	@echo "  make test-e2e       - Run end-to-end tests"
	@echo ""
	@echo "Code Quality Commands:"
	@echo "  make lint           - Run linting for all code"
	@echo "  make format         - Format all code"
	@echo "  make type-check     - Run type checking"
	@echo ""
	@echo "Deployment Commands:"
	@echo "  make build          - Build production images"
	@echo "  make production     - Start production environment"
	@echo ""
	@echo "Utility Commands:"
	@echo "  make clean          - Clean up containers and volumes"
	@echo "  make ps             - Show running containers"
	@echo "  make shell-backend  - Open shell in backend container"
	@echo "  make shell-frontend - Open shell in frontend container"

# Setup and Installation
setup: .env
	@echo "Setting up development environment..."
	docker-compose pull
	make install

install:
	@echo "Installing dependencies..."
	docker-compose run --rm frontend npm install
	docker-compose run --rm backend pip install -r requirements-dev.txt

.env:
	@echo "Creating .env file from template..."
	cp .env.development .env
	@echo "Please review and customize .env file as needed"

# Development Environment
start:
	@echo "Starting development environment..."
	docker-compose up -d
	@echo "Waiting for services to be ready..."
	@sleep 5
	@make ps
	@echo ""
	@echo "Services are available at:"
	@echo "  Frontend:  http://localhost:3000"
	@echo "  Backend:   http://localhost:8000"
	@echo "  API Docs:  http://localhost:8000/docs"
	@echo "  MinIO:     http://localhost:9001"

stop:
	@echo "Stopping all services..."
	docker-compose down

restart:
	@echo "Restarting all services..."
	docker-compose restart

# Logs
logs:
	docker-compose logs -f

logs-frontend:
	docker-compose logs -f frontend

logs-backend:
	docker-compose logs -f backend

# Database
db-migrate:
	@echo "Running database migrations..."
	docker-compose exec backend alembic upgrade head

db-reset:
	@echo "Resetting database..."
	docker-compose down -v
	docker-compose up -d postgres
	@sleep 5
	docker-compose up -d backend
	make db-migrate

db-shell:
	docker-compose exec postgres psql -U laser_user -d laser_db

# Testing
test: test-backend test-frontend

test-frontend:
	@echo "Running frontend tests..."
	docker-compose exec frontend npm test

test-backend:
	@echo "Running backend tests..."
	docker-compose exec backend pytest

test-e2e:
	@echo "Running end-to-end tests..."
	docker-compose exec frontend npm run test:e2e

# Code Quality
lint: lint-frontend lint-backend

lint-frontend:
	@echo "Linting frontend code..."
	docker-compose exec frontend npm run lint

lint-backend:
	@echo "Linting backend code..."
	docker-compose exec backend black --check .
	docker-compose exec backend isort --check-only .
	docker-compose exec backend flake8 .

format: format-frontend format-backend

format-frontend:
	@echo "Formatting frontend code..."
	docker-compose exec frontend npm run format

format-backend:
	@echo "Formatting backend code..."
	docker-compose exec backend black .
	docker-compose exec backend isort .

type-check:
	@echo "Running type checks..."
	docker-compose exec frontend npm run type-check
	docker-compose exec backend mypy .

# Production
build:
	@echo "Building production images..."
	docker-compose -f docker-compose.prod.yml build

production:
	@echo "Starting production environment..."
	docker-compose -f docker-compose.prod.yml up -d

# Utilities
clean:
	@echo "Cleaning up containers and volumes..."
	docker-compose down -v --remove-orphans
	docker system prune -f

ps:
	docker-compose ps

shell-backend:
	docker-compose exec backend bash

shell-frontend:
	docker-compose exec frontend sh

# Health checks
health:
	@echo "Checking service health..."
	@curl -f http://localhost:3000/health || echo "Frontend: UNHEALTHY"
	@curl -f http://localhost:8000/health || echo "Backend: UNHEALTHY"
	@curl -f http://localhost:9000/minio/health/live || echo "MinIO: UNHEALTHY"