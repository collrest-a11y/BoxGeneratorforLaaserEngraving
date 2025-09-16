'use client';

import React, { useState, useRef, useCallback } from 'react';
import { Button } from '@/components/ui/button';
import { X, Printer, ZoomIn, ZoomOut, RotateCw, Move } from 'lucide-react';
import { BoxConfiguration, BoxPanel } from '@/types/box';

interface PrintPreviewProps {
  configuration: BoxConfiguration;
  panels: BoxPanel[];
  isOpen: boolean;
  onClose: () => void;
  onPrint: () => void;
}

interface PrintSettings {
  scale: number;
  pageOrientation: 'portrait' | 'landscape';
  pageSize: 'A4' | 'A3' | 'Letter' | 'Tabloid';
  margins: number; // in mm
  panelsPerPage: number;
  showDimensions: boolean;
  showCutLines: boolean;
  showScoreLines: boolean;
  showMarkLines: boolean;
}

/**
 * Print preview component with layout options and settings
 */
export function PrintPreview({
  configuration,
  panels,
  isOpen,
  onClose,
  onPrint,
}: PrintPreviewProps) {
  const [settings, setSettings] = useState<PrintSettings>({
    scale: 1,
    pageOrientation: 'landscape',
    pageSize: 'A4',
    margins: 20,
    panelsPerPage: 6,
    showDimensions: true,
    showCutLines: true,
    showScoreLines: true,
    showMarkLines: false,
  });

  const [previewZoom, setPreviewZoom] = useState(0.5);
  const previewRef = useRef<HTMLDivElement>(null);

  if (!isOpen) return null;

  const pageSizes = {
    A4: { width: 210, height: 297 },
    A3: { width: 297, height: 420 },
    Letter: { width: 216, height: 279 },
    Tabloid: { width: 279, height: 432 },
  };

  const currentPageSize = pageSizes[settings.pageSize];
  const pageWidth = settings.pageOrientation === 'landscape'
    ? currentPageSize.height
    : currentPageSize.width;
  const pageHeight = settings.pageOrientation === 'landscape'
    ? currentPageSize.width
    : currentPageSize.height;

  const printableWidth = pageWidth - (settings.margins * 2);
  const printableHeight = pageHeight - (settings.margins * 2);

  const handlePrint = useCallback(() => {
    // Create print-specific CSS
    const printStyles = `
      @media print {
        @page {
          size: ${settings.pageSize} ${settings.pageOrientation};
          margin: ${settings.margins}mm;
        }
        body * {
          visibility: hidden;
        }
        .print-preview-content, .print-preview-content * {
          visibility: visible;
        }
        .print-preview-content {
          position: absolute;
          left: 0;
          top: 0;
          width: 100%;
        }
        .no-print {
          display: none !important;
        }
      }
    `;

    // Add print styles to document
    const styleSheet = document.createElement('style');
    styleSheet.textContent = printStyles;
    document.head.appendChild(styleSheet);

    // Trigger print
    window.print();

    // Remove print styles after printing
    setTimeout(() => {
      document.head.removeChild(styleSheet);
    }, 1000);

    onPrint();
  }, [settings, onPrint]);

  const calculatePanelLayout = useCallback(() => {
    const layouts: Array<{
      panels: BoxPanel[];
      pageNumber: number;
    }> = [];

    let currentPage: BoxPanel[] = [];
    let currentPageIndex = 0;

    for (const panel of panels) {
      if (currentPage.length >= settings.panelsPerPage) {
        layouts.push({
          panels: [...currentPage],
          pageNumber: currentPageIndex + 1,
        });
        currentPage = [];
        currentPageIndex++;
      }
      currentPage.push(panel);
    }

    if (currentPage.length > 0) {
      layouts.push({
        panels: currentPage,
        pageNumber: currentPageIndex + 1,
      });
    }

    return layouts;
  }, [panels, settings.panelsPerPage]);

  const renderPanel = useCallback((panel: BoxPanel, index: number) => {
    const panelScale = Math.min(
      (printableWidth / 3) / Math.max(panel.width, panel.height),
      (printableHeight / 2) / Math.max(panel.width, panel.height),
      settings.scale
    );

    return (
      <div
        key={panel.id}
        className="border border-gray-300 bg-white p-2"
        style={{
          width: panel.width * panelScale + 20,
          height: panel.height * panelScale + 40,
        }}
      >
        {/* Panel label */}
        <div className="text-xs font-medium mb-1 text-center">
          {panel.name}
        </div>

        {/* Panel dimensions */}
        {settings.showDimensions && (
          <div className="text-xs text-gray-600 mb-2 text-center">
            {panel.width} × {panel.height} × {panel.thickness} {configuration.units}
          </div>
        )}

        {/* Panel outline */}
        <svg
          width={panel.width * panelScale}
          height={panel.height * panelScale}
          viewBox={`0 0 ${panel.width} ${panel.height}`}
          className="border border-gray-200"
        >
          {/* Cut lines */}
          {settings.showCutLines && panel.cutPaths.map(path => (
            <path
              key={path.id}
              d={path.d}
              stroke="#ff0000"
              strokeWidth="0.5"
              fill="none"
            />
          ))}

          {/* Score lines */}
          {settings.showScoreLines && panel.scorePaths.map(path => (
            <path
              key={path.id}
              d={path.d}
              stroke="#0000ff"
              strokeWidth="0.25"
              fill="none"
              strokeDasharray="2,2"
            />
          ))}

          {/* Mark lines */}
          {settings.showMarkLines && panel.markPaths.map(path => (
            <path
              key={path.id}
              d={path.d}
              stroke="#00ff00"
              strokeWidth="0.1"
              fill="none"
              strokeDasharray="1,1"
            />
          ))}
        </svg>
      </div>
    );
  }, [settings, configuration.units, printableWidth, printableHeight]);

  const pageLayouts = calculatePanelLayout();

  return (
    <div className="fixed inset-0 bg-black/50 flex z-50">
      {/* Settings sidebar */}
      <div className="w-80 bg-white border-r border-gray-200 p-4 overflow-y-auto no-print">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-semibold">Print Settings</h2>
          <Button variant="ghost" size="sm" onClick={onClose}>
            <X className="w-4 h-4" />
          </Button>
        </div>

        <div className="space-y-4">
          {/* Page settings */}
          <div>
            <label className="text-sm font-medium mb-2 block">Page Size</label>
            <select
              value={settings.pageSize}
              onChange={(e) => setSettings(prev => ({
                ...prev,
                pageSize: e.target.value as PrintSettings['pageSize']
              }))}
              className="w-full border border-gray-300 rounded px-2 py-1 text-sm"
            >
              <option value="A4">A4 (210 × 297 mm)</option>
              <option value="A3">A3 (297 × 420 mm)</option>
              <option value="Letter">Letter (8.5 × 11 in)</option>
              <option value="Tabloid">Tabloid (11 × 17 in)</option>
            </select>
          </div>

          <div>
            <label className="text-sm font-medium mb-2 block">Orientation</label>
            <div className="flex gap-2">
              <Button
                variant={settings.pageOrientation === 'portrait' ? 'default' : 'outline'}
                size="sm"
                onClick={() => setSettings(prev => ({ ...prev, pageOrientation: 'portrait' }))}
              >
                Portrait
              </Button>
              <Button
                variant={settings.pageOrientation === 'landscape' ? 'default' : 'outline'}
                size="sm"
                onClick={() => setSettings(prev => ({ ...prev, pageOrientation: 'landscape' }))}
              >
                Landscape
              </Button>
            </div>
          </div>

          {/* Scale settings */}
          <div>
            <label className="text-sm font-medium mb-2 block">
              Scale: {(settings.scale * 100).toFixed(0)}%
            </label>
            <input
              type="range"
              min="0.1"
              max="2"
              step="0.1"
              value={settings.scale}
              onChange={(e) => setSettings(prev => ({
                ...prev,
                scale: parseFloat(e.target.value)
              }))}
              className="w-full"
            />
          </div>

          {/* Layout settings */}
          <div>
            <label className="text-sm font-medium mb-2 block">
              Panels per page: {settings.panelsPerPage}
            </label>
            <input
              type="range"
              min="1"
              max="12"
              step="1"
              value={settings.panelsPerPage}
              onChange={(e) => setSettings(prev => ({
                ...prev,
                panelsPerPage: parseInt(e.target.value)
              }))}
              className="w-full"
            />
          </div>

          <div>
            <label className="text-sm font-medium mb-2 block">
              Margins: {settings.margins}mm
            </label>
            <input
              type="range"
              min="5"
              max="50"
              step="5"
              value={settings.margins}
              onChange={(e) => setSettings(prev => ({
                ...prev,
                margins: parseInt(e.target.value)
              }))}
              className="w-full"
            />
          </div>

          {/* Display options */}
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <input
                type="checkbox"
                id="showDimensions"
                checked={settings.showDimensions}
                onChange={(e) => setSettings(prev => ({
                  ...prev,
                  showDimensions: e.target.checked
                }))}
              />
              <label htmlFor="showDimensions" className="text-sm">Show dimensions</label>
            </div>

            <div className="flex items-center gap-2">
              <input
                type="checkbox"
                id="showCutLines"
                checked={settings.showCutLines}
                onChange={(e) => setSettings(prev => ({
                  ...prev,
                  showCutLines: e.target.checked
                }))}
              />
              <label htmlFor="showCutLines" className="text-sm">Show cut lines</label>
            </div>

            <div className="flex items-center gap-2">
              <input
                type="checkbox"
                id="showScoreLines"
                checked={settings.showScoreLines}
                onChange={(e) => setSettings(prev => ({
                  ...prev,
                  showScoreLines: e.target.checked
                }))}
              />
              <label htmlFor="showScoreLines" className="text-sm">Show score lines</label>
            </div>

            <div className="flex items-center gap-2">
              <input
                type="checkbox"
                id="showMarkLines"
                checked={settings.showMarkLines}
                onChange={(e) => setSettings(prev => ({
                  ...prev,
                  showMarkLines: e.target.checked
                }))}
              />
              <label htmlFor="showMarkLines" className="text-sm">Show mark lines</label>
            </div>
          </div>

          {/* Print button */}
          <Button onClick={handlePrint} className="w-full">
            <Printer className="w-4 h-4 mr-2" />
            Print
          </Button>
        </div>
      </div>

      {/* Preview area */}
      <div className="flex-1 bg-gray-100 overflow-auto">
        <div className="p-4 no-print">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-lg font-medium">
              Print Preview ({pageLayouts.length} page{pageLayouts.length !== 1 ? 's' : ''})
            </h3>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setPreviewZoom(prev => Math.max(0.2, prev - 0.1))}
              >
                <ZoomOut className="w-4 h-4" />
              </Button>
              <span className="text-sm">{Math.round(previewZoom * 100)}%</span>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setPreviewZoom(prev => Math.min(2, prev + 0.1))}
              >
                <ZoomIn className="w-4 h-4" />
              </Button>
            </div>
          </div>
        </div>

        {/* Print content */}
        <div
          className="print-preview-content"
          ref={previewRef}
          style={{ zoom: previewZoom }}
        >
          {pageLayouts.map((layout, pageIndex) => (
            <div
              key={pageIndex}
              className="bg-white shadow-lg mb-8 mx-auto"
              style={{
                width: `${pageWidth}mm`,
                height: `${pageHeight}mm`,
                padding: `${settings.margins}mm`,
                pageBreakAfter: pageIndex < pageLayouts.length - 1 ? 'always' : 'auto',
              }}
            >
              {/* Page header */}
              <div className="text-xs text-gray-600 mb-4 flex justify-between">
                <div>
                  Box: {configuration.dimensions.length} × {configuration.dimensions.width} × {configuration.dimensions.height} {configuration.units}
                </div>
                <div>
                  Page {layout.pageNumber} of {pageLayouts.length}
                </div>
              </div>

              {/* Panel grid */}
              <div className="grid grid-cols-3 gap-4">
                {layout.panels.map((panel, index) => renderPanel(panel, index))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}