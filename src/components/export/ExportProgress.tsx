/**
 * Export progress indicator component
 */

import React from 'react';

interface ExportProgressProps {
  progress: number; // 0-100
  stage: string;
  className?: string;
}

export const ExportProgress: React.FC<ExportProgressProps> = ({
  progress,
  stage,
  className = '',
}) => {
  return (
    <div className={`export-progress ${className}`}>
      <div className="export-progress__header">
        <h4>Exporting...</h4>
        <span className="progress-percentage">{Math.round(progress)}%</span>
      </div>

      <div className="export-progress__bar">
        <div className="progress-track">
          <div
            className="progress-fill"
            style={{ width: `${Math.max(0, Math.min(100, progress))}%` }}
          />
        </div>
      </div>

      <div className="export-progress__stage">
        {stage}
      </div>

      <div className="export-progress__spinner">
        <div className="spinner" />
      </div>
    </div>
  );
};