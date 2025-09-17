import React, { useEffect, useCallback, useState } from 'react';
import { useAppSelector, useAppDispatch } from '@/store/hooks';
import { setSidebarCollapsed, setActivePanel, addNotification } from '@/store/slices/uiSlice';
import { undo, redo } from '@/store/slices/historySlice';
import { saveProject, createProject } from '@/store/slices/projectsSlice';
import { loadBoxParams } from '@/store/slices/boxParamsSlice';
import MainLayout from './ui/layout/MainLayout';
import { useKeyboardShortcuts, createCommonShortcuts, createNavigationShortcuts } from '@/hooks/useKeyboardShortcuts';
import { screenReader, focusManager, AriaUtils } from '@/utils/accessibility';

interface AccessibleAppProps {
  className?: string;
}

export const AccessibleApp: React.FC<AccessibleAppProps> = ({
  className = '',
}) => {
  const dispatch = useAppDispatch();

  // Redux state
  const { current: boxParams } = useAppSelector(state => state.boxParams);
  const { current: currentProject } = useAppSelector(state => state.projects);
  const { current: geometry } = useAppSelector(state => state.geometry);
  const { sidebarCollapsed } = useAppSelector(state => state.ui);

  // Local state for accessibility
  const [currentPanel, setCurrentPanel] = useState<string>('parameters');
  const [skipLinks] = useState(() => [
    { href: '#main-content', label: 'Skip to main content' },
    { href: '#sidebar-nav', label: 'Skip to navigation' },
    { href: '#panel-content', label: 'Skip to panel content' },
  ]);

  // Announce app ready state
  useEffect(() => {
    screenReader.announce('Epic Interactive Laser Box Generator loaded and ready');
  }, []);

  // Handle save action
  const handleSave = useCallback(async () => {
    if (!boxParams) {
      screenReader.announceError('No box parameters to save');
      return;
    }

    try {
      if (currentProject) {
        await dispatch(saveProject({
          params: boxParams,
          geometry: geometry || undefined,
          changesDescription: 'Quick save via keyboard shortcut',
        })).unwrap();
        screenReader.announceSuccess('Project saved successfully');
      } else {
        // Create new project dialog would go here
        dispatch(addNotification({
          type: 'info',
          title: 'Save',
          message: 'Use Ctrl+N to create a new project first',
          autoHide: true,
        }));
        screenReader.announce('Create a new project first before saving');
      }
    } catch (error) {
      screenReader.announceError(`Failed to save project: ${error}`);
    }
  }, [dispatch, boxParams, currentProject, geometry]);

  // Handle undo action
  const handleUndo = useCallback(() => {
    dispatch(undo());
    screenReader.announce('Action undone');
  }, [dispatch]);

  // Handle redo action
  const handleRedo = useCallback(() => {
    dispatch(redo());
    screenReader.announce('Action redone');
  }, [dispatch]);

  // Handle new project
  const handleNewProject = useCallback(async () => {
    if (!boxParams) {
      screenReader.announceError('Create box parameters first');
      return;
    }

    try {
      await dispatch(createProject({
        name: `New Project ${Date.now()}`,
        description: 'Created via keyboard shortcut',
        params: boxParams,
        geometry: geometry || undefined,
      })).unwrap();
      screenReader.announceSuccess('New project created');
    } catch (error) {
      screenReader.announceError(`Failed to create project: ${error}`);
    }
  }, [dispatch, boxParams, geometry]);

  // Handle panel switching
  const handleSwitchToPanel = useCallback((panel: string) => {
    setCurrentPanel(panel);
    screenReader.announce(`Switched to ${panel} panel`);

    // Focus the main content area
    setTimeout(() => {
      const panelContent = document.getElementById('panel-content');
      if (panelContent) {
        panelContent.focus();
      }
    }, 100);
  }, []);

  // Handle sidebar toggle
  const handleToggleSidebar = useCallback(() => {
    dispatch(setSidebarCollapsed(!sidebarCollapsed));
    screenReader.announce(sidebarCollapsed ? 'Sidebar expanded' : 'Sidebar collapsed');
  }, [dispatch, sidebarCollapsed]);

  // Handle help
  const handleHelp = useCallback(() => {
    screenReader.announce('Keyboard shortcuts help displayed');
    // This would open a help modal
  }, []);

  // Set up keyboard shortcuts
  const commonShortcuts = createCommonShortcuts({
    onSave: handleSave,
    onUndo: handleUndo,
    onRedo: handleRedo,
    onNew: handleNewProject,
    onHelp: handleHelp,
  });

  const navigationShortcuts = createNavigationShortcuts({
    onSwitchToPanel: handleSwitchToPanel,
    onToggleSidebar: handleToggleSidebar,
  });

  const { getShortcutsList, announceShortcuts } = useKeyboardShortcuts({
    ...commonShortcuts,
    ...navigationShortcuts,
  });

  // Announce current state changes
  useEffect(() => {
    if (boxParams) {
      const dimensions = boxParams.dimensions;
      screenReader.announce(
        `Box parameters loaded: ${dimensions.width} by ${dimensions.height} by ${dimensions.depth} ${dimensions.unit}`
      );
    }
  }, [boxParams?.id]); // Only announce when box params ID changes (new params loaded)

  // Announce project changes
  useEffect(() => {
    if (currentProject) {
      screenReader.announceStatus(`Project loaded: ${currentProject.metadata.name}`);
    }
  }, [currentProject?.metadata.id]);

  // Handle focus management for route changes
  useEffect(() => {
    const mainContent = document.getElementById('main-content');
    if (mainContent) {
      mainContent.focus();
    }
  }, [currentPanel]);

  return (
    <div className={`accessible-app ${className}`}>
      {/* Skip Links */}
      <div className="skip-links">
        {skipLinks.map((link) => (
          <a
            key={link.href}
            href={link.href}
            className="skip-link"
            onClick={(e) => {
              e.preventDefault();
              const target = document.querySelector(link.href);
              if (target instanceof HTMLElement) {
                target.focus();
                target.scrollIntoView({ behavior: 'smooth', block: 'start' });
              }
            }}
          >
            {link.label}
          </a>
        ))}
      </div>

      {/* Page Title and Description */}
      <div className="visually-hidden">
        <h1>Epic Interactive Laser Box Generator</h1>
        <p>
          Design and generate laser-cut box templates with AI assistance.
          Use tab to navigate, arrow keys within sections, and keyboard shortcuts for quick actions.
        </p>
      </div>

      {/* Application Status */}
      <div
        role="status"
        aria-live="polite"
        aria-atomic="true"
        className="visually-hidden"
        id="app-status"
      >
        {currentProject
          ? `Working on project: ${currentProject.metadata.name}`
          : 'No project loaded'}
      </div>

      {/* Main Application */}
      <MainLayout />

      {/* Keyboard Shortcuts Help */}
      <div className="keyboard-shortcuts-help">
        <button
          type="button"
          className="help-button"
          onClick={announceShortcuts}
          aria-label="Announce available keyboard shortcuts"
          title="Press to hear available keyboard shortcuts"
        >
          <span aria-hidden="true">?</span>
          <span className="visually-hidden">Help</span>
        </button>

        <details className="shortcuts-details">
          <summary>Keyboard Shortcuts</summary>
          <dl className="shortcuts-list">
            {getShortcutsList().map((shortcut) => (
              <div key={shortcut.key} className="shortcut-item">
                <dt className="shortcut-key">{shortcut.key}</dt>
                <dd className="shortcut-description">{shortcut.description}</dd>
              </div>
            ))}
          </dl>
        </details>
      </div>

      {/* High Contrast Mode Toggle */}
      <button
        type="button"
        className="contrast-toggle"
        onClick={() => {
          document.body.classList.toggle('high-contrast');
          const isHighContrast = document.body.classList.contains('high-contrast');
          screenReader.announce(
            isHighContrast ? 'High contrast mode enabled' : 'High contrast mode disabled'
          );
        }}
        aria-label="Toggle high contrast mode"
        title="Toggle high contrast colors"
      >
        <span aria-hidden="true">🎨</span>
        <span className="visually-hidden">High Contrast</span>
      </button>

      {/* Accessibility Styles */}
      <style jsx>{`
        .skip-links {
          position: absolute;
          top: -100px;
          left: 0;
          z-index: 9999;
        }

        .skip-link {
          position: absolute;
          background: var(--color-primary);
          color: white;
          padding: 8px 16px;
          text-decoration: none;
          border-radius: 0 0 4px 0;
          font-weight: 600;
          transform: translateY(-100%);
          transition: transform 0.2s ease;
        }

        .skip-link:focus {
          transform: translateY(100px);
        }

        .visually-hidden {
          position: absolute;
          left: -10000px;
          width: 1px;
          height: 1px;
          overflow: hidden;
          clip: rect(0, 0, 0, 0);
          white-space: nowrap;
        }

        .keyboard-shortcuts-help {
          position: fixed;
          bottom: 20px;
          right: 20px;
          z-index: 1000;
        }

        .help-button {
          width: 40px;
          height: 40px;
          border-radius: 50%;
          background: var(--color-primary);
          color: white;
          border: 2px solid white;
          font-size: 18px;
          font-weight: bold;
          cursor: pointer;
          box-shadow: var(--shadow-lg);
          margin-bottom: 8px;
        }

        .help-button:hover,
        .help-button:focus {
          background: var(--color-primary-hover);
          transform: translateY(-2px);
        }

        .shortcuts-details {
          background: var(--color-surface);
          border: 1px solid var(--color-border);
          border-radius: 8px;
          padding: 16px;
          box-shadow: var(--shadow-lg);
          max-width: 300px;
        }

        .shortcuts-details summary {
          font-weight: 600;
          cursor: pointer;
          margin-bottom: 12px;
        }

        .shortcuts-list {
          margin: 0;
        }

        .shortcut-item {
          display: flex;
          justify-content: space-between;
          align-items: center;
          margin-bottom: 8px;
        }

        .shortcut-key {
          font-family: monospace;
          background: var(--color-border);
          padding: 2px 6px;
          border-radius: 3px;
          font-size: 0.8em;
          margin-right: 12px;
        }

        .shortcut-description {
          margin: 0;
          font-size: 0.9em;
        }

        .contrast-toggle {
          position: fixed;
          bottom: 70px;
          right: 20px;
          width: 40px;
          height: 40px;
          border-radius: 50%;
          background: var(--color-secondary);
          color: white;
          border: 2px solid white;
          cursor: pointer;
          box-shadow: var(--shadow-lg);
          z-index: 1000;
        }

        .contrast-toggle:hover,
        .contrast-toggle:focus {
          background: var(--color-text);
          transform: translateY(-2px);
        }

        /* High Contrast Mode */
        :global(.high-contrast) {
          --color-primary: #0000ff;
          --color-background: #ffffff;
          --color-text: #000000;
          --color-border: #000000;
          --color-surface: #ffffff;
          filter: contrast(1.2);
        }

        :global(.high-contrast) * {
          border-color: #000000 !important;
        }

        :global(.high-contrast) button,
        :global(.high-contrast) input,
        :global(.high-contrast) select {
          border: 2px solid #000000 !important;
        }

        /* Focus indicators */
        :global(*:focus-visible) {
          outline: 3px solid var(--color-primary);
          outline-offset: 2px;
        }

        /* Reduced motion support */
        @media (prefers-reduced-motion: reduce) {
          .skip-link,
          .help-button,
          .contrast-toggle {
            transition: none;
          }
        }

        /* Screen reader only content */
        @media screen and (max-width: 0px) {
          .visually-hidden {
            position: static;
            width: auto;
            height: auto;
            overflow: visible;
            clip: auto;
            white-space: normal;
          }
        }
      `}</style>
    </div>
  );
};

export default AccessibleApp;