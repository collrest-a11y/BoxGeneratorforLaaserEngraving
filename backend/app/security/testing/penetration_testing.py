"""
Automated penetration testing framework for continuous security validation.
"""
import asyncio
import subprocess
import tempfile
import json
import os
from datetime import datetime, timedelta
from typing import Dict, List, Any, Optional, Tuple
from enum import Enum
from pathlib import Path
from pydantic import BaseModel, Field
from loguru import logger
import aiohttp
import aiofiles
import re

from ...core.config import settings
from ..monitoring.events import (
    SecurityEvent,
    SecurityEventType,
    SecurityEventSeverity,
    security_logger
)


class TestCategory(str, Enum):
    """Categories of penetration tests."""

    WEB_APPLICATION = "web_application"
    API_SECURITY = "api_security"
    AUTHENTICATION = "authentication"
    AUTHORIZATION = "authorization"
    INPUT_VALIDATION = "input_validation"
    FILE_UPLOAD = "file_upload"
    SESSION_MANAGEMENT = "session_management"
    NETWORK_SECURITY = "network_security"
    CONFIGURATION = "configuration"


class TestSeverity(str, Enum):
    """Severity levels for test findings."""

    INFO = "info"
    LOW = "low"
    MEDIUM = "medium"
    HIGH = "high"
    CRITICAL = "critical"


class TestStatus(str, Enum):
    """Status of test execution."""

    PENDING = "pending"
    RUNNING = "running"
    COMPLETED = "completed"
    FAILED = "failed"
    SKIPPED = "skipped"


class PenetrationTestResult(BaseModel):
    """Result of a penetration test."""

    test_id: str = Field(description="Unique test identifier")
    test_name: str = Field(description="Test name")
    category: TestCategory = Field(description="Test category")
    timestamp: datetime = Field(default_factory=datetime.utcnow)

    # Test execution
    status: TestStatus = Field(description="Test execution status")
    duration: float = Field(description="Test duration in seconds")
    target_url: Optional[str] = Field(None, description="Target URL tested")

    # Findings
    vulnerabilities_found: int = Field(0, description="Number of vulnerabilities found")
    findings: List[Dict[str, Any]] = Field(default_factory=list, description="Detailed findings")

    # Severity breakdown
    critical_count: int = Field(0, description="Critical vulnerabilities")
    high_count: int = Field(0, description="High severity vulnerabilities")
    medium_count: int = Field(0, description="Medium severity vulnerabilities")
    low_count: int = Field(0, description="Low severity vulnerabilities")

    # Test details
    test_parameters: Dict[str, Any] = Field(default_factory=dict, description="Test configuration")
    raw_output: Optional[str] = Field(None, description="Raw test output")
    error_message: Optional[str] = Field(None, description="Error message if test failed")

    class Config:
        json_encoders = {
            datetime: lambda v: v.isoformat()
        }


class PenetrationTest(BaseModel):
    """Definition of a penetration test."""

    test_id: str = Field(description="Unique test identifier")
    name: str = Field(description="Human-readable test name")
    description: str = Field(description="Test description")
    category: TestCategory = Field(description="Test category")

    # Test configuration
    tool: str = Field(description="Testing tool to use")
    command_template: str = Field(description="Command template with placeholders")
    timeout_seconds: int = Field(default=300, description="Test timeout in seconds")

    # Target configuration
    requires_auth: bool = Field(default=False, description="Whether test requires authentication")
    target_endpoints: List[str] = Field(default_factory=list, description="Specific endpoints to test")
    excluded_endpoints: List[str] = Field(default_factory=list, description="Endpoints to exclude")

    # Scheduling
    enabled: bool = Field(default=True, description="Whether test is enabled")
    frequency_hours: int = Field(default=24, description="How often to run the test")
    parallel_safe: bool = Field(default=True, description="Whether test can run in parallel")

    # Validation
    expected_patterns: List[str] = Field(default_factory=list, description="Patterns to look for in output")
    failure_patterns: List[str] = Field(default_factory=list, description="Patterns that indicate test failure")


class PenetrationTestRunner:
    """Service for running automated penetration tests."""

    def __init__(self):
        self.logger = logger.bind(component="penetration_testing")
        self.test_definitions: Dict[str, PenetrationTest] = {}
        self.test_results: List[PenetrationTestResult] = []
        self.running_tests: Dict[str, asyncio.Task] = {}

        # Initialize test definitions
        self._initialize_default_tests()

    def _initialize_default_tests(self):
        """Initialize default penetration tests."""

        # SQL Injection Test
        sql_injection_test = PenetrationTest(
            test_id="sql_injection_basic",
            name="SQL Injection - Basic",
            description="Basic SQL injection tests using sqlmap",
            category=TestCategory.INPUT_VALIDATION,
            tool="sqlmap",
            command_template="python -m sqlmap --batch --random-agent --level=1 --risk=1 --threads=2 --timeout=30 -u '{target_url}' --forms --dbs",
            timeout_seconds=600,
            frequency_hours=168,  # Weekly
            expected_patterns=[
                "identified the following injection point",
                "Parameter: ",
                "Type: "
            ],
            failure_patterns=[
                "no injection point(s) found",
                "connection timeout",
                "HTTP error"
            ]
        )
        self.add_test(sql_injection_test)

        # XSS Test
        xss_test = PenetrationTest(
            test_id="xss_basic",
            name="Cross-Site Scripting - Basic",
            description="Basic XSS tests using custom payloads",
            category=TestCategory.INPUT_VALIDATION,
            tool="custom",
            command_template="",  # Custom implementation
            timeout_seconds=300,
            frequency_hours=72,  # Every 3 days
            target_endpoints=["/search", "/contact", "/profile"],
            expected_patterns=[
                "XSS_PAYLOAD_EXECUTED",
                "<script>alert(",
                "javascript:"
            ]
        )
        self.add_test(xss_test)

        # Directory Traversal Test
        directory_traversal_test = PenetrationTest(
            test_id="directory_traversal",
            name="Directory Traversal",
            description="Test for directory traversal vulnerabilities",
            category=TestCategory.WEB_APPLICATION,
            tool="custom",
            command_template="",
            timeout_seconds=180,
            frequency_hours=48,
            expected_patterns=[
                "root:x:0:0:",
                "[boot loader]",
                "passwd",
                "etc/passwd"
            ]
        )
        self.add_test(directory_traversal_test)

        # Authentication Bypass Test
        auth_bypass_test = PenetrationTest(
            test_id="auth_bypass",
            name="Authentication Bypass",
            description="Test for authentication bypass vulnerabilities",
            category=TestCategory.AUTHENTICATION,
            tool="custom",
            command_template="",
            timeout_seconds=240,
            frequency_hours=24,
            target_endpoints=["/admin", "/dashboard", "/api/protected"]
        )
        self.add_test(auth_bypass_test)

        # File Upload Test
        file_upload_test = PenetrationTest(
            test_id="file_upload_security",
            name="File Upload Security",
            description="Test file upload security controls",
            category=TestCategory.FILE_UPLOAD,
            tool="custom",
            command_template="",
            timeout_seconds=300,
            frequency_hours=48,
            target_endpoints=["/upload", "/api/upload", "/files/upload"]
        )
        self.add_test(file_upload_test)

        # CSRF Test
        csrf_test = PenetrationTest(
            test_id="csrf_protection",
            name="CSRF Protection",
            description="Test CSRF protection mechanisms",
            category=TestCategory.WEB_APPLICATION,
            tool="custom",
            command_template="",
            timeout_seconds=180,
            frequency_hours=72
        )
        self.add_test(csrf_test)

        # Session Security Test
        session_test = PenetrationTest(
            test_id="session_security",
            name="Session Security",
            description="Test session management security",
            category=TestCategory.SESSION_MANAGEMENT,
            tool="custom",
            command_template="",
            timeout_seconds=300,
            frequency_hours=24,
            requires_auth=True
        )
        self.add_test(session_test)

        # API Security Test
        api_security_test = PenetrationTest(
            test_id="api_security_basic",
            name="API Security - Basic",
            description="Basic API security tests",
            category=TestCategory.API_SECURITY,
            tool="custom",
            command_template="",
            timeout_seconds=360,
            frequency_hours=24,
            target_endpoints=["/api/v1/*"]
        )
        self.add_test(api_security_test)

    def add_test(self, test: PenetrationTest):
        """Add a penetration test definition."""
        self.test_definitions[test.test_id] = test
        self.logger.info(f"Added penetration test: {test.name} ({test.test_id})")

    def remove_test(self, test_id: str):
        """Remove a penetration test definition."""
        if test_id in self.test_definitions:
            test_name = self.test_definitions[test_id].name
            del self.test_definitions[test_id]
            self.logger.info(f"Removed penetration test: {test_name} ({test_id})")

    async def run_test(self, test_id: str, target_url: Optional[str] = None) -> PenetrationTestResult:
        """Run a specific penetration test."""
        if test_id not in self.test_definitions:
            raise ValueError(f"Test {test_id} not found")

        test_def = self.test_definitions[test_id]

        if not test_def.enabled:
            result = PenetrationTestResult(
                test_id=test_id,
                test_name=test_def.name,
                category=test_def.category,
                status=TestStatus.SKIPPED,
                duration=0.0,
                error_message="Test is disabled"
            )
            return result

        # Use provided target or default
        test_target = target_url or getattr(settings, 'BASE_URL', 'http://localhost:8000')

        self.logger.info(f"Starting penetration test: {test_def.name} against {test_target}")

        start_time = datetime.utcnow()
        result = PenetrationTestResult(
            test_id=test_id,
            test_name=test_def.name,
            category=test_def.category,
            status=TestStatus.RUNNING,
            target_url=test_target,
            test_parameters={"target_url": test_target}
        )

        try:
            # Run the test based on tool type
            if test_def.tool == "sqlmap":
                result = await self._run_sqlmap_test(test_def, test_target, result)
            elif test_def.tool == "custom":
                result = await self._run_custom_test(test_def, test_target, result)
            else:
                result = await self._run_generic_tool_test(test_def, test_target, result)

            result.status = TestStatus.COMPLETED

        except asyncio.TimeoutError:
            result.status = TestStatus.FAILED
            result.error_message = f"Test timed out after {test_def.timeout_seconds} seconds"
            self.logger.warning(f"Test {test_id} timed out")

        except Exception as e:
            result.status = TestStatus.FAILED
            result.error_message = str(e)
            self.logger.error(f"Test {test_id} failed: {str(e)}")

        finally:
            # Calculate duration
            result.duration = (datetime.utcnow() - start_time).total_seconds()

            # Store result
            self.test_results.append(result)

            # Log security event
            await self._log_test_completion(result)

            self.logger.info(
                f"Penetration test completed: {test_def.name} - "
                f"Status: {result.status.value}, Vulnerabilities: {result.vulnerabilities_found}"
            )

        return result

    async def _run_sqlmap_test(
        self,
        test_def: PenetrationTest,
        target_url: str,
        result: PenetrationTestResult
    ) -> PenetrationTestResult:
        """Run SQLMap penetration test."""
        try:
            # Prepare command
            command = test_def.command_template.format(target_url=target_url)
            cmd_args = command.split()

            # Run SQLMap
            process = await asyncio.create_subprocess_exec(
                *cmd_args,
                stdout=asyncio.subprocess.PIPE,
                stderr=asyncio.subprocess.PIPE
            )

            # Wait with timeout
            stdout, stderr = await asyncio.wait_for(
                process.communicate(),
                timeout=test_def.timeout_seconds
            )

            result.raw_output = stdout.decode() + stderr.decode()

            # Parse SQLMap output
            findings = self._parse_sqlmap_output(result.raw_output)
            result.findings = findings
            result.vulnerabilities_found = len(findings)

            # Count by severity
            for finding in findings:
                severity = finding.get("severity", "low")
                if severity == "critical":
                    result.critical_count += 1
                elif severity == "high":
                    result.high_count += 1
                elif severity == "medium":
                    result.medium_count += 1
                else:
                    result.low_count += 1

        except Exception as e:
            result.error_message = str(e)
            raise

        return result

    def _parse_sqlmap_output(self, output: str) -> List[Dict[str, Any]]:
        """Parse SQLMap output for vulnerabilities."""
        findings = []

        # Look for injection points
        injection_pattern = r"Parameter: ([^\s]+).*?Type: ([^\n]+).*?Title: ([^\n]+)"
        matches = re.finditer(injection_pattern, output, re.DOTALL | re.MULTILINE)

        for match in matches:
            parameter = match.group(1)
            injection_type = match.group(2)
            title = match.group(3)

            finding = {
                "type": "SQL Injection",
                "parameter": parameter,
                "injection_type": injection_type,
                "title": title,
                "severity": "high",  # SQL injection is typically high severity
                "description": f"SQL injection vulnerability found in parameter '{parameter}'"
            }
            findings.append(finding)

        # Look for database enumeration
        if "available databases" in output.lower():
            finding = {
                "type": "Database Enumeration",
                "severity": "medium",
                "description": "Database enumeration was successful, indicating SQL injection vulnerability"
            }
            findings.append(finding)

        return findings

    async def _run_custom_test(
        self,
        test_def: PenetrationTest,
        target_url: str,
        result: PenetrationTestResult
    ) -> PenetrationTestResult:
        """Run custom penetration test."""

        if test_def.test_id == "xss_basic":
            return await self._run_xss_test(test_def, target_url, result)
        elif test_def.test_id == "directory_traversal":
            return await self._run_directory_traversal_test(test_def, target_url, result)
        elif test_def.test_id == "auth_bypass":
            return await self._run_auth_bypass_test(test_def, target_url, result)
        elif test_def.test_id == "file_upload_security":
            return await self._run_file_upload_test(test_def, target_url, result)
        elif test_def.test_id == "csrf_protection":
            return await self._run_csrf_test(test_def, target_url, result)
        elif test_def.test_id == "session_security":
            return await self._run_session_test(test_def, target_url, result)
        elif test_def.test_id == "api_security_basic":
            return await self._run_api_security_test(test_def, target_url, result)
        else:
            result.error_message = f"Unknown custom test: {test_def.test_id}"
            raise ValueError(result.error_message)

    async def _run_xss_test(
        self,
        test_def: PenetrationTest,
        target_url: str,
        result: PenetrationTestResult
    ) -> PenetrationTestResult:
        """Run XSS penetration test."""
        findings = []

        # XSS payloads to test
        xss_payloads = [
            "<script>alert('XSS')</script>",
            "<img src=x onerror=alert('XSS')>",
            "javascript:alert('XSS')",
            "';alert('XSS');//",
            "\"><script>alert('XSS')</script>",
            "<svg onload=alert('XSS')>",
            "%3Cscript%3Ealert('XSS')%3C/script%3E"
        ]

        async with aiohttp.ClientSession() as session:
            for endpoint in test_def.target_endpoints:
                test_url = target_url.rstrip('/') + endpoint

                for payload in xss_payloads:
                    try:
                        # Test GET parameter
                        get_url = f"{test_url}?q={payload}"
                        async with session.get(get_url) as response:
                            content = await response.text()

                            # Check if payload is reflected unescaped
                            if payload in content or payload.replace("'", '"') in content:
                                finding = {
                                    "type": "Reflected XSS",
                                    "url": get_url,
                                    "parameter": "q",
                                    "payload": payload,
                                    "severity": "medium",
                                    "description": f"XSS vulnerability found via GET parameter at {endpoint}"
                                }
                                findings.append(finding)

                        # Test POST parameter
                        post_data = {"q": payload, "search": payload}
                        async with session.post(test_url, data=post_data) as response:
                            content = await response.text()

                            if payload in content:
                                finding = {
                                    "type": "Reflected XSS",
                                    "url": test_url,
                                    "method": "POST",
                                    "payload": payload,
                                    "severity": "medium",
                                    "description": f"XSS vulnerability found via POST parameter at {endpoint}"
                                }
                                findings.append(finding)

                    except Exception as e:
                        self.logger.debug(f"XSS test error for {test_url}: {str(e)}")

        result.findings = findings
        result.vulnerabilities_found = len(findings)
        result.medium_count = len(findings)  # XSS typically medium severity

        return result

    async def _run_directory_traversal_test(
        self,
        test_def: PenetrationTest,
        target_url: str,
        result: PenetrationTestResult
    ) -> PenetrationTestResult:
        """Run directory traversal penetration test."""
        findings = []

        # Directory traversal payloads
        traversal_payloads = [
            "../../../etc/passwd",
            "..\\..\\..\\windows\\system32\\drivers\\etc\\hosts",
            "%2e%2e%2f%2e%2e%2f%2e%2e%2fetc%2fpasswd",
            "....//....//....//etc/passwd",
            "..%252f..%252f..%252fetc%252fpasswd",
            "..%c0%af..%c0%af..%c0%afetc%c0%afpasswd"
        ]

        async with aiohttp.ClientSession() as session:
            # Test common file endpoints
            file_endpoints = [
                "/file",
                "/download",
                "/view",
                "/api/file",
                "/static"
            ]

            for endpoint in file_endpoints:
                for payload in traversal_payloads:
                    try:
                        test_url = f"{target_url.rstrip('/')}{endpoint}?file={payload}"

                        async with session.get(test_url) as response:
                            content = await response.text()

                            # Check for signs of successful traversal
                            for pattern in test_def.expected_patterns:
                                if pattern in content:
                                    finding = {
                                        "type": "Directory Traversal",
                                        "url": test_url,
                                        "payload": payload,
                                        "severity": "high",
                                        "description": f"Directory traversal vulnerability found at {endpoint}"
                                    }
                                    findings.append(finding)
                                    break

                    except Exception as e:
                        self.logger.debug(f"Directory traversal test error: {str(e)}")

        result.findings = findings
        result.vulnerabilities_found = len(findings)
        result.high_count = len(findings)  # Directory traversal is high severity

        return result

    async def _run_auth_bypass_test(
        self,
        test_def: PenetrationTest,
        target_url: str,
        result: PenetrationTestResult
    ) -> PenetrationTestResult:
        """Run authentication bypass penetration test."""
        findings = []

        async with aiohttp.ClientSession() as session:
            for endpoint in test_def.target_endpoints:
                test_url = target_url.rstrip('/') + endpoint

                try:
                    # Test 1: Direct access without authentication
                    async with session.get(test_url) as response:
                        if response.status != 401 and response.status != 403:
                            content = await response.text()

                            # Check if we got sensitive content
                            if any(keyword in content.lower() for keyword in ["admin", "dashboard", "user", "settings"]):
                                finding = {
                                    "type": "Authentication Bypass",
                                    "url": test_url,
                                    "method": "Direct Access",
                                    "severity": "high",
                                    "description": f"Protected endpoint {endpoint} accessible without authentication"
                                }
                                findings.append(finding)

                    # Test 2: Header manipulation
                    headers_to_test = [
                        {"X-Forwarded-For": "127.0.0.1"},
                        {"X-Real-IP": "127.0.0.1"},
                        {"X-Forwarded-User": "admin"},
                        {"X-User": "admin"},
                        {"User": "admin"}
                    ]

                    for headers in headers_to_test:
                        async with session.get(test_url, headers=headers) as response:
                            if response.status == 200:
                                finding = {
                                    "type": "Authentication Bypass",
                                    "url": test_url,
                                    "method": "Header Manipulation",
                                    "headers": headers,
                                    "severity": "high",
                                    "description": f"Authentication bypass via header manipulation at {endpoint}"
                                }
                                findings.append(finding)

                except Exception as e:
                    self.logger.debug(f"Auth bypass test error: {str(e)}")

        result.findings = findings
        result.vulnerabilities_found = len(findings)
        result.high_count = len(findings)

        return result

    async def _run_file_upload_test(
        self,
        test_def: PenetrationTest,
        target_url: str,
        result: PenetrationTestResult
    ) -> PenetrationTestResult:
        """Run file upload security penetration test."""
        findings = []

        # Test files with different extensions and content
        test_files = [
            {"filename": "test.php", "content": "<?php phpinfo(); ?>", "content_type": "application/x-php"},
            {"filename": "test.jsp", "content": "<% out.println(\"JSP Test\"); %>", "content_type": "application/x-jsp"},
            {"filename": "test.exe", "content": "MZ" + "A" * 100, "content_type": "application/x-executable"},
            {"filename": "test.js", "content": "alert('XSS');", "content_type": "application/javascript"},
            {"filename": "test.html", "content": "<script>alert('XSS')</script>", "content_type": "text/html"},
            {"filename": "test..jpg", "content": "GIF89a" + "A" * 100, "content_type": "image/jpeg"},  # Double extension
            {"filename": "test.jpg.php", "content": "<?php phpinfo(); ?>", "content_type": "image/jpeg"}  # Double extension
        ]

        async with aiohttp.ClientSession() as session:
            for endpoint in test_def.target_endpoints:
                test_url = target_url.rstrip('/') + endpoint

                for test_file in test_files:
                    try:
                        # Create form data
                        data = aiohttp.FormData()
                        data.add_field('file',
                                     test_file["content"],
                                     filename=test_file["filename"],
                                     content_type=test_file["content_type"])

                        async with session.post(test_url, data=data) as response:
                            response_text = await response.text()

                            # Check if upload was successful when it shouldn't be
                            if response.status == 200 and any(success_indicator in response_text.lower()
                                                            for success_indicator in ["uploaded", "success", "saved"]):

                                severity = "critical" if test_file["filename"].endswith(('.php', '.jsp', '.exe')) else "medium"

                                finding = {
                                    "type": "Insecure File Upload",
                                    "url": test_url,
                                    "filename": test_file["filename"],
                                    "severity": severity,
                                    "description": f"Dangerous file type upload allowed: {test_file['filename']}"
                                }
                                findings.append(finding)

                    except Exception as e:
                        self.logger.debug(f"File upload test error: {str(e)}")

        result.findings = findings
        result.vulnerabilities_found = len(findings)

        # Count by severity
        for finding in findings:
            if finding["severity"] == "critical":
                result.critical_count += 1
            elif finding["severity"] == "medium":
                result.medium_count += 1

        return result

    async def _run_csrf_test(
        self,
        test_def: PenetrationTest,
        target_url: str,
        result: PenetrationTestResult
    ) -> PenetrationTestResult:
        """Run CSRF protection penetration test."""
        findings = []

        async with aiohttp.ClientSession() as session:
            # Test common state-changing endpoints
            endpoints_to_test = [
                "/api/user/update",
                "/api/settings",
                "/profile/update",
                "/admin/users",
                "/api/password/change"
            ]

            for endpoint in endpoints_to_test:
                test_url = target_url.rstrip('/') + endpoint

                try:
                    # Test POST without CSRF token
                    test_data = {
                        "email": "test@example.com",
                        "name": "Test User",
                        "action": "update"
                    }

                    async with session.post(test_url, data=test_data) as response:
                        # If request succeeds without CSRF token, it's a vulnerability
                        if response.status == 200:
                            content = await response.text()

                            # Check if action was actually performed
                            if any(success_indicator in content.lower()
                                 for success_indicator in ["updated", "saved", "success"]):

                                finding = {
                                    "type": "Missing CSRF Protection",
                                    "url": test_url,
                                    "method": "POST",
                                    "severity": "medium",
                                    "description": f"State-changing operation allowed without CSRF token at {endpoint}"
                                }
                                findings.append(finding)

                except Exception as e:
                    self.logger.debug(f"CSRF test error: {str(e)}")

        result.findings = findings
        result.vulnerabilities_found = len(findings)
        result.medium_count = len(findings)

        return result

    async def _run_session_test(
        self,
        test_def: PenetrationTest,
        target_url: str,
        result: PenetrationTestResult
    ) -> PenetrationTestResult:
        """Run session security penetration test."""
        findings = []

        async with aiohttp.ClientSession() as session:
            # Test 1: Session fixation
            try:
                login_url = target_url.rstrip('/') + "/auth/login"

                # Get initial session
                async with session.get(target_url) as response:
                    initial_cookies = response.cookies

                # Attempt login
                login_data = {
                    "username": "test@example.com",
                    "password": "testpassword"
                }

                async with session.post(login_url, data=login_data) as response:
                    if response.status == 200:
                        post_login_cookies = response.cookies

                        # Check if session ID changed after login
                        session_changed = True
                        for cookie_name in ['sessionid', 'session', 'JSESSIONID']:
                            if (cookie_name in initial_cookies and
                                cookie_name in post_login_cookies and
                                initial_cookies[cookie_name].value == post_login_cookies[cookie_name].value):
                                session_changed = False
                                break

                        if not session_changed:
                            finding = {
                                "type": "Session Fixation",
                                "url": login_url,
                                "severity": "medium",
                                "description": "Session ID does not change after authentication"
                            }
                            findings.append(finding)

            except Exception as e:
                self.logger.debug(f"Session fixation test error: {str(e)}")

            # Test 2: Check for secure cookie flags
            try:
                async with session.get(target_url) as response:
                    for cookie in response.cookies.values():
                        if 'session' in cookie.key.lower():
                            if not cookie.get('secure'):
                                finding = {
                                    "type": "Insecure Cookie",
                                    "cookie": cookie.key,
                                    "issue": "Missing Secure flag",
                                    "severity": "low",
                                    "description": f"Session cookie '{cookie.key}' missing Secure flag"
                                }
                                findings.append(finding)

                            if not cookie.get('httponly'):
                                finding = {
                                    "type": "Insecure Cookie",
                                    "cookie": cookie.key,
                                    "issue": "Missing HttpOnly flag",
                                    "severity": "medium",
                                    "description": f"Session cookie '{cookie.key}' missing HttpOnly flag"
                                }
                                findings.append(finding)

            except Exception as e:
                self.logger.debug(f"Cookie security test error: {str(e)}")

        result.findings = findings
        result.vulnerabilities_found = len(findings)

        # Count by severity
        for finding in findings:
            if finding["severity"] == "medium":
                result.medium_count += 1
            else:
                result.low_count += 1

        return result

    async def _run_api_security_test(
        self,
        test_def: PenetrationTest,
        target_url: str,
        result: PenetrationTestResult
    ) -> PenetrationTestResult:
        """Run API security penetration test."""
        findings = []

        async with aiohttp.ClientSession() as session:
            # Discover API endpoints
            api_endpoints = [
                "/api/v1/users",
                "/api/v1/auth",
                "/api/v1/boxes",
                "/api/v1/materials",
                "/api/v1/images"
            ]

            for endpoint in api_endpoints:
                test_url = target_url.rstrip('/') + endpoint

                try:
                    # Test 1: Unauthenticated access
                    async with session.get(test_url) as response:
                        if response.status == 200:
                            content = await response.text()
                            try:
                                data = json.loads(content)
                                if isinstance(data, (list, dict)) and data:
                                    finding = {
                                        "type": "Unauthenticated API Access",
                                        "url": test_url,
                                        "severity": "medium",
                                        "description": f"API endpoint {endpoint} accessible without authentication"
                                    }
                                    findings.append(finding)
                            except json.JSONDecodeError:
                                pass

                    # Test 2: HTTP methods
                    methods_to_test = ["DELETE", "PUT", "PATCH", "OPTIONS"]
                    for method in methods_to_test:
                        async with session.request(method, test_url) as response:
                            if response.status not in [404, 405, 501]:
                                finding = {
                                    "type": "Unexpected HTTP Method Allowed",
                                    "url": test_url,
                                    "method": method,
                                    "severity": "low",
                                    "description": f"HTTP {method} method allowed on {endpoint}"
                                }
                                findings.append(finding)

                    # Test 3: SQL Injection in API parameters
                    sql_payloads = ["'", "1' OR '1'='1", "'; DROP TABLE users; --"]
                    for payload in sql_payloads:
                        test_api_url = f"{test_url}?id={payload}"
                        async with session.get(test_api_url) as response:
                            if response.status == 500:
                                content = await response.text()
                                if any(error in content.lower() for error in ["sql", "database", "mysql", "postgres"]):
                                    finding = {
                                        "type": "SQL Injection in API",
                                        "url": test_api_url,
                                        "payload": payload,
                                        "severity": "high",
                                        "description": f"Possible SQL injection vulnerability in API parameter"
                                    }
                                    findings.append(finding)

                except Exception as e:
                    self.logger.debug(f"API security test error: {str(e)}")

        result.findings = findings
        result.vulnerabilities_found = len(findings)

        # Count by severity
        for finding in findings:
            if finding["severity"] == "high":
                result.high_count += 1
            elif finding["severity"] == "medium":
                result.medium_count += 1
            else:
                result.low_count += 1

        return result

    async def _run_generic_tool_test(
        self,
        test_def: PenetrationTest,
        target_url: str,
        result: PenetrationTestResult
    ) -> PenetrationTestResult:
        """Run generic tool-based penetration test."""
        # Prepare command
        command = test_def.command_template.format(target_url=target_url)
        cmd_args = command.split()

        # Run tool
        process = await asyncio.create_subprocess_exec(
            *cmd_args,
            stdout=asyncio.subprocess.PIPE,
            stderr=asyncio.subprocess.PIPE
        )

        stdout, stderr = await asyncio.wait_for(
            process.communicate(),
            timeout=test_def.timeout_seconds
        )

        result.raw_output = stdout.decode() + stderr.decode()

        # Parse output for vulnerabilities
        findings = self._parse_generic_output(result.raw_output, test_def)
        result.findings = findings
        result.vulnerabilities_found = len(findings)

        return result

    def _parse_generic_output(self, output: str, test_def: PenetrationTest) -> List[Dict[str, Any]]:
        """Parse generic tool output for vulnerabilities."""
        findings = []

        # Check for expected patterns that indicate vulnerabilities
        for pattern in test_def.expected_patterns:
            if re.search(pattern, output, re.IGNORECASE):
                finding = {
                    "type": "Vulnerability Detected",
                    "pattern": pattern,
                    "severity": "medium",
                    "description": f"Vulnerability pattern '{pattern}' found in output"
                }
                findings.append(finding)

        return findings

    async def _log_test_completion(self, result: PenetrationTestResult):
        """Log test completion as security event."""
        from uuid import uuid4

        # Map test status to event severity
        severity = SecurityEventSeverity.LOW
        if result.status == TestStatus.FAILED:
            severity = SecurityEventSeverity.MEDIUM
        elif result.vulnerabilities_found > 0:
            if result.critical_count > 0:
                severity = SecurityEventSeverity.CRITICAL
            elif result.high_count > 0:
                severity = SecurityEventSeverity.HIGH
            else:
                severity = SecurityEventSeverity.MEDIUM

        event = SecurityEvent(
            event_id=str(uuid4()),
            event_type=SecurityEventType.VULNERABILITY_DETECTED if result.vulnerabilities_found > 0 else SecurityEventType.DATA_ACCESS,
            severity=severity,
            description=f"Penetration test completed: {result.test_name}",
            details={
                "test_id": result.test_id,
                "test_name": result.test_name,
                "category": result.category.value,
                "status": result.status.value,
                "duration": result.duration,
                "vulnerabilities_found": result.vulnerabilities_found,
                "critical_count": result.critical_count,
                "high_count": result.high_count,
                "medium_count": result.medium_count,
                "low_count": result.low_count,
                "target_url": result.target_url
            },
            requires_investigation=result.vulnerabilities_found > 0
        )

        security_logger.log_event(event)

    async def run_all_tests(self, target_url: Optional[str] = None) -> List[PenetrationTestResult]:
        """Run all enabled penetration tests."""
        results = []

        for test_id, test_def in self.test_definitions.items():
            if test_def.enabled:
                try:
                    result = await self.run_test(test_id, target_url)
                    results.append(result)
                except Exception as e:
                    self.logger.error(f"Failed to run test {test_id}: {str(e)}")

        return results

    async def run_scheduled_tests(self):
        """Run tests that are due based on their schedule."""
        now = datetime.utcnow()
        due_tests = []

        for test_id, test_def in self.test_definitions.items():
            if not test_def.enabled:
                continue

            # Check if test is due
            last_run = self._get_last_test_run(test_id)
            if not last_run or (now - last_run) >= timedelta(hours=test_def.frequency_hours):
                due_tests.append(test_id)

        if due_tests:
            self.logger.info(f"Running {len(due_tests)} scheduled penetration tests")
            results = []

            for test_id in due_tests:
                try:
                    result = await self.run_test(test_id)
                    results.append(result)
                except Exception as e:
                    self.logger.error(f"Scheduled test {test_id} failed: {str(e)}")

            return results

        return []

    def _get_last_test_run(self, test_id: str) -> Optional[datetime]:
        """Get the timestamp of the last test run."""
        # Find the most recent result for this test
        test_results = [r for r in self.test_results if r.test_id == test_id]
        if test_results:
            return max(test_results, key=lambda x: x.timestamp).timestamp
        return None

    def get_test_results(self, test_id: Optional[str] = None, hours: int = 24) -> List[PenetrationTestResult]:
        """Get test results, optionally filtered by test ID and time range."""
        cutoff_time = datetime.utcnow() - timedelta(hours=hours)

        results = [r for r in self.test_results if r.timestamp >= cutoff_time]

        if test_id:
            results = [r for r in results if r.test_id == test_id]

        return sorted(results, key=lambda x: x.timestamp, reverse=True)

    def get_security_summary(self, hours: int = 24) -> Dict[str, Any]:
        """Get security test summary."""
        recent_results = self.get_test_results(hours=hours)

        summary = {
            "time_period_hours": hours,
            "total_tests_run": len(recent_results),
            "total_vulnerabilities": sum(r.vulnerabilities_found for r in recent_results),
            "by_severity": {
                "critical": sum(r.critical_count for r in recent_results),
                "high": sum(r.high_count for r in recent_results),
                "medium": sum(r.medium_count for r in recent_results),
                "low": sum(r.low_count for r in recent_results)
            },
            "by_category": {},
            "test_success_rate": 0
        }

        # Calculate by category
        for result in recent_results:
            category = result.category.value
            if category not in summary["by_category"]:
                summary["by_category"][category] = {"tests": 0, "vulnerabilities": 0}

            summary["by_category"][category]["tests"] += 1
            summary["by_category"][category]["vulnerabilities"] += result.vulnerabilities_found

        # Calculate success rate
        successful_tests = sum(1 for r in recent_results if r.status == TestStatus.COMPLETED)
        if recent_results:
            summary["test_success_rate"] = (successful_tests / len(recent_results)) * 100

        return summary


# Global penetration testing runner
penetration_tester = PenetrationTestRunner()