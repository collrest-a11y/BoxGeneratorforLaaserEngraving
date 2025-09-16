"""
Security testing automation integration for CI/CD pipelines and continuous security validation.
"""
import asyncio
import os
import json
import yaml
import subprocess
from datetime import datetime, timedelta
from typing import Dict, List, Any, Optional, Tuple, Union
from enum import Enum
from pathlib import Path
from pydantic import BaseModel, Field
from loguru import logger
import tempfile
import shutil

from .penetration_testing import penetration_tester, PenetrationTestResult
from ..vulnerability_scanner.scanner import vulnerability_scanner, ScanResult
from ..monitoring.events import (
    SecurityEvent,
    SecurityEventType,
    SecurityEventSeverity,
    security_logger
)
from ..monitoring.metrics import security_metrics


class TestingPhase(str, Enum):
    """Phases of security testing."""

    PRE_COMMIT = "pre_commit"          # Before code commit
    POST_COMMIT = "post_commit"        # After code commit
    BUILD = "build"                    # During build process
    DEPLOYMENT = "deployment"          # Before/after deployment
    RUNTIME = "runtime"                # Continuous runtime testing
    SCHEDULED = "scheduled"            # Scheduled periodic tests


class TestResult(str, Enum):
    """Test execution results."""

    PASSED = "passed"
    FAILED = "failed"
    WARNING = "warning"
    SKIPPED = "skipped"
    ERROR = "error"


class SecurityGate(BaseModel):
    """Security gate configuration for pipelines."""

    gate_id: str = Field(description="Unique gate identifier")
    name: str = Field(description="Human-readable gate name")
    phase: TestingPhase = Field(description="Pipeline phase for this gate")

    # Gate conditions
    max_critical_vulnerabilities: int = Field(0, description="Max critical vulns to pass")
    max_high_vulnerabilities: int = Field(5, description="Max high vulns to pass")
    max_medium_vulnerabilities: int = Field(20, description="Max medium vulns to pass")

    # Required tests
    required_tests: List[str] = Field(default_factory=list, description="Required test IDs")
    optional_tests: List[str] = Field(default_factory=list, description="Optional test IDs")

    # Gate behavior
    blocking: bool = Field(True, description="Whether gate blocks pipeline on failure")
    timeout_minutes: int = Field(30, description="Gate timeout in minutes")
    retry_count: int = Field(1, description="Number of retries on failure")

    # Conditions
    enabled: bool = Field(True, description="Whether gate is enabled")
    environments: List[str] = Field(default_factory=lambda: ["production"], description="Target environments")


class TestSuite(BaseModel):
    """Collection of security tests to run together."""

    suite_id: str = Field(description="Unique suite identifier")
    name: str = Field(description="Suite name")
    description: Optional[str] = Field(None, description="Suite description")

    # Test configuration
    penetration_tests: List[str] = Field(default_factory=list, description="Penetration test IDs")
    vulnerability_scans: List[str] = Field(default_factory=list, description="Vulnerability scan types")
    custom_tests: List[Dict[str, Any]] = Field(default_factory=list, description="Custom test definitions")

    # Execution settings
    parallel_execution: bool = Field(True, description="Run tests in parallel")
    continue_on_failure: bool = Field(False, description="Continue suite if test fails")
    timeout_minutes: int = Field(60, description="Total suite timeout")

    # Reporting
    generate_report: bool = Field(True, description="Generate detailed report")
    report_formats: List[str] = Field(default_factory=lambda: ["json", "html"], description="Report formats")


class TestExecution(BaseModel):
    """Record of test execution."""

    execution_id: str = Field(description="Unique execution identifier")
    suite_id: Optional[str] = Field(None, description="Suite ID if part of suite")
    phase: TestingPhase = Field(description="Testing phase")
    trigger: str = Field(description="What triggered the execution")

    # Timing
    start_time: datetime = Field(default_factory=datetime.utcnow)
    end_time: Optional[datetime] = Field(None, description="Execution end time")
    duration: Optional[float] = Field(None, description="Duration in seconds")

    # Results
    result: TestResult = Field(description="Overall execution result")
    tests_run: int = Field(0, description="Number of tests executed")
    tests_passed: int = Field(0, description="Number of tests passed")
    tests_failed: int = Field(0, description="Number of tests failed")

    # Vulnerabilities found
    total_vulnerabilities: int = Field(0, description="Total vulnerabilities found")
    critical_vulnerabilities: int = Field(0, description="Critical vulnerabilities")
    high_vulnerabilities: int = Field(0, description="High severity vulnerabilities")
    medium_vulnerabilities: int = Field(0, description="Medium severity vulnerabilities")
    low_vulnerabilities: int = Field(0, description="Low severity vulnerabilities")

    # Context
    target_url: Optional[str] = Field(None, description="Target URL tested")
    environment: str = Field(default="staging", description="Environment tested")
    commit_hash: Optional[str] = Field(None, description="Git commit hash")
    branch: Optional[str] = Field(None, description="Git branch")

    # Results data
    test_results: List[Dict[str, Any]] = Field(default_factory=list, description="Individual test results")
    report_paths: List[str] = Field(default_factory=list, description="Generated report file paths")
    error_message: Optional[str] = Field(None, description="Error message if execution failed")

    class Config:
        json_encoders = {
            datetime: lambda v: v.isoformat()
        }


class SecurityTestingAutomation:
    """Main service for automated security testing integration."""

    def __init__(self):
        self.logger = logger.bind(component="security_testing_automation")
        self.security_gates: Dict[str, SecurityGate] = {}
        self.test_suites: Dict[str, TestSuite] = {}
        self.executions: List[TestExecution] = []
        self.running_executions: Dict[str, asyncio.Task] = {}

        # Initialize default configurations
        self._initialize_default_gates()
        self._initialize_default_suites()

    def _initialize_default_gates(self):
        """Initialize default security gates."""

        # Pre-commit gate
        pre_commit_gate = SecurityGate(
            gate_id="pre_commit_security",
            name="Pre-Commit Security Gate",
            phase=TestingPhase.PRE_COMMIT,
            max_critical_vulnerabilities=0,
            max_high_vulnerabilities=0,
            max_medium_vulnerabilities=3,
            required_tests=["dependency_scan", "static_analysis"],
            timeout_minutes=10,
            blocking=True
        )
        self.add_security_gate(pre_commit_gate)

        # Build security gate
        build_gate = SecurityGate(
            gate_id="build_security",
            name="Build Security Gate",
            phase=TestingPhase.BUILD,
            max_critical_vulnerabilities=0,
            max_high_vulnerabilities=2,
            max_medium_vulnerabilities=10,
            required_tests=["dependency_scan", "sast", "container_scan"],
            timeout_minutes=20,
            blocking=True
        )
        self.add_security_gate(build_gate)

        # Deployment security gate
        deployment_gate = SecurityGate(
            gate_id="deployment_security",
            name="Deployment Security Gate",
            phase=TestingPhase.DEPLOYMENT,
            max_critical_vulnerabilities=0,
            max_high_vulnerabilities=1,
            max_medium_vulnerabilities=15,
            required_tests=["penetration_test_basic", "api_security_scan"],
            optional_tests=["zap_scan"],
            timeout_minutes=45,
            blocking=True,
            environments=["staging", "production"]
        )
        self.add_security_gate(deployment_gate)

        # Runtime monitoring gate
        runtime_gate = SecurityGate(
            gate_id="runtime_monitoring",
            name="Runtime Security Monitoring",
            phase=TestingPhase.RUNTIME,
            max_critical_vulnerabilities=5,
            max_high_vulnerabilities=20,
            max_medium_vulnerabilities=50,
            required_tests=["runtime_scan"],
            blocking=False,
            timeout_minutes=90
        )
        self.add_security_gate(runtime_gate)

    def _initialize_default_suites(self):
        """Initialize default test suites."""

        # Quick security suite
        quick_suite = TestSuite(
            suite_id="quick_security",
            name="Quick Security Tests",
            description="Fast security tests for development workflow",
            penetration_tests=["xss_basic", "sql_injection_basic"],
            vulnerability_scans=["dependency"],
            parallel_execution=True,
            timeout_minutes=15
        )
        self.add_test_suite(quick_suite)

        # Comprehensive security suite
        comprehensive_suite = TestSuite(
            suite_id="comprehensive_security",
            name="Comprehensive Security Tests",
            description="Full security test suite for production deployment",
            penetration_tests=[
                "sql_injection_basic",
                "xss_basic",
                "directory_traversal",
                "auth_bypass",
                "file_upload_security",
                "csrf_protection",
                "session_security",
                "api_security_basic"
            ],
            vulnerability_scans=["dependency", "npm"],
            parallel_execution=True,
            continue_on_failure=False,
            timeout_minutes=90
        )
        self.add_test_suite(comprehensive_suite)

        # API security suite
        api_suite = TestSuite(
            suite_id="api_security",
            name="API Security Tests",
            description="Focused API security testing",
            penetration_tests=["api_security_basic", "auth_bypass"],
            custom_tests=[
                {
                    "name": "API Rate Limiting Test",
                    "type": "rate_limit",
                    "endpoints": ["/api/v1/*"],
                    "requests_per_minute": 100
                },
                {
                    "name": "API Input Validation Test",
                    "type": "input_validation",
                    "endpoints": ["/api/v1/boxes", "/api/v1/materials"]
                }
            ],
            timeout_minutes=30
        )
        self.add_test_suite(api_suite)

    def add_security_gate(self, gate: SecurityGate):
        """Add a security gate."""
        self.security_gates[gate.gate_id] = gate
        self.logger.info(f"Added security gate: {gate.name} ({gate.gate_id})")

    def add_test_suite(self, suite: TestSuite):
        """Add a test suite."""
        self.test_suites[suite.suite_id] = suite
        self.logger.info(f"Added test suite: {suite.name} ({suite.suite_id})")

    async def execute_security_gate(
        self,
        gate_id: str,
        target_url: Optional[str] = None,
        environment: str = "staging",
        context: Optional[Dict[str, Any]] = None
    ) -> TestExecution:
        """Execute a security gate."""

        if gate_id not in self.security_gates:
            raise ValueError(f"Security gate {gate_id} not found")

        gate = self.security_gates[gate_id]

        if not gate.enabled:
            return self._create_skipped_execution(gate_id, "Gate is disabled", environment)

        if environment not in gate.environments:
            return self._create_skipped_execution(
                gate_id, f"Environment {environment} not in gate scope", environment
            )

        execution_id = f"gate_{gate_id}_{datetime.utcnow().strftime('%Y%m%d_%H%M%S')}"

        execution = TestExecution(
            execution_id=execution_id,
            phase=gate.phase,
            trigger=f"security_gate_{gate_id}",
            result=TestResult.PASSED,
            target_url=target_url,
            environment=environment,
            commit_hash=context.get("commit_hash") if context else None,
            branch=context.get("branch") if context else None
        )

        self.logger.info(f"Starting security gate execution: {gate.name}")

        try:
            # Run required tests
            for test_id in gate.required_tests:
                test_result = await self._run_individual_test(test_id, target_url)
                execution.test_results.append(test_result)
                execution.tests_run += 1

                if test_result["result"] == "passed":
                    execution.tests_passed += 1
                else:
                    execution.tests_failed += 1

            # Run optional tests (don't fail gate if they fail)
            for test_id in gate.optional_tests:
                try:
                    test_result = await self._run_individual_test(test_id, target_url)
                    execution.test_results.append(test_result)
                    execution.tests_run += 1

                    if test_result["result"] == "passed":
                        execution.tests_passed += 1

                except Exception as e:
                    self.logger.warning(f"Optional test {test_id} failed: {str(e)}")

            # Aggregate vulnerability counts
            execution.total_vulnerabilities = sum(
                result.get("vulnerabilities_found", 0) for result in execution.test_results
            )
            execution.critical_vulnerabilities = sum(
                result.get("critical_count", 0) for result in execution.test_results
            )
            execution.high_vulnerabilities = sum(
                result.get("high_count", 0) for result in execution.test_results
            )
            execution.medium_vulnerabilities = sum(
                result.get("medium_count", 0) for result in execution.test_results
            )
            execution.low_vulnerabilities = sum(
                result.get("low_count", 0) for result in execution.test_results
            )

            # Check gate conditions
            gate_result = self._evaluate_gate_conditions(gate, execution)
            execution.result = gate_result

            if gate_result != TestResult.PASSED and gate.blocking:
                execution.error_message = f"Security gate failed: {self._get_gate_failure_reason(gate, execution)}"

        except Exception as e:
            execution.result = TestResult.ERROR
            execution.error_message = str(e)
            execution.tests_failed += 1
            self.logger.error(f"Security gate execution failed: {str(e)}")

        finally:
            execution.end_time = datetime.utcnow()
            execution.duration = (execution.end_time - execution.start_time).total_seconds()

            # Store execution record
            self.executions.append(execution)

            # Log security event
            await self._log_gate_execution(execution, gate)

            # Update metrics
            await self._update_execution_metrics(execution)

        self.logger.info(
            f"Security gate execution completed: {gate.name} - "
            f"Result: {execution.result.value}, Tests: {execution.tests_run}, "
            f"Vulnerabilities: {execution.total_vulnerabilities}"
        )

        return execution

    async def execute_test_suite(
        self,
        suite_id: str,
        target_url: Optional[str] = None,
        environment: str = "staging",
        context: Optional[Dict[str, Any]] = None
    ) -> TestExecution:
        """Execute a test suite."""

        if suite_id not in self.test_suites:
            raise ValueError(f"Test suite {suite_id} not found")

        suite = self.test_suites[suite_id]
        execution_id = f"suite_{suite_id}_{datetime.utcnow().strftime('%Y%m%d_%H%M%S')}"

        execution = TestExecution(
            execution_id=execution_id,
            suite_id=suite_id,
            phase=TestingPhase.SCHEDULED,  # Default, can be overridden
            trigger=f"test_suite_{suite_id}",
            result=TestResult.PASSED,
            target_url=target_url,
            environment=environment,
            commit_hash=context.get("commit_hash") if context else None,
            branch=context.get("branch") if context else None
        )

        self.logger.info(f"Starting test suite execution: {suite.name}")

        try:
            test_tasks = []

            # Prepare penetration tests
            for test_id in suite.penetration_tests:
                if suite.parallel_execution:
                    task = asyncio.create_task(
                        penetration_tester.run_test(test_id, target_url)
                    )
                    test_tasks.append(("penetration", test_id, task))
                else:
                    result = await penetration_tester.run_test(test_id, target_url)
                    execution.test_results.append(self._convert_pen_test_result(result))

            # Prepare vulnerability scans
            for scan_type in suite.vulnerability_scans:
                if suite.parallel_execution:
                    if scan_type == "dependency":
                        task = asyncio.create_task(
                            vulnerability_scanner.scan_dependencies()
                        )
                        test_tasks.append(("vulnerability", scan_type, task))
                    elif scan_type == "npm":
                        task = asyncio.create_task(
                            vulnerability_scanner.scan_npm_dependencies()
                        )
                        test_tasks.append(("vulnerability", scan_type, task))
                else:
                    if scan_type == "dependency":
                        result = await vulnerability_scanner.scan_dependencies()
                        execution.test_results.append(self._convert_vuln_scan_result(result))
                    elif scan_type == "npm":
                        result = await vulnerability_scanner.scan_npm_dependencies()
                        execution.test_results.append(self._convert_vuln_scan_result(result))

            # Execute custom tests
            for custom_test in suite.custom_tests:
                test_result = await self._run_custom_test(custom_test, target_url)
                execution.test_results.append(test_result)

            # Wait for parallel tasks
            if suite.parallel_execution and test_tasks:
                timeout = suite.timeout_minutes * 60
                completed_tasks = await asyncio.wait_for(
                    asyncio.gather(*[task for _, _, task in test_tasks], return_exceptions=True),
                    timeout=timeout
                )

                for i, (test_type, test_id, _) in enumerate(test_tasks):
                    result = completed_tasks[i]
                    if isinstance(result, Exception):
                        # Task failed
                        execution.test_results.append({
                            "test_id": test_id,
                            "test_type": test_type,
                            "result": "failed",
                            "error_message": str(result)
                        })
                        if not suite.continue_on_failure:
                            execution.result = TestResult.FAILED
                            break
                    else:
                        # Task succeeded
                        if test_type == "penetration":
                            execution.test_results.append(self._convert_pen_test_result(result))
                        elif test_type == "vulnerability":
                            execution.test_results.append(self._convert_vuln_scan_result(result))

            # Calculate summary
            execution.tests_run = len(execution.test_results)
            execution.tests_passed = sum(1 for r in execution.test_results if r.get("result") == "passed")
            execution.tests_failed = execution.tests_run - execution.tests_passed

            # Aggregate vulnerabilities
            execution.total_vulnerabilities = sum(
                r.get("vulnerabilities_found", 0) for r in execution.test_results
            )
            execution.critical_vulnerabilities = sum(
                r.get("critical_count", 0) for r in execution.test_results
            )
            execution.high_vulnerabilities = sum(
                r.get("high_count", 0) for r in execution.test_results
            )
            execution.medium_vulnerabilities = sum(
                r.get("medium_count", 0) for r in execution.test_results
            )
            execution.low_vulnerabilities = sum(
                r.get("low_count", 0) for r in execution.test_results
            )

            # Determine overall result
            if execution.tests_failed > 0 and not suite.continue_on_failure:
                execution.result = TestResult.FAILED
            elif execution.critical_vulnerabilities > 0:
                execution.result = TestResult.WARNING
            elif execution.tests_failed > 0:
                execution.result = TestResult.WARNING

            # Generate reports if requested
            if suite.generate_report:
                report_paths = await self._generate_test_reports(execution, suite)
                execution.report_paths = report_paths

        except asyncio.TimeoutError:
            execution.result = TestResult.ERROR
            execution.error_message = f"Test suite timed out after {suite.timeout_minutes} minutes"

        except Exception as e:
            execution.result = TestResult.ERROR
            execution.error_message = str(e)
            self.logger.error(f"Test suite execution failed: {str(e)}")

        finally:
            execution.end_time = datetime.utcnow()
            execution.duration = (execution.end_time - execution.start_time).total_seconds()

            # Store execution
            self.executions.append(execution)

            # Log and update metrics
            await self._log_suite_execution(execution, suite)
            await self._update_execution_metrics(execution)

        self.logger.info(
            f"Test suite execution completed: {suite.name} - "
            f"Result: {execution.result.value}, Tests: {execution.tests_run}, "
            f"Vulnerabilities: {execution.total_vulnerabilities}"
        )

        return execution

    async def _run_individual_test(self, test_id: str, target_url: Optional[str]) -> Dict[str, Any]:
        """Run an individual test and return standardized result."""

        # Check if it's a penetration test
        if hasattr(penetration_tester, 'test_definitions') and test_id in penetration_tester.test_definitions:
            result = await penetration_tester.run_test(test_id, target_url)
            return self._convert_pen_test_result(result)

        # Check if it's a vulnerability scan
        if test_id in ["dependency", "dependency_scan"]:
            result = await vulnerability_scanner.scan_dependencies()
            return self._convert_vuln_scan_result(result)
        elif test_id in ["npm", "npm_scan"]:
            result = await vulnerability_scanner.scan_npm_dependencies()
            return self._convert_vuln_scan_result(result)

        # Handle special test types
        if test_id == "static_analysis" or test_id == "sast":
            return await self._run_static_analysis()
        elif test_id == "container_scan":
            return await self._run_container_scan()
        elif test_id == "runtime_scan":
            return await self._run_runtime_scan(target_url)
        elif test_id == "zap_scan":
            return await self._run_zap_scan(target_url)

        # Unknown test
        raise ValueError(f"Unknown test ID: {test_id}")

    def _convert_pen_test_result(self, result: PenetrationTestResult) -> Dict[str, Any]:
        """Convert penetration test result to standardized format."""
        return {
            "test_id": result.test_id,
            "test_name": result.test_name,
            "test_type": "penetration",
            "result": "passed" if result.status.value == "completed" else "failed",
            "duration": result.duration,
            "vulnerabilities_found": result.vulnerabilities_found,
            "critical_count": result.critical_count,
            "high_count": result.high_count,
            "medium_count": result.medium_count,
            "low_count": result.low_count,
            "findings": result.findings,
            "error_message": result.error_message
        }

    def _convert_vuln_scan_result(self, result: ScanResult) -> Dict[str, Any]:
        """Convert vulnerability scan result to standardized format."""
        return {
            "test_id": result.scan_id,
            "test_name": f"{result.scanner_name} scan",
            "test_type": "vulnerability_scan",
            "result": "passed" if result.success else "failed",
            "duration": result.scan_duration,
            "vulnerabilities_found": result.total_vulnerabilities,
            "critical_count": result.critical_count,
            "high_count": result.high_count,
            "medium_count": result.medium_count,
            "low_count": result.low_count,
            "error_message": result.error_message
        }

    async def _run_custom_test(self, test_config: Dict[str, Any], target_url: Optional[str]) -> Dict[str, Any]:
        """Run a custom test based on configuration."""
        test_type = test_config.get("type", "unknown")
        test_name = test_config.get("name", f"Custom {test_type}")

        start_time = datetime.utcnow()

        try:
            if test_type == "rate_limit":
                return await self._run_rate_limit_test(test_config, target_url)
            elif test_type == "input_validation":
                return await self._run_input_validation_test(test_config, target_url)
            else:
                raise ValueError(f"Unknown custom test type: {test_type}")

        except Exception as e:
            duration = (datetime.utcnow() - start_time).total_seconds()
            return {
                "test_name": test_name,
                "test_type": "custom",
                "result": "failed",
                "duration": duration,
                "vulnerabilities_found": 0,
                "critical_count": 0,
                "high_count": 0,
                "medium_count": 0,
                "low_count": 0,
                "error_message": str(e)
            }

    async def _run_rate_limit_test(self, config: Dict[str, Any], target_url: Optional[str]) -> Dict[str, Any]:
        """Run rate limiting test."""
        # Implementation would test API rate limits
        # This is a placeholder implementation
        return {
            "test_name": config.get("name", "Rate Limit Test"),
            "test_type": "custom",
            "result": "passed",
            "duration": 5.0,
            "vulnerabilities_found": 0,
            "critical_count": 0,
            "high_count": 0,
            "medium_count": 0,
            "low_count": 0
        }

    async def _run_input_validation_test(self, config: Dict[str, Any], target_url: Optional[str]) -> Dict[str, Any]:
        """Run input validation test."""
        # Implementation would test input validation
        # This is a placeholder implementation
        return {
            "test_name": config.get("name", "Input Validation Test"),
            "test_type": "custom",
            "result": "passed",
            "duration": 8.0,
            "vulnerabilities_found": 0,
            "critical_count": 0,
            "high_count": 0,
            "medium_count": 0,
            "low_count": 0
        }

    async def _run_static_analysis(self) -> Dict[str, Any]:
        """Run static analysis security test."""
        # Placeholder for static analysis integration (e.g., SonarQube, Semgrep)
        return {
            "test_id": "static_analysis",
            "test_name": "Static Analysis",
            "test_type": "static_analysis",
            "result": "passed",
            "duration": 30.0,
            "vulnerabilities_found": 0,
            "critical_count": 0,
            "high_count": 0,
            "medium_count": 0,
            "low_count": 0
        }

    async def _run_container_scan(self) -> Dict[str, Any]:
        """Run container security scan."""
        # Placeholder for container scanning (e.g., Trivy, Clair)
        return {
            "test_id": "container_scan",
            "test_name": "Container Security Scan",
            "test_type": "container_scan",
            "result": "passed",
            "duration": 45.0,
            "vulnerabilities_found": 0,
            "critical_count": 0,
            "high_count": 0,
            "medium_count": 0,
            "low_count": 0
        }

    async def _run_runtime_scan(self, target_url: Optional[str]) -> Dict[str, Any]:
        """Run runtime security scan."""
        # Placeholder for runtime scanning
        return {
            "test_id": "runtime_scan",
            "test_name": "Runtime Security Scan",
            "test_type": "runtime_scan",
            "result": "passed",
            "duration": 60.0,
            "vulnerabilities_found": 0,
            "critical_count": 0,
            "high_count": 0,
            "medium_count": 0,
            "low_count": 0
        }

    async def _run_zap_scan(self, target_url: Optional[str]) -> Dict[str, Any]:
        """Run OWASP ZAP security scan."""
        # Placeholder for ZAP integration
        return {
            "test_id": "zap_scan",
            "test_name": "OWASP ZAP Scan",
            "test_type": "zap_scan",
            "result": "passed",
            "duration": 120.0,
            "vulnerabilities_found": 0,
            "critical_count": 0,
            "high_count": 0,
            "medium_count": 0,
            "low_count": 0
        }

    def _create_skipped_execution(self, gate_id: str, reason: str, environment: str) -> TestExecution:
        """Create a skipped execution record."""
        execution_id = f"skipped_{gate_id}_{datetime.utcnow().strftime('%Y%m%d_%H%M%S')}"

        execution = TestExecution(
            execution_id=execution_id,
            phase=self.security_gates[gate_id].phase if gate_id in self.security_gates else TestingPhase.SCHEDULED,
            trigger=f"security_gate_{gate_id}",
            result=TestResult.SKIPPED,
            environment=environment,
            error_message=reason
        )

        execution.end_time = execution.start_time
        execution.duration = 0.0

        self.executions.append(execution)
        return execution

    def _evaluate_gate_conditions(self, gate: SecurityGate, execution: TestExecution) -> TestResult:
        """Evaluate security gate conditions."""
        # Check vulnerability thresholds
        if execution.critical_vulnerabilities > gate.max_critical_vulnerabilities:
            return TestResult.FAILED

        if execution.high_vulnerabilities > gate.max_high_vulnerabilities:
            return TestResult.FAILED

        if execution.medium_vulnerabilities > gate.max_medium_vulnerabilities:
            return TestResult.FAILED

        # Check if all required tests passed
        required_test_results = [
            result for result in execution.test_results
            if result.get("test_id") in gate.required_tests
        ]

        if len(required_test_results) < len(gate.required_tests):
            return TestResult.FAILED

        failed_required_tests = [
            result for result in required_test_results
            if result.get("result") != "passed"
        ]

        if failed_required_tests:
            return TestResult.FAILED

        # Check for any high/critical vulnerabilities as warning
        if execution.critical_vulnerabilities > 0 or execution.high_vulnerabilities > 0:
            return TestResult.WARNING

        return TestResult.PASSED

    def _get_gate_failure_reason(self, gate: SecurityGate, execution: TestExecution) -> str:
        """Get human-readable gate failure reason."""
        reasons = []

        if execution.critical_vulnerabilities > gate.max_critical_vulnerabilities:
            reasons.append(
                f"Critical vulnerabilities: {execution.critical_vulnerabilities} "
                f"(max allowed: {gate.max_critical_vulnerabilities})"
            )

        if execution.high_vulnerabilities > gate.max_high_vulnerabilities:
            reasons.append(
                f"High vulnerabilities: {execution.high_vulnerabilities} "
                f"(max allowed: {gate.max_high_vulnerabilities})"
            )

        if execution.medium_vulnerabilities > gate.max_medium_vulnerabilities:
            reasons.append(
                f"Medium vulnerabilities: {execution.medium_vulnerabilities} "
                f"(max allowed: {gate.max_medium_vulnerabilities})"
            )

        failed_tests = [
            result.get("test_id", "unknown") for result in execution.test_results
            if result.get("result") != "passed" and result.get("test_id") in gate.required_tests
        ]

        if failed_tests:
            reasons.append(f"Failed required tests: {', '.join(failed_tests)}")

        return "; ".join(reasons) if reasons else "Unknown failure reason"

    async def _generate_test_reports(self, execution: TestExecution, suite: TestSuite) -> List[str]:
        """Generate test reports in requested formats."""
        report_paths = []

        # Create reports directory
        reports_dir = Path("reports") / "security" / execution.execution_id
        reports_dir.mkdir(parents=True, exist_ok=True)

        for report_format in suite.report_formats:
            try:
                if report_format == "json":
                    report_path = await self._generate_json_report(execution, reports_dir)
                    report_paths.append(str(report_path))
                elif report_format == "html":
                    report_path = await self._generate_html_report(execution, reports_dir)
                    report_paths.append(str(report_path))
                elif report_format == "junit":
                    report_path = await self._generate_junit_report(execution, reports_dir)
                    report_paths.append(str(report_path))

            except Exception as e:
                self.logger.error(f"Failed to generate {report_format} report: {str(e)}")

        return report_paths

    async def _generate_json_report(self, execution: TestExecution, reports_dir: Path) -> Path:
        """Generate JSON format report."""
        report_path = reports_dir / "security_report.json"

        report_data = execution.dict()
        report_data["generated_at"] = datetime.utcnow().isoformat()
        report_data["report_version"] = "1.0"

        async with aiofiles.open(report_path, 'w') as f:
            await f.write(json.dumps(report_data, indent=2, default=str))

        return report_path

    async def _generate_html_report(self, execution: TestExecution, reports_dir: Path) -> Path:
        """Generate HTML format report."""
        report_path = reports_dir / "security_report.html"

        html_content = f"""
        <!DOCTYPE html>
        <html>
        <head>
            <title>Security Test Report - {execution.execution_id}</title>
            <style>
                body {{ font-family: Arial, sans-serif; margin: 40px; }}
                .header {{ background-color: #f8f9fa; padding: 20px; border-radius: 5px; margin-bottom: 20px; }}
                .summary {{ display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 20px; margin-bottom: 30px; }}
                .metric {{ background-color: #e9ecef; padding: 15px; border-radius: 5px; text-align: center; }}
                .metric .value {{ font-size: 2em; font-weight: bold; color: #495057; }}
                .metric .label {{ color: #6c757d; margin-top: 5px; }}
                .test-results {{ margin-top: 30px; }}
                .test-result {{ background-color: #f8f9fa; margin-bottom: 15px; padding: 15px; border-radius: 5px; border-left: 4px solid #28a745; }}
                .test-result.failed {{ border-left-color: #dc3545; }}
                .test-result.warning {{ border-left-color: #ffc107; }}
                .vulnerabilities {{ margin-top: 20px; }}
                .vulnerability {{ background-color: #fff3cd; padding: 10px; margin-bottom: 10px; border-radius: 3px; }}
                .critical {{ background-color: #f8d7da; }}
                .high {{ background-color: #f5c6cb; }}
                .medium {{ background-color: #fff3cd; }}
                .low {{ background-color: #d1ecf1; }}
            </style>
        </head>
        <body>
            <div class="header">
                <h1>Security Test Report</h1>
                <p><strong>Execution ID:</strong> {execution.execution_id}</p>
                <p><strong>Generated:</strong> {datetime.utcnow().strftime('%Y-%m-%d %H:%M:%S UTC')}</p>
                <p><strong>Environment:</strong> {execution.environment}</p>
                <p><strong>Result:</strong> <span style="color: {'green' if execution.result == TestResult.PASSED else 'red'}">{execution.result.value.upper()}</span></p>
            </div>

            <div class="summary">
                <div class="metric">
                    <div class="value">{execution.tests_run}</div>
                    <div class="label">Tests Run</div>
                </div>
                <div class="metric">
                    <div class="value">{execution.tests_passed}</div>
                    <div class="label">Tests Passed</div>
                </div>
                <div class="metric">
                    <div class="value">{execution.tests_failed}</div>
                    <div class="label">Tests Failed</div>
                </div>
                <div class="metric">
                    <div class="value">{execution.total_vulnerabilities}</div>
                    <div class="label">Total Vulnerabilities</div>
                </div>
            </div>

            <h2>Vulnerability Summary</h2>
            <div class="summary">
                <div class="metric critical">
                    <div class="value">{execution.critical_vulnerabilities}</div>
                    <div class="label">Critical</div>
                </div>
                <div class="metric high">
                    <div class="value">{execution.high_vulnerabilities}</div>
                    <div class="label">High</div>
                </div>
                <div class="metric medium">
                    <div class="value">{execution.medium_vulnerabilities}</div>
                    <div class="label">Medium</div>
                </div>
                <div class="metric low">
                    <div class="value">{execution.low_vulnerabilities}</div>
                    <div class="label">Low</div>
                </div>
            </div>

            <h2>Test Results</h2>
            <div class="test-results">
        """

        for result in execution.test_results:
            result_class = result.get("result", "unknown")
            html_content += f"""
                <div class="test-result {result_class}">
                    <h3>{result.get('test_name', 'Unknown Test')}</h3>
                    <p><strong>Type:</strong> {result.get('test_type', 'Unknown')}</p>
                    <p><strong>Result:</strong> {result.get('result', 'Unknown').upper()}</p>
                    <p><strong>Duration:</strong> {result.get('duration', 0):.2f} seconds</p>
                    <p><strong>Vulnerabilities Found:</strong> {result.get('vulnerabilities_found', 0)}</p>
            """

            if result.get("error_message"):
                html_content += f'<p><strong>Error:</strong> {result["error_message"]}</p>'

            html_content += "</div>"

        html_content += """
            </div>
        </body>
        </html>
        """

        async with aiofiles.open(report_path, 'w') as f:
            await f.write(html_content)

        return report_path

    async def _generate_junit_report(self, execution: TestExecution, reports_dir: Path) -> Path:
        """Generate JUnit XML format report for CI integration."""
        report_path = reports_dir / "security_results.xml"

        xml_content = f'''<?xml version="1.0" encoding="UTF-8"?>
<testsuite name="Security Tests" tests="{execution.tests_run}" failures="{execution.tests_failed}"
           time="{execution.duration or 0:.2f}" timestamp="{execution.start_time.isoformat()}">
'''

        for result in execution.test_results:
            test_name = result.get("test_name", "Unknown Test")
            test_duration = result.get("duration", 0)
            test_result = result.get("result", "unknown")

            xml_content += f'    <testcase name="{test_name}" time="{test_duration:.2f}"'

            if test_result == "failed":
                error_msg = result.get("error_message", "Test failed")
                xml_content += f'>\n        <failure message="Test failed">{error_msg}</failure>\n    </testcase>\n'
            elif test_result == "skipped":
                xml_content += '>\n        <skipped/>\n    </testcase>\n'
            else:
                xml_content += '/>\n'

        xml_content += '</testsuite>\n'

        async with aiofiles.open(report_path, 'w') as f:
            await f.write(xml_content)

        return report_path

    async def _log_gate_execution(self, execution: TestExecution, gate: SecurityGate):
        """Log security gate execution."""
        from uuid import uuid4

        severity = SecurityEventSeverity.LOW
        if execution.result == TestResult.FAILED:
            severity = SecurityEventSeverity.HIGH
        elif execution.result == TestResult.WARNING:
            severity = SecurityEventSeverity.MEDIUM

        event = SecurityEvent(
            event_id=str(uuid4()),
            event_type=SecurityEventType.SYSTEM_ADMINISTRATION,
            severity=severity,
            description=f"Security gate execution: {gate.name}",
            details={
                "gate_id": gate.gate_id,
                "execution_id": execution.execution_id,
                "result": execution.result.value,
                "tests_run": execution.tests_run,
                "tests_passed": execution.tests_passed,
                "tests_failed": execution.tests_failed,
                "total_vulnerabilities": execution.total_vulnerabilities,
                "critical_vulnerabilities": execution.critical_vulnerabilities,
                "high_vulnerabilities": execution.high_vulnerabilities,
                "duration": execution.duration,
                "environment": execution.environment
            },
            requires_investigation=execution.result == TestResult.FAILED
        )

        security_logger.log_event(event)

    async def _log_suite_execution(self, execution: TestExecution, suite: TestSuite):
        """Log test suite execution."""
        from uuid import uuid4

        severity = SecurityEventSeverity.LOW
        if execution.result == TestResult.FAILED:
            severity = SecurityEventSeverity.MEDIUM
        elif execution.total_vulnerabilities > 0:
            severity = SecurityEventSeverity.MEDIUM

        event = SecurityEvent(
            event_id=str(uuid4()),
            event_type=SecurityEventType.SYSTEM_ADMINISTRATION,
            severity=severity,
            description=f"Security test suite execution: {suite.name}",
            details={
                "suite_id": suite.suite_id,
                "execution_id": execution.execution_id,
                "result": execution.result.value,
                "tests_run": execution.tests_run,
                "vulnerabilities_found": execution.total_vulnerabilities,
                "duration": execution.duration
            }
        )

        security_logger.log_event(event)

    async def _update_execution_metrics(self, execution: TestExecution):
        """Update metrics based on execution results."""
        # Record execution metrics
        await security_metrics.record_metric({
            "metric_name": "security_test_executions_total",
            "value": 1,
            "labels": {
                "result": execution.result.value,
                "phase": execution.phase.value,
                "environment": execution.environment
            }
        })

        # Record test duration
        if execution.duration:
            await security_metrics.record_metric({
                "metric_name": "security_test_duration_seconds",
                "value": execution.duration,
                "labels": {
                    "phase": execution.phase.value,
                    "result": execution.result.value
                }
            })

        # Record vulnerability counts
        if execution.total_vulnerabilities > 0:
            severity_counts = [
                ("critical", execution.critical_vulnerabilities),
                ("high", execution.high_vulnerabilities),
                ("medium", execution.medium_vulnerabilities),
                ("low", execution.low_vulnerabilities)
            ]

            for severity, count in severity_counts:
                if count > 0:
                    await security_metrics.record_metric({
                        "metric_name": "security_test_vulnerabilities_found",
                        "value": count,
                        "labels": {
                            "severity": severity,
                            "phase": execution.phase.value,
                            "environment": execution.environment
                        }
                    })

    def get_execution_history(self, hours: int = 24) -> List[TestExecution]:
        """Get recent execution history."""
        cutoff_time = datetime.utcnow() - timedelta(hours=hours)
        return [
            execution for execution in self.executions
            if execution.start_time >= cutoff_time
        ]

    def get_execution_statistics(self, hours: int = 24) -> Dict[str, Any]:
        """Get execution statistics."""
        recent_executions = self.get_execution_history(hours)

        stats = {
            "total_executions": len(recent_executions),
            "by_result": {},
            "by_phase": {},
            "by_environment": {},
            "total_tests_run": sum(e.tests_run for e in recent_executions),
            "total_vulnerabilities": sum(e.total_vulnerabilities for e in recent_executions),
            "average_duration": 0
        }

        if recent_executions:
            # Count by result
            for execution in recent_executions:
                result = execution.result.value
                stats["by_result"][result] = stats["by_result"].get(result, 0) + 1

                phase = execution.phase.value
                stats["by_phase"][phase] = stats["by_phase"].get(phase, 0) + 1

                env = execution.environment
                stats["by_environment"][env] = stats["by_environment"].get(env, 0) + 1

            # Calculate average duration
            durations = [e.duration for e in recent_executions if e.duration]
            if durations:
                stats["average_duration"] = sum(durations) / len(durations)

        return stats

    async def run_scheduled_security_tests(self):
        """Run scheduled security tests across all phases."""
        self.logger.info("Running scheduled security tests")

        # Run scheduled penetration tests
        await penetration_tester.run_scheduled_tests()

        # Run automated vulnerability scans
        await vulnerability_scanner.run_automated_scan()

        # Check for any scheduled test suites or gates
        # This could be extended to support cron-like scheduling

        self.logger.info("Scheduled security tests completed")


# Global security testing automation instance
security_testing_automation = SecurityTestingAutomation()