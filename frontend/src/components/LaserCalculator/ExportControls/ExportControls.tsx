'use client';

import React, { useState } from 'react';
import {
  Download,
  FileText,
  Image,
  Code,
  Printer,
  Share2,
  Copy,
  Mail,
  FileJson,
  FileSpreadsheet,
  QrCode,
  Settings,
  CheckCircle,
  ExternalLink
} from 'lucide-react';
import { LaserCalculationResult, LaserMaterial, LaserParameters } from '@/types';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';

interface ExportControlsProps {
  result?: LaserCalculationResult;
  material?: LaserMaterial;
  thickness: number;
  operation: 'cut' | 'engrave';
  engraveDepth?: number;
  onExport: (format: ExportFormat, options: ExportOptions) => void;
  className?: string;
}

interface ExportFormat {
  id: string;
  name: string;
  extension: string;
  description: string;
  icon: React.ComponentType<any>;
  category: 'laser' | 'document' | 'data' | 'image';
  supported: boolean;
}

interface ExportOptions {
  includeParameters: boolean;
  includeMaterial: boolean;
  includeCalculations: boolean;
  includeRecommendations: boolean;
  includeWarnings: boolean;
  format: 'json' | 'csv' | 'pdf' | 'txt' | 'gcode' | 'lightburn' | 'image';
  filename?: string;
  notes?: string;
  compressed: boolean;
}

const EXPORT_FORMATS: ExportFormat[] = [
  {
    id: 'lightburn',
    name: 'LightBurn Settings',
    extension: '.lbrn2',
    description: 'LightBurn laser software settings file',
    icon: Code,
    category: 'laser',
    supported: true,
  },
  {
    id: 'gcode',
    name: 'G-Code',
    extension: '.gcode',
    description: 'Universal G-Code for CNC/Laser machines',
    icon: FileText,
    category: 'laser',
    supported: true,
  },
  {
    id: 'pdf-report',
    name: 'PDF Report',
    extension: '.pdf',
    description: 'Complete parameter report with calculations',
    icon: FileText,
    category: 'document',
    supported: true,
  },
  {
    id: 'json',
    name: 'JSON Data',
    extension: '.json',
    description: 'Structured data for integration',
    icon: FileJson,
    category: 'data',
    supported: true,
  },
  {
    id: 'csv',
    name: 'CSV Spreadsheet',
    extension: '.csv',
    description: 'Tabular data for Excel/Sheets',
    icon: FileSpreadsheet,
    category: 'data',
    supported: true,
  },
  {
    id: 'parameter-card',
    name: 'Parameter Card',
    extension: '.png',
    description: 'Visual parameter reference card',
    icon: Image,
    category: 'image',
    supported: true,
  },
  {
    id: 'qr-code',
    name: 'QR Code',
    extension: '.png',
    description: 'QR code with embedded parameters',
    icon: QrCode,
    category: 'image',
    supported: true,
  },
];

export function ExportControls({
  result,
  material,
  thickness,
  operation,
  engraveDepth,
  onExport,
  className,
}: ExportControlsProps) {
  const [selectedFormat, setSelectedFormat] = useState<ExportFormat | null>(null);
  const [exportOptions, setExportOptions] = useState<ExportOptions>({
    includeParameters: true,
    includeMaterial: true,
    includeCalculations: true,
    includeRecommendations: true,
    includeWarnings: true,
    format: 'json',
    compressed: false,
  });
  const [customFilename, setCustomFilename] = useState('');
  const [exportNotes, setExportNotes] = useState('');
  const [isExporting, setIsExporting] = useState(false);
  const [exportSuccess, setExportSuccess] = useState(false);

  const handleExport = async (format: ExportFormat) => {
    if (!result) return;

    setIsExporting(true);
    setSelectedFormat(format);

    const options: ExportOptions = {
      ...exportOptions,
      format: format.id as any,
      filename: customFilename || generateDefaultFilename(format),
      notes: exportNotes,
    };

    try {
      await onExport(format, options);
      setExportSuccess(true);
      setTimeout(() => setExportSuccess(false), 3000);
    } catch (error) {
      console.error('Export failed:', error);
    } finally {
      setIsExporting(false);
    }
  };

  const generateDefaultFilename = (format: ExportFormat) => {
    const timestamp = new Date().toISOString().slice(0, 19).replace(/:/g, '-');
    const materialName = material?.name.replace(/[^a-zA-Z0-9]/g, '_') || 'material';
    const operationType = operation;
    return `laser_${operationType}_${materialName}_${thickness}mm_${timestamp}${format.extension}`;
  };

  const handleQuickExport = (formatId: string) => {
    const format = EXPORT_FORMATS.find(f => f.id === formatId);
    if (format) {
      handleExport(format);
    }
  };

  const copyParametersToClipboard = () => {
    if (!result || !material) return;

    const parametersText = `
Laser Parameters:
Material: ${material.name} (${material.category})
Thickness: ${thickness}mm
Operation: ${operation}
${operation === 'engrave' ? `Engrave Depth: ${engraveDepth}mm` : ''}

Settings:
Power: ${result.parameters.power}%
Speed: ${result.parameters.speed} mm/min
Passes: ${result.parameters.passes}
Kerf: ${result.parameters.kerfWidth}mm
Quality: ${result.parameters.quality}

Estimated Time: ${Math.round(result.estimatedTime)} minutes
Confidence: ${(result.confidence * 100).toFixed(0)}%
`.trim();

    navigator.clipboard.writeText(parametersText);
  };

  const shareParameters = () => {
    if (!result || !material) return;

    const shareData = {
      title: 'Laser Parameters',
      text: `${material.name} ${thickness}mm - Power: ${result.parameters.power}%, Speed: ${result.parameters.speed} mm/min`,
      url: window.location.href,
    };

    if (navigator.share) {
      navigator.share(shareData);
    } else {
      copyParametersToClipboard();
    }
  };

  const groupedFormats = EXPORT_FORMATS.reduce((groups, format) => {
    if (!groups[format.category]) {
      groups[format.category] = [];
    }
    groups[format.category].push(format);
    return groups;
  }, {} as Record<string, ExportFormat[]>);

  if (!result) {
    return (
      <div className={cn('export-controls', className)}>
        <div className="flex items-center justify-center p-8 border-2 border-dashed border-gray-300 dark:border-gray-600 rounded-lg">
          <div className="text-center space-y-3">
            <Download className="w-8 h-8 mx-auto text-gray-400" />
            <p className="text-sm text-gray-600 dark:text-gray-400">
              Export options will appear after calculation
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className={cn('export-controls space-y-6', className)}>
      {/* Header */}
      <div className="flex items-center justify-between">
        <h3 className="text-lg font-semibold text-gray-900 dark:text-white flex items-center gap-2">
          <Download className="w-5 h-5" />
          Export Results
        </h3>
        {exportSuccess && (
          <div className="flex items-center gap-2 text-green-600">
            <CheckCircle className="w-4 h-4" />
            <span className="text-sm">Export successful!</span>
          </div>
        )}
      </div>

      {/* Quick Actions */}
      <div className="bg-gray-50 dark:bg-gray-800 p-4 rounded-lg">
        <h4 className="font-medium text-sm mb-3">Quick Actions</h4>
        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            variant="outline"
            onClick={copyParametersToClipboard}
            className="flex items-center gap-2"
          >
            <Copy className="w-4 h-4" />
            Copy Parameters
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={shareParameters}
            className="flex items-center gap-2"
          >
            <Share2 className="w-4 h-4" />
            Share
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() => handleQuickExport('json')}
            className="flex items-center gap-2"
          >
            <FileJson className="w-4 h-4" />
            Quick JSON
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() => handleQuickExport('pdf-report')}
            className="flex items-center gap-2"
          >
            <FileText className="w-4 h-4" />
            PDF Report
          </Button>
        </div>
      </div>

      {/* Export Options */}
      <div className="space-y-4">
        <h4 className="font-medium text-sm flex items-center gap-2">
          <Settings className="w-4 h-4" />
          Export Options
        </h4>

        <div className="grid grid-cols-2 gap-4">
          <div className="space-y-2">
            <Label className="text-xs">Include in Export:</Label>
            <div className="space-y-1">
              {[
                { key: 'includeParameters', label: 'Laser Parameters' },
                { key: 'includeMaterial', label: 'Material Details' },
                { key: 'includeCalculations', label: 'Calculations' },
                { key: 'includeRecommendations', label: 'Recommendations' },
                { key: 'includeWarnings', label: 'Warnings' },
              ].map(({ key, label }) => (
                <div key={key} className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    id={key}
                    checked={exportOptions[key as keyof ExportOptions] as boolean}
                    onChange={(e) => setExportOptions(prev => ({
                      ...prev,
                      [key]: e.target.checked,
                    }))}
                    className="rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                  />
                  <label htmlFor={key} className="text-xs">{label}</label>
                </div>
              ))}
            </div>
          </div>

          <div className="space-y-3">
            <div>
              <Label htmlFor="custom-filename" className="text-xs">Custom Filename:</Label>
              <Input
                id="custom-filename"
                type="text"
                value={customFilename}
                onChange={(e) => setCustomFilename(e.target.value)}
                placeholder="Optional custom filename"
                className="mt-1 text-xs"
              />
            </div>
            <div>
              <Label htmlFor="export-notes" className="text-xs">Notes:</Label>
              <Textarea
                id="export-notes"
                value={exportNotes}
                onChange={(e) => setExportNotes(e.target.value)}
                placeholder="Optional notes to include..."
                rows={2}
                className="mt-1 text-xs"
              />
            </div>
          </div>
        </div>
      </div>

      {/* Export Formats */}
      <div className="space-y-4">
        {Object.entries(groupedFormats).map(([category, formats]) => (
          <div key={category}>
            <h4 className="font-medium text-sm mb-3 capitalize text-gray-700 dark:text-gray-300">
              {category === 'laser' ? 'Laser Software' : category} Formats
            </h4>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {formats.map((format) => {
                const Icon = format.icon;
                return (
                  <div
                    key={format.id}
                    className={cn(
                      'p-4 rounded-lg border transition-all hover:shadow-md',
                      format.supported
                        ? 'border-gray-200 dark:border-gray-700 hover:border-blue-300 cursor-pointer'
                        : 'border-gray-100 dark:border-gray-800 opacity-50'
                    )}
                  >
                    <div className="flex items-start justify-between mb-2">
                      <div className="flex items-center gap-3">
                        <div className={cn(
                          'p-2 rounded-lg',
                          format.category === 'laser' && 'bg-red-100 dark:bg-red-900/30',
                          format.category === 'document' && 'bg-blue-100 dark:bg-blue-900/30',
                          format.category === 'data' && 'bg-green-100 dark:bg-green-900/30',
                          format.category === 'image' && 'bg-purple-100 dark:bg-purple-900/30'
                        )}>
                          <Icon className={cn(
                            'w-4 h-4',
                            format.category === 'laser' && 'text-red-600',
                            format.category === 'document' && 'text-blue-600',
                            format.category === 'data' && 'text-green-600',
                            format.category === 'image' && 'text-purple-600'
                          )} />
                        </div>
                        <div>
                          <h5 className="font-medium text-sm">{format.name}</h5>
                          <p className="text-xs text-gray-500">{format.description}</p>
                          <Badge variant="outline" className="mt-1 text-xs">
                            {format.extension}
                          </Badge>
                        </div>
                      </div>
                      {format.supported && (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => handleExport(format)}
                          disabled={isExporting}
                          className="flex items-center gap-2"
                        >
                          <Download className="w-3 h-3" />
                          Export
                        </Button>
                      )}
                    </div>

                    {!format.supported && (
                      <div className="text-xs text-gray-400 italic">
                        Coming soon
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      {/* Integration Info */}
      <div className="bg-blue-50 dark:bg-blue-900/20 p-4 rounded-lg border border-blue-200 dark:border-blue-800">
        <h4 className="font-medium text-sm mb-2 text-blue-800 dark:text-blue-300 flex items-center gap-2">
          <ExternalLink className="w-4 h-4" />
          Software Integration
        </h4>
        <div className="text-xs text-blue-700 dark:text-blue-300 space-y-1">
          <p>• LightBurn: Import .lbrn2 files directly into your material library</p>
          <p>• Universal Laser: Use G-Code export for direct machine control</p>
          <p>• LaserWeb: Import JSON parameters for web-based laser control</p>
          <p>• Custom Software: Use JSON/CSV exports for API integration</p>
        </div>
      </div>
    </div>
  );
}