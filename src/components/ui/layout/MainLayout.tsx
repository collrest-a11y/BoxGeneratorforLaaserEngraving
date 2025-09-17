import React, { useState, useEffect, useCallback } from 'react';
import { useAppSelector, useAppDispatch } from '@/store/hooks';
import { setSidebarCollapsed, setActivePanel } from '@/store/slices/uiSlice';
import DimensionsPanel from '../panels/DimensionsPanel';
import MaterialsPanel from '../panels/MaterialsPanel';
import JointsPanel from '../panels/JointsPanel';
import TemplateLibrary from '../templates/TemplateLibrary';
import BoxEditor from './BoxEditor';
import HistoryPanel from './HistoryPanel';
import ProjectManager from './ProjectManager';
import Button from '../controls/Button';

interface MainLayoutProps {
  className?: string;
}

type PanelType = 'parameters' | 'templates' | 'editor' | 'history' | 'projects';

export const MainLayout: React.FC<MainLayoutProps> = ({
  className = '',
}) => {
  const dispatch = useAppDispatch();

  // Redux state
  const { sidebarCollapsed, activePanel } = useAppSelector(state => state.ui);
  const { current: boxParams } = useAppSelector(state => state.boxParams);

  // Local responsive state
  const [screenSize, setScreenSize] = useState<'mobile' | 'tablet' | 'desktop'>('desktop');
  const [activePanelLocal, setActivePanelLocal] = useState<PanelType>('parameters');
  const [showMobileMenu, setShowMobileMenu] = useState(false);

  // Detect screen size changes
  useEffect(() => {
    const handleResize = () => {
      const width = window.innerWidth;
      if (width < 768) {
        setScreenSize('mobile');
        dispatch(setSidebarCollapsed(true)); // Auto-collapse on mobile
      } else if (width < 1024) {
        setScreenSize('tablet');
      } else {
        setScreenSize('desktop');
      }
    };

    handleResize(); // Initial check
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, [dispatch]);

  // Handle panel switching
  const handlePanelChange = useCallback((panel: PanelType) => {
    setActivePanelLocal(panel);

    // On mobile, show menu overlay
    if (screenSize === 'mobile') {
      setShowMobileMenu(false);
    }
  }, [screenSize]);

  // Handle sidebar toggle
  const handleSidebarToggle = useCallback(() => {
    if (screenSize === 'mobile') {
      setShowMobileMenu(!showMobileMenu);
    } else {
      dispatch(setSidebarCollapsed(!sidebarCollapsed));
    }
  }, [dispatch, sidebarCollapsed, screenSize, showMobileMenu]);

  // Close mobile menu when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (screenSize === 'mobile' && showMobileMenu) {
        const target = event.target as Element;
        if (!target.closest('.sidebar') && !target.closest('.mobile-menu-toggle')) {
          setShowMobileMenu(false);
        }
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [screenSize, showMobileMenu]);

  // Keyboard shortcuts
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      // Tab navigation between panels
      if (event.ctrlKey && event.key >= '1' && event.key <= '5') {
        event.preventDefault();
        const panels: PanelType[] = ['parameters', 'templates', 'editor', 'history', 'projects'];
        const index = parseInt(event.key) - 1;
        if (panels[index]) {
          handlePanelChange(panels[index]);
        }
      }

      // Toggle sidebar
      if (event.ctrlKey && event.key === 'b') {
        event.preventDefault();
        handleSidebarToggle();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handlePanelChange, handleSidebarToggle]);

  const layoutClasses = [
    'main-layout',
    `screen-${screenSize}`,
    sidebarCollapsed ? 'sidebar-collapsed' : '',
    showMobileMenu ? 'mobile-menu-open' : '',
    className,
  ].filter(Boolean).join(' ');

  return (
    <div className={layoutClasses}>
      {/* Mobile Header */}
      {screenSize === 'mobile' && (
        <header className="mobile-header">
          <div className="mobile-header__content">
            <button
              type="button"
              className="mobile-menu-toggle"
              onClick={handleSidebarToggle}
              aria-label="Toggle menu"
            >
              ☰
            </button>

            <h1 className="mobile-title">Box Generator</h1>

            {boxParams && (
              <div className="mobile-project-info">
                <span className="project-name">{boxParams.name}</span>
              </div>
            )}
          </div>
        </header>
      )}

      {/* Sidebar */}
      <aside
        className={`sidebar ${screenSize === 'mobile' && showMobileMenu ? 'mobile-open' : ''}`}
        aria-hidden={screenSize === 'mobile' && !showMobileMenu}
      >
        {/* Desktop Sidebar Header */}
        {screenSize !== 'mobile' && (
          <div className="sidebar__header">
            <div className="sidebar-brand">
              <h1>Box Generator</h1>
              {!sidebarCollapsed && (
                <p>AI-powered laser cutting</p>
              )}
            </div>

            <button
              type="button"
              className="sidebar-toggle"
              onClick={handleSidebarToggle}
              aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            >
              {sidebarCollapsed ? '▶' : '◀'}
            </button>
          </div>
        )}

        {/* Panel Navigation */}
        <nav className="sidebar__nav">
          <div className="nav-section">
            <h3 className="nav-section-title">
              {sidebarCollapsed && screenSize !== 'mobile' ? '⚙️' : 'Design'}
            </h3>

            <ul className="nav-list">
              <li>
                <button
                  type="button"
                  className={`nav-item ${activePanelLocal === 'parameters' ? 'active' : ''}`}
                  onClick={() => handlePanelChange('parameters')}
                  title="Parameters (Ctrl+1)"
                >
                  <span className="nav-icon" aria-hidden="true">📐</span>
                  {(!sidebarCollapsed || screenSize === 'mobile') && (
                    <span className="nav-text">Parameters</span>
                  )}
                </button>
              </li>

              <li>
                <button
                  type="button"
                  className={`nav-item ${activePanelLocal === 'templates' ? 'active' : ''}`}
                  onClick={() => handlePanelChange('templates')}
                  title="Templates (Ctrl+2)"
                >
                  <span className="nav-icon" aria-hidden="true">📋</span>
                  {(!sidebarCollapsed || screenSize === 'mobile') && (
                    <span className="nav-text">Templates</span>
                  )}
                </button>
              </li>

              <li>
                <button
                  type="button"
                  className={`nav-item ${activePanelLocal === 'editor' ? 'active' : ''}`}
                  onClick={() => handlePanelChange('editor')}
                  title="Visual Editor (Ctrl+3)"
                >
                  <span className="nav-icon" aria-hidden="true">🎨</span>
                  {(!sidebarCollapsed || screenSize === 'mobile') && (
                    <span className="nav-text">Visual Editor</span>
                  )}
                </button>
              </li>
            </ul>
          </div>

          <div className="nav-section">
            <h3 className="nav-section-title">
              {sidebarCollapsed && screenSize !== 'mobile' ? '📂' : 'Project'}
            </h3>

            <ul className="nav-list">
              <li>
                <button
                  type="button"
                  className={`nav-item ${activePanelLocal === 'projects' ? 'active' : ''}`}
                  onClick={() => handlePanelChange('projects')}
                  title="Projects (Ctrl+4)"
                >
                  <span className="nav-icon" aria-hidden="true">💾</span>
                  {(!sidebarCollapsed || screenSize === 'mobile') && (
                    <span className="nav-text">Projects</span>
                  )}
                </button>
              </li>

              <li>
                <button
                  type="button"
                  className={`nav-item ${activePanelLocal === 'history' ? 'active' : ''}`}
                  onClick={() => handlePanelChange('history')}
                  title="History (Ctrl+5)"
                >
                  <span className="nav-icon" aria-hidden="true">📚</span>
                  {(!sidebarCollapsed || screenSize === 'mobile') && (
                    <span className="nav-text">History</span>
                  )}
                </button>
              </li>
            </ul>
          </div>
        </nav>

        {/* Compact Quick Actions (when sidebar collapsed) */}
        {sidebarCollapsed && screenSize === 'desktop' && (
          <div className="sidebar__quick-actions">
            <ProjectManager compact />
          </div>
        )}
      </aside>

      {/* Main Content Area */}
      <main className="main-content">
        <div className="content-container">
          {/* Panel Content */}
          <div className="panel-content">
            {activePanelLocal === 'parameters' && (
              <div className="parameters-layout">
                <DimensionsPanel />
                <MaterialsPanel />
                <JointsPanel />
              </div>
            )}

            {activePanelLocal === 'templates' && (
              <TemplateLibrary compact={screenSize === 'mobile'} />
            )}

            {activePanelLocal === 'editor' && (
              <BoxEditor />
            )}

            {activePanelLocal === 'projects' && (
              <ProjectManager compact={screenSize === 'mobile'} />
            )}

            {activePanelLocal === 'history' && (
              <HistoryPanel compact={screenSize === 'mobile'} />
            )}
          </div>

          {/* Secondary Panel (desktop only) */}
          {screenSize === 'desktop' && !sidebarCollapsed && (
            <aside className="secondary-panel">
              {activePanelLocal === 'parameters' && (
                <HistoryPanel compact />
              )}

              {activePanelLocal === 'templates' && (
                <ProjectManager compact />
              )}

              {activePanelLocal === 'editor' && (
                <div className="editor-tools">
                  <ProjectManager compact />
                  <HistoryPanel compact />
                </div>
              )}
            </aside>
          )}
        </div>
      </main>

      {/* Mobile Menu Overlay */}
      {screenSize === 'mobile' && showMobileMenu && (
        <div
          className="mobile-overlay"
          onClick={() => setShowMobileMenu(false)}
          aria-hidden="true"
        />
      )}

      {/* Floating Action Button (mobile) */}
      {screenSize === 'mobile' && (
        <div className="fab-container">
          <button
            type="button"
            className="fab"
            onClick={() => setActivePanelLocal(activePanelLocal === 'editor' ? 'parameters' : 'editor')}
            aria-label={activePanelLocal === 'editor' ? 'Switch to parameters' : 'Switch to editor'}
          >
            {activePanelLocal === 'editor' ? '📐' : '🎨'}
          </button>
        </div>
      )}

      {/* Keyboard Shortcuts Help (desktop) */}
      {screenSize === 'desktop' && (
        <details className="keyboard-shortcuts">
          <summary>Keyboard Shortcuts</summary>
          <dl>
            <dt>Ctrl + 1-5</dt>
            <dd>Switch between panels</dd>
            <dt>Ctrl + B</dt>
            <dd>Toggle sidebar</dd>
            <dt>Ctrl + S</dt>
            <dd>Save project</dd>
            <dt>Ctrl + Z</dt>
            <dd>Undo</dd>
            <dt>Ctrl + Y</dt>
            <dd>Redo</dd>
          </dl>
        </details>
      )}
    </div>
  );
};

export default MainLayout;