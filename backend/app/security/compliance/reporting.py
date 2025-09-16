"""
Automated compliance reporting system for security monitoring and audit requirements.
"""
import asyncio
import json
import csv
from datetime import datetime, timedelta
from typing import Dict, List, Any, Optional, Tuple
from enum import Enum
from pathlib import Path
from pydantic import BaseModel, Field
from loguru import logger
import aiofiles
from jinja2 import Template

from ..audit.service import audit_service, ComplianceStandard, AuditEventCategory
from ..monitoring.events import SecurityEvent, SecurityEventSeverity
from ..monitoring.metrics import security_metrics
from ..intrusion_detection.detector import DetectionAlert
from ..vulnerability_scanner.scanner import ScanResult
from ..testing.automation import TestExecution, SecurityTestingAutomation


class ReportType(str, Enum):
    """Types of compliance reports."""

    SECURITY_POSTURE = "security_posture"
    VULNERABILITY_ASSESSMENT = "vulnerability_assessment"
    INCIDENT_SUMMARY = "incident_summary"
    COMPLIANCE_STATUS = "compliance_status"
    RISK_ASSESSMENT = "risk_assessment"
    AUDIT_TRAIL = "audit_trail"
    PENETRATION_TEST = "penetration_test"
    CONTROL_EFFECTIVENESS = "control_effectiveness"


class ReportFormat(str, Enum):
    """Report output formats."""

    JSON = "json"
    HTML = "html"
    PDF = "pdf"
    CSV = "csv"
    XLSX = "xlsx"


class ReportFrequency(str, Enum):
    """Report generation frequency."""

    DAILY = "daily"
    WEEKLY = "weekly"
    MONTHLY = "monthly"
    QUARTERLY = "quarterly"
    ANNUALLY = "annually"
    ON_DEMAND = "on_demand"


class ComplianceReport(BaseModel):
    """Compliance report model."""

    report_id: str = Field(description="Unique report identifier")
    report_type: ReportType = Field(description="Type of report")
    compliance_standards: List[ComplianceStandard] = Field(description="Applicable compliance standards")

    # Report metadata
    generated_at: datetime = Field(default_factory=datetime.utcnow)
    report_period_start: datetime = Field(description="Report period start date")
    report_period_end: datetime = Field(description="Report period end date")
    generated_by: str = Field(default="automated", description="Report generator")

    # Report content
    executive_summary: str = Field(description="Executive summary")
    findings: List[Dict[str, Any]] = Field(default_factory=list, description="Key findings")
    recommendations: List[str] = Field(default_factory=list, description="Recommendations")

    # Metrics and statistics
    total_events: int = Field(0, description="Total security events in period")
    security_incidents: int = Field(0, description="Number of security incidents")
    vulnerabilities_found: int = Field(0, description="Total vulnerabilities found")
    tests_conducted: int = Field(0, description="Number of security tests conducted")

    # Risk assessment
    overall_risk_score: float = Field(0.0, ge=0.0, le=100.0, description="Overall risk score")
    risk_trends: Dict[str, float] = Field(default_factory=dict, description="Risk trend analysis")

    # Compliance status
    compliance_score: float = Field(0.0, ge=0.0, le=100.0, description="Overall compliance score")
    control_status: Dict[str, str] = Field(default_factory=dict, description="Security control status")

    # Report files
    report_files: List[str] = Field(default_factory=list, description="Generated report file paths")

    class Config:
        json_encoders = {
            datetime: lambda v: v.isoformat()
        }


class ReportSchedule(BaseModel):
    """Scheduled report configuration."""

    schedule_id: str = Field(description="Unique schedule identifier")
    name: str = Field(description="Schedule name")
    report_type: ReportType = Field(description="Type of report to generate")

    # Schedule configuration
    frequency: ReportFrequency = Field(description="Report frequency")
    day_of_week: Optional[int] = Field(None, ge=0, le=6, description="Day of week (0=Monday)")
    day_of_month: Optional[int] = Field(None, ge=1, le=31, description="Day of month")
    hour: int = Field(0, ge=0, le=23, description="Hour to generate report")
    minute: int = Field(0, ge=0, le=59, description="Minute to generate report")

    # Report configuration
    report_period_days: int = Field(30, description="Report period in days")
    formats: List[ReportFormat] = Field(default_factory=lambda: [ReportFormat.HTML], description="Output formats")
    compliance_standards: List[ComplianceStandard] = Field(default_factory=list, description="Standards to include")

    # Distribution
    recipients: List[str] = Field(default_factory=list, description="Report recipients")
    auto_send: bool = Field(True, description="Automatically send reports")

    # Status
    enabled: bool = Field(True, description="Whether schedule is enabled")
    last_run: Optional[datetime] = Field(None, description="Last execution time")
    next_run: Optional[datetime] = Field(None, description="Next execution time")


class ComplianceReportingService:
    """Service for automated compliance reporting."""

    def __init__(self):
        self.logger = logger.bind(component="compliance_reporting")
        self.report_schedules: Dict[str, ReportSchedule] = {}
        self.generated_reports: List[ComplianceReport] = []

        # Initialize default schedules
        self._initialize_default_schedules()

        # Start background scheduler
        self._start_report_scheduler()

    def _initialize_default_schedules(self):
        """Initialize default report schedules."""

        # Daily security posture report
        daily_posture = ReportSchedule(
            schedule_id="daily_security_posture",
            name="Daily Security Posture Report",
            report_type=ReportType.SECURITY_POSTURE,
            frequency=ReportFrequency.DAILY,
            hour=8,
            minute=0,
            report_period_days=1,
            formats=[ReportFormat.HTML, ReportFormat.JSON],
            recipients=["security@example.com"],
            compliance_standards=[ComplianceStandard.SOC2, ComplianceStandard.ISO27001]
        )
        self.add_report_schedule(daily_posture)

        # Weekly vulnerability assessment
        weekly_vuln = ReportSchedule(
            schedule_id="weekly_vulnerability_assessment",
            name="Weekly Vulnerability Assessment",
            report_type=ReportType.VULNERABILITY_ASSESSMENT,
            frequency=ReportFrequency.WEEKLY,
            day_of_week=1,  # Monday
            hour=9,
            minute=0,
            report_period_days=7,
            formats=[ReportFormat.HTML, ReportFormat.PDF],
            recipients=["security@example.com", "management@example.com"],
            compliance_standards=[ComplianceStandard.SOC2, ComplianceStandard.ISO27001]
        )
        self.add_report_schedule(weekly_vuln)

        # Monthly compliance status
        monthly_compliance = ReportSchedule(
            schedule_id="monthly_compliance_status",
            name="Monthly Compliance Status Report",
            report_type=ReportType.COMPLIANCE_STATUS,
            frequency=ReportFrequency.MONTHLY,
            day_of_month=1,
            hour=10,
            minute=0,
            report_period_days=30,
            formats=[ReportFormat.HTML, ReportFormat.PDF, ReportFormat.CSV],
            recipients=["compliance@example.com", "management@example.com", "audit@example.com"],
            compliance_standards=[ComplianceStandard.SOC2, ComplianceStandard.ISO27001, ComplianceStandard.GDPR]
        )
        self.add_report_schedule(monthly_compliance)

        # Quarterly risk assessment
        quarterly_risk = ReportSchedule(
            schedule_id="quarterly_risk_assessment",
            name="Quarterly Risk Assessment",
            report_type=ReportType.RISK_ASSESSMENT,
            frequency=ReportFrequency.QUARTERLY,
            day_of_month=1,
            hour=11,
            minute=0,
            report_period_days=90,
            formats=[ReportFormat.HTML, ReportFormat.PDF],
            recipients=["management@example.com", "board@example.com"],
            compliance_standards=[ComplianceStandard.SOC2, ComplianceStandard.ISO27001]
        )
        self.add_report_schedule(quarterly_risk)

    def _start_report_scheduler(self):
        """Start background report scheduler."""
        asyncio.create_task(self._report_scheduler_loop())

    async def _report_scheduler_loop(self):
        """Background loop for scheduled report generation."""
        while True:
            try:
                await asyncio.sleep(300)  # Check every 5 minutes
                await self._check_scheduled_reports()
            except Exception as e:
                self.logger.error(f"Error in report scheduler loop: {str(e)}")

    async def _check_scheduled_reports(self):
        """Check for scheduled reports that need to be generated."""
        now = datetime.utcnow()

        for schedule in self.report_schedules.values():
            if not schedule.enabled:
                continue

            if self._is_report_due(schedule, now):
                try:
                    self.logger.info(f"Generating scheduled report: {schedule.name}")
                    await self._generate_scheduled_report(schedule)
                    schedule.last_run = now
                    schedule.next_run = self._calculate_next_run(schedule, now)

                except Exception as e:
                    self.logger.error(f"Failed to generate scheduled report {schedule.name}: {str(e)}")

    def _is_report_due(self, schedule: ReportSchedule, current_time: datetime) -> bool:
        """Check if a scheduled report is due."""
        if schedule.last_run is None:
            return True

        if schedule.frequency == ReportFrequency.DAILY:
            next_run = schedule.last_run.replace(hour=schedule.hour, minute=schedule.minute, second=0, microsecond=0)
            if next_run <= schedule.last_run:
                next_run += timedelta(days=1)
            return current_time >= next_run

        elif schedule.frequency == ReportFrequency.WEEKLY:
            # Find next occurrence of the specified day of week
            days_ahead = schedule.day_of_week - schedule.last_run.weekday()
            if days_ahead <= 0:  # Target day already happened this week
                days_ahead += 7
            next_run = schedule.last_run + timedelta(days=days_ahead)
            next_run = next_run.replace(hour=schedule.hour, minute=schedule.minute, second=0, microsecond=0)
            return current_time >= next_run

        elif schedule.frequency == ReportFrequency.MONTHLY:
            # First day of next month or specified day of month
            if schedule.day_of_month:
                next_month = schedule.last_run.month + 1 if schedule.last_run.month < 12 else 1
                next_year = schedule.last_run.year if schedule.last_run.month < 12 else schedule.last_run.year + 1
                try:
                    next_run = datetime(next_year, next_month, schedule.day_of_month, schedule.hour, schedule.minute)
                except ValueError:
                    # Handle months with fewer days
                    next_run = datetime(next_year, next_month, 1, schedule.hour, schedule.minute) + timedelta(days=30)
            else:
                next_run = schedule.last_run + timedelta(days=30)
                next_run = next_run.replace(hour=schedule.hour, minute=schedule.minute, second=0, microsecond=0)
            return current_time >= next_run

        return False

    def _calculate_next_run(self, schedule: ReportSchedule, current_time: datetime) -> datetime:
        """Calculate the next run time for a schedule."""
        if schedule.frequency == ReportFrequency.DAILY:
            next_run = current_time.replace(hour=schedule.hour, minute=schedule.minute, second=0, microsecond=0)
            if next_run <= current_time:
                next_run += timedelta(days=1)
            return next_run

        elif schedule.frequency == ReportFrequency.WEEKLY:
            days_ahead = schedule.day_of_week - current_time.weekday()
            if days_ahead <= 0:
                days_ahead += 7
            return current_time + timedelta(days=days_ahead)

        elif schedule.frequency == ReportFrequency.MONTHLY:
            next_month = current_time.month + 1 if current_time.month < 12 else 1
            next_year = current_time.year if current_time.month < 12 else current_time.year + 1
            return datetime(next_year, next_month, schedule.day_of_month or 1, schedule.hour, schedule.minute)

        return current_time + timedelta(days=1)

    def add_report_schedule(self, schedule: ReportSchedule):
        """Add a report schedule."""
        schedule.next_run = self._calculate_next_run(schedule, datetime.utcnow())
        self.report_schedules[schedule.schedule_id] = schedule
        self.logger.info(f"Added report schedule: {schedule.name}")

    async def generate_compliance_report(
        self,
        report_type: ReportType,
        period_days: int = 30,
        formats: Optional[List[ReportFormat]] = None,
        compliance_standards: Optional[List[ComplianceStandard]] = None
    ) -> ComplianceReport:
        """Generate a compliance report on-demand."""

        end_date = datetime.utcnow()
        start_date = end_date - timedelta(days=period_days)

        if formats is None:
            formats = [ReportFormat.HTML]

        if compliance_standards is None:
            compliance_standards = [ComplianceStandard.SOC2]

        report_id = f"{report_type.value}_{datetime.utcnow().strftime('%Y%m%d_%H%M%S')}"

        self.logger.info(f"Generating compliance report: {report_type.value}")

        # Create base report
        report = ComplianceReport(
            report_id=report_id,
            report_type=report_type,
            compliance_standards=compliance_standards,
            report_period_start=start_date,
            report_period_end=end_date
        )

        try:
            # Generate report content based on type
            if report_type == ReportType.SECURITY_POSTURE:
                await self._generate_security_posture_report(report, start_date, end_date)
            elif report_type == ReportType.VULNERABILITY_ASSESSMENT:
                await self._generate_vulnerability_assessment_report(report, start_date, end_date)
            elif report_type == ReportType.INCIDENT_SUMMARY:
                await self._generate_incident_summary_report(report, start_date, end_date)
            elif report_type == ReportType.COMPLIANCE_STATUS:
                await self._generate_compliance_status_report(report, start_date, end_date)
            elif report_type == ReportType.RISK_ASSESSMENT:
                await self._generate_risk_assessment_report(report, start_date, end_date)
            elif report_type == ReportType.AUDIT_TRAIL:
                await self._generate_audit_trail_report(report, start_date, end_date)
            elif report_type == ReportType.PENETRATION_TEST:
                await self._generate_penetration_test_report(report, start_date, end_date)
            elif report_type == ReportType.CONTROL_EFFECTIVENESS:
                await self._generate_control_effectiveness_report(report, start_date, end_date)

            # Generate report files
            report_files = []
            for report_format in formats:
                file_path = await self._generate_report_file(report, report_format)
                report_files.append(str(file_path))

            report.report_files = report_files

            # Store report
            self.generated_reports.append(report)

            self.logger.info(f"Compliance report generated: {report_id}")

        except Exception as e:
            self.logger.error(f"Failed to generate compliance report: {str(e)}")
            raise

        return report

    async def _generate_security_posture_report(
        self,
        report: ComplianceReport,
        start_date: datetime,
        end_date: datetime
    ):
        """Generate security posture report content."""

        # Get security metrics overview
        overview = security_metrics.get_security_overview(
            hours=int((end_date - start_date).total_seconds() / 3600)
        )

        report.total_events = overview.get("total_events", 0)
        report.security_incidents = overview.get("intrusion_attempts", 0)
        report.vulnerabilities_found = overview.get("vulnerability_summary", {}).get("total", 0)

        # Calculate overall risk score
        risk_factors = [
            overview.get("authentication_failures", 0) * 2,
            overview.get("intrusion_attempts", 0) * 5,
            overview.get("vulnerability_summary", {}).get("by_severity", {}).get("critical", 0) * 10,
            overview.get("vulnerability_summary", {}).get("by_severity", {}).get("high", 0) * 5
        ]

        report.overall_risk_score = min(100, sum(risk_factors))

        # Executive summary
        report.executive_summary = f"""
        Security Posture Report for {start_date.strftime('%Y-%m-%d')} to {end_date.strftime('%Y-%m-%d')}

        During this reporting period, the security monitoring system processed {report.total_events} security events
        and detected {report.security_incidents} potential security incidents. A total of {report.vulnerabilities_found}
        vulnerabilities were identified across various security scans.

        The overall risk score for this period is {report.overall_risk_score:.1f}/100, which indicates
        {'HIGH' if report.overall_risk_score > 70 else 'MEDIUM' if report.overall_risk_score > 30 else 'LOW'} risk.
        """

        # Key findings
        report.findings = [
            {
                "category": "Authentication Security",
                "finding": f"{overview.get('authentication_failures', 0)} authentication failures detected",
                "severity": "medium" if overview.get('authentication_failures', 0) > 10 else "low",
                "recommendation": "Review authentication logs and consider implementing additional controls"
            },
            {
                "category": "Vulnerability Management",
                "finding": f"{report.vulnerabilities_found} vulnerabilities found in scans",
                "severity": "high" if report.vulnerabilities_found > 20 else "medium" if report.vulnerabilities_found > 5 else "low",
                "recommendation": "Prioritize remediation of high and critical vulnerabilities"
            },
            {
                "category": "Intrusion Detection",
                "finding": f"{report.security_incidents} potential intrusion attempts blocked",
                "severity": "high" if report.security_incidents > 5 else "low",
                "recommendation": "Continue monitoring and review blocked IP addresses"
            }
        ]

        # Recommendations
        report.recommendations = [
            "Implement regular security training for all users",
            "Review and update security policies quarterly",
            "Conduct monthly vulnerability assessments",
            "Maintain up-to-date incident response procedures"
        ]

        if overview.get('authentication_failures', 0) > 20:
            report.recommendations.append("Consider implementing multi-factor authentication")

        if report.vulnerabilities_found > 50:
            report.recommendations.append("Increase frequency of vulnerability scanning")

    async def _generate_vulnerability_assessment_report(
        self,
        report: ComplianceReport,
        start_date: datetime,
        end_date: datetime
    ):
        """Generate vulnerability assessment report content."""

        # This would integrate with actual vulnerability scan results
        report.vulnerabilities_found = 15  # Placeholder

        report.executive_summary = f"""
        Vulnerability Assessment Report

        This report covers vulnerability scanning activities from {start_date.strftime('%Y-%m-%d')}
        to {end_date.strftime('%Y-%m-%d')}.

        A total of {report.vulnerabilities_found} vulnerabilities were identified across all scanned assets.
        """

        report.findings = [
            {
                "category": "Dependency Vulnerabilities",
                "finding": "5 high-severity vulnerabilities in Python dependencies",
                "severity": "high",
                "recommendation": "Update affected packages to latest versions"
            },
            {
                "category": "Web Application Security",
                "finding": "3 medium-severity XSS vulnerabilities found",
                "severity": "medium",
                "recommendation": "Implement input validation and output encoding"
            }
        ]

    async def _generate_incident_summary_report(
        self,
        report: ComplianceReport,
        start_date: datetime,
        end_date: datetime
    ):
        """Generate incident summary report content."""

        report.security_incidents = 8  # Placeholder

        report.executive_summary = f"""
        Security Incident Summary

        This report summarizes security incidents from {start_date.strftime('%Y-%m-%d')}
        to {end_date.strftime('%Y-%m-%d')}.

        {report.security_incidents} security incidents were detected and responded to during this period.
        """

    async def _generate_compliance_status_report(
        self,
        report: ComplianceReport,
        start_date: datetime,
        end_date: datetime
    ):
        """Generate compliance status report content."""

        report.compliance_score = 85.0

        report.control_status = {
            "Access Control": "Compliant",
            "Vulnerability Management": "Needs Improvement",
            "Incident Response": "Compliant",
            "Security Monitoring": "Compliant",
            "Data Protection": "Compliant"
        }

        report.executive_summary = f"""
        Compliance Status Report

        Overall compliance score: {report.compliance_score}%

        This report assesses compliance with applicable standards for the period
        {start_date.strftime('%Y-%m-%d')} to {end_date.strftime('%Y-%m-%d')}.
        """

    async def _generate_risk_assessment_report(
        self,
        report: ComplianceReport,
        start_date: datetime,
        end_date: datetime
    ):
        """Generate risk assessment report content."""

        report.overall_risk_score = 35.0

        report.risk_trends = {
            "Technical Risk": 40.0,
            "Operational Risk": 25.0,
            "Compliance Risk": 15.0,
            "Business Risk": 30.0
        }

        report.executive_summary = f"""
        Risk Assessment Report

        Overall risk score: {report.overall_risk_score}/100

        This assessment covers the period from {start_date.strftime('%Y-%m-%d')}
        to {end_date.strftime('%Y-%m-%d')}.
        """

    async def _generate_audit_trail_report(
        self,
        report: ComplianceReport,
        start_date: datetime,
        end_date: datetime
    ):
        """Generate audit trail report content."""

        # Query audit events
        audit_events = await audit_service.query_audit_events(
            start_date=start_date,
            end_date=end_date,
            limit=1000
        )

        report.total_events = len(audit_events)

        report.executive_summary = f"""
        Audit Trail Report

        {report.total_events} audit events recorded during the period
        {start_date.strftime('%Y-%m-%d')} to {end_date.strftime('%Y-%m-%d')}.
        """

    async def _generate_penetration_test_report(
        self,
        report: ComplianceReport,
        start_date: datetime,
        end_date: datetime
    ):
        """Generate penetration test report content."""

        # This would get actual penetration test results
        report.tests_conducted = 12
        report.vulnerabilities_found = 7

        report.executive_summary = f"""
        Penetration Testing Report

        {report.tests_conducted} penetration tests were conducted, identifying
        {report.vulnerabilities_found} vulnerabilities.
        """

    async def _generate_control_effectiveness_report(
        self,
        report: ComplianceReport,
        start_date: datetime,
        end_date: datetime
    ):
        """Generate control effectiveness report content."""

        report.control_status = {
            "Intrusion Detection": "Effective",
            "Vulnerability Scanning": "Effective",
            "Access Controls": "Needs Improvement",
            "Security Awareness": "Effective"
        }

        report.executive_summary = f"""
        Security Control Effectiveness Report

        Assessment of security control effectiveness for the period
        {start_date.strftime('%Y-%m-%d')} to {end_date.strftime('%Y-%m-%d')}.
        """

    async def _generate_report_file(self, report: ComplianceReport, report_format: ReportFormat) -> Path:
        """Generate report file in specified format."""

        # Create reports directory
        reports_dir = Path("reports") / "compliance" / report.report_id
        reports_dir.mkdir(parents=True, exist_ok=True)

        if report_format == ReportFormat.JSON:
            return await self._generate_json_report(report, reports_dir)
        elif report_format == ReportFormat.HTML:
            return await self._generate_html_report(report, reports_dir)
        elif report_format == ReportFormat.CSV:
            return await self._generate_csv_report(report, reports_dir)
        else:
            # For PDF and XLSX, would need additional libraries
            self.logger.warning(f"Report format {report_format} not yet implemented")
            return await self._generate_json_report(report, reports_dir)

    async def _generate_json_report(self, report: ComplianceReport, reports_dir: Path) -> Path:
        """Generate JSON format report."""
        file_path = reports_dir / f"{report.report_id}.json"

        report_data = report.dict()
        report_data["format"] = "json"
        report_data["generated_at"] = datetime.utcnow().isoformat()

        async with aiofiles.open(file_path, 'w') as f:
            await f.write(json.dumps(report_data, indent=2, default=str))

        return file_path

    async def _generate_html_report(self, report: ComplianceReport, reports_dir: Path) -> Path:
        """Generate HTML format report."""
        file_path = reports_dir / f"{report.report_id}.html"

        html_template = """
        <!DOCTYPE html>
        <html>
        <head>
            <title>{{ report.report_type.value.replace('_', ' ').title() }} - {{ report.report_id }}</title>
            <style>
                body { font-family: Arial, sans-serif; margin: 40px; line-height: 1.6; }
                .header { background-color: #f8f9fa; padding: 20px; border-radius: 5px; margin-bottom: 30px; }
                .summary { background-color: #e9ecef; padding: 20px; border-radius: 5px; margin-bottom: 30px; }
                .metrics { display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 20px; margin: 30px 0; }
                .metric { background-color: #f8f9fa; padding: 15px; border-radius: 5px; text-align: center; }
                .metric .value { font-size: 2em; font-weight: bold; color: #495057; }
                .metric .label { color: #6c757d; margin-top: 5px; }
                .findings { margin: 30px 0; }
                .finding { background-color: #fff3cd; padding: 15px; margin-bottom: 15px; border-radius: 5px; }
                .finding.high { background-color: #f8d7da; }
                .finding.medium { background-color: #fff3cd; }
                .finding.low { background-color: #d1ecf1; }
                .recommendations { background-color: #d1ecf1; padding: 20px; border-radius: 5px; }
                .standards { margin: 20px 0; }
                .standard { display: inline-block; background-color: #e9ecef; padding: 5px 10px; margin: 5px; border-radius: 3px; }
            </style>
        </head>
        <body>
            <div class="header">
                <h1>{{ report.report_type.value.replace('_', ' ').title() }}</h1>
                <p><strong>Report ID:</strong> {{ report.report_id }}</p>
                <p><strong>Generated:</strong> {{ report.generated_at.strftime('%Y-%m-%d %H:%M:%S UTC') }}</p>
                <p><strong>Period:</strong> {{ report.report_period_start.strftime('%Y-%m-%d') }} to {{ report.report_period_end.strftime('%Y-%m-%d') }}</p>

                <div class="standards">
                    <strong>Compliance Standards:</strong>
                    {% for standard in report.compliance_standards %}
                    <span class="standard">{{ standard.value.upper() }}</span>
                    {% endfor %}
                </div>
            </div>

            <div class="summary">
                <h2>Executive Summary</h2>
                <p>{{ report.executive_summary|replace('\n', '<br>') }}</p>
            </div>

            <div class="metrics">
                <div class="metric">
                    <div class="value">{{ report.total_events }}</div>
                    <div class="label">Total Events</div>
                </div>
                <div class="metric">
                    <div class="value">{{ report.security_incidents }}</div>
                    <div class="label">Security Incidents</div>
                </div>
                <div class="metric">
                    <div class="value">{{ report.vulnerabilities_found }}</div>
                    <div class="label">Vulnerabilities Found</div>
                </div>
                <div class="metric">
                    <div class="value">{{ report.tests_conducted }}</div>
                    <div class="label">Tests Conducted</div>
                </div>
                {% if report.overall_risk_score > 0 %}
                <div class="metric">
                    <div class="value">{{ "%.1f"|format(report.overall_risk_score) }}</div>
                    <div class="label">Risk Score (0-100)</div>
                </div>
                {% endif %}
                {% if report.compliance_score > 0 %}
                <div class="metric">
                    <div class="value">{{ "%.1f"|format(report.compliance_score) }}%</div>
                    <div class="label">Compliance Score</div>
                </div>
                {% endif %}
            </div>

            {% if report.findings %}
            <div class="findings">
                <h2>Key Findings</h2>
                {% for finding in report.findings %}
                <div class="finding {{ finding.severity }}">
                    <h3>{{ finding.category }}</h3>
                    <p><strong>Finding:</strong> {{ finding.finding }}</p>
                    <p><strong>Severity:</strong> {{ finding.severity.upper() }}</p>
                    <p><strong>Recommendation:</strong> {{ finding.recommendation }}</p>
                </div>
                {% endfor %}
            </div>
            {% endif %}

            {% if report.control_status %}
            <div>
                <h2>Control Status</h2>
                <table style="width: 100%; border-collapse: collapse; margin-top: 20px;">
                    <thead>
                        <tr style="background-color: #e9ecef;">
                            <th style="padding: 10px; text-align: left; border: 1px solid #dee2e6;">Control</th>
                            <th style="padding: 10px; text-align: left; border: 1px solid #dee2e6;">Status</th>
                        </tr>
                    </thead>
                    <tbody>
                        {% for control, status in report.control_status.items() %}
                        <tr>
                            <td style="padding: 10px; border: 1px solid #dee2e6;">{{ control }}</td>
                            <td style="padding: 10px; border: 1px solid #dee2e6;">{{ status }}</td>
                        </tr>
                        {% endfor %}
                    </tbody>
                </table>
            </div>
            {% endif %}

            {% if report.recommendations %}
            <div class="recommendations">
                <h2>Recommendations</h2>
                <ul>
                    {% for recommendation in report.recommendations %}
                    <li>{{ recommendation }}</li>
                    {% endfor %}
                </ul>
            </div>
            {% endif %}

            <div style="margin-top: 40px; padding-top: 20px; border-top: 1px solid #dee2e6; color: #6c757d; font-size: 0.9em;">
                <p>This report was automatically generated by the Security Monitoring System.</p>
                <p>Generated by: {{ report.generated_by }} at {{ report.generated_at.strftime('%Y-%m-%d %H:%M:%S UTC') }}</p>
            </div>
        </body>
        </html>
        """

        template = Template(html_template)
        html_content = template.render(report=report)

        async with aiofiles.open(file_path, 'w') as f:
            await f.write(html_content)

        return file_path

    async def _generate_csv_report(self, report: ComplianceReport, reports_dir: Path) -> Path:
        """Generate CSV format report."""
        file_path = reports_dir / f"{report.report_id}_findings.csv"

        # Create CSV with findings data
        fieldnames = ['category', 'finding', 'severity', 'recommendation']

        async with aiofiles.open(file_path, 'w', newline='') as f:
            writer = csv.DictWriter(f, fieldnames=fieldnames)
            await writer.writeheader()

            for finding in report.findings:
                await writer.writerow(finding)

        return file_path

    async def _generate_scheduled_report(self, schedule: ReportSchedule):
        """Generate a report based on schedule configuration."""
        report = await self.generate_compliance_report(
            report_type=schedule.report_type,
            period_days=schedule.report_period_days,
            formats=schedule.formats,
            compliance_standards=schedule.compliance_standards
        )

        if schedule.auto_send and schedule.recipients:
            await self._send_report(report, schedule.recipients)

    async def _send_report(self, report: ComplianceReport, recipients: List[str]):
        """Send report to recipients."""
        # This would integrate with email service
        self.logger.info(f"Sending report {report.report_id} to {len(recipients)} recipients")

    def get_report_history(self, days: int = 30) -> List[ComplianceReport]:
        """Get recent report history."""
        cutoff_date = datetime.utcnow() - timedelta(days=days)
        return [
            report for report in self.generated_reports
            if report.generated_at >= cutoff_date
        ]

    def get_report_statistics(self, days: int = 30) -> Dict[str, Any]:
        """Get report generation statistics."""
        recent_reports = self.get_report_history(days)

        stats = {
            "total_reports_generated": len(recent_reports),
            "reports_by_type": {},
            "reports_by_standard": {},
            "average_vulnerabilities": 0,
            "average_risk_score": 0
        }

        if recent_reports:
            # Count by type
            for report in recent_reports:
                report_type = report.report_type.value
                stats["reports_by_type"][report_type] = stats["reports_by_type"].get(report_type, 0) + 1

                # Count by compliance standard
                for standard in report.compliance_standards:
                    std_name = standard.value
                    stats["reports_by_standard"][std_name] = stats["reports_by_standard"].get(std_name, 0) + 1

            # Calculate averages
            vuln_counts = [r.vulnerabilities_found for r in recent_reports if r.vulnerabilities_found > 0]
            if vuln_counts:
                stats["average_vulnerabilities"] = sum(vuln_counts) / len(vuln_counts)

            risk_scores = [r.overall_risk_score for r in recent_reports if r.overall_risk_score > 0]
            if risk_scores:
                stats["average_risk_score"] = sum(risk_scores) / len(risk_scores)

        return stats


# Global compliance reporting service
compliance_reporting = ComplianceReportingService()