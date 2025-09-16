.PHONY: help install install-dev test test-cov lint format type-check clean

help:  ## Show this help
	@grep -E '^[a-zA-Z_-]+:.*?## .*$$' $(MAKEFILE_LIST) | sort | awk 'BEGIN {FS = ":.*?## "}; {printf "\033[36m%-20s\033[0m %s\n", $$1, $$2}'

install:  ## Install production dependencies
	pip install -r requirements.txt

install-dev:  ## Install development dependencies
	pip install -r requirements-dev.txt

test:  ## Run tests
	pytest

test-cov:  ## Run tests with coverage
	pytest --cov=app --cov-report=term-missing --cov-report=html

lint:  ## Run all linting tools
	flake8 app tests
	black --check app tests
	isort --check-only app tests

format:  ## Format code with black and isort
	black app tests
	isort app tests

type-check:  ## Run mypy type checking
	mypy app

clean:  ## Clean up cache and temporary files
	find . -type f -name "*.pyc" -delete
	find . -type d -name "__pycache__" -delete
	find . -type d -name "*.egg-info" -exec rm -rf {} +
	rm -rf .pytest_cache
	rm -rf .mypy_cache
	rm -rf htmlcov
	rm -rf dist
	rm -rf build

check:  ## Run all checks (lint, type-check, test)
	make lint
	make type-check
	make test

dev-setup:  ## Set up development environment
	python -m venv venv
	@echo "Activate virtual environment with: source venv/bin/activate (Linux/Mac) or venv\Scripts\activate (Windows)"
	@echo "Then run: make install-dev"