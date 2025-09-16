'use client';

import React, { useState } from 'react';
import { Button } from '@/components/ui/button';
import {
  RotateCcw,
  Download,
  Printer,
  Eye,
  EyeOff,
  Maximize2,
  Minimize2,
  Settings,
  Grid3X3,
  Layers
} from 'lucide-react';
import { BoxConfiguration, Viewport3DState } from '@/types/box';

interface Preview3DControlsProps {
  viewport: Viewport3DState;
  configuration: BoxConfiguration;
  onViewportChange: (updates: Partial<Viewport3DState>) => void;
  onResetView: () => void;
  onExport?: (format: 'svg' | 'dxf' | 'pdf') => void;
  onPrint?: () => void;
}

/**
 * Control panel for 3D preview with view options and export functionality
 */
export function Preview3DControls({
  viewport,
  configuration,
  onViewportChange,
  onResetView,
  onExport,
  onPrint,
}: Preview3DControlsProps) {
  const [showExportMenu, setShowExportMenu] = useState(false);
  const [showSettings, setShowSettings] = useState(false);

  const handleToggleWireframe = () => {
    onViewportChange({ showWireframe: !viewport.showWireframe });
  };

  const handleToggleDimensions = () => {
    onViewportChange({ showDimensions: !viewport.showDimensions });
  };

  const handleToggleExploded = () => {
    onViewportChange({ exploded: !viewport.exploded });
  };

  const handleExplodeDistanceChange = (distance: number) => {
    onViewportChange({ explodeDistance: Math.max(5, Math.min(50, distance)) });
  };

  const handleExport = (format: 'svg' | 'dxf' | 'pdf') => {
    onExport?.(format);
    setShowExportMenu(false);
  };

  return (
    <div className="bg-white/90 backdrop-blur-sm rounded-lg shadow-lg border border-gray-200 p-3 space-y-2 min-w-[200px]">
      {/* View Controls */}
      <div className="space-y-2">
        <h3 className="text-sm font-medium text-gray-900">View Controls</h3>

        <div className="grid grid-cols-2 gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={handleToggleWireframe}
            className="flex items-center gap-1"
          >
            <Grid3X3 className="w-3 h-3" />
            {viewport.showWireframe ? 'Hide' : 'Show'} Wire
          </Button>

          <Button
            variant="outline"
            size="sm"
            onClick={handleToggleDimensions}
            className="flex items-center gap-1"
          >
            {viewport.showDimensions ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
            Dimensions
          </Button>
        </div>

        <Button
          variant="outline"
          size="sm"
          onClick={handleToggleExploded}
          className="w-full flex items-center gap-1"
        >
          {viewport.exploded ? <Minimize2 className="w-3 h-3" /> : <Maximize2 className="w-3 h-3" />}
          {viewport.exploded ? 'Collapse' : 'Explode'} View
        </Button>

        {viewport.exploded && (
          <div className="space-y-1">
            <label className="text-xs text-gray-600">Explode Distance</label>
            <input
              type="range"
              min="5"
              max="50"
              value={viewport.explodeDistance}
              onChange={(e) => handleExplodeDistanceChange(Number(e.target.value))}
              className="w-full h-1 bg-gray-200 rounded-lg appearance-none cursor-pointer slider"
            />
            <div className="text-xs text-gray-500 text-center">
              {viewport.explodeDistance}mm
            </div>
          </div>
        )}

        <Button
          variant="outline"
          size="sm"
          onClick={onResetView}
          className="w-full flex items-center gap-1"
        >
          <RotateCcw className="w-3 h-3" />
          Reset View
        </Button>
      </div>

      {/* Export Controls */}
      <div className="space-y-2 border-t border-gray-200 pt-2">
        <h3 className="text-sm font-medium text-gray-900">Export</h3>

        <div className="relative">
          <Button
            variant="default"
            size="sm"
            onClick={() => setShowExportMenu(!showExportMenu)}
            className="w-full flex items-center gap-1"
          >
            <Download className="w-3 h-3" />
            Export Design
          </Button>

          {showExportMenu && (
            <div className="absolute top-full left-0 right-0 mt-1 bg-white border border-gray-200 rounded-md shadow-lg z-50">
              <div className="p-2 space-y-1">
                <button
                  onClick={() => handleExport('svg')}
                  className="w-full text-left px-2 py-1 text-sm hover:bg-gray-100 rounded"
                >
                  SVG (Laser Cutting)
                </button>
                <button
                  onClick={() => handleExport('dxf')}
                  className="w-full text-left px-2 py-1 text-sm hover:bg-gray-100 rounded"
                >
                  DXF (CAD)
                </button>
                <button
                  onClick={() => handleExport('pdf')}
                  className="w-full text-left px-2 py-1 text-sm hover:bg-gray-100 rounded"
                >
                  PDF (Print)
                </button>
              </div>
            </div>
          )}
        </div>

        {onPrint && (
          <Button
            variant="outline"
            size="sm"
            onClick={onPrint}
            className="w-full flex items-center gap-1"
          >
            <Printer className="w-3 h-3" />
            Print Preview
          </Button>
        )}
      </div>

      {/* Box Information */}
      <div className="space-y-2 border-t border-gray-200 pt-2">
        <h3 className="text-sm font-medium text-gray-900">Box Info</h3>

        <div className="text-xs text-gray-600 space-y-1">
          <div>
            Size: {configuration.dimensions.length} × {configuration.dimensions.width} × {configuration.dimensions.height} {configuration.units}
          </div>
          <div>
            Material: {configuration.material.thickness}{configuration.units} {configuration.material.type}
          </div>
          <div>
            Joints: {configuration.joints.type}
          </div>
          {configuration.material.kerfWidth > 0 && (
            <div>
              Kerf: {configuration.material.kerfWidth}{configuration.units}
            </div>
          )}
        </div>
      </div>

      {/* Settings Toggle */}
      <div className="border-t border-gray-200 pt-2">
        <Button
          variant="ghost"
          size="sm"
          onClick={() => setShowSettings(!showSettings)}
          className="w-full flex items-center gap-1"
        >
          <Settings className="w-3 h-3" />
          {showSettings ? 'Hide' : 'Show'} Settings
        </Button>

        {showSettings && (
          <div className="mt-2 space-y-2 text-xs">
            <div className="flex justify-between">
              <span>Render Quality:</span>
              <select className="text-xs border rounded px-1" defaultValue="medium">
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
              </select>
            </div>
            <div className="flex justify-between">
              <span>Shadows:</span>
              <input type="checkbox" defaultChecked />
            </div>
            <div className="flex justify-between">
              <span>Anti-aliasing:</span>
              <input type="checkbox" defaultChecked />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}