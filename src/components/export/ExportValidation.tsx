/**
 * Export validation results component
 */

import React, { useState } from 'react';
import type { ValidationReport } from '@/utils/exportValidator';
import type { BoxGeometry } from '@/types/geometry';
import type { ExportOptions } from '@/utils/exportEngine';

interface ExportValidationProps {
  validation: ValidationReport;
  geometry: BoxGeometry;
  options: ExportOptions;
}

export const ExportValidation: React.FC<ExportValidationProps> = ({
  validation,
  geometry,
  options,
}) => {
  const [expandedCategories, setExpandedCategories] = useState<Set<string>>(new Set());

  const toggleCategory = (categoryName: string) => {
    const newExpanded = new Set(expandedCategories);
    if (newExpanded.has(categoryName)) {
      newExpanded.delete(categoryName);
    } else {
      newExpanded.add(categoryName);
    }
    setExpandedCategories(newExpanded);
  };

  const getSeverityColor = (severity: string) => {
    switch (severity) {
      case 'critical': return '#dc3545';
      case 'high': return '#fd7e14';
      case 'medium': return '#ffc107';
      case 'low': return '#6c757d';
      default: return '#6c757d';
    }
  };

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'pass': return '✓';
      case 'warning': return '⚠️';
      case 'fail': return '✗';
      default: return '?';
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'pass': return '#28a745';
      case 'warning': return '#ffc107';
      case 'fail': return '#dc3545';
      default: return '#6c757d';
    }
  };

  return (
    <div className="export-validation">
      <div className="export-validation__header">
        <h4>Validation Results</h4>
        <div className={`overall-status overall-status--${validation.overall}`}>
          <span className="status-icon">{getStatusIcon(validation.overall)}</span>
          <span className="status-text">{validation.overall.toUpperCase()}</span>
        </div>
      </div>

      {/* Summary */}
      <div className="validation-summary">
        <div className="summary-stats">
          <div className="stat">
            <span className="stat-label">Success Probability</span>
            <span className="stat-value">{validation.summary.estimatedSuccess}%</span>
          </div>
          <div className="stat">
            <span className="stat-label">Total Issues</span>
            <span className="stat-value">{validation.summary.totalIssues}</span>
          </div>
          <div className="stat">
            <span className="stat-label">Critical Issues</span>
            <span className={`stat-value ${validation.summary.criticalIssues > 0 ? 'critical' : ''}`}>
              {validation.summary.criticalIssues}
            </span>
          </div>
        </div>

        {validation.summary.criticalIssues > 0 && (
          <div className="critical-warning">
            <strong>Critical issues detected!</strong> Export may fail or produce unusable results.
          </div>
        )}
      </div>

      {/* Categories */}
      <div className="validation-categories">
        {Object.entries(validation.categories).map(([categoryName, category]) => {
          const isExpanded = expandedCategories.has(categoryName);
          const hasIssues = category.issues.length > 0;

          return (
            <div key={categoryName} className={`validation-category validation-category--${category.status}`}>
              <div
                className="category-header"
                onClick={() => hasIssues && toggleCategory(categoryName)}
                style={{ cursor: hasIssues ? 'pointer' : 'default' }}
              >
                <div className="category-info">
                  <span className="category-icon">{getStatusIcon(category.status)}</span>
                  <span className="category-name">
                    {categoryName.charAt(0).toUpperCase() + categoryName.slice(1)}
                  </span>
                  <span className="category-score">({category.score}/100)</span>
                </div>
                <div className="category-summary">
                  {hasIssues ? (
                    <>
                      <span className="issue-count">{category.issues.length} issues</span>
                      <span className={`expand-icon ${isExpanded ? 'expanded' : ''}`}>
                        {hasIssues ? '▼' : ''}
                      </span>
                    </>
                  ) : (
                    <span className="no-issues">No issues</span>
                  )}
                </div>
              </div>

              {hasIssues && isExpanded && (
                <div className="category-issues">
                  {category.issues.map((issue, index) => (
                    <div key={index} className={`issue issue--${issue.type}`}>
                      <div className="issue-header">
                        <span
                          className="issue-severity"
                          style={{ color: getSeverityColor(issue.severity) }}
                        >
                          {issue.severity.toUpperCase()}
                        </span>
                        <span className="issue-code">{issue.code}</span>
                      </div>

                      <div className="issue-content">
                        <div className="issue-message">{issue.message}</div>

                        {issue.description && (
                          <div className="issue-description">{issue.description}</div>
                        )}

                        {issue.suggestion && (
                          <div className="issue-suggestion">
                            <strong>Suggestion:</strong> {issue.suggestion}
                          </div>
                        )}

                        {issue.affectedItems && issue.affectedItems.length > 0 && (
                          <div className="issue-affected">
                            <strong>Affected items:</strong> {issue.affectedItems.join(', ')}
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Quick Stats */}
      <div className="validation-stats">
        <h5>Export Information</h5>
        <div className="stats-grid">
          <div className="stat-item">
            <span className="stat-label">Parts</span>
            <span className="stat-value">{geometry.faces.length}</span>
          </div>
          <div className="stat-item">
            <span className="stat-label">Format</span>
            <span className="stat-value">{options.format.type.toUpperCase()}</span>
          </div>
          <div className="stat-item">
            <span className="stat-label">Layers</span>
            <span className="stat-value">
              {options.separateLayers ? options.layers.filter(l => l.enabled).length : 1}
            </span>
          </div>
          <div className="stat-item">
            <span className="stat-label">Kerf Compensation</span>
            <span className="stat-value">
              {options.applyKerf ? options.kerfMethod : 'None'}
            </span>
          </div>
          <div className="stat-item">
            <span className="stat-label">Material Thickness</span>
            <span className="stat-value">{geometry.material.thickness}mm</span>
          </div>
          <div className="stat-item">
            <span className="stat-label">Precision</span>
            <span className="stat-value">{options.precision} decimal places</span>
          </div>
        </div>
      </div>

      {/* Tips for Common Issues */}
      {validation.overall !== 'pass' && (
        <div className="validation-tips">
          <h5>Common Solutions</h5>
          <ul>
            {validation.summary.criticalIssues > 0 && (
              <li>Fix critical issues first - these prevent successful export</li>
            )}
            {validation.categories.geometry.status === 'fail' && (
              <li>Check part dimensions and hole sizes relative to material thickness</li>
            )}
            {validation.categories.material.status === 'warning' && (
              <li>Verify material settings match your actual material</li>
            )}
            {validation.categories.software.status === 'warning' && (
              <li>Consider switching to the recommended format for your laser software</li>
            )}
            {validation.categories.export.status === 'fail' && (
              <li>Check layer configuration and ensure at least one layer is enabled</li>
            )}
          </ul>
        </div>
      )}
    </div>
  );
};