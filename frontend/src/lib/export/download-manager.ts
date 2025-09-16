/**
 * File download management with progress indicators and validation
 * Handles various export formats and provides user feedback
 */

import { BoxConfiguration, BoxPanel, ExportOptions } from '@/types/box';
import { SVGExporter, SVGExportResult } from './svg-exporter';

export interface DownloadProgress {
  stage: 'preparing' | 'generating' | 'optimizing' | 'downloading' | 'complete' | 'error';
  progress: number; // 0-100
  message: string;
  error?: string;
}

export interface DownloadResult {
  success: boolean;
  filename?: string;
  error?: string;
  metadata?: any;
}

export type DownloadProgressCallback = (progress: DownloadProgress) => void;

/**
 * Main download manager class
 */
export class DownloadManager {
  private onProgress?: DownloadProgressCallback;

  constructor(onProgress?: DownloadProgressCallback) {
    this.onProgress = onProgress;
  }

  /**
   * Download box design in specified format
   */
  async downloadBox(
    configuration: BoxConfiguration,
    panels: BoxPanel[],
    format: 'svg' | 'dxf' | 'pdf',
    options: Partial<ExportOptions> = {}
  ): Promise<DownloadResult> {
    try {
      this.updateProgress('preparing', 0, 'Preparing export...');

      // Validate inputs
      const validationResult = this.validateExportData(configuration, panels, format);
      if (!validationResult.valid) {
        throw new Error(validationResult.error);
      }

      this.updateProgress('preparing', 20, 'Validation complete');

      // Generate file content based on format
      let exportResult: any;
      switch (format) {
        case 'svg':
          exportResult = await this.generateSVG(configuration, panels, options);
          break;
        case 'dxf':
          exportResult = await this.generateDXF(configuration, panels, options);
          break;
        case 'pdf':
          exportResult = await this.generatePDF(configuration, panels, options);
          break;
        default:
          throw new Error(`Unsupported format: ${format}`);
      }

      if (!exportResult.success) {
        throw new Error(exportResult.error || 'Export generation failed');
      }

      this.updateProgress('downloading', 90, 'Initiating download...');

      // Trigger browser download
      await this.triggerDownload(exportResult.data, exportResult.filename, this.getMimeType(format));

      this.updateProgress('complete', 100, 'Download complete');

      return {
        success: true,
        filename: exportResult.filename,
        metadata: exportResult.metadata,
      };

    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown download error';
      this.updateProgress('error', 0, 'Download failed', errorMessage);

      return {
        success: false,
        error: errorMessage,
      };
    }
  }

  /**
   * Generate SVG file
   */
  private async generateSVG(
    configuration: BoxConfiguration,
    panels: BoxPanel[],
    options: Partial<ExportOptions>
  ): Promise<SVGExportResult> {
    this.updateProgress('generating', 30, 'Generating SVG...');

    const exporter = new SVGExporter(configuration, { ...options, format: 'svg' });
    const result = await exporter.exportPanels(panels);

    this.updateProgress('optimizing', 70, 'Optimizing paths...');

    return result;
  }

  /**
   * Generate DXF file (placeholder - would need proper DXF library)
   */
  private async generateDXF(
    configuration: BoxConfiguration,
    panels: BoxPanel[],
    options: Partial<ExportOptions>
  ): Promise<any> {
    this.updateProgress('generating', 30, 'Generating DXF...');

    // Placeholder implementation
    // In production, would use a proper DXF library like dxf-writer
    const dxfContent = this.createSimpleDXF(configuration, panels);

    this.updateProgress('optimizing', 70, 'Finalizing DXF...');

    return {
      success: true,
      data: dxfContent,
      filename: this.generateFilename(configuration, 'dxf'),
    };
  }

  /**
   * Generate PDF file (placeholder)
   */
  private async generatePDF(
    configuration: BoxConfiguration,
    panels: BoxPanel[],
    options: Partial<ExportOptions>
  ): Promise<any> {
    this.updateProgress('generating', 30, 'Generating PDF...');

    // Placeholder implementation
    // In production, would use a library like jsPDF or PDFKit
    const pdfContent = await this.createSimplePDF(configuration, panels);

    this.updateProgress('optimizing', 70, 'Finalizing PDF...');

    return {
      success: true,
      data: pdfContent,
      filename: this.generateFilename(configuration, 'pdf'),
    };
  }

  /**
   * Validate export data before processing
   */
  private validateExportData(
    configuration: BoxConfiguration,
    panels: BoxPanel[],
    format: string
  ): { valid: boolean; error?: string } {
    // Check configuration
    if (!configuration || !configuration.dimensions) {
      return { valid: false, error: 'Invalid box configuration' };
    }

    const { length, width, height } = configuration.dimensions;
    if (length <= 0 || width <= 0 || height <= 0) {
      return { valid: false, error: 'Box dimensions must be positive values' };
    }

    if (configuration.material.thickness <= 0) {
      return { valid: false, error: 'Material thickness must be positive' };
    }

    // Check panels
    if (!panels || panels.length === 0) {
      return { valid: false, error: 'No panels available for export' };
    }

    // Validate each panel has required paths
    for (const panel of panels) {
      if (!panel.cutPaths || panel.cutPaths.length === 0) {
        return { valid: false, error: `Panel ${panel.name} has no cut paths` };
      }
    }

    // Check format support
    const supportedFormats = ['svg', 'dxf', 'pdf'];
    if (!supportedFormats.includes(format)) {
      return { valid: false, error: `Format ${format} is not supported` };
    }

    return { valid: true };
  }

  /**
   * Trigger browser download
   */
  private async triggerDownload(content: string, filename: string, mimeType: string): Promise<void> {
    return new Promise((resolve) => {
      const blob = new Blob([content], { type: mimeType });
      const url = URL.createObjectURL(blob);

      const link = document.createElement('a');
      link.href = url;
      link.download = filename;
      link.style.display = 'none';

      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);

      // Clean up object URL after a delay
      setTimeout(() => {
        URL.revokeObjectURL(url);
        resolve();
      }, 100);
    });
  }

  /**
   * Get MIME type for format
   */
  private getMimeType(format: string): string {
    const mimeTypes = {
      svg: 'image/svg+xml',
      dxf: 'application/dxf',
      pdf: 'application/pdf',
    };
    return mimeTypes[format as keyof typeof mimeTypes] || 'application/octet-stream';
  }

  /**
   * Generate filename based on configuration and format
   */
  private generateFilename(configuration: BoxConfiguration, format: string): string {
    const { dimensions } = configuration;
    const timestamp = new Date().toISOString().slice(0, 16).replace(/[:-]/g, '');
    return `box_${dimensions.length}x${dimensions.width}x${dimensions.height}_${timestamp}.${format}`;
  }

  /**
   * Update progress callback
   */
  private updateProgress(
    stage: DownloadProgress['stage'],
    progress: number,
    message: string,
    error?: string
  ): void {
    this.onProgress?.({
      stage,
      progress,
      message,
      error,
    });
  }

  /**
   * Create simple DXF content (placeholder)
   */
  private createSimpleDXF(configuration: BoxConfiguration, panels: BoxPanel[]): string {
    // Very simplified DXF structure - in production would use proper DXF library
    const header = `0\nSECTION\n2\nHEADER\n0\nENDSEC\n`;
    const entities = `0\nSECTION\n2\nENTITIES\n`;

    let content = header + entities;

    // Add simple rectangles for each panel
    panels.forEach((panel, index) => {
      content += `0\nRECTANGLE\n`;
      content += `8\nPANEL_${index}\n`;
      content += `10\n${index * (panel.width + 10)}\n`;
      content += `20\n0\n`;
      content += `11\n${panel.width}\n`;
      content += `21\n${panel.height}\n`;
    });

    content += `0\nENDSEC\n0\nEOF\n`;

    return content;
  }

  /**
   * Create simple PDF content (placeholder)
   */
  private async createSimplePDF(configuration: BoxConfiguration, panels: BoxPanel[]): Promise<string> {
    // Placeholder - in production would use jsPDF or similar
    const pdfContent = `%PDF-1.4
1 0 obj
<<
/Type /Catalog
/Pages 2 0 R
>>
endobj

2 0 obj
<<
/Type /Pages
/Kids [3 0 R]
/Count 1
>>
endobj

3 0 obj
<<
/Type /Page
/Parent 2 0 R
/MediaBox [0 0 612 792]
/Resources <<
/Font <<
/F1 4 0 R
>>
>>
/Contents 5 0 R
>>
endobj

4 0 obj
<<
/Type /Font
/Subtype /Type1
/BaseFont /Helvetica
>>
endobj

5 0 obj
<<
/Length 100
>>
stream
BT
/F1 12 Tf
50 750 Td
(Box Design - ${configuration.dimensions.length}x${configuration.dimensions.width}x${configuration.dimensions.height}) Tj
ET
endstream
endobj

xref
0 6
0000000000 65535 f
0000000010 00000 n
0000000053 00000 n
0000000110 00000 n
0000000252 00000 n
0000000317 00000 n
trailer
<<
/Size 6
/Root 1 0 R
>>
startxref
463
%%EOF`;

    return pdfContent;
  }
}

/**
 * Utility function to create download manager with progress tracking
 */
export function createDownloadManager(
  onProgress?: DownloadProgressCallback
): DownloadManager {
  return new DownloadManager(onProgress);
}

/**
 * Quick download function for simple use cases
 */
export async function quickDownload(
  configuration: BoxConfiguration,
  panels: BoxPanel[],
  format: 'svg' | 'dxf' | 'pdf' = 'svg'
): Promise<DownloadResult> {
  const manager = new DownloadManager();
  return manager.downloadBox(configuration, panels, format);
}