'use client';

import React, { useState, useCallback, useRef, useEffect } from 'react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import {
  UploadedImage,
  ProcessingParameters,
  ProcessingPreview as ProcessingPreviewType
} from '@/types/image-processing';
import {
  ZoomIn,
  ZoomOut,
  Move,
  RotateCw,
  Maximize2,
  Eye,
  EyeOff,
  Download
} from 'lucide-react';

interface ProcessingPreviewProps {
  currentImage: UploadedImage | null;
  parameters: ProcessingParameters;
  isProcessing: boolean;
  preview: ProcessingPreviewType | null;
  className?: string;
}

interface ViewState {
  zoom: number;
  panX: number;
  panY: number;
  showComparison: boolean;
  isPanning: boolean;
}

export const ProcessingPreview: React.FC<ProcessingPreviewProps> = ({
  currentImage,
  parameters,
  isProcessing,
  preview,
  className
}) => {
  const [viewState, setViewState] = useState<ViewState>({
    zoom: 1,
    panX: 0,
    panY: 0,
    showComparison: true,
    isPanning: false
  });

  const containerRef = useRef<HTMLDivElement>(null);
  const isDragging = useRef(false);
  const lastPanPoint = useRef({ x: 0, y: 0 });

  // Reset view when image changes
  useEffect(() => {
    if (currentImage) {
      setViewState({
        zoom: 1,
        panX: 0,
        panY: 0,
        showComparison: true,
        isPanning: false
      });
    }
  }, [currentImage]);

  const handleZoomIn = useCallback(() => {
    setViewState(prev => ({
      ...prev,
      zoom: Math.min(prev.zoom * 1.5, 10)
    }));
  }, []);

  const handleZoomOut = useCallback(() => {
    setViewState(prev => ({
      ...prev,
      zoom: Math.max(prev.zoom / 1.5, 0.1)
    }));
  }, []);

  const handleResetView = useCallback(() => {
    setViewState(prev => ({
      ...prev,
      zoom: 1,
      panX: 0,
      panY: 0
    }));
  }, []);

  const handleToggleComparison = useCallback(() => {
    setViewState(prev => ({
      ...prev,
      showComparison: !prev.showComparison
    }));
  }, []);

  const handleMouseDown = useCallback((e: React.MouseEvent) => {
    if (e.button === 0) { // Left mouse button
      isDragging.current = true;
      lastPanPoint.current = { x: e.clientX, y: e.clientY };
      setViewState(prev => ({ ...prev, isPanning: true }));
    }
  }, []);

  const handleMouseMove = useCallback((e: React.MouseEvent) => {
    if (isDragging.current) {
      const deltaX = e.clientX - lastPanPoint.current.x;
      const deltaY = e.clientY - lastPanPoint.current.y;

      setViewState(prev => ({
        ...prev,
        panX: prev.panX + deltaX,
        panY: prev.panY + deltaY
      }));

      lastPanPoint.current = { x: e.clientX, y: e.clientY };
    }
  }, []);

  const handleMouseUp = useCallback(() => {
    isDragging.current = false;
    setViewState(prev => ({ ...prev, isPanning: false }));
  }, []);

  const handleWheel = useCallback((e: React.WheelEvent) => {
    e.preventDefault();
    const delta = e.deltaY > 0 ? 0.9 : 1.1;
    setViewState(prev => ({
      ...prev,
      zoom: Math.max(0.1, Math.min(10, prev.zoom * delta))
    }));
  }, []);

  const handleDownloadPreview = useCallback(() => {
    if (currentImage) {
      const link = document.createElement('a');
      link.href = currentImage.url;
      link.download = `processed_${currentImage.name}`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    }
  }, [currentImage]);

  if (!currentImage) {
    return (
      <div className={cn('flex items-center justify-center h-96 bg-gray-50 rounded-lg border-2 border-dashed border-gray-300', className)}>
        <div className="text-center">
          <Eye className="mx-auto h-12 w-12 text-gray-400" />
          <p className="mt-4 text-lg font-medium text-gray-900">No Image Selected</p>
          <p className="text-sm text-gray-500">Upload an image to see the preview</p>
        </div>
      </div>
    );
  }

  return (
    <div className={cn('flex flex-col space-y-4', className)}>
      {/* Preview Controls */}
      <div className="flex items-center justify-between">
        <h3 className="text-lg font-medium text-gray-900">Preview</h3>
        <div className="flex items-center space-x-2">
          <Button
            variant="outline"
            size="sm"
            onClick={handleToggleComparison}
            className="h-8"
          >
            {viewState.showComparison ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            {viewState.showComparison ? 'Hide' : 'Show'} Original
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={handleZoomOut}
            className="h-8 w-8 p-0"
          >
            <ZoomOut className="w-4 h-4" />
          </Button>
          <span className="text-sm text-gray-600 min-w-[4rem] text-center">
            {Math.round(viewState.zoom * 100)}%
          </span>
          <Button
            variant="outline"
            size="sm"
            onClick={handleZoomIn}
            className="h-8 w-8 p-0"
          >
            <ZoomIn className="w-4 h-4" />
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={handleResetView}
            className="h-8"
          >
            <Maximize2 className="w-4 h-4" />
            Reset
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={handleDownloadPreview}
            className="h-8"
          >
            <Download className="w-4 h-4" />
          </Button>
        </div>
      </div>

      {/* Preview Area */}
      <div
        ref={containerRef}
        className={cn(
          'relative bg-gray-100 rounded-lg overflow-hidden border',
          'h-96 select-none',
          {
            'cursor-grab': !viewState.isPanning,
            'cursor-grabbing': viewState.isPanning
          }
        )}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={handleMouseUp}
        onWheel={handleWheel}
      >
        {viewState.showComparison ? (
          // Before/After Comparison View
          <div className="absolute inset-0 flex">
            {/* Original Image */}
            <div className="flex-1 relative overflow-hidden border-r-2 border-white">
              <div
                className="absolute top-2 left-2 bg-black bg-opacity-50 text-white text-xs px-2 py-1 rounded z-10"
              >
                Original
              </div>
              <img
                src={currentImage.url}
                alt="Original"
                className="w-full h-full object-contain"
                style={{
                  transform: `scale(${viewState.zoom}) translate(${viewState.panX}px, ${viewState.panY}px)`,
                  transformOrigin: 'center'
                }}
                draggable={false}
              />
            </div>

            {/* Processed Image */}
            <div className="flex-1 relative overflow-hidden">
              <div
                className="absolute top-2 left-2 bg-black bg-opacity-50 text-white text-xs px-2 py-1 rounded z-10"
              >
                Processed
              </div>
              {isProcessing ? (
                <div className="w-full h-full flex items-center justify-center bg-gray-200">
                  <div className="text-center">
                    <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600 mx-auto"></div>
                    <p className="mt-2 text-sm text-gray-600">Processing...</p>
                  </div>
                </div>
              ) : preview ? (
                <img
                  src={preview.url}
                  alt="Processed"
                  className="w-full h-full object-contain"
                  style={{
                    transform: `scale(${viewState.zoom}) translate(${viewState.panX}px, ${viewState.panY}px)`,
                    transformOrigin: 'center'
                  }}
                  draggable={false}
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center bg-gray-200">
                  <div className="text-center">
                    <Eye className="mx-auto h-8 w-8 text-gray-400" />
                    <p className="mt-2 text-sm text-gray-600">No preview available</p>
                    <p className="text-xs text-gray-500">Adjust parameters and process</p>
                  </div>
                </div>
              )}
            </div>
          </div>
        ) : (
          // Single Image View
          <div className="absolute inset-0">
            <img
              src={preview?.url || currentImage.url}
              alt={preview ? 'Processed' : 'Original'}
              className="w-full h-full object-contain"
              style={{
                transform: `scale(${viewState.zoom}) translate(${viewState.panX}px, ${viewState.panY}px)`,
                transformOrigin: 'center'
              }}
              draggable={false}
            />
            {isProcessing && (
              <div className="absolute inset-0 bg-white bg-opacity-75 flex items-center justify-center">
                <div className="text-center">
                  <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600 mx-auto"></div>
                  <p className="mt-2 text-sm text-gray-600">Processing...</p>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Zoom Indicator */}
        {viewState.zoom !== 1 && (
          <div className="absolute bottom-2 right-2 bg-black bg-opacity-50 text-white text-xs px-2 py-1 rounded">
            {Math.round(viewState.zoom * 100)}%
          </div>
        )}
      </div>

      {/* Image Info */}
      <div className="text-sm text-gray-500 space-y-1">
        <div className="flex justify-between">
          <span>Dimensions:</span>
          <span>{currentImage.width} × {currentImage.height}px</span>
        </div>
        <div className="flex justify-between">
          <span>File Size:</span>
          <span>{formatFileSize(currentImage.size)}</span>
        </div>
        <div className="flex justify-between">
          <span>Format:</span>
          <span>{currentImage.type}</span>
        </div>
      </div>
    </div>
  );
};

function formatFileSize(bytes: number): string {
  const units = ['B', 'KB', 'MB', 'GB'];
  let size = bytes;
  let unitIndex = 0;

  while (size >= 1024 && unitIndex < units.length - 1) {
    size /= 1024;
    unitIndex++;
  }

  return `${size.toFixed(unitIndex === 0 ? 0 : 1)} ${units[unitIndex]}`;
}