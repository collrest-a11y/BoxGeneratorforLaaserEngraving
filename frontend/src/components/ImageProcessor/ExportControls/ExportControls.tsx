'use client';

import React, { useState, useCallback } from 'react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { UploadedImage } from '@/types/image-processing';
import {
  Download,
  FileImage,
  FileText,
  Image,
  Settings,
  Share,
  CheckCircle,
  AlertCircle
} from 'lucide-react';

interface ExportControlsProps {
  currentImage: UploadedImage | null;
  onExport: (format: 'png' | 'svg' | 'pdf') => Promise<void>;
  isProcessing: boolean;
  className?: string;
}

interface ExportOption {
  format: 'png' | 'svg' | 'pdf';
  label: string;
  description: string;
  icon: React.ReactNode;
  fileSize?: string;
  recommended?: boolean;
}

export const ExportControls: React.FC<ExportControlsProps> = ({
  currentImage,
  onExport,
  isProcessing,
  className
}) => {
  const [exportingFormat, setExportingFormat] = useState<string | null>(null);
  const [exportHistory, setExportHistory] = useState<string[]>([]);

  const exportOptions: ExportOption[] = [
    {
      format: 'png',
      label: 'PNG Image',
      description: 'High-quality raster image with transparency support',
      icon: <Image className="w-4 h-4" />,
      fileSize: '~2-5 MB',
      recommended: true
    },
    {
      format: 'svg',
      label: 'SVG Vector',
      description: 'Scalable vector graphics, perfect for laser cutting',
      icon: <FileImage className="w-4 h-4" />,
      fileSize: '~50-200 KB'
    },
    {
      format: 'pdf',
      label: 'PDF Document',
      description: 'Print-ready format for professional services',
      icon: <FileText className="w-4 h-4" />,
      fileSize: '~1-3 MB'
    }
  ];

  const handleExport = useCallback(async (format: 'png' | 'svg' | 'pdf') => {
    if (!currentImage || isProcessing) return;

    setExportingFormat(format);
    try {
      await onExport(format);
      setExportHistory(prev => [...prev, format]);
    } catch (error) {
      console.error(`Export failed for ${format}:`, error);
    } finally {
      setExportingFormat(null);
    }
  }, [currentImage, isProcessing, onExport]);

  const handleBatchExport = useCallback(async () => {
    if (!currentImage || isProcessing) return;

    // Export all formats sequentially
    for (const option of exportOptions) {
      try {
        await handleExport(option.format);
      } catch (error) {
        console.error(`Batch export failed for ${option.format}:`, error);
      }
    }
  }, [currentImage, isProcessing, handleExport, exportOptions]);

  if (!currentImage) {
    return (
      <div className={cn('bg-gray-50 border border-gray-200 rounded-lg p-6 text-center', className)}>
        <Download className="mx-auto h-8 w-8 text-gray-400 mb-2" />
        <p className="text-sm text-gray-600">
          No image selected for export
        </p>
      </div>
    );
  }

  return (
    <div className={cn('space-y-4', className)}>
      {/* Header */}
      <div className="flex items-center justify-between">
        <h3 className="text-lg font-medium text-gray-900">Export Options</h3>
        <Button
          variant="outline"
          size="sm"
          onClick={handleBatchExport}
          disabled={isProcessing || exportingFormat !== null}
          className="text-xs"
        >
          <Download className="w-3 h-3 mr-1" />
          Export All
        </Button>
      </div>

      {/* Current Image Info */}
      <div className="bg-gray-50 border border-gray-200 rounded-lg p-3">
        <div className="flex items-center space-x-3">
          <img
            src={currentImage.url}
            alt={currentImage.name}
            className="w-12 h-12 object-cover rounded"
          />
          <div className="flex-1">
            <p className="text-sm font-medium text-gray-900 truncate">
              {currentImage.name}
            </p>
            <p className="text-xs text-gray-500">
              {currentImage.width} × {currentImage.height}px
            </p>
          </div>
        </div>
      </div>

      {/* Export Options */}
      <div className="space-y-3">
        {exportOptions.map((option) => {
          const isExporting = exportingFormat === option.format;
          const hasBeenExported = exportHistory.includes(option.format);

          return (
            <div
              key={option.format}
              className={cn(
                'border rounded-lg p-4 transition-colors',
                {
                  'border-blue-500 bg-blue-50': option.recommended,
                  'border-gray-200 hover:border-gray-300': !option.recommended,
                  'border-green-500 bg-green-50': hasBeenExported,
                  'opacity-50': isProcessing && !isExporting
                }
              )}
            >
              <div className="flex items-start justify-between">
                <div className="flex-1">
                  <div className="flex items-center space-x-2">
                    {option.icon}
                    <h4 className="text-sm font-medium text-gray-900">
                      {option.label}
                    </h4>
                    {option.recommended && (
                      <span className="text-xs bg-blue-100 text-blue-800 px-2 py-0.5 rounded-full">
                        Recommended
                      </span>
                    )}
                    {hasBeenExported && (
                      <CheckCircle className="w-4 h-4 text-green-500" />
                    )}
                  </div>
                  <p className="text-xs text-gray-600 mt-1">
                    {option.description}
                  </p>
                  {option.fileSize && (
                    <p className="text-xs text-gray-500 mt-1">
                      Estimated size: {option.fileSize}
                    </p>
                  )}
                </div>

                <Button
                  variant={option.recommended ? 'default' : 'outline'}
                  size="sm"
                  onClick={() => handleExport(option.format)}
                  disabled={isProcessing || exportingFormat !== null}
                  className="ml-3"
                >
                  {isExporting ? (
                    <>
                      <div className="animate-spin rounded-full h-3 w-3 border-b-2 border-white mr-1" />
                      Exporting...
                    </>
                  ) : (
                    <>
                      <Download className="w-3 h-3 mr-1" />
                      Export
                    </>
                  )}
                </Button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Export Settings */}
      <div className="border border-gray-200 rounded-lg p-4">
        <div className="flex items-center space-x-2 mb-3">
          <Settings className="w-4 h-4 text-gray-600" />
          <Label className="text-sm font-medium text-gray-700">
            Export Settings
          </Label>
        </div>

        <div className="space-y-3 text-sm">
          <div className="flex justify-between">
            <span className="text-gray-600">Include metadata:</span>
            <span className="text-gray-900">Yes</span>
          </div>
          <div className="flex justify-between">
            <span className="text-gray-600">Color profile:</span>
            <span className="text-gray-900">sRGB</span>
          </div>
          <div className="flex justify-between">
            <span className="text-gray-600">Optimization:</span>
            <span className="text-gray-900">Enabled</span>
          </div>
        </div>
      </div>

      {/* Recent Exports */}
      {exportHistory.length > 0 && (
        <div className="border border-gray-200 rounded-lg p-4">
          <div className="flex items-center space-x-2 mb-3">
            <CheckCircle className="w-4 h-4 text-green-600" />
            <Label className="text-sm font-medium text-gray-700">
              Recent Exports
            </Label>
          </div>

          <div className="space-y-2">
            {exportHistory.slice(-3).map((format, index) => {
              const option = exportOptions.find(opt => opt.format === format);
              return (
                <div key={index} className="flex items-center space-x-2 text-sm">
                  {option?.icon}
                  <span className="text-gray-600">{option?.label}</span>
                  <span className="text-green-600 text-xs">✓ Exported</span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Tips */}
      <div className="bg-blue-50 border border-blue-200 rounded-lg p-3">
        <div className="flex items-start space-x-2">
          <AlertCircle className="w-4 h-4 text-blue-600 mt-0.5 flex-shrink-0" />
          <div className="text-xs text-blue-700">
            <p className="font-medium mb-1">Export Tips:</p>
            <ul className="space-y-1">
              <li>• PNG is best for detailed raster images</li>
              <li>• SVG is ideal for line art and scalable graphics</li>
              <li>• PDF is perfect for print services</li>
              <li>• Higher DPI settings increase file size</li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
};