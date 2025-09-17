/**
 * Combined preview panel with 2D and 3D views
 * Includes real-time updates with performance optimization
 */

import React, { useState, useCallback, useMemo, useRef, useEffect } from 'react';
import Preview2D, { type Preview2DControls } from './Preview2D';
import Preview3D from './Preview3D';
import type { BoxGeometry } from '@/types/geometry';
import { useDebounce } from '@/hooks/useDebounce';
import './PreviewPanel.css';

export interface PreviewPanelProps {
  geometry: BoxGeometry | null;
  isLoading?: boolean;
  onExportSVG?: () => void;
  onFaceSelect?: (faceId: string) => void;
}

export interface PreviewOptions {
  view: '2d' | '3d' | 'split';
  sync: boolean;
  realTimeUpdates: boolean;
  performance: 'high' | 'medium' | 'low';
}

const PreviewPanel: React.FC<PreviewPanelProps> = ({
  geometry,
  isLoading = false,
  onExportSVG,
  onFaceSelect,
}) => {
  const [activeView, setActiveView] = useState<'2d' | '3d' | 'split'>('split');
  const [selectedFace, setSelectedFace] = useState<string | null>(null);
  const [showControls, setShowControls] = useState(true);
  const updateTimeoutRef = useRef<NodeJS.Timeout>();
  const lastUpdateRef = useRef<number>(0);

  // Performance monitoring
  const [renderTimes, setRenderTimes] = useState<number[]>([]);
  const [averageRenderTime, setAverageRenderTime] = useState(0);

  // 2D preview options
  const [preview2DOptions, setPreview2DOptions] = useState({
    showKerf: false,
    showGuides: true,
    showLabels: true,
    spacing: 10,
    zoom: 1,
    autoFit: true,
  });

  // 3D preview options
  const [preview3DOptions, setPreview3DOptions] = useState({
    showMaterial: true,
    showKerf: false,
    showWireframe: false,
    materialOpacity: 0.8,
    autoRotate: false,
    lighting: 'realistic' as const,
  });

  // Performance settings
  const [performanceMode, setPerformanceMode] = useState<'high' | 'medium' | 'low'>('high');

  // Debounced geometry for performance optimization
  const debouncedGeometry = useDebounce(geometry, performanceMode === 'high' ? 50 : performanceMode === 'medium' ? 100 : 200);

  // Calculate performance metrics
  useEffect(() => {
    const startTime = performance.now();

    return () => {
      const endTime = performance.now();
      const renderTime = endTime - startTime;

      setRenderTimes(prev => {
        const newTimes = [...prev, renderTime].slice(-10); // Keep last 10 measurements
        const average = newTimes.reduce((sum, time) => sum + time, 0) / newTimes.length;
        setAverageRenderTime(average);
        return newTimes;
      });
    };
  }, [debouncedGeometry]);

  // Auto-adjust performance based on render times
  useEffect(() => {
    if (averageRenderTime > 100 && performanceMode === 'high') {
      setPerformanceMode('medium');
    } else if (averageRenderTime > 200 && performanceMode === 'medium') {
      setPerformanceMode('low');
    } else if (averageRenderTime < 50 && performanceMode === 'low') {
      setPerformanceMode('medium');
    } else if (averageRenderTime < 25 && performanceMode === 'medium') {
      setPerformanceMode('high');
    }
  }, [averageRenderTime, performanceMode]);

  // Handle face selection with sync between views
  const handleFaceSelect = useCallback((faceId: string) => {
    setSelectedFace(faceId);
    onFaceSelect?.(faceId);
  }, [onFaceSelect]);

  // Handle view switching
  const handleViewChange = useCallback((view: '2d' | '3d' | 'split') => {
    setActiveView(view);

    // Reset performance metrics when switching views
    setRenderTimes([]);
    setAverageRenderTime(0);
  }, []);

  // Handle 2D options change
  const handle2DOptionsChange = useCallback((newOptions: Partial<typeof preview2DOptions>) => {
    setPreview2DOptions(prev => ({ ...prev, ...newOptions }));
  }, []);

  // Handle 3D options change
  const handle3DOptionsChange = useCallback((newOptions: Partial<typeof preview3DOptions>) => {
    setPreview3DOptions(prev => ({ ...prev, ...newOptions }));
  }, []);

  // Keyboard shortcuts
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey) {
        switch (event.key) {
          case '1':
            event.preventDefault();
            handleViewChange('2d');
            break;
          case '2':
            event.preventDefault();
            handleViewChange('3d');
            break;
          case '3':
            event.preventDefault();
            handleViewChange('split');
            break;
          case 'h':
            event.preventDefault();
            setShowControls(prev => !prev);
            break;
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleViewChange]);

  // Performance badge color
  const performanceBadgeColor = useMemo(() => {
    if (averageRenderTime < 16) return '#4ade80'; // Green (60fps+)
    if (averageRenderTime < 33) return '#fbbf24'; // Yellow (30fps+)
    return '#ef4444'; // Red (below 30fps)
  }, [averageRenderTime]);

  const renderPreview2D = () => (
    <Preview2D
      geometry={debouncedGeometry}
      options={preview2DOptions}
      onPathSelect={(pathId, faceId) => handleFaceSelect(faceId)}
      onExportSVG={onExportSVG}
    />
  );

  const renderPreview3D = () => (
    <Preview3D
      geometry={debouncedGeometry}
      options={preview3DOptions}
      onFaceSelect={handleFaceSelect}
    />
  );

  return (
    <div className={`preview-panel ${isLoading ? 'preview-panel--loading' : ''}`}>
      {/* Controls */}
      {showControls && (
        <div className="preview-panel__controls">
          <div className="preview-panel__controls-section">
            <div className="preview-panel__view-tabs">
              <button
                className={`preview-panel__tab ${activeView === '2d' ? 'active' : ''}`}
                onClick={() => handleViewChange('2d')}
                title="2D Layout View (Ctrl+1)"
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor">
                  <rect x="3" y="3" width="18" height="18" rx="2" ry="2"/>
                  <line x1="9" y1="9" x2="15" y2="15"/>
                  <line x1="15" y1="9" x2="9" y2="15"/>
                </svg>
                2D
              </button>

              <button
                className={`preview-panel__tab ${activeView === '3d' ? 'active' : ''}`}
                onClick={() => handleViewChange('3d')}
                title="3D Assembly View (Ctrl+2)"
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor">
                  <path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/>
                </svg>
                3D
              </button>

              <button
                className={`preview-panel__tab ${activeView === 'split' ? 'active' : ''}`}
                onClick={() => handleViewChange('split')}
                title="Split View (Ctrl+3)"
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor">
                  <rect x="3" y="3" width="7" height="18" rx="1"/>
                  <rect x="14" y="3" width="7" height="18" rx="1"/>
                </svg>
                Split
              </button>
            </div>

            <div className="preview-panel__options">
              {/* View-specific options */}
              {(activeView === '2d' || activeView === 'split') && (
                <div className="preview-panel__option-group">
                  <label className="preview-panel__checkbox">
                    <input
                      type="checkbox"
                      checked={preview2DOptions.showKerf}
                      onChange={(e) => handle2DOptionsChange({ showKerf: e.target.checked })}
                    />
                    <span>Kerf</span>
                  </label>

                  <label className="preview-panel__checkbox">
                    <input
                      type="checkbox"
                      checked={preview2DOptions.showGuides}
                      onChange={(e) => handle2DOptionsChange({ showGuides: e.target.checked })}
                    />
                    <span>Guides</span>
                  </label>

                  <label className="preview-panel__checkbox">
                    <input
                      type="checkbox"
                      checked={preview2DOptions.showLabels}
                      onChange={(e) => handle2DOptionsChange({ showLabels: e.target.checked })}
                    />
                    <span>Labels</span>
                  </label>
                </div>
              )}

              {(activeView === '3d' || activeView === 'split') && (
                <div className="preview-panel__option-group">
                  <label className="preview-panel__checkbox">
                    <input
                      type="checkbox"
                      checked={preview3DOptions.showWireframe}
                      onChange={(e) => handle3DOptionsChange({ showWireframe: e.target.checked })}
                    />
                    <span>Wireframe</span>
                  </label>

                  <label className="preview-panel__checkbox">
                    <input
                      type="checkbox"
                      checked={preview3DOptions.autoRotate}
                      onChange={(e) => handle3DOptionsChange({ autoRotate: e.target.checked })}
                    />
                    <span>Auto Rotate</span>
                  </label>
                </div>
              )}
            </div>
          </div>

          <div className="preview-panel__controls-section">
            <div className="preview-panel__performance">
              <span
                className="preview-panel__performance-badge"
                style={{ backgroundColor: performanceBadgeColor }}
                title={`Average render time: ${averageRenderTime.toFixed(1)}ms`}
              >
                {averageRenderTime < 16 ? '60+' : averageRenderTime < 33 ? '30+' : '<30'} FPS
              </span>

              <select
                className="preview-panel__performance-select"
                value={performanceMode}
                onChange={(e) => setPerformanceMode(e.target.value as 'high' | 'medium' | 'low')}
              >
                <option value="high">High Quality</option>
                <option value="medium">Balanced</option>
                <option value="low">Performance</option>
              </select>
            </div>

            <button
              className="preview-panel__toggle-controls"
              onClick={() => setShowControls(false)}
              title="Hide Controls (Ctrl+H)"
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor">
                <path d="M18 6L6 18M6 6l12 12"/>
              </svg>
            </button>
          </div>
        </div>
      )}

      {/* Show controls button when hidden */}
      {!showControls && (
        <button
          className="preview-panel__show-controls"
          onClick={() => setShowControls(true)}
          title="Show Controls (Ctrl+H)"
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor">
            <circle cx="12" cy="12" r="3"/>
            <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1 1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z"/>
          </svg>
        </button>
      )}

      {/* Preview Content */}
      <div className="preview-panel__content">
        {activeView === '2d' && (
          <div className="preview-panel__view preview-panel__view--2d">
            {renderPreview2D()}
          </div>
        )}

        {activeView === '3d' && (
          <div className="preview-panel__view preview-panel__view--3d">
            {renderPreview3D()}
          </div>
        )}

        {activeView === 'split' && (
          <div className="preview-panel__split">
            <div className="preview-panel__split-pane preview-panel__split-pane--2d">
              <div className="preview-panel__split-header">
                <h3>2D Layout</h3>
              </div>
              {renderPreview2D()}
            </div>

            <div className="preview-panel__split-divider" />

            <div className="preview-panel__split-pane preview-panel__split-pane--3d">
              <div className="preview-panel__split-header">
                <h3>3D Assembly</h3>
              </div>
              {renderPreview3D()}
            </div>
          </div>
        )}
      </div>

      {/* Selected face indicator */}
      {selectedFace && (
        <div className="preview-panel__selection-info">
          <span className="preview-panel__selection-label">Selected:</span>
          <span className="preview-panel__selection-value">{selectedFace.toUpperCase()}</span>
        </div>
      )}

      {/* Loading overlay */}
      {isLoading && (
        <div className="preview-panel__loading">
          <div className="preview-panel__loading-spinner">
            <div className="spinner" />
          </div>
          <p>Updating preview...</p>
        </div>
      )}
    </div>
  );
};

export default PreviewPanel;