#!/bin/bash

# Development startup script for Laser Engraving Suite
# This script sets up and starts the development environment with hot reload

set -e

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# Function to print colored output
print_status() {
    echo -e "${BLUE}[INFO]${NC} $1"
}

print_success() {
    echo -e "${GREEN}[SUCCESS]${NC} $1"
}

print_warning() {
    echo -e "${YELLOW}[WARNING]${NC} $1"
}

print_error() {
    echo -e "${RED}[ERROR]${NC} $1"
}

# Check if Docker is running
if ! docker info > /dev/null 2>&1; then
    print_error "Docker is not running. Please start Docker and try again."
    exit 1
fi

# Check if docker-compose is available
if ! command -v docker-compose &> /dev/null; then
    print_error "docker-compose is not installed. Please install docker-compose and try again."
    exit 1
fi

print_status "Starting Laser Engraving Suite development environment..."

# Create .env file if it doesn't exist
if [ ! -f .env ]; then
    print_status "Creating .env file from template..."
    cp .env.development .env
    print_success ".env file created. You may want to customize it for your setup."
fi

# Clean up any existing containers
print_status "Cleaning up existing containers..."
docker-compose down -v --remove-orphans

# Pull latest images
print_status "Pulling latest images..."
docker-compose pull

# Build and start services
print_status "Building and starting services..."
docker-compose up --build -d

# Wait for services to be ready
print_status "Waiting for services to be ready..."

# Wait for PostgreSQL
print_status "Waiting for PostgreSQL..."
timeout 60 bash -c 'until docker-compose exec postgres pg_isready -U laser_user -d laser_db; do sleep 2; done'

# Wait for Redis
print_status "Waiting for Redis..."
timeout 30 bash -c 'until docker-compose exec redis redis-cli ping; do sleep 2; done'

# Wait for MinIO
print_status "Waiting for MinIO..."
timeout 60 bash -c 'until curl -f http://localhost:9000/minio/health/live; do sleep 2; done'

# Wait for backend
print_status "Waiting for backend API..."
timeout 120 bash -c 'until curl -f http://localhost:8000/health; do sleep 3; done'

# Wait for frontend
print_status "Waiting for frontend..."
timeout 120 bash -c 'until curl -f http://localhost:3000; do sleep 3; done'

print_success "Development environment is ready!"
echo ""
echo "Services are running at:"
echo "  Frontend:  http://localhost:3000"
echo "  Backend:   http://localhost:8000"
echo "  API Docs:  http://localhost:8000/docs"
echo "  MinIO:     http://localhost:9001 (admin/admin)"
echo "  PostgreSQL: localhost:5432 (laser_user/laser_password)"
echo "  Redis:     localhost:6379"
echo ""
echo "To view logs: docker-compose logs -f [service_name]"
echo "To stop:      docker-compose down"
echo "To restart:   docker-compose restart [service_name]"
echo ""

# Show service status
print_status "Service status:"
docker-compose ps

# Offer to show logs
echo ""
read -p "Do you want to follow the logs? (y/N): " -n 1 -r
echo
if [[ $REPLY =~ ^[Yy]$ ]]; then
    docker-compose logs -f
fi