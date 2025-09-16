@echo off
REM Development startup script for Laser Engraving Suite (Windows)
REM This script sets up and starts the development environment with hot reload

echo [INFO] Starting Laser Engraving Suite development environment...

REM Check if Docker is running
docker info >nul 2>&1
if errorlevel 1 (
    echo [ERROR] Docker is not running. Please start Docker Desktop and try again.
    pause
    exit /b 1
)

REM Check if docker-compose is available
docker-compose --version >nul 2>&1
if errorlevel 1 (
    echo [ERROR] docker-compose is not installed. Please install docker-compose and try again.
    pause
    exit /b 1
)

REM Create .env file if it doesn't exist
if not exist .env (
    echo [INFO] Creating .env file from template...
    copy .env.development .env
    echo [SUCCESS] .env file created. You may want to customize it for your setup.
)

REM Clean up any existing containers
echo [INFO] Cleaning up existing containers...
docker-compose down -v --remove-orphans

REM Pull latest images
echo [INFO] Pulling latest images...
docker-compose pull

REM Build and start services
echo [INFO] Building and starting services...
docker-compose up --build -d

REM Wait for services to be ready
echo [INFO] Waiting for services to be ready...

REM Wait for PostgreSQL (simple approach for Windows)
echo [INFO] Waiting for PostgreSQL...
timeout /t 10 /nobreak >nul

REM Wait for backend API
echo [INFO] Waiting for backend API...
:wait_backend
timeout /t 3 /nobreak >nul
curl -f http://localhost:8000/health >nul 2>&1
if errorlevel 1 goto wait_backend

REM Wait for frontend
echo [INFO] Waiting for frontend...
:wait_frontend
timeout /t 3 /nobreak >nul
curl -f http://localhost:3000 >nul 2>&1
if errorlevel 1 goto wait_frontend

echo [SUCCESS] Development environment is ready!
echo.
echo Services are running at:
echo   Frontend:  http://localhost:3000
echo   Backend:   http://localhost:8000
echo   API Docs:  http://localhost:8000/docs
echo   MinIO:     http://localhost:9001 (admin/admin)
echo   PostgreSQL: localhost:5432 (laser_user/laser_password)
echo   Redis:     localhost:6379
echo.
echo To view logs: docker-compose logs -f [service_name]
echo To stop:      docker-compose down
echo To restart:   docker-compose restart [service_name]
echo.

REM Show service status
echo [INFO] Service status:
docker-compose ps

echo.
set /p follow_logs="Do you want to follow the logs? (y/N): "
if /i "%follow_logs%"=="y" (
    docker-compose logs -f
)

pause