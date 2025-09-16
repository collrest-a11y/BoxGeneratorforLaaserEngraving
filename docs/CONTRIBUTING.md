# Contributing to Laser Engraving Suite

We welcome contributions to the Laser Engraving Suite! This document provides guidelines for contributing to the project.

## 🚀 Getting Started

### Prerequisites

Before you begin, ensure you have:

- **Node.js 18+** and npm
- **Python 3.11+** and pip
- **Docker** and Docker Compose
- **Git**

### Development Setup

1. **Fork and clone the repository**:
   ```bash
   git clone https://github.com/your-username/laser-engraving-suite.git
   cd laser-engraving-suite
   ```

2. **Set up environment variables**:
   ```bash
   cp .env.example .env
   # Edit .env with your configuration
   ```

3. **Start development environment**:
   ```bash
   docker-compose up -d
   ```

4. **Install dependencies**:
   ```bash
   # Frontend
   cd frontend && npm install

   # Backend
   cd ../backend && pip install -r requirements-dev.txt
   ```

5. **Set up pre-commit hooks**:
   ```bash
   cd frontend && npm run prepare
   cd ../backend && pre-commit install
   ```

## 📋 Development Workflow

### Branch Naming Convention

Use descriptive branch names with prefixes:

- `feature/` - New features
- `fix/` - Bug fixes
- `docs/` - Documentation updates
- `refactor/` - Code refactoring
- `test/` - Test improvements
- `ci/` - CI/CD changes

Examples:
- `feature/box-generation-api`
- `fix/authentication-token-expiry`
- `docs/api-documentation-update`

### Commit Message Format

We use [Conventional Commits](https://www.conventionalcommits.org/):

```
<type>[optional scope]: <description>

[optional body]

[optional footer(s)]
```

Types:
- `feat` - New feature
- `fix` - Bug fix
- `docs` - Documentation changes
- `style` - Code style changes (formatting, etc.)
- `refactor` - Code refactoring
- `test` - Adding or updating tests
- `ci` - CI/CD changes
- `chore` - Maintenance tasks

Examples:
```
feat(api): add box generation endpoint
fix(auth): resolve token expiration issue
docs: update installation instructions
```

### Code Style Guidelines

#### TypeScript/React (Frontend)

- Use TypeScript for all new code
- Follow React best practices and hooks patterns
- Use functional components with hooks
- Implement proper error boundaries
- Use Tailwind CSS for styling
- Write comprehensive tests for components

#### Python (Backend)

- Follow PEP 8 style guidelines
- Use type hints for all functions
- Write docstrings for modules, classes, and functions
- Use async/await for database operations
- Implement proper error handling
- Write comprehensive tests with good coverage

#### General Guidelines

- Write clear, self-documenting code
- Use meaningful variable and function names
- Keep functions small and focused
- Avoid code duplication
- Write tests for new functionality
- Update documentation when needed

## 🧪 Testing

### Running Tests

```bash
# Frontend tests
cd frontend
npm test                  # Run tests
npm run test:watch       # Watch mode
npm run test:coverage    # With coverage

# Backend tests
cd backend
pytest                   # Run tests
pytest --cov=app        # With coverage
pytest -v               # Verbose output
```

### Test Requirements

- **Unit tests** for all new functions and components
- **Integration tests** for API endpoints
- **E2E tests** for critical user flows
- **Minimum 80% code coverage** for new code
- **All tests must pass** before merging

### Writing Tests

#### Frontend (Jest + React Testing Library)

```typescript
import { render, screen, fireEvent } from '@testing-library/react'
import { BoxGenerator } from './BoxGenerator'

describe('BoxGenerator', () => {
  it('should generate box with correct dimensions', () => {
    render(<BoxGenerator />)

    fireEvent.change(screen.getByLabelText(/width/i), {
      target: { value: '100' }
    })

    expect(screen.getByText(/100mm/i)).toBeInTheDocument()
  })
})
```

#### Backend (pytest + FastAPI)

```python
import pytest
from fastapi.testclient import TestClient
from app.main import app

client = TestClient(app)

def test_create_project():
    response = client.post(
        "/api/v1/projects",
        json={"name": "Test Project", "width": 100}
    )
    assert response.status_code == 201
    assert response.json()["data"]["name"] == "Test Project"
```

## 📝 Documentation

### Types of Documentation

1. **Code Documentation**: Inline comments and docstrings
2. **API Documentation**: OpenAPI/Swagger specs
3. **User Documentation**: User guides and tutorials
4. **Developer Documentation**: Setup and contribution guides

### Documentation Standards

- Use clear, concise language
- Include code examples
- Keep documentation up-to-date with code changes
- Use Markdown for all documentation files
- Include screenshots for UI-related documentation

## 🔄 Pull Request Process

### Before Submitting

1. **Test your changes**:
   ```bash
   npm run test:all  # Frontend
   make check        # Backend
   ```

2. **Check code quality**:
   ```bash
   npm run lint      # Frontend
   make lint         # Backend
   ```

3. **Update documentation** if needed

4. **Ensure all CI checks pass**

### Pull Request Template

Use this template for your PR description:

```markdown
## Description
Brief description of changes made.

## Type of Change
- [ ] Bug fix (non-breaking change which fixes an issue)
- [ ] New feature (non-breaking change which adds functionality)
- [ ] Breaking change (fix or feature that would cause existing functionality to not work as expected)
- [ ] Documentation update

## Testing
- [ ] I have added tests that prove my fix is effective or that my feature works
- [ ] New and existing unit tests pass locally with my changes
- [ ] I have tested this change manually

## Checklist
- [ ] My code follows the style guidelines of this project
- [ ] I have performed a self-review of my own code
- [ ] I have commented my code, particularly in hard-to-understand areas
- [ ] I have made corresponding changes to the documentation
- [ ] My changes generate no new warnings
- [ ] I have added tests that prove my fix is effective or that my feature works
- [ ] New and existing unit tests pass locally with my changes
```

### Review Process

1. **Automated checks** must pass (CI/CD pipeline)
2. **Code review** by at least one maintainer
3. **Documentation review** if applicable
4. **Manual testing** for UI changes
5. **Approval** from project maintainer

## 🐛 Bug Reports

### Before Reporting

1. **Search existing issues** to avoid duplicates
2. **Update to latest version** and test again
3. **Check documentation** for known issues

### Bug Report Template

```markdown
**Describe the bug**
A clear and concise description of what the bug is.

**To Reproduce**
Steps to reproduce the behavior:
1. Go to '...'
2. Click on '....'
3. Scroll down to '....'
4. See error

**Expected behavior**
A clear and concise description of what you expected to happen.

**Screenshots**
If applicable, add screenshots to help explain your problem.

**Environment:**
 - OS: [e.g. Windows 10, macOS 12.0, Ubuntu 20.04]
 - Browser [e.g. chrome, safari] (if applicable)
 - Version [e.g. 1.0.0]

**Additional context**
Add any other context about the problem here.
```

## 💡 Feature Requests

### Feature Request Template

```markdown
**Is your feature request related to a problem? Please describe.**
A clear and concise description of what the problem is.

**Describe the solution you'd like**
A clear and concise description of what you want to happen.

**Describe alternatives you've considered**
A clear and concise description of any alternative solutions or features you've considered.

**Additional context**
Add any other context or screenshots about the feature request here.
```

## 📚 Resources

- [FastAPI Documentation](https://fastapi.tiangolo.com/)
- [Next.js Documentation](https://nextjs.org/docs)
- [React Testing Library](https://testing-library.com/docs/react-testing-library/intro/)
- [pytest Documentation](https://docs.pytest.org/)
- [Conventional Commits](https://www.conventionalcommits.org/)

## 🎯 Code of Conduct

This project and everyone participating in it is governed by our [Code of Conduct](CODE_OF_CONDUCT.md). By participating, you are expected to uphold this code.

## 📞 Getting Help

- **Documentation**: Check the [docs](./docs/) directory
- **Issues**: [GitHub Issues](https://github.com/your-org/laser-engraving-suite/issues)
- **Discussions**: [GitHub Discussions](https://github.com/your-org/laser-engraving-suite/discussions)
- **Email**: support@example.com

Thank you for contributing to Laser Engraving Suite! 🎉