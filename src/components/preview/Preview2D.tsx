/**
 * Real-time 2D SVG preview component for laser cutting layouts
 * Shows accurate flat layout with cut/score/engrave line visualization
 */

import React, { useMemo, useCallback, useRef, useEffect, useState } from 'react';
import type { BoxGeometry, MaterialGeometry } from '@/types/geometry';
import { SVGPathGenerator, SVGExporter, LINE_TYPES } from '@/utils/svgPathGenerator';
import './Preview2D.css';

export interface Preview2DProps {
  geometry: BoxGeometry | null;
  options: {
    showKerf: boolean;
    showGuides: boolean;
    showLabels: boolean;
    spacing: number;
    zoom: number;
    autoFit: boolean;
  };
  onPathSelect?: (pathId: string, faceId: string) => void;
  onExportSVG?: () => void;
}

export interface Preview2DControls {
  showKerf: boolean;
  showGuides: boolean;
  showLabels: boolean;
  spacing: number;
  lineTypes: {
    cut: boolean;
    score: boolean;
    engrave: boolean;
  };
}

const Preview2D: React.FC<Preview2DProps> = ({
  geometry,
  options,
  onPathSelect,
  onExportSVG,
}) => {
  const svgRef = useRef<SVGSVGElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const [selectedPath, setSelectedPath] = useState<string | null>(null);
  const [hoveredPath, setHoveredPath] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [dragStart, setDragStart] = useState<{ x: number; y: number } | null>(null);
  const [viewTransform, setViewTransform] = useState({ x: 0, y: 0, scale: 1 });

  const pathGenerator = useMemo(() => new SVGPathGenerator(3), []);
  const svgExporter = useMemo(() => new SVGExporter(3), []);

  // Generate SVG paths from geometry
  const svgData = useMemo(() => {
    if (!geometry) return null;

    const layoutPaths = pathGenerator.generateBoxLayout(geometry, {
      spacing: options.spacing,
      showKerf: options.showKerf,
      showGuides: options.showGuides,
    });

    const bounds = pathGenerator.calculateLayoutBounds(geometry, options.spacing);

    return {
      paths: layoutPaths,
      bounds,
      viewBox: `${bounds.minX - 5} ${bounds.minY - 5} ${bounds.width + 10} ${bounds.height + 10}`,
    };
  }, [geometry, options.spacing, options.showKerf, options.showGuides, pathGenerator]);

  // Auto-fit view when geometry changes
  useEffect(() => {
    if (svgData && options.autoFit && svgRef.current && containerRef.current) {
      const containerRect = containerRef.current.getBoundingClientRect();
      const scaleX = containerRect.width / (svgData.bounds.width + 10);
      const scaleY = containerRect.height / (svgData.bounds.height + 10);
      const scale = Math.min(scaleX, scaleY, 1) * 0.9; // 90% to leave some margin

      setViewTransform({
        x: (containerRect.width - svgData.bounds.width * scale) / 2,
        y: (containerRect.height - svgData.bounds.height * scale) / 2,
        scale,
      });
    }
  }, [svgData, options.autoFit]);

  // Handle path selection
  const handlePathClick = useCallback(
    (event: React.MouseEvent, pathId: string, faceId: string) => {
      event.stopPropagation();
      setSelectedPath(pathId);
      onPathSelect?.(pathId, faceId);
    },
    [onPathSelect]
  );

  // Handle path hover
  const handlePathHover = useCallback((pathId: string | null) => {
    setHoveredPath(pathId);
  }, []);

  // Handle mouse events for pan/zoom
  const handleMouseDown = useCallback((event: React.MouseEvent) => {
    if (event.button === 0) {
      setIsDragging(true);
      setDragStart({ x: event.clientX, y: event.clientY });
    }
  }, []);

  const handleMouseMove = useCallback(
    (event: React.MouseEvent) => {
      if (isDragging && dragStart) {
        const deltaX = event.clientX - dragStart.x;
        const deltaY = event.clientY - dragStart.y;

        setViewTransform(prev => ({
          ...prev,
          x: prev.x + deltaX,
          y: prev.y + deltaY,
        }));

        setDragStart({ x: event.clientX, y: event.clientY });
      }
    },
    [isDragging, dragStart]
  );

  const handleMouseUp = useCallback(() => {
    setIsDragging(false);
    setDragStart(null);
  }, []);

  // Handle wheel zoom
  const handleWheel = useCallback((event: React.WheelEvent) => {
    event.preventDefault();
    const delta = event.deltaY > 0 ? 0.9 : 1.1;
    const rect = containerRef.current?.getBoundingClientRect();

    if (rect) {
      const centerX = event.clientX - rect.left;
      const centerY = event.clientY - rect.top;

      setViewTransform(prev => {
        const newScale = Math.max(0.1, Math.min(10, prev.scale * delta));
        const scaleRatio = newScale / prev.scale;

        return {
          x: centerX - (centerX - prev.x) * scaleRatio,
          y: centerY - (centerY - prev.y) * scaleRatio,
          scale: newScale,
        };
      });
    }
  }, []);

  // Export SVG
  const handleExport = useCallback(() => {
    if (geometry) {
      const svgString = svgExporter.exportToSVG(geometry, {
        spacing: options.spacing,
        showKerf: options.showKerf,
        showGuides: options.showGuides,
        includeLabels: options.showLabels,
      });

      // Create download
      const blob = new Blob([svgString], { type: 'image/svg+xml' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `${geometry.id}-layout.svg`;
      link.click();
      URL.revokeObjectURL(url);

      onExportSVG?.();
    }
  }, [geometry, options, svgExporter, onExportSVG]);

  // Keyboard shortcuts
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey) {
        switch (event.key) {
          case 'e':
            event.preventDefault();
            handleExport();
            break;
          case '0':
            event.preventDefault();
            if (svgData && containerRef.current) {
              const containerRect = containerRef.current.getBoundingClientRect();
              const scaleX = containerRect.width / (svgData.bounds.width + 10);
              const scaleY = containerRect.height / (svgData.bounds.height + 10);
              const scale = Math.min(scaleX, scaleY, 1) * 0.9;

              setViewTransform({
                x: (containerRect.width - svgData.bounds.width * scale) / 2,
                y: (containerRect.height - svgData.bounds.height * scale) / 2,
                scale,
              });
            }
            break;
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleExport, svgData]);

  if (!geometry || !svgData) {
    return (
      <div className="preview-2d preview-2d--empty">
        <div className="preview-2d__placeholder">
          <svg
            className="preview-2d__placeholder-icon"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
          >
            <path d="M14.5 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7.5L14.5 2z" />
            <polyline points="14,2 14,8 20,8" />
            <line x1="16" y1="13" x2="8" y2="13" />
            <line x1="16" y1="17" x2="8" y2="17" />
            <polyline points="10,9 9,9 8,9" />
          </svg>
          <p className="preview-2d__placeholder-text">
            No geometry available for preview
          </p>
          <p className="preview-2d__placeholder-hint">
            Configure box parameters to see the 2D layout
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="preview-2d" ref={containerRef}>
      {/* Controls */}
      <div className="preview-2d__controls">
        <div className="preview-2d__controls-group">
          <button
            className="preview-2d__control-btn"
            onClick={handleExport}
            title="Export SVG (Ctrl+E)"
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor">
              <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
              <polyline points="7,10 12,15 17,10" />
              <line x1="12" y1="15" x2="12" y2="3" />
            </svg>
            Export
          </button>

          <button
            className="preview-2d__control-btn"
            onClick={() => {
              const containerRect = containerRef.current?.getBoundingClientRect();
              if (containerRect) {
                const scaleX = containerRect.width / (svgData.bounds.width + 10);
                const scaleY = containerRect.height / (svgData.bounds.height + 10);
                const scale = Math.min(scaleX, scaleY, 1) * 0.9;

                setViewTransform({
                  x: (containerRect.width - svgData.bounds.width * scale) / 2,
                  y: (containerRect.height - svgData.bounds.height * scale) / 2,
                  scale,
                });
              }
            }}
            title="Fit to view (Ctrl+0)"
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor">
              <path d="M8 3H5a2 2 0 0 0-2 2v3m18 0V5a2 2 0 0 0-2-2h-3m0 18h3a2 2 0 0 0 2-2v-3M3 16v3a2 2 0 0 0 2 2h3" />
            </svg>
            Fit
          </button>
        </div>

        <div className="preview-2d__info">
          <span className="preview-2d__info-item">
            Scale: {(viewTransform.scale * 100).toFixed(0)}%
          </span>
          <span className="preview-2d__info-item">
            Size: {svgData.bounds.width.toFixed(1)} × {svgData.bounds.height.toFixed(1)} mm
          </span>
        </div>
      </div>

      {/* Legend */}
      <div className="preview-2d__legend">
        <div className="preview-2d__legend-item">
          <div
            className="preview-2d__legend-line"
            style={{
              backgroundColor: LINE_TYPES.cut.color,
              height: '2px',
            }}
          />
          <span>Cut</span>
        </div>
        <div className="preview-2d__legend-item">
          <div
            className="preview-2d__legend-line"
            style={{
              backgroundColor: LINE_TYPES.score.color,
              height: '1px',
              backgroundImage: 'repeating-linear-gradient(90deg, currentColor 0, currentColor 2px, transparent 2px, transparent 3px)',
            }}
          />
          <span>Score</span>
        </div>
        <div className="preview-2d__legend-item">
          <div
            className="preview-2d__legend-line"
            style={{
              backgroundColor: LINE_TYPES.engrave.color,
              height: '1px',
              opacity: 0.6,
            }}
          />
          <span>Engrave</span>
        </div>
        {options.showKerf && (
          <div className="preview-2d__legend-item">
            <div
              className="preview-2d__legend-line"
              style={{
                backgroundColor: LINE_TYPES.kerf.color,
                height: '1px',
                backgroundImage: 'repeating-linear-gradient(90deg, currentColor 0, currentColor 1px, transparent 1px, transparent 2px)',
              }}
            />
            <span>Kerf</span>
          </div>
        )}
      </div>

      {/* SVG Viewport */}
      <div
        className="preview-2d__viewport"
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={handleMouseUp}
        onWheel={handleWheel}
        style={{ cursor: isDragging ? 'grabbing' : 'grab' }}
      >
        <svg
          ref={svgRef}
          className="preview-2d__svg"
          viewBox={svgData.viewBox}
          style={{
            transform: `translate(${viewTransform.x}px, ${viewTransform.y}px) scale(${viewTransform.scale})`,
            transformOrigin: '0 0',
          }}
        >
          <defs>
            <style>
              {`
                .path-cut { fill: none; stroke: ${LINE_TYPES.cut.color}; stroke-width: ${LINE_TYPES.cut.strokeWidth}; cursor: pointer; }
                .path-score { fill: none; stroke: ${LINE_TYPES.score.color}; stroke-width: ${LINE_TYPES.score.strokeWidth}; stroke-dasharray: ${LINE_TYPES.score.strokeDasharray}; cursor: pointer; }
                .path-engrave { fill: none; stroke: ${LINE_TYPES.engrave.color}; stroke-width: ${LINE_TYPES.engrave.strokeWidth}; opacity: ${LINE_TYPES.engrave.opacity}; cursor: pointer; }
                .path-guide { fill: none; stroke: ${LINE_TYPES.guide.color}; stroke-width: ${LINE_TYPES.guide.strokeWidth}; stroke-dasharray: ${LINE_TYPES.guide.strokeDasharray}; opacity: ${LINE_TYPES.guide.opacity}; }
                .path-kerf { fill: none; stroke: ${LINE_TYPES.kerf.color}; stroke-width: ${LINE_TYPES.kerf.strokeWidth}; stroke-dasharray: ${LINE_TYPES.kerf.strokeDasharray}; opacity: ${LINE_TYPES.kerf.opacity}; }
                .path-hovered { stroke-width: ${LINE_TYPES.cut.strokeWidth * 2}; }
                .path-selected { stroke-width: ${LINE_TYPES.cut.strokeWidth * 3}; filter: drop-shadow(0 0 2px currentColor); }
                .face-label { font-family: Arial, sans-serif; font-size: 3px; fill: #333; text-anchor: start; }
              `}
            </style>
          </defs>

          {/* Render paths grouped by face */}
          {Object.entries(
            svgData.paths.reduce((groups, pathData) => {
              const faceId = pathData.face.id;
              if (!groups[faceId]) groups[faceId] = [];
              groups[faceId].push(pathData);
              return groups;
            }, {} as Record<string, typeof svgData.paths>)
          ).map(([faceId, facePaths]) => (
            <g key={faceId} className="face-group">
              {facePaths.map((pathData) => {
                const isHovered = hoveredPath === pathData.id;
                const isSelected = selectedPath === pathData.id;
                const className = [
                  `path-${pathData.lineType.type}`,
                  isHovered && 'path-hovered',
                  isSelected && 'path-selected',
                ]
                  .filter(Boolean)
                  .join(' ');

                return (
                  <path
                    key={pathData.id}
                    id={pathData.id}
                    d={pathData.path}
                    className={className}
                    onClick={(e) => handlePathClick(e, pathData.id, faceId)}
                    onMouseEnter={() => handlePathHover(pathData.id)}
                    onMouseLeave={() => handlePathHover(null)}
                  />
                );
              })}

              {/* Face labels */}
              {options.showLabels && facePaths.length > 0 && (
                <text
                  x={facePaths[0].path.match(/M\s*([0-9.-]+)/)?.[1] || '0'}
                  y={parseFloat(facePaths[0].path.match(/M\s*[0-9.-]+,([0-9.-]+)/)?.[1] || '0') - 2}
                  className="face-label"
                >
                  {facePaths[0].face.type.toUpperCase()}
                </text>
              )}
            </g>
          ))}
        </svg>
      </div>

      {/* Status */}
      {selectedPath && (
        <div className="preview-2d__status">
          <span>Selected: {selectedPath}</span>
        </div>
      )}
    </div>
  );
};

export default Preview2D;