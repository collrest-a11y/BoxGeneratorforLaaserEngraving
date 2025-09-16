"""
Input security middleware for SQL injection and XSS protection.
"""
import re
import html
import urllib.parse
from typing import Any, Dict, List, Optional, Union, Callable, Set
from fastapi import Request, Response, HTTPException, status
from fastapi.responses import JSONResponse
from starlette.middleware.base import BaseHTTPMiddleware
from loguru import logger
import json


class InputSecurityError(HTTPException):
    """Exception raised for input security violations."""

    def __init__(self, detail: str = "Input security violation detected"):
        super().__init__(status_code=status.HTTP_400_BAD_REQUEST, detail=detail)


class SQLInjectionDetector:
    """SQL injection detection and prevention."""

    # Common SQL injection patterns
    SQL_INJECTION_PATTERNS = [
        # Basic SQL keywords
        r"(?i)(\bunion\b.*\bselect\b)",
        r"(?i)(\bselect\b.*\bfrom\b)",
        r"(?i)(\binsert\b.*\binto\b)",
        r"(?i)(\bupdate\b.*\bset\b)",
        r"(?i)(\bdelete\b.*\bfrom\b)",
        r"(?i)(\bdrop\b.*\btable\b)",
        r"(?i)(\balter\b.*\btable\b)",
        r"(?i)(\bcreate\b.*\btable\b)",
        r"(?i)(\btruncate\b.*\btable\b)",

        # SQL injection techniques
        r"(?i)(\bor\b.*\d+\s*=\s*\d+)",
        r"(?i)(\band\b.*\d+\s*=\s*\d+)",
        r"(?i)(\d+\s*=\s*\d+)",
        r"(?i)(1\s*=\s*1)",
        r"(?i)(\'\s*or\s*\'\s*=\s*\')",
        r"(?i)(\"\s*or\s*\"\s*=\s*\")",
        r"(?i)(\'\s*or\s*1\s*=\s*1)",
        r"(?i)(\"\s*or\s*1\s*=\s*1)",
        r"(?i)(\bor\b.*\btrue\b)",
        r"(?i)(\band\b.*\bfalse\b)",

        # Comment injection
        r"(?i)(--\s*\w+)",
        r"(?i)(/\*.*\*/)",
        r"(?i)(#\s*\w+)",

        # UNION attacks
        r"(?i)(\bunion\b.*\ball\b.*\bselect\b)",
        r"(?i)(\bunion\b.*\bselect\b.*null)",
        r"(?i)(\bunion\b.*\bselect\b.*\d+)",

        # Time-based attacks
        r"(?i)(\bwaitfor\b.*\bdelay\b)",
        r"(?i)(\bsleep\b\s*\(\s*\d+\s*\))",
        r"(?i)(\bbenchmark\b\s*\(\s*\d+)",

        # System functions
        r"(?i)(\bxp_cmdshell\b)",
        r"(?i)(\bsp_executesql\b)",
        r"(?i)(\bexec\b\s*\()",
        r"(?i)(\bexecute\b\s*\()",
        r"(?i)(\bload_file\b)",
        r"(?i)(\binto\b.*\boutfile\b)",

        # Character encoding attacks
        r"(?i)(char\s*\(\s*\d+\s*\))",
        r"(?i)(ascii\s*\(\s*\w+\s*\))",
        r"(?i)(unhex\s*\(\s*[0-9a-f]+\s*\))",

        # Information extraction
        r"(?i)(\bgroup_concat\b)",
        r"(?i)(\bconcat\b\s*\(\s*\w+)",
        r"(?i)(\bversion\b\s*\(\s*\))",
        r"(?i)(\buser\b\s*\(\s*\))",
        r"(?i)(\bdatabase\b\s*\(\s*\))",
        r"(?i)(\btable_name\b.*\binformation_schema\b)",
        r"(?i)(\bcolumn_name\b.*\binformation_schema\b)",
    ]

    # Compiled regex patterns for better performance
    COMPILED_PATTERNS = [re.compile(pattern) for pattern in SQL_INJECTION_PATTERNS]

    def __init__(self):
        """Initialize SQL injection detector."""
        self.detection_count = 0

    def scan_value(self, value: str) -> List[str]:
        """
        Scan a value for SQL injection patterns.

        Args:
            value: The value to scan

        Returns:
            List of detected patterns
        """
        if not isinstance(value, str):
            return []

        detected_patterns = []

        # URL decode the value to catch encoded attacks
        try:
            decoded_value = urllib.parse.unquote_plus(value)
        except Exception:
            decoded_value = value

        # Check against all patterns
        for i, pattern in enumerate(self.COMPILED_PATTERNS):
            if pattern.search(value) or pattern.search(decoded_value):
                detected_patterns.append(self.SQL_INJECTION_PATTERNS[i])

        return detected_patterns

    def scan_dict(self, data: Dict[str, Any], path: str = "") -> List[Dict[str, Any]]:
        """
        Recursively scan dictionary for SQL injection patterns.

        Args:
            data: Dictionary to scan
            path: Current path in the data structure

        Returns:
            List of detection results
        """
        detections = []

        for key, value in data.items():
            current_path = f"{path}.{key}" if path else key

            if isinstance(value, str):
                patterns = self.scan_value(value)
                if patterns:
                    detections.append({
                        "type": "sql_injection",
                        "path": current_path,
                        "value": value[:100],  # Truncate for logging
                        "patterns": patterns
                    })
            elif isinstance(value, dict):
                detections.extend(self.scan_dict(value, current_path))
            elif isinstance(value, list):
                for i, item in enumerate(value):
                    if isinstance(item, str):
                        patterns = self.scan_value(item)
                        if patterns:
                            detections.append({
                                "type": "sql_injection",
                                "path": f"{current_path}[{i}]",
                                "value": item[:100],
                                "patterns": patterns
                            })
                    elif isinstance(item, dict):
                        detections.extend(self.scan_dict(item, f"{current_path}[{i}]"))

        return detections


class XSSDetector:
    """Cross-Site Scripting (XSS) detection and prevention."""

    # XSS patterns
    XSS_PATTERNS = [
        # Script tags
        r"(?i)(<script[^>]*>.*?</script>)",
        r"(?i)(<script[^>]*>)",
        r"(?i)(</script>)",

        # Event handlers
        r"(?i)(on\w+\s*=\s*[\"'][^\"']*[\"'])",
        r"(?i)(on\w+\s*=\s*[^>\s]+)",

        # JavaScript URLs
        r"(?i)(javascript\s*:)",
        r"(?i)(vbscript\s*:)",

        # Data URLs with scripts
        r"(?i)(data\s*:[^,]*script)",

        # HTML tags that can execute scripts
        r"(?i)(<iframe[^>]*>)",
        r"(?i)(<object[^>]*>)",
        r"(?i)(<embed[^>]*>)",
        r"(?i)(<applet[^>]*>)",
        r"(?i)(<meta[^>]*http-equiv)",
        r"(?i)(<link[^>]*>)",
        r"(?i)(<style[^>]*>.*?</style>)",
        r"(?i)(<img[^>]*onerror)",
        r"(?i)(<svg[^>]*onload)",

        # Expression and eval
        r"(?i)(expression\s*\([^)]*\))",
        r"(?i)(eval\s*\([^)]*\))",
        r"(?i)(setTimeout\s*\([^)]*\))",
        r"(?i)(setInterval\s*\([^)]*\))",

        # Character encoding attacks
        r"(&\#x[0-9a-f]+;)",
        r"(&\#[0-9]+;)",
        r"(\\x[0-9a-f]{2})",
        r"(\\u[0-9a-f]{4})",

        # CSS injection
        r"(?i)(behavior\s*:\s*url)",
        r"(?i)(@import\s*[\"'])",

        # XML/XSLT injection
        r"(?i)(<\?xml[^>]*>)",
        r"(?i)(<xsl:[^>]*>)",

        # Base64 encoded scripts (common patterns)
        r"(?i)(PHNjcmlwdA==)",  # <script
        r"(?i)(c2NyaXB0)",      # script
        r"(?i)(YWxlcnQ=)",      # alert
    ]

    # Compiled regex patterns
    COMPILED_PATTERNS = [re.compile(pattern) for pattern in XSS_PATTERNS]

    # Dangerous HTML tags
    DANGEROUS_TAGS = {
        'script', 'object', 'embed', 'applet', 'meta', 'iframe',
        'frame', 'frameset', 'layer', 'ilayer', 'bgsound', 'base'
    }

    # Dangerous attributes
    DANGEROUS_ATTRIBUTES = {
        'onabort', 'onactivate', 'onafterprint', 'onafterupdate',
        'onbeforeactivate', 'onbeforecopy', 'onbeforecut', 'onbeforedeactivate',
        'onbeforeeditfocus', 'onbeforepaste', 'onbeforeprint', 'onbeforeunload',
        'onbeforeupdate', 'onblur', 'onbounce', 'oncellchange', 'onchange',
        'onclick', 'oncontextmenu', 'oncontrolselect', 'oncopy', 'oncut',
        'ondataavailable', 'ondatasetchanged', 'ondatasetcomplete', 'ondblclick',
        'ondeactivate', 'ondrag', 'ondragend', 'ondragenter', 'ondragleave',
        'ondragover', 'ondragstart', 'ondrop', 'onerror', 'onerrorupdate',
        'onfilterchange', 'onfinish', 'onfocus', 'onfocusin', 'onfocusout',
        'onhelp', 'onkeydown', 'onkeypress', 'onkeyup', 'onlayoutcomplete',
        'onload', 'onlosecapture', 'onmousedown', 'onmouseenter', 'onmouseleave',
        'onmousemove', 'onmouseout', 'onmouseover', 'onmouseup', 'onmousewheel',
        'onmove', 'onmoveend', 'onmovestart', 'onpaste', 'onpropertychange',
        'onreadystatechange', 'onreset', 'onresize', 'onresizeend', 'onresizestart',
        'onrowenter', 'onrowexit', 'onrowsdelete', 'onrowsinserted', 'onscroll',
        'onselect', 'onselectionchange', 'onselectstart', 'onstart', 'onstop',
        'onsubmit', 'onunload'
    }

    def __init__(self):
        """Initialize XSS detector."""
        self.detection_count = 0

    def scan_value(self, value: str) -> List[str]:
        """
        Scan a value for XSS patterns.

        Args:
            value: The value to scan

        Returns:
            List of detected patterns
        """
        if not isinstance(value, str):
            return []

        detected_patterns = []

        # URL decode the value
        try:
            decoded_value = urllib.parse.unquote_plus(value)
        except Exception:
            decoded_value = value

        # HTML decode the value
        try:
            html_decoded_value = html.unescape(decoded_value)
        except Exception:
            html_decoded_value = decoded_value

        # Check against all patterns
        for i, pattern in enumerate(self.COMPILED_PATTERNS):
            if (pattern.search(value) or
                pattern.search(decoded_value) or
                pattern.search(html_decoded_value)):
                detected_patterns.append(self.XSS_PATTERNS[i])

        return detected_patterns

    def scan_dict(self, data: Dict[str, Any], path: str = "") -> List[Dict[str, Any]]:
        """
        Recursively scan dictionary for XSS patterns.

        Args:
            data: Dictionary to scan
            path: Current path in the data structure

        Returns:
            List of detection results
        """
        detections = []

        for key, value in data.items():
            current_path = f"{path}.{key}" if path else key

            if isinstance(value, str):
                patterns = self.scan_value(value)
                if patterns:
                    detections.append({
                        "type": "xss",
                        "path": current_path,
                        "value": value[:100],
                        "patterns": patterns
                    })
            elif isinstance(value, dict):
                detections.extend(self.scan_dict(value, current_path))
            elif isinstance(value, list):
                for i, item in enumerate(value):
                    if isinstance(item, str):
                        patterns = self.scan_value(item)
                        if patterns:
                            detections.append({
                                "type": "xss",
                                "path": f"{current_path}[{i}]",
                                "value": item[:100],
                                "patterns": patterns
                            })
                    elif isinstance(item, dict):
                        detections.extend(self.scan_dict(item, f"{current_path}[{i}]"))

        return detections

    def sanitize_value(self, value: str) -> str:
        """
        Sanitize a value by escaping HTML entities.

        Args:
            value: The value to sanitize

        Returns:
            Sanitized value
        """
        if not isinstance(value, str):
            return value

        # HTML escape the value
        sanitized = html.escape(value, quote=True)

        return sanitized


class InputSecurityMiddleware(BaseHTTPMiddleware):
    """Middleware for input security scanning and protection."""

    def __init__(self, app, enable_sql_injection_protection: bool = True,
                 enable_xss_protection: bool = True, strict_mode: bool = False):
        """
        Initialize input security middleware.

        Args:
            app: FastAPI application
            enable_sql_injection_protection: Enable SQL injection detection
            enable_xss_protection: Enable XSS detection
            strict_mode: If True, block requests with detections; if False, log only
        """
        super().__init__(app)
        self.enable_sql_injection_protection = enable_sql_injection_protection
        self.enable_xss_protection = enable_xss_protection
        self.strict_mode = strict_mode

        self.sql_detector = SQLInjectionDetector() if enable_sql_injection_protection else None
        self.xss_detector = XSSDetector() if enable_xss_protection else None

        # Paths to exclude from scanning
        self.excluded_paths = {
            '/docs', '/redoc', '/openapi.json',
            '/health', '/healthz', '/ready',
            '/static', '/assets'
        }

    async def dispatch(self, request: Request, call_next: Callable) -> Response:
        """Process request through input security scanning."""

        # Skip scanning for excluded paths
        if self._should_exclude_path(request.url.path):
            return await call_next(request)

        # Skip scanning for safe methods
        if request.method in {'GET', 'HEAD', 'OPTIONS'}:
            return await call_next(request)

        # Scan request data
        detections = await self._scan_request(request)

        if detections:
            # Log the detection
            logger.warning(
                f"Input security violations detected: {request.method} {request.url.path}",
                extra={
                    'method': request.method,
                    'path': request.url.path,
                    'client_ip': request.client.host if request.client else None,
                    'user_agent': request.headers.get('User-Agent'),
                    'detections': detections
                }
            )

            # In strict mode, block the request
            if self.strict_mode:
                return JSONResponse(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    content={
                        'error': 'Input security violation detected',
                        'detail': 'Request contains potentially malicious content',
                        'violations': len(detections)
                    }
                )

        # Process the request
        return await call_next(request)

    def _should_exclude_path(self, path: str) -> bool:
        """Check if path should be excluded from scanning."""
        path = path.split('?')[0].rstrip('/')

        for excluded in self.excluded_paths:
            if path.startswith(excluded):
                return True

        return False

    async def _scan_request(self, request: Request) -> List[Dict[str, Any]]:
        """Scan request for security violations."""
        detections = []

        try:
            # Scan query parameters
            if request.query_params:
                query_dict = dict(request.query_params)
                detections.extend(self._scan_data(query_dict, "query"))

            # Scan headers (selected headers only)
            suspicious_headers = ['User-Agent', 'Referer', 'X-Forwarded-For']
            for header in suspicious_headers:
                if header in request.headers:
                    header_data = {header: request.headers[header]}
                    detections.extend(self._scan_data(header_data, "headers"))

            # Scan request body if present
            if request.method in {'POST', 'PUT', 'PATCH'}:
                content_type = request.headers.get('Content-Type', '')

                if 'application/json' in content_type:
                    body = await request.body()
                    if body:
                        try:
                            json_data = json.loads(body)
                            detections.extend(self._scan_data(json_data, "body"))

                            # Reset body for downstream processing
                            async def receive():
                                return {"type": "http.request", "body": body}
                            request._receive = receive

                        except json.JSONDecodeError:
                            pass

                elif 'application/x-www-form-urlencoded' in content_type:
                    body = await request.body()
                    if body:
                        try:
                            form_data = urllib.parse.parse_qs(body.decode())
                            # Flatten the form data
                            flattened = {k: v[0] if len(v) == 1 else v
                                       for k, v in form_data.items()}
                            detections.extend(self._scan_data(flattened, "form"))

                            # Reset body for downstream processing
                            async def receive():
                                return {"type": "http.request", "body": body}
                            request._receive = receive

                        except Exception:
                            pass

        except Exception as e:
            logger.error(f"Error scanning request: {e}")

        return detections

    def _scan_data(self, data: Dict[str, Any], data_type: str) -> List[Dict[str, Any]]:
        """Scan data dictionary for security violations."""
        detections = []

        if self.sql_detector:
            sql_detections = self.sql_detector.scan_dict(data, data_type)
            detections.extend(sql_detections)

        if self.xss_detector:
            xss_detections = self.xss_detector.scan_dict(data, data_type)
            detections.extend(xss_detections)

        return detections


# Global detector instances
sql_injection_detector = SQLInjectionDetector()
xss_detector = XSSDetector()


def setup_input_security_middleware(
    app,
    enable_sql_injection_protection: bool = True,
    enable_xss_protection: bool = True,
    strict_mode: bool = False
):
    """Set up input security middleware."""
    app.add_middleware(
        InputSecurityMiddleware,
        enable_sql_injection_protection=enable_sql_injection_protection,
        enable_xss_protection=enable_xss_protection,
        strict_mode=strict_mode
    )
    logger.info("Input security middleware enabled")


# Helper functions for manual scanning
def scan_for_sql_injection(value: Union[str, Dict[str, Any]]) -> List[str]:
    """Manually scan a value for SQL injection patterns."""
    if isinstance(value, str):
        return sql_injection_detector.scan_value(value)
    elif isinstance(value, dict):
        detections = sql_injection_detector.scan_dict(value)
        return [d['patterns'] for d in detections]
    return []


def scan_for_xss(value: Union[str, Dict[str, Any]]) -> List[str]:
    """Manually scan a value for XSS patterns."""
    if isinstance(value, str):
        return xss_detector.scan_value(value)
    elif isinstance(value, dict):
        detections = xss_detector.scan_dict(value)
        return [d['patterns'] for d in detections]
    return []


def sanitize_html(value: str) -> str:
    """Sanitize HTML content to prevent XSS."""
    return xss_detector.sanitize_value(value)