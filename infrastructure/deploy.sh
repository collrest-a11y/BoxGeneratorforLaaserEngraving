#!/bin/bash

# Production deployment script for Laser Engraving Suite
# This script deploys the application to a Kubernetes cluster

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

# Configuration
NAMESPACE="laser-engraving"
ENVIRONMENT=${1:-production}
IMAGE_TAG=${2:-latest}

print_status "Deploying Laser Engraving Suite to $ENVIRONMENT environment"
print_status "Using image tag: $IMAGE_TAG"

# Check if kubectl is available
if ! command -v kubectl &> /dev/null; then
    print_error "kubectl is not installed. Please install kubectl and try again."
    exit 1
fi

# Check if we're connected to the right cluster
CURRENT_CONTEXT=$(kubectl config current-context)
print_status "Current kubectl context: $CURRENT_CONTEXT"

read -p "Is this the correct cluster for $ENVIRONMENT deployment? (y/N): " -n 1 -r
echo
if [[ ! $REPLY =~ ^[Yy]$ ]]; then
    print_error "Deployment cancelled. Please switch to the correct cluster context."
    exit 1
fi

# Create namespace if it doesn't exist
print_status "Creating namespace $NAMESPACE..."
kubectl apply -f infrastructure/kubernetes/namespace.yaml

# Apply ConfigMap and Secrets
print_status "Applying configuration..."
kubectl apply -f infrastructure/kubernetes/configmap.yaml

print_warning "Make sure to update secrets with production values!"
kubectl apply -f infrastructure/kubernetes/secrets.yaml

# Deploy database
print_status "Deploying PostgreSQL..."
kubectl apply -f infrastructure/kubernetes/postgres.yaml

# Deploy Redis
print_status "Deploying Redis..."
kubectl apply -f infrastructure/kubernetes/redis.yaml

# Wait for database to be ready
print_status "Waiting for database to be ready..."
kubectl wait --for=condition=ready pod -l app=postgres -n $NAMESPACE --timeout=300s

# Deploy backend
print_status "Deploying backend services..."
# Update image tag in backend deployment
sed "s|ghcr.io/yourusername/laser-engraving-backend:latest|ghcr.io/yourusername/laser-engraving-backend:$IMAGE_TAG|g" \
    infrastructure/kubernetes/backend.yaml | kubectl apply -f -

# Deploy frontend
print_status "Deploying frontend services..."
# Update image tag in frontend deployment
sed "s|ghcr.io/yourusername/laser-engraving-frontend:latest|ghcr.io/yourusername/laser-engraving-frontend:$IMAGE_TAG|g" \
    infrastructure/kubernetes/frontend.yaml | kubectl apply -f -

# Wait for deployments to be ready
print_status "Waiting for backend deployment to be ready..."
kubectl wait --for=condition=available --timeout=300s deployment/backend -n $NAMESPACE

print_status "Waiting for frontend deployment to be ready..."
kubectl wait --for=condition=available --timeout=300s deployment/frontend -n $NAMESPACE

# Apply ingress
print_status "Configuring ingress..."
kubectl apply -f infrastructure/kubernetes/ingress.yaml

# Run database migrations
print_status "Running database migrations..."
kubectl exec -n $NAMESPACE deployment/backend -- alembic upgrade head

# Show deployment status
print_status "Deployment status:"
kubectl get pods -n $NAMESPACE
kubectl get services -n $NAMESPACE
kubectl get ingress -n $NAMESPACE

# Health checks
print_status "Running health checks..."
sleep 10

# Get service endpoints
BACKEND_HEALTH=$(kubectl get svc backend-service -n $NAMESPACE -o jsonpath='{.spec.clusterIP}')
FRONTEND_HEALTH=$(kubectl get svc frontend-service -n $NAMESPACE -o jsonpath='{.spec.clusterIP}')

# Port forward for health checks (in background)
kubectl port-forward -n $NAMESPACE svc/backend-service 8080:8000 &
BACKEND_PF_PID=$!

kubectl port-forward -n $NAMESPACE svc/frontend-service 3080:3000 &
FRONTEND_PF_PID=$!

sleep 5

# Check health endpoints
if curl -f http://localhost:8080/health > /dev/null 2>&1; then
    print_success "Backend health check passed"
else
    print_warning "Backend health check failed"
fi

if curl -f http://localhost:3080 > /dev/null 2>&1; then
    print_success "Frontend health check passed"
else
    print_warning "Frontend health check failed"
fi

# Clean up port forwards
kill $BACKEND_PF_PID $FRONTEND_PF_PID 2>/dev/null || true

print_success "Deployment completed!"
echo ""
echo "Application URLs:"
echo "  Frontend: https://yourdomain.com"
echo "  Backend API: https://api.yourdomain.com"
echo "  API Docs: https://api.yourdomain.com/docs"
echo ""
echo "To check logs:"
echo "  kubectl logs -f deployment/backend -n $NAMESPACE"
echo "  kubectl logs -f deployment/frontend -n $NAMESPACE"
echo ""
echo "To scale:"
echo "  kubectl scale deployment backend --replicas=5 -n $NAMESPACE"
echo "  kubectl scale deployment frontend --replicas=3 -n $NAMESPACE"