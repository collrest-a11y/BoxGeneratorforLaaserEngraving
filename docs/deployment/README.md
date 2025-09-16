# Deployment Documentation

Comprehensive deployment guides for the Laser Engraving Suite across different environments.

## 🚀 Quick Deployment Links

- **[Local Development](./local-development.md)** - Docker Compose setup
- **[Production Deployment](./production.md)** - Cloud deployment guide
- **[CI/CD Pipeline](./cicd.md)** - Automated deployment setup
- **[Environment Configuration](./environment-config.md)** - Configuration management
- **[Monitoring & Logging](./monitoring.md)** - Observability setup

## 📋 Deployment Options

### 1. Local Development
```bash
# Quick start
docker-compose up -d

# With custom configuration
cp .env.example .env
docker-compose up -d
```

### 2. Staging Environment
```bash
# Deploy to staging
docker-compose -f docker-compose.staging.yml up -d

# Run migrations
docker-compose exec backend alembic upgrade head
```

### 3. Production Environment
```bash
# Deploy to production
docker-compose -f docker-compose.prod.yml up -d

# Setup monitoring
docker-compose -f docker-compose.monitoring.yml up -d
```

## 🏗️ Infrastructure Requirements

### Minimum Requirements
- **CPU**: 2 cores
- **RAM**: 4GB
- **Storage**: 20GB SSD
- **Network**: 1Gbps

### Recommended Production
- **CPU**: 4+ cores
- **RAM**: 8GB+
- **Storage**: 100GB+ SSD
- **Network**: 10Gbps
- **Load Balancer**: Required for HA

## 🔧 Configuration Management

### Environment Variables
```bash
# Database
DATABASE_URL=postgresql://user:pass@host:5432/db
POSTGRES_USER=laser_user
POSTGRES_PASSWORD=secure_password
POSTGRES_DB=laser_engraving

# Backend API
BACKEND_SECRET_KEY=your-secret-key-here
BACKEND_CORS_ORIGINS=https://yourdomain.com
JWT_SECRET_KEY=jwt-secret-key

# Storage
S3_ENDPOINT=https://s3.amazonaws.com
S3_ACCESS_KEY=your-access-key
S3_SECRET_KEY=your-secret-key
S3_BUCKET_NAME=laser-engraving-files

# Monitoring
SENTRY_DSN=https://your-sentry-dsn
DATADOG_API_KEY=your-datadog-key
```

### Secrets Management
- Use environment-specific `.env` files
- Store sensitive data in secure vaults
- Rotate secrets regularly
- Never commit secrets to version control

## 🔄 CI/CD Pipeline

### GitHub Actions Workflow
```yaml
name: Deploy to Production

on:
  push:
    branches: [ main ]

jobs:
  deploy:
    runs-on: ubuntu-latest
    steps:
    - name: Deploy to production
      run: |
        # Deployment script here
```

### Deployment Stages
1. **Test**: Run all tests
2. **Build**: Create Docker images
3. **Security Scan**: Check for vulnerabilities
4. **Deploy Staging**: Deploy to staging environment
5. **Integration Tests**: Run E2E tests
6. **Deploy Production**: Deploy to production
7. **Health Check**: Verify deployment

## 📊 Monitoring & Health Checks

### Application Health
```bash
# API health check
curl http://localhost:8000/health

# Database connectivity
curl http://localhost:8000/health/db

# Storage connectivity
curl http://localhost:8000/health/storage
```

### Metrics Collection
- Application performance metrics
- Database query performance
- File upload/download metrics
- User activity analytics

### Alerting
- High error rates
- Slow response times
- Database connection issues
- Storage capacity warnings

## 🔒 Security Considerations

### SSL/TLS Configuration
```nginx
server {
    listen 443 ssl http2;
    ssl_certificate /path/to/cert.pem;
    ssl_certificate_key /path/to/key.pem;
    ssl_protocols TLSv1.2 TLSv1.3;
}
```

### Security Headers
```nginx
add_header X-Frame-Options "SAMEORIGIN" always;
add_header X-XSS-Protection "1; mode=block" always;
add_header X-Content-Type-Options "nosniff" always;
add_header Referrer-Policy "no-referrer-when-downgrade" always;
add_header Content-Security-Policy "default-src 'self'" always;
```

### Network Security
- Configure firewalls
- Use VPC/private networks
- Implement rate limiting
- Enable DDoS protection

## 🔧 Troubleshooting

### Common Issues

#### Database Connection Errors
```bash
# Check database status
docker-compose exec db pg_isready -U postgres

# View database logs
docker-compose logs db
```

#### High Memory Usage
```bash
# Monitor container resource usage
docker stats

# Check application metrics
curl http://localhost:8000/metrics
```

#### SSL Certificate Issues
```bash
# Check certificate validity
openssl x509 -in cert.pem -text -noout

# Test SSL configuration
openssl s_client -connect yourdomain.com:443
```

### Debug Commands
```bash
# View application logs
docker-compose logs -f backend
docker-compose logs -f frontend

# Execute commands in containers
docker-compose exec backend bash
docker-compose exec db psql -U postgres

# Check container health
docker-compose ps
```

## 📈 Scaling Considerations

### Horizontal Scaling
- Load balancer configuration
- Database read replicas
- File storage clustering
- Cache layer scaling

### Vertical Scaling
- CPU and memory upgrades
- Storage optimization
- Network bandwidth
- Database tuning

### Auto-scaling
- Container orchestration
- Resource-based scaling
- Predictive scaling
- Cost optimization

## 🚀 Deployment Checklist

### Pre-deployment
- [ ] All tests passing
- [ ] Security scan completed
- [ ] Configuration reviewed
- [ ] Backup created
- [ ] Rollback plan prepared

### During Deployment
- [ ] Monitor deployment progress
- [ ] Check application health
- [ ] Verify database migrations
- [ ] Test critical functionality

### Post-deployment
- [ ] Monitor error rates
- [ ] Check performance metrics
- [ ] Verify user functionality
- [ ] Update documentation

## 📞 Support & Resources

- **Documentation**: [Full Documentation](../README.md)
- **Issues**: [GitHub Issues](https://github.com/your-org/laser-engraving-suite/issues)
- **Monitoring**: [Dashboard Link]
- **Support Email**: devops@example.com

---

For detailed deployment instructions for specific environments, see the individual guides in this directory.