'use client';

import React from 'react';
import { useBoxPreview } from '@/hooks/use-box-preview';
import { useReducedMotion } from '@/hooks/use-accessibility';
import { cn } from '@/lib/utils';

interface BoxPreviewProps {
  className?: string;
  showDetails?: boolean;
}

export function BoxPreview({ className, showDetails = true }: BoxPreviewProps) {
  const { previewData, isGenerating, error, hasValidDesign } = useBoxPreview();
  const prefersReducedMotion = useReducedMotion();

  if (!hasValidDesign) {
    return (
      <div className={cn('box-preview bg-gray-50 dark:bg-gray-800 rounded-lg p-6', className)}>
        <div className="text-center text-gray-500 dark:text-gray-400">
          <p className="text-sm">Complete the box design to see preview</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className={cn('box-preview bg-red-50 dark:bg-red-900/20 rounded-lg p-6', className)}>
        <div className="text-center text-red-600 dark:text-red-400">
          <p className="text-sm font-medium">Preview Error</p>
          <p className="text-xs mt-1">{error}</p>
        </div>
      </div>
    );
  }

  return (
    <div className={cn('box-preview bg-white dark:bg-gray-800 rounded-lg border shadow-sm', className)}>
      {/* Preview Header */}
      <div className="preview-header p-4 border-b border-gray-200 dark:border-gray-700">
        <div className="flex items-center justify-between">
          <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100">
            Box Preview
          </h3>
          {isGenerating && (
            <div className="flex items-center gap-2 text-sm text-gray-500">
              <div
                className={cn(
                  'w-3 h-3 border-2 border-blue-500 border-t-transparent rounded-full',
                  !prefersReducedMotion && 'animate-spin'
                )}
                aria-label="Generating preview"
              />
              Updating...
            </div>
          )}
        </div>
      </div>

      {/* Preview Content */}
      <div className="preview-content p-4">
        {previewData ? (
          <>
            {/* 2D Panel Layout Preview */}
            <div className="panel-layout mb-6">
              <h4 className="text-sm font-medium text-gray-700 dark:text-gray-300 mb-3">
                Panel Layout
              </h4>
              <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                {previewData.panels.map((panel) => (
                  <div
                    key={panel.id}
                    className="panel-card bg-gray-50 dark:bg-gray-700 rounded p-3 text-center"
                  >
                    <div className="panel-visual bg-white dark:bg-gray-600 rounded mb-2 aspect-square flex items-center justify-center">
                      <svg
                        width="40"
                        height="40"
                        viewBox="0 0 100 100"
                        className="text-gray-400"
                      >
                        <rect
                          x="10"
                          y="10"
                          width="80"
                          height="80"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2"
                        />
                      </svg>
                    </div>
                    <p className="text-xs font-medium text-gray-600 dark:text-gray-400">
                      {panel.name}
                    </p>
                    <p className="text-xs text-gray-500 dark:text-gray-500">
                      {panel.dimensions.width.toFixed(1)} × {panel.dimensions.height.toFixed(1)} mm
                    </p>
                  </div>
                ))}
              </div>
            </div>

            {/* Preview Details */}
            {showDetails && (
              <div className="preview-details grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Material Usage */}
                <div className="material-usage bg-blue-50 dark:bg-blue-900/20 rounded-lg p-3">
                  <h5 className="text-sm font-medium text-blue-800 dark:text-blue-200 mb-2">
                    Material Usage
                  </h5>
                  <div className="space-y-1 text-xs text-blue-700 dark:text-blue-300">
                    <p>Total Area: {(previewData.totalMaterialArea / 1000).toFixed(1)} cm²</p>
                    <p>Panel Count: {previewData.panels.length}</p>
                    <p>
                      Efficiency:{' '}
                      {((previewData.totalMaterialArea / (previewData.totalMaterialArea * 1.1)) * 100).toFixed(1)}%
                    </p>
                  </div>
                </div>

                {/* Cut Time Estimate */}
                <div className="cut-time bg-green-50 dark:bg-green-900/20 rounded-lg p-3">
                  <h5 className="text-sm font-medium text-green-800 dark:text-green-200 mb-2">
                    Estimated Cut Time
                  </h5>
                  <div className="space-y-1 text-xs text-green-700 dark:text-green-300">
                    <p>Cut Time: {Math.ceil(previewData.estimatedCutTime / 60)} minutes</p>
                    <p>Total Perimeter: {Math.round(previewData.estimatedCutTime * 16.67 / 1000)} m</p>
                    <p>Complexity: {getComplexityLevel(previewData.panels.length)}</p>
                  </div>
                </div>
              </div>
            )}

            {/* Warnings */}
            {previewData.warnings.length > 0 && (
              <div className="warnings mt-4 p-3 bg-yellow-50 dark:bg-yellow-900/20 rounded-lg">
                <h5 className="text-sm font-medium text-yellow-800 dark:text-yellow-200 mb-2">
                  Design Warnings
                </h5>
                <ul className="space-y-1 text-xs text-yellow-700 dark:text-yellow-300">
                  {previewData.warnings.map((warning, index) => (
                    <li key={index} className="flex items-start gap-2">
                      <span className="w-1 h-1 bg-yellow-500 rounded-full mt-2 flex-shrink-0" />
                      {warning}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </>
        ) : (
          <div className="text-center text-gray-500 dark:text-gray-400">
            <p className="text-sm">No preview available</p>
          </div>
        )}
      </div>
    </div>
  );
}

function getComplexityLevel(panelCount: number): string {
  if (panelCount <= 6) return 'Simple';
  if (panelCount <= 12) return 'Moderate';
  return 'Complex';
}