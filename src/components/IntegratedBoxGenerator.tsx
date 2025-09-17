import React, { useEffect } from 'react';
import { useAppSelector, useAppDispatch } from '@/store/hooks';
import { loadProjectLibrary } from '@/store/slices/projectsSlice';
import { useKeyboardShortcuts, createCommonShortcuts, createNavigationShortcuts } from '@/hooks/useKeyboardShortcuts';
import { useGeometryIntegration } from '@/hooks/useGeometryIntegration';
import { screenReader } from '@/utils/accessibility';
import AccessibleApp from './AccessibleApp';

/**
 * Main integrated box generator component that brings together all UI components
 * with full accessibility, responsive design, and state management integration
 */
export const IntegratedBoxGenerator: React.FC = () => {
  const dispatch = useAppDispatch();

  // Redux state
  const { current: boxParams } = useAppSelector(state => state.boxParams);
  const { current: currentProject } = useAppSelector(state => state.projects);
  const { current: geometry } = useAppSelector(state => state.geometry);

  // Integration hooks
  const {
    generateGeometry,
    isValidForGeneration,
    geometryStats,
    needsRegeneration,
  } = useGeometryIntegration();

  // Initialize app
  useEffect(() => {
    // Load project library on app start
    dispatch(loadProjectLibrary());

    // Announce app initialization
    screenReader.announce('Epic Interactive Laser Box Generator initialized. Use keyboard shortcuts for quick navigation.');
  }, [dispatch]);

  // Monitor geometry statistics and announce significant changes
  useEffect(() => {
    if (geometryStats && boxParams) {
      const announcement = `Box geometry updated: ${geometryStats.faceCount} faces, ${geometryStats.materialUtilization}% material efficiency, estimated ${geometryStats.estimatedCutTime} minutes cutting time`;
      screenReader.announce(announcement);
    }
  }, [geometryStats?.totalArea, boxParams?.id]);

  // Set up global keyboard shortcuts
  const commonShortcuts = createCommonShortcuts({
    onSave: () => {
      console.log('Save shortcut triggered');
      // This would trigger save functionality
    },
    onUndo: () => {
      console.log('Undo shortcut triggered');
      // This would trigger undo
    },
    onRedo: () => {
      console.log('Redo shortcut triggered');
      // This would trigger redo
    },
    onNew: () => {
      console.log('New project shortcut triggered');
      // This would trigger new project creation
    },
    onHelp: () => {
      screenReader.announce('Keyboard shortcuts help: Use Ctrl+1 through Ctrl+5 to switch panels, Ctrl+S to save, Ctrl+Z to undo, Ctrl+Y to redo, F1 for help');
    },
  });

  const navigationShortcuts = createNavigationShortcuts({
    onSwitchToPanel: (panel) => {
      console.log(`Switch to ${panel} panel`);
      // This would trigger panel switching
    },
    onToggleSidebar: () => {
      console.log('Toggle sidebar');
      // This would toggle sidebar
    },
  });

  // Set up keyboard shortcuts
  useKeyboardShortcuts({
    ...commonShortcuts,
    ...navigationShortcuts,
  });

  // Application status for development
  const appStatus = {
    hasBoxParams: !!boxParams,
    hasProject: !!currentProject,
    hasGeometry: !!geometry,
    isValidForGeneration,
    needsRegeneration,
    materialUtilization: geometryStats?.materialUtilization || 0,
    estimatedCutTime: geometryStats?.estimatedCutTime || 0,
  };

  return (
    <div className="integrated-box-generator">
      {/* Development Status (hidden in production) */}
      {process.env.NODE_ENV === 'development' && (
        <div
          className="dev-status"
          style={{
            position: 'fixed',
            bottom: 0,
            left: 0,
            background: '#000',
            color: '#0f0',
            padding: '8px',
            fontSize: '12px',
            fontFamily: 'monospace',
            zIndex: 9999,
            opacity: 0.8,
          }}
        >
          <div>Box Params: {appStatus.hasBoxParams ? '✓' : '✗'}</div>
          <div>Project: {appStatus.hasProject ? '✓' : '✗'}</div>
          <div>Geometry: {appStatus.hasGeometry ? '✓' : '✗'}</div>
          <div>Valid: {appStatus.isValidForGeneration ? '✓' : '✗'}</div>
          <div>Regen: {appStatus.needsRegeneration ? '!' : '✓'}</div>
          <div>Efficiency: {appStatus.materialUtilization.toFixed(1)}%</div>
          <div>Cut Time: {appStatus.estimatedCutTime}min</div>
        </div>
      )}

      {/* Main Application */}
      <AccessibleApp />

      {/* Global Styles for Integration */}
      <style jsx global>{`
        .integrated-box-generator {
          width: 100%;
          height: 100vh;
          overflow: hidden;
        }

        /* Global CSS Variables for Theme Consistency */
        :root {
          --color-primary: #3b82f6;
          --color-primary-hover: #2563eb;
          --color-secondary: #6b7280;
          --color-success: #10b981;
          --color-warning: #f59e0b;
          --color-error: #ef4444;
          --color-background: #ffffff;
          --color-surface: #f9fafb;
          --color-border: #e5e7eb;
          --color-text: #111827;
          --color-text-secondary: #6b7280;

          --spacing-xs: 0.25rem;
          --spacing-sm: 0.5rem;
          --spacing-md: 1rem;
          --spacing-lg: 1.5rem;
          --spacing-xl: 2rem;

          --border-radius: 0.375rem;
          --border-radius-lg: 0.5rem;

          --shadow-sm: 0 1px 2px 0 rgba(0, 0, 0, 0.05);
          --shadow-base: 0 1px 3px 0 rgba(0, 0, 0, 0.1), 0 1px 2px 0 rgba(0, 0, 0, 0.06);
          --shadow-lg: 0 10px 15px -3px rgba(0, 0, 0, 0.1), 0 4px 6px -2px rgba(0, 0, 0, 0.05);

          --transition-fast: 0.15s ease;
          --transition-base: 0.3s ease;
        }

        /* Dark Mode Support */
        @media (prefers-color-scheme: dark) {
          :root {
            --color-background: #111827;
            --color-surface: #1f2937;
            --color-border: #374151;
            --color-text: #f9fafb;
            --color-text-secondary: #d1d5db;
          }
        }

        /* High Contrast Mode */
        body.high-contrast {
          --color-primary: #0000ff;
          --color-background: #ffffff;
          --color-text: #000000;
          --color-border: #000000;
          --color-surface: #ffffff;
        }

        body.high-contrast * {
          border-color: #000000 !important;
        }

        /* Reduced Motion Support */
        @media (prefers-reduced-motion: reduce) {
          *,
          *::before,
          *::after {
            animation-duration: 0.01ms !important;
            animation-iteration-count: 1 !important;
            transition-duration: 0.01ms !important;
            scroll-behavior: auto !important;
          }
        }

        /* Focus Management */
        *:focus-visible {
          outline: 2px solid var(--color-primary);
          outline-offset: 2px;
        }

        /* Print Styles */
        @media print {
          .dev-status,
          .skip-links,
          .keyboard-shortcuts-help,
          .contrast-toggle,
          .fab-container {
            display: none !important;
          }
        }
      `}</style>
    </div>
  );
};

export default IntegratedBoxGenerator;