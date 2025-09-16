"""
Security monitoring dashboard API endpoints for real-time security visibility.
"""
from datetime import datetime, timedelta
from typing import Dict, List, Any, Optional
from fastapi import APIRouter, HTTPException, Query, Depends
from pydantic import BaseModel, Field

from ...security.monitoring.metrics import security_metrics
from ...security.monitoring.alerting import security_alerting
from ...security.intrusion_detection.detector import ids
from ...security.vulnerability_scanner.scanner import vulnerability_scanner
from ...security.testing.automation import security_testing_automation
from ...security.testing.penetration_testing import penetration_tester
from ...security.incident_response.automation import incident_response
from ...security.compliance.reporting import compliance_reporting
from ...security.audit.service import audit_service
from ...auth.dependencies import get_current_user

router = APIRouter(prefix="/security", tags=["security-dashboard"])


class DashboardOverview(BaseModel):
    """Security dashboard overview model."""

    timestamp: datetime = Field(default_factory=datetime.utcnow)
    overall_security_score: float = Field(ge=0.0, le=100.0, description="Overall security score")
    risk_level: str = Field(description="Current risk level")

    # Incident summary
    active_incidents: int = Field(description="Number of active security incidents")
    critical_incidents: int = Field(description="Critical incidents requiring immediate attention")
    incidents_last_24h: int = Field(description="Incidents in the last 24 hours")

    # Threat detection
    threats_detected: int = Field(description="Threats detected in the last 24 hours")
    blocked_ips: int = Field(description="Currently blocked IP addresses")
    intrusion_attempts: int = Field(description="Intrusion attempts in the last 24 hours")

    # Vulnerability management
    total_vulnerabilities: int = Field(description="Total vulnerabilities found")
    critical_vulnerabilities: int = Field(description="Critical vulnerabilities")
    high_vulnerabilities: int = Field(description="High severity vulnerabilities")
    last_scan_timestamp: Optional[datetime] = Field(None, description="Last vulnerability scan timestamp")

    # Security testing
    tests_run_today: int = Field(description="Security tests run today")
    test_success_rate: float = Field(description="Test success rate percentage")
    pending_tests: int = Field(description="Pending security tests")

    # Compliance
    compliance_score: float = Field(ge=0.0, le=100.0, description="Overall compliance score")
    failed_controls: int = Field(description="Number of failed security controls")

    # System health
    monitoring_status: str = Field(description="Security monitoring system status")
    alerting_status: str = Field(description="Alerting system status")
    last_health_check: datetime = Field(description="Last system health check")


class ThreatIntelligence(BaseModel):
    """Threat intelligence summary."""

    top_attacking_ips: List[Dict[str, Any]] = Field(description="Top attacking IP addresses")
    attack_patterns: List[Dict[str, Any]] = Field(description="Common attack patterns")
    threat_trends: Dict[str, int] = Field(description="Threat trends over time")
    geographic_distribution: Dict[str, int] = Field(description="Attack geographic distribution")


class SecurityMetricSummary(BaseModel):
    """Security metrics summary."""

    authentication_failures: int = Field(description="Authentication failures")
    rate_limit_violations: int = Field(description="Rate limit violations")
    file_upload_rejections: int = Field(description="Rejected file uploads")
    security_events_total: int = Field(description="Total security events")
    average_response_time: float = Field(description="Average incident response time")


@router.get("/dashboard/overview", response_model=DashboardOverview)
async def get_security_dashboard_overview(
    hours: int = Query(24, ge=1, le=168, description="Time window in hours"),
    current_user = Depends(get_current_user)
):
    """Get security dashboard overview with key metrics and status."""

    try:
        # Get security metrics overview
        metrics_overview = security_metrics.get_security_overview(hours=hours)

        # Get active incidents
        active_incidents = incident_response.get_active_incidents()
        critical_incidents = [i for i in active_incidents if i.severity.value == "critical"]

        # Get recent incidents
        recent_incidents = incident_response.get_incident_history(days=1)

        # Get threat summary
        threat_summary = ids.get_threat_summary(hours=hours)

        # Get vulnerability summary (placeholder - would integrate with actual scanner results)
        vuln_summary = metrics_overview.get("vulnerability_summary", {})

        # Get testing statistics
        testing_stats = security_testing_automation.get_execution_statistics(hours=hours)

        # Calculate overall security score
        security_score = _calculate_security_score(
            metrics_overview, len(active_incidents), vuln_summary, testing_stats
        )

        # Determine risk level
        risk_level = _determine_risk_level(security_score, len(critical_incidents), vuln_summary)

        return DashboardOverview(
            overall_security_score=security_score,
            risk_level=risk_level,
            active_incidents=len(active_incidents),
            critical_incidents=len(critical_incidents),
            incidents_last_24h=len(recent_incidents),
            threats_detected=threat_summary.get("total_alerts", 0),
            blocked_ips=threat_summary.get("blocked_ips", 0),
            intrusion_attempts=metrics_overview.get("intrusion_attempts", 0),
            total_vulnerabilities=vuln_summary.get("total", 0),
            critical_vulnerabilities=vuln_summary.get("by_severity", {}).get("critical", 0),
            high_vulnerabilities=vuln_summary.get("by_severity", {}).get("high", 0),
            tests_run_today=testing_stats.get("total_executions", 0),
            test_success_rate=testing_stats.get("test_success_rate", 0),
            pending_tests=0,  # Placeholder
            compliance_score=85.0,  # Placeholder
            failed_controls=2,  # Placeholder
            monitoring_status="operational",
            alerting_status="operational",
            last_health_check=datetime.utcnow()
        )

    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to get dashboard overview: {str(e)}")


@router.get("/dashboard/threat-intelligence", response_model=ThreatIntelligence)
async def get_threat_intelligence(
    hours: int = Query(24, ge=1, le=168, description="Time window in hours"),
    current_user = Depends(get_current_user)
):
    """Get threat intelligence summary and analysis."""

    try:
        threat_summary = ids.get_threat_summary(hours=hours)

        # Get top attacking IPs
        top_ips = []
        for ip, count in threat_summary.get("top_source_ips", {}).items():
            top_ips.append({
                "ip": ip,
                "attempts": count,
                "blocked": ids.blocklist.is_blocked(ip),
                "country": "Unknown"  # Placeholder for GeoIP lookup
            })

        # Sort by attempt count
        top_ips.sort(key=lambda x: x["attempts"], reverse=True)

        # Get attack patterns
        attack_patterns = []
        for attack_type, count in threat_summary.get("attack_types", {}).items():
            attack_patterns.append({
                "type": attack_type,
                "count": count,
                "trend": "stable"  # Placeholder for trend analysis
            })

        return ThreatIntelligence(
            top_attacking_ips=top_ips[:10],
            attack_patterns=attack_patterns,
            threat_trends=threat_summary.get("attack_types", {}),
            geographic_distribution={"Unknown": len(top_ips)}  # Placeholder
        )

    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to get threat intelligence: {str(e)}")


@router.get("/dashboard/metrics", response_model=SecurityMetricSummary)
async def get_security_metrics(
    hours: int = Query(24, ge=1, le=168, description="Time window in hours"),
    current_user = Depends(get_current_user)
):
    """Get detailed security metrics summary."""

    try:
        metrics_overview = security_metrics.get_security_overview(hours=hours)

        return SecurityMetricSummary(
            authentication_failures=metrics_overview.get("authentication_failures", 0),
            rate_limit_violations=metrics_overview.get("rate_limit_violations", 0),
            file_upload_rejections=0,  # Placeholder
            security_events_total=metrics_overview.get("total_events", 0),
            average_response_time=5.2  # Placeholder
        )

    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to get security metrics: {str(e)}")


@router.get("/dashboard/incidents")
async def get_incidents_summary(
    status: Optional[str] = Query(None, description="Filter by incident status"),
    severity: Optional[str] = Query(None, description="Filter by severity"),
    limit: int = Query(50, ge=1, le=500, description="Maximum number of incidents"),
    current_user = Depends(get_current_user)
):
    """Get security incidents summary."""

    try:
        # Get active incidents
        active_incidents = incident_response.get_active_incidents()

        # Get incident history
        incident_history = incident_response.get_incident_history(days=7)

        # Combine and filter
        all_incidents = active_incidents + incident_history

        if status:
            all_incidents = [i for i in all_incidents if i.status.value == status]

        if severity:
            all_incidents = [i for i in all_incidents if i.severity.value == severity]

        # Sort by detection time (most recent first)
        all_incidents.sort(key=lambda x: x.detected_at, reverse=True)

        # Limit results
        incidents = all_incidents[:limit]

        # Convert to dict format
        incident_data = []
        for incident in incidents:
            incident_data.append({
                "incident_id": incident.incident_id,
                "title": incident.title,
                "severity": incident.severity.value,
                "category": incident.category.value,
                "status": incident.status.value,
                "detected_at": incident.detected_at.isoformat(),
                "assigned_to": incident.assigned_to,
                "source_ips": incident.source_ips,
                "affected_users": incident.affected_users,
                "automated_actions_count": len(incident.automated_actions)
            })

        return {
            "incidents": incident_data,
            "total_count": len(all_incidents),
            "active_count": len([i for i in incidents if i.status.value != "closed"]),
            "critical_count": len([i for i in incidents if i.severity.value == "critical"])
        }

    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to get incidents: {str(e)}")


@router.get("/dashboard/vulnerabilities")
async def get_vulnerabilities_summary(
    severity: Optional[str] = Query(None, description="Filter by severity"),
    scanner: Optional[str] = Query(None, description="Filter by scanner type"),
    limit: int = Query(100, ge=1, le=1000, description="Maximum number of vulnerabilities"),
    current_user = Depends(get_current_user)
):
    """Get vulnerability assessment summary."""

    try:
        # Get recent scan results
        scan_results = vulnerability_scanner.get_scan_history(limit=10)

        vulnerabilities = []
        for scan_result in scan_results:
            for vuln in scan_result.vulnerabilities:
                if severity and vuln.severity.value != severity:
                    continue

                if scanner and scan_result.scanner_name != scanner:
                    continue

                vulnerabilities.append({
                    "vulnerability_id": vuln.id,
                    "title": vuln.title,
                    "severity": vuln.severity.value,
                    "package_name": vuln.package_name,
                    "package_version": vuln.package_version,
                    "fixed_version": vuln.fixed_version,
                    "cve_id": vuln.cve_id,
                    "scanner": vuln.scanner_source,
                    "discovered_date": vuln.discovered_date.isoformat()
                })

        # Sort by severity (critical first) and discovery date
        severity_order = {"critical": 4, "high": 3, "medium": 2, "low": 1}
        vulnerabilities.sort(
            key=lambda x: (severity_order.get(x["severity"], 0), x["discovered_date"]),
            reverse=True
        )

        return {
            "vulnerabilities": vulnerabilities[:limit],
            "total_count": len(vulnerabilities),
            "summary": {
                "critical": len([v for v in vulnerabilities if v["severity"] == "critical"]),
                "high": len([v for v in vulnerabilities if v["severity"] == "high"]),
                "medium": len([v for v in vulnerabilities if v["severity"] == "medium"]),
                "low": len([v for v in vulnerabilities if v["severity"] == "low"])
            }
        }

    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to get vulnerabilities: {str(e)}")


@router.get("/dashboard/security-tests")
async def get_security_tests_summary(
    result: Optional[str] = Query(None, description="Filter by test result"),
    test_type: Optional[str] = Query(None, description="Filter by test type"),
    limit: int = Query(50, ge=1, le=500, description="Maximum number of test results"),
    current_user = Depends(get_current_user)
):
    """Get security testing summary."""

    try:
        # Get recent test executions
        executions = security_testing_automation.get_execution_history(hours=168)  # 7 days

        # Get penetration test results
        pen_test_results = penetration_tester.get_test_results(hours=168)

        test_results = []

        # Add automation test results
        for execution in executions:
            if result and execution.result.value != result:
                continue

            test_results.append({
                "test_id": execution.execution_id,
                "name": execution.suite_id or "Individual Test",
                "type": "automation",
                "result": execution.result.value,
                "timestamp": execution.start_time.isoformat(),
                "duration": execution.duration or 0,
                "tests_run": execution.tests_run,
                "vulnerabilities_found": execution.total_vulnerabilities
            })

        # Add penetration test results
        for pen_result in pen_test_results:
            if result and pen_result.status.value != "completed":
                continue

            if test_type and test_type != "penetration":
                continue

            test_results.append({
                "test_id": pen_result.test_id,
                "name": pen_result.test_name,
                "type": "penetration",
                "result": pen_result.status.value,
                "timestamp": pen_result.timestamp.isoformat(),
                "duration": pen_result.duration,
                "tests_run": 1,
                "vulnerabilities_found": pen_result.vulnerabilities_found
            })

        # Sort by timestamp (most recent first)
        test_results.sort(key=lambda x: x["timestamp"], reverse=True)

        return {
            "test_results": test_results[:limit],
            "total_count": len(test_results),
            "summary": {
                "passed": len([t for t in test_results if t["result"] in ["passed", "completed"]]),
                "failed": len([t for t in test_results if t["result"] == "failed"]),
                "pending": len([t for t in test_results if t["result"] in ["pending", "running"]])
            }
        }

    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to get security tests: {str(e)}")


@router.get("/dashboard/compliance")
async def get_compliance_summary(
    standard: Optional[str] = Query(None, description="Filter by compliance standard"),
    current_user = Depends(get_current_user)
):
    """Get compliance status summary."""

    try:
        # Get recent compliance reports
        recent_reports = compliance_reporting.get_report_history(days=30)

        compliance_data = {
            "overall_score": 0.0,
            "standards": {},
            "recent_reports": [],
            "failed_controls": [],
            "recommendations": []
        }

        if recent_reports:
            # Get the most recent report for overall score
            latest_report = max(recent_reports, key=lambda x: x.generated_at)
            compliance_data["overall_score"] = latest_report.compliance_score

            # Aggregate by standard
            for report in recent_reports[-5:]:  # Last 5 reports
                for std in report.compliance_standards:
                    std_name = std.value.upper()
                    if standard and std_name.lower() != standard.lower():
                        continue

                    if std_name not in compliance_data["standards"]:
                        compliance_data["standards"][std_name] = {
                            "score": report.compliance_score,
                            "last_assessment": report.generated_at.isoformat(),
                            "status": "compliant" if report.compliance_score >= 80 else "needs_improvement"
                        }

            # Recent reports summary
            for report in recent_reports[-10:]:
                compliance_data["recent_reports"].append({
                    "report_id": report.report_id,
                    "report_type": report.report_type.value,
                    "generated_at": report.generated_at.isoformat(),
                    "compliance_score": report.compliance_score,
                    "standards": [std.value.upper() for std in report.compliance_standards]
                })

            # Failed controls and recommendations from latest report
            if latest_report.control_status:
                compliance_data["failed_controls"] = [
                    {"control": control, "status": status}
                    for control, status in latest_report.control_status.items()
                    if status.lower() in ["failed", "needs_improvement", "non_compliant"]
                ]

            compliance_data["recommendations"] = latest_report.recommendations

        return compliance_data

    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to get compliance summary: {str(e)}")


@router.get("/dashboard/alerts")
async def get_security_alerts(
    priority: Optional[str] = Query(None, description="Filter by alert priority"),
    hours: int = Query(24, ge=1, le=168, description="Time window in hours"),
    limit: int = Query(100, ge=1, le=1000, description="Maximum number of alerts"),
    current_user = Depends(get_current_user)
):
    """Get recent security alerts."""

    try:
        # Get recent alerts
        recent_alerts = security_alerting.get_alert_history(hours=hours)

        alerts_data = []
        for alert in recent_alerts:
            if priority and alert.priority.value != priority:
                continue

            alerts_data.append({
                "alert_id": alert.alert_id,
                "title": alert.title,
                "priority": alert.priority.value,
                "timestamp": alert.timestamp.isoformat(),
                "source_ip": alert.source_ip,
                "user_id": alert.user_id,
                "description": alert.summary,
                "indicators_of_compromise": alert.indicators_of_compromise,
                "recommended_actions": alert.recommended_actions
            })

        # Sort by timestamp (most recent first)
        alerts_data.sort(key=lambda x: x["timestamp"], reverse=True)

        return {
            "alerts": alerts_data[:limit],
            "total_count": len(alerts_data),
            "summary": {
                "critical": len([a for a in alerts_data if a["priority"] == "critical"]),
                "high": len([a for a in alerts_data if a["priority"] == "high"]),
                "medium": len([a for a in alerts_data if a["priority"] == "medium"]),
                "low": len([a for a in alerts_data if a["priority"] == "low"])
            }
        }

    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to get security alerts: {str(e)}")


@router.get("/dashboard/blocked-ips")
async def get_blocked_ips(
    limit: int = Query(100, ge=1, le=1000, description="Maximum number of blocked IPs"),
    current_user = Depends(get_current_user)
):
    """Get currently blocked IP addresses."""

    try:
        blocked_ips_data = ids.blocklist.get_blocked_ips()

        blocked_list = []

        # Add permanent blocks
        for ip in blocked_ips_data.get("permanent", []):
            blocked_list.append({
                "ip": ip,
                "type": "permanent",
                "blocked_at": "unknown",
                "expires_at": None,
                "reason": "Security violation"
            })

        # Add temporary blocks
        for ip, expiry in blocked_ips_data.get("temporary", {}).items():
            blocked_list.append({
                "ip": ip,
                "type": "temporary",
                "blocked_at": "unknown",
                "expires_at": expiry,
                "reason": "Suspicious activity"
            })

        return {
            "blocked_ips": blocked_list[:limit],
            "total_count": len(blocked_list),
            "permanent_count": len(blocked_ips_data.get("permanent", [])),
            "temporary_count": len(blocked_ips_data.get("temporary", {}))
        }

    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to get blocked IPs: {str(e)}")


@router.post("/dashboard/incident/{incident_id}/assign")
async def assign_incident(
    incident_id: str,
    assignee: str,
    current_user = Depends(get_current_user)
):
    """Assign a security incident to a responder."""

    try:
        await incident_response.assign_incident(incident_id, assignee)
        return {"message": f"Incident {incident_id} assigned to {assignee}"}

    except ValueError as e:
        raise HTTPException(status_code=404, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to assign incident: {str(e)}")


@router.post("/dashboard/incident/{incident_id}/status")
async def update_incident_status(
    incident_id: str,
    status: str,
    notes: Optional[str] = None,
    current_user = Depends(get_current_user)
):
    """Update security incident status."""

    try:
        from ...security.incident_response.automation import IncidentStatus
        status_enum = IncidentStatus(status)

        await incident_response.update_incident_status(incident_id, status_enum, notes)
        return {"message": f"Incident {incident_id} status updated to {status}"}

    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to update incident status: {str(e)}")


@router.post("/dashboard/ip/{ip_address}/block")
async def block_ip_address(
    ip_address: str,
    duration_minutes: Optional[int] = Query(None, description="Block duration in minutes"),
    current_user = Depends(get_current_user)
):
    """Manually block an IP address."""

    try:
        ids.blocklist.block_ip(ip_address, duration_minutes)

        block_type = "temporarily" if duration_minutes else "permanently"
        duration_text = f" for {duration_minutes} minutes" if duration_minutes else ""

        return {
            "message": f"IP address {ip_address} blocked {block_type}{duration_text}",
            "ip": ip_address,
            "type": "temporary" if duration_minutes else "permanent",
            "duration_minutes": duration_minutes
        }

    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to block IP: {str(e)}")


@router.delete("/dashboard/ip/{ip_address}/block")
async def unblock_ip_address(
    ip_address: str,
    current_user = Depends(get_current_user)
):
    """Unblock an IP address."""

    try:
        ids.blocklist.unblock_ip(ip_address)

        return {
            "message": f"IP address {ip_address} unblocked",
            "ip": ip_address
        }

    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to unblock IP: {str(e)}")


# Helper functions

def _calculate_security_score(
    metrics_overview: Dict[str, Any],
    active_incidents: int,
    vuln_summary: Dict[str, Any],
    testing_stats: Dict[str, Any]
) -> float:
    """Calculate overall security score based on various factors."""

    base_score = 100.0

    # Deduct points for active incidents
    base_score -= min(active_incidents * 10, 30)

    # Deduct points for vulnerabilities
    critical_vulns = vuln_summary.get("by_severity", {}).get("critical", 0)
    high_vulns = vuln_summary.get("by_severity", {}).get("high", 0)

    base_score -= min(critical_vulns * 15, 40)
    base_score -= min(high_vulns * 5, 20)

    # Deduct points for authentication failures
    auth_failures = metrics_overview.get("authentication_failures", 0)
    base_score -= min(auth_failures * 2, 15)

    # Deduct points for intrusion attempts
    intrusions = metrics_overview.get("intrusion_attempts", 0)
    base_score -= min(intrusions * 3, 20)

    # Adjust for testing success rate
    test_success_rate = testing_stats.get("test_success_rate", 100)
    if test_success_rate < 90:
        base_score -= (90 - test_success_rate) * 0.5

    return max(0.0, min(100.0, base_score))


def _determine_risk_level(
    security_score: float,
    critical_incidents: int,
    vuln_summary: Dict[str, Any]
) -> str:
    """Determine risk level based on security metrics."""

    critical_vulns = vuln_summary.get("by_severity", {}).get("critical", 0)

    if critical_incidents > 0 or critical_vulns > 5 or security_score < 30:
        return "CRITICAL"
    elif security_score < 50 or critical_vulns > 2:
        return "HIGH"
    elif security_score < 70:
        return "MEDIUM"
    else:
        return "LOW"