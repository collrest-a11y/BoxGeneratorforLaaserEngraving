'use client';

import React from 'react';
import { BoxDesign, BoxTemplate } from '@/types';
import { DimensionControls } from './controls/DimensionControls';
import { MaterialControls } from './controls/MaterialControls';
import { JointControls } from './controls/JointControls';
import { TemplateSelector } from './templates/TemplateSelector';
import { BoxPreview } from './preview/BoxPreview';
import { useBoxDesigner } from '@/stores/box-designer-store';
import { useAccessibility, useFocusManagement, useReducedMotion } from '@/hooks/use-accessibility';
import { cn } from '@/lib/utils';
import { AdvancedBoxDesigner } from '@/components/AdvancedBoxDesigner';

interface BoxDesignerProps {
  className?: string;
  onDesignChange?: (design: BoxDesign) => void;
  onExport?: (design: BoxDesign) => void;
  initialDesign?: Partial<BoxDesign>;
}

export function BoxDesigner({
  className,
  onDesignChange,
  onExport,
  initialDesign,
}: BoxDesignerProps) {
  const {
    currentDesign,
    isLoading,
    validationErrors,
    setDimensions,
    setMaterial,
    setJoints,
    setFromTemplate,
    validateDesign,
  } = useBoxDesigner();

  // Accessibility hooks
  const { announce, addSkipLink } = useAccessibility();
  const { containerRef } = useFocusManagement();
  const prefersReducedMotion = useReducedMotion();

  // Track previous error count for announcements
  const prevErrorCount = React.useRef(validationErrors.length);

  React.useEffect(() => {
    if (initialDesign) {
      // Initialize with provided design
      if (initialDesign.dimensions) setDimensions(initialDesign.dimensions);
      if (initialDesign.material) setMaterial(initialDesign.material);
      if (initialDesign.joints) setJoints(initialDesign.joints);
    }
  }, [initialDesign, setDimensions, setMaterial, setJoints]);

  React.useEffect(() => {
    // Notify parent of design changes
    if (onDesignChange && currentDesign) {
      onDesignChange(currentDesign);
    }
  }, [currentDesign, onDesignChange]);

  // Announce validation changes to screen readers
  React.useEffect(() => {
    const currentErrorCount = validationErrors.length;
    if (currentErrorCount !== prevErrorCount.current) {
      if (currentErrorCount > prevErrorCount.current) {
        announce(
          `${currentErrorCount} validation ${currentErrorCount === 1 ? 'error' : 'errors'} found in box design`,
          'assertive'
        );
      } else if (currentErrorCount === 0 && prevErrorCount.current > 0) {
        announce('All validation errors resolved', 'polite');
      }
      prevErrorCount.current = currentErrorCount;
    }
  }, [validationErrors.length, announce]);

  // Setup skip links on mount
  React.useEffect(() => {
    const cleanup = addSkipLink('main-content', 'Skip to box designer');
    return cleanup;
  }, [addSkipLink]);

  const handleTemplateSelect = (template: BoxTemplate) => {
    setFromTemplate(template);
    announce(`Template "${template.name}" selected and applied`, 'polite');
  };

  const handleExport = () => {
    if (currentDesign && onExport) {
      onExport(currentDesign);
      announce('Box design exported successfully', 'polite');
    }
  };

  const handleValidate = () => {
    const isValid = validateDesign();
    if (isValid) {
      announce('Design validation successful - no errors found', 'polite');
    }
  };

  return (
    <div
      ref={containerRef}
      className={cn('box-designer flex flex-col gap-6 p-4', className)}
      role="main"
      aria-label="Box Designer Interface"
      id="main-content"
    >
      <div className="box-designer-header">
        <h1 className="text-2xl font-bold text-gray-900 dark:text-gray-100">
          Box Designer
        </h1>
        <p className="text-sm text-gray-600 dark:text-gray-400">
          Create parametric box designs for laser cutting. Use tab to navigate between controls.
        </p>
      </div>

      {/* Template Selection */}
      <section className="template-section">
        <h3 className="text-lg font-semibold mb-3 text-gray-800 dark:text-gray-200">
          Choose Template
        </h3>
        <TemplateSelector onTemplateSelect={handleTemplateSelect} />
      </section>

      {/* Main Content: Controls and Preview */}
      <div className="main-content grid gap-6 lg:grid-cols-3 xl:grid-cols-4">
        {/* Design Controls */}
        <div className="design-controls lg:col-span-2 xl:col-span-3 space-y-6">
          <div className="controls-grid grid gap-6 md:grid-cols-2 xl:grid-cols-3">
            {/* Dimensions */}
            <section className="dimension-section">
              <h3 className="text-lg font-semibold mb-3 text-gray-800 dark:text-gray-200">
                Dimensions
              </h3>
              <DimensionControls
                dimensions={currentDesign?.dimensions}
                onChange={setDimensions}
                errors={validationErrors.filter(e => e.field.startsWith('dimensions'))}
              />
            </section>

            {/* Material */}
            <section className="material-section">
              <h3 className="text-lg font-semibold mb-3 text-gray-800 dark:text-gray-200">
                Material
              </h3>
              <MaterialControls
                material={currentDesign?.material}
                onChange={setMaterial}
                errors={validationErrors.filter(e => e.field.startsWith('material'))}
              />
            </section>

            {/* Joints */}
            <section className="joint-section md:col-span-2 xl:col-span-1">
              <h3 className="text-lg font-semibold mb-3 text-gray-800 dark:text-gray-200">
                Joints
              </h3>
              <JointControls
                joints={currentDesign?.joints}
                onChange={setJoints}
                errors={validationErrors.filter(e => e.field.startsWith('joints'))}
              />
            </section>
          </div>
        </div>

        {/* Preview Panel */}
        <aside className="preview-panel lg:col-span-1 xl:col-span-1">
          <h3 className="text-lg font-semibold mb-3 text-gray-800 dark:text-gray-200">
            Live Preview
          </h3>
          <BoxPreview className="sticky top-4" />
        </aside>
      </div>

      {/* Validation Messages */}
      {validationErrors.length > 0 && (
        <div
          className="validation-errors bg-red-50 dark:bg-red-900/20 p-4 rounded-lg"
          role="alert"
          aria-live="polite"
        >
          <h4 className="text-sm font-medium text-red-800 dark:text-red-200 mb-2">
            Please fix the following issues:
          </h4>
          <ul className="text-sm text-red-700 dark:text-red-300 space-y-1">
            {validationErrors.map((error, index) => (
              <li key={index} className="flex items-center gap-2">
                <span className="w-1 h-1 bg-red-500 rounded-full" aria-hidden="true" />
                {error.message}
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Actions */}
      <div className="actions flex flex-col sm:flex-row justify-between items-center gap-4 pt-4 border-t border-gray-200 dark:border-gray-700">
        <button
          onClick={handleValidate}
          disabled={isLoading}
          className="w-full sm:w-auto px-4 py-2 text-sm font-medium text-gray-700 dark:text-gray-300 bg-gray-100 dark:bg-gray-800 rounded-md hover:bg-gray-200 dark:hover:bg-gray-700 disabled:opacity-50 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2"
          aria-describedby="validate-help"
        >
          {isLoading ? 'Validating...' : 'Validate Design'}
        </button>
        <p id="validate-help" className="sr-only">
          Check your box design for errors and compatibility issues
        </p>

        <button
          onClick={handleExport}
          disabled={isLoading || validationErrors.length > 0 || !currentDesign}
          className="w-full sm:w-auto px-6 py-2 text-sm font-medium text-white bg-blue-600 rounded-md hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2"
          aria-describedby="export-help"
        >
          {isLoading ? 'Processing...' : 'Export Design'}
        </button>
        <p id="export-help" className="sr-only">
          Export your validated box design as SVG for laser cutting
        </p>
      </div>

      {/* Advanced Features Integration */}
      {currentDesign && (
        <div className="advanced-features-section mt-8">
          <AdvancedBoxDesigner
            baseDesign={currentDesign}
            onDesignChange={(advancedDesign) => {
              // Update the current design with advanced features
              if (onDesignChange) {
                onDesignChange(advancedDesign);
              }
            }}
            onExport={(advancedDesign) => {
              // Handle advanced export
              if (onExport) {
                onExport(advancedDesign);
              }
            }}
            className="border-t pt-8"
          />
        </div>
      )}
    </div>
  );
}

export default BoxDesigner;