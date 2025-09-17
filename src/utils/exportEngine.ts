/**
 * Comprehensive export pipeline for laser cutting formats
 * Supports SVG, DXF, and PDF formats with layer separation and kerf compensation
 */

import type {
  BoxGeometry,
  MaterialGeometry,
  Point2D,
  PathCommand,
  BoxFace,
  GeometryPath,
  GeometryResult,
} from '@/types/geometry';
import { SVGPathGenerator, SVGExporter, LINE_TYPES } from './svgPathGenerator';
import { MaterialCalculations } from './materialCalculations';

/**
 * Export format specifications
 */
export interface ExportFormat {
  type: 'svg' | 'dxf' | 'pdf';
  name: string;
  extension: string;
  mimeType: string;
  supportsLayers: boolean;
  supportsKerf: boolean;
  maxDimensions?: { width: number; height: number }; // in mm
}

/**
 * Export layer configuration for laser software
 */
export interface ExportLayer {
  name: string;
  type: 'cut' | 'score' | 'engrave' | 'guide';
  color: string;
  strokeWidth: number;
  power?: number; // Laser power percentage
  speed?: number; // Cutting speed mm/min
  passes?: number; // Number of passes
  priority: number; // Cut order (lower = cut first)
  enabled: boolean;
}

/**
 * Export configuration options
 */
export interface ExportOptions {
  format: ExportFormat;

  // Layout options
  spacing: number; // mm between parts
  margins: { top: number; right: number; bottom: number; left: number }; // mm
  orientation: 'landscape' | 'portrait' | 'auto';

  // Kerf compensation
  applyKerf: boolean;
  kerfMethod: 'inside' | 'outside' | 'none';

  // Layer management
  separateLayers: boolean;
  layers: ExportLayer[];

  // Quality settings
  precision: number; // Decimal places
  units: 'mm' | 'inch' | 'px';

  // Features
  includeGuides: boolean;
  includeDimensions: boolean;
  includeLabels: boolean;
  optimizeForSpeed: boolean;

  // Material sheet size (for nesting)
  sheetSize?: { width: number; height: number };
}

/**
 * Export result with metadata
 */
export interface ExportResult {
  success: boolean;
  data?: string | Uint8Array;
  format: ExportFormat;
  metadata: {
    partCount: number;
    totalArea: number; // mm²
    sheetUtilization?: number; // percentage
    estimatedCutTime: number; // minutes
    fileSize: number; // bytes
    layers: string[];
    bounds: { width: number; height: number }; // mm
  };
  warnings: string[];
  error?: string;
}

/**
 * Predefined export formats
 */
export const EXPORT_FORMATS: Record<string, ExportFormat> = {
  svg: {
    type: 'svg',
    name: 'SVG (Scalable Vector Graphics)',
    extension: 'svg',
    mimeType: 'image/svg+xml',
    supportsLayers: true,
    supportsKerf: true,
  },
  dxf: {
    type: 'dxf',
    name: 'DXF (AutoCAD Drawing Exchange)',
    extension: 'dxf',
    mimeType: 'application/dxf',
    supportsLayers: true,
    supportsKerf: true,
  },
  pdf: {
    type: 'pdf',
    name: 'PDF (Portable Document Format)',
    extension: 'pdf',
    mimeType: 'application/pdf',
    supportsLayers: false,
    supportsKerf: true,
    maxDimensions: { width: 210, height: 297 }, // A4 size in mm
  },
};

/**
 * Default layer configurations for laser software
 */
export const DEFAULT_LASER_LAYERS: ExportLayer[] = [
  {
    name: 'Cut',
    type: 'cut',
    color: '#FF0000', // Red
    strokeWidth: 0.1,
    power: 100,
    speed: 100,
    passes: 1,
    priority: 3,
    enabled: true,
  },
  {
    name: 'Score',
    type: 'score',
    color: '#00FF00', // Green
    strokeWidth: 0.05,
    power: 30,
    speed: 500,
    passes: 1,
    priority: 2,
    enabled: true,
  },
  {
    name: 'Engrave',
    type: 'engrave',
    color: '#0000FF', // Blue
    strokeWidth: 0.02,
    power: 80,
    speed: 1000,
    passes: 1,
    priority: 1,
    enabled: true,
  },
  {
    name: 'Guide',
    type: 'guide',
    color: '#888888', // Gray
    strokeWidth: 0.02,
    power: 0,
    speed: 0,
    passes: 0,
    priority: 0,
    enabled: false,
  },
];

/**
 * Main export engine class
 */
export class ExportEngine {
  private svgGenerator: SVGPathGenerator;

  constructor(precision: number = 3) {
    this.svgGenerator = new SVGPathGenerator(precision);
  }

  /**
   * Export box geometry to specified format
   */
  async exportGeometry(
    geometry: BoxGeometry,
    options: ExportOptions
  ): Promise<ExportResult> {
    try {
      // Validate inputs
      const validation = this.validateExportOptions(geometry, options);
      if (!validation.success) {
        return {
          success: false,
          format: options.format,
          metadata: this.createEmptyMetadata(),
          warnings: validation.warnings,
          error: validation.error?.message,
        };
      }

      // Apply kerf compensation if requested
      let processedGeometry = geometry;
      if (options.applyKerf && options.kerfMethod !== 'none') {
        const kerfResult = this.applyKerfCompensation(geometry, options);
        if (!kerfResult.success) {
          return {
            success: false,
            format: options.format,
            metadata: this.createEmptyMetadata(),
            warnings: kerfResult.warnings,
            error: kerfResult.error?.message,
          };
        }
        processedGeometry = kerfResult.data!;
      }

      // Generate export data based on format
      let exportData: string | Uint8Array;
      let warnings: string[] = validation.warnings;

      switch (options.format.type) {
        case 'svg':
          const svgResult = await this.exportToSVG(processedGeometry, options);
          if (!svgResult.success) {
            return {
              success: false,
              format: options.format,
              metadata: this.createEmptyMetadata(),
              warnings: [...warnings, ...svgResult.warnings],
              error: svgResult.error?.message,
            };
          }
          exportData = svgResult.data!;
          warnings.push(...svgResult.warnings);
          break;

        case 'dxf':
          const dxfResult = await this.exportToDXF(processedGeometry, options);
          if (!dxfResult.success) {
            return {
              success: false,
              format: options.format,
              metadata: this.createEmptyMetadata(),
              warnings: [...warnings, ...dxfResult.warnings],
              error: dxfResult.error?.message,
            };
          }
          exportData = dxfResult.data!;
          warnings.push(...dxfResult.warnings);
          break;

        case 'pdf':
          const pdfResult = await this.exportToPDF(processedGeometry, options);
          if (!pdfResult.success) {
            return {
              success: false,
              format: options.format,
              metadata: this.createEmptyMetadata(),
              warnings: [...warnings, ...pdfResult.warnings],
              error: pdfResult.error?.message,
            };
          }
          exportData = pdfResult.data!;
          warnings.push(...pdfResult.warnings);
          break;

        default:
          return {
            success: false,
            format: options.format,
            metadata: this.createEmptyMetadata(),
            warnings,
            error: `Unsupported export format: ${options.format.type}`,
          };
      }

      // Calculate metadata
      const metadata = this.calculateExportMetadata(processedGeometry, exportData, options);

      return {
        success: true,
        data: exportData,
        format: options.format,
        metadata,
        warnings,
      };

    } catch (error) {
      return {
        success: false,
        format: options.format,
        metadata: this.createEmptyMetadata(),
        warnings: [],
        error: `Export failed: ${error}`,
      };
    }
  }

  /**
   * Get default export options for a format
   */
  getDefaultOptions(formatType: 'svg' | 'dxf' | 'pdf'): ExportOptions {
    const format = EXPORT_FORMATS[formatType];

    return {
      format,
      spacing: 10,
      margins: { top: 10, right: 10, bottom: 10, left: 10 },
      orientation: 'auto',
      applyKerf: true,
      kerfMethod: 'outside',
      separateLayers: format.supportsLayers,
      layers: [...DEFAULT_LASER_LAYERS],
      precision: 3,
      units: 'mm',
      includeGuides: false,
      includeDimensions: formatType === 'pdf',
      includeLabels: true,
      optimizeForSpeed: false,
    };
  }

  /**
   * Validate export options and geometry
   */
  private validateExportOptions(
    geometry: BoxGeometry,
    options: ExportOptions
  ): GeometryResult<boolean> {
    const warnings: string[] = [];

    // Check geometry
    if (!geometry.faces || geometry.faces.length === 0) {
      return {
        success: false,
        error: {
          type: 'validation',
          message: 'No faces to export',
          code: 'NO_FACES',
        },
        warnings,
      };
    }

    // Check format compatibility
    if (options.separateLayers && !options.format.supportsLayers) {
      warnings.push(`${options.format.name} does not support layers. Layer separation will be ignored.`);
      options.separateLayers = false;
    }

    // Check dimensions for PDF
    if (options.format.type === 'pdf' && options.format.maxDimensions) {
      const bounds = this.svgGenerator.calculateLayoutBounds(geometry, options.spacing);
      const maxDim = options.format.maxDimensions;

      if (bounds.width > maxDim.width || bounds.height > maxDim.height) {
        warnings.push(
          `Layout dimensions (${bounds.width.toFixed(1)}×${bounds.height.toFixed(1)}mm) exceed PDF page size (${maxDim.width}×${maxDim.height}mm). Consider scaling or using multiple pages.`
        );
      }
    }

    // Check kerf compatibility
    if (options.applyKerf && !options.format.supportsKerf) {
      warnings.push(`${options.format.name} export may not preserve kerf compensation accurately.`);
    }

    // Validate precision
    if (options.precision < 0 || options.precision > 6) {
      warnings.push('Precision should be between 0 and 6 decimal places. Using default value.');
      options.precision = 3;
    }

    return {
      success: true,
      data: true,
      warnings,
    };
  }

  /**
   * Apply kerf compensation to geometry
   */
  private applyKerfCompensation(
    geometry: BoxGeometry,
    options: ExportOptions
  ): GeometryResult<BoxGeometry> {
    if (!options.applyKerf || options.kerfMethod === 'none') {
      return { success: true, data: geometry, warnings: [] };
    }

    try {
      const compensatedGeometry: BoxGeometry = {
        ...geometry,
        faces: geometry.faces.map(face => this.applyKerfToFace(face, geometry.material, options.kerfMethod)),
      };

      return {
        success: true,
        data: compensatedGeometry,
        warnings: [],
      };
    } catch (error) {
      return {
        success: false,
        error: {
          type: 'calculation',
          message: `Failed to apply kerf compensation: ${error}`,
          code: 'KERF_COMPENSATION_FAILED',
        },
        warnings: [],
      };
    }
  }

  /**
   * Apply kerf compensation to a single face
   */
  private applyKerfToFace(
    face: BoxFace,
    material: MaterialGeometry,
    kerfMethod: 'inside' | 'outside' | 'none'
  ): BoxFace {
    if (kerfMethod === 'none') return face;

    const kerfOffset = material.burn || material.kerf / 2;
    const inward = kerfMethod === 'inside';

    // Apply offset to face dimensions
    const offsetAmount = inward ? -kerfOffset * 2 : kerfOffset * 2;

    return {
      ...face,
      width: Math.max(0.1, face.width + offsetAmount),
      height: Math.max(0.1, face.height + offsetAmount),
      holes: face.holes.map(hole => ({
        ...hole,
        // Holes should be offset opposite to the face
        circle: hole.circle ? {
          ...hole.circle,
          radius: Math.max(0.05, hole.circle.radius + (inward ? kerfOffset : -kerfOffset)),
        } : hole.circle,
        rectangle: hole.rectangle ? {
          ...hole.rectangle,
          width: Math.max(0.1, hole.rectangle.width + (inward ? kerfOffset * 2 : -kerfOffset * 2)),
          height: Math.max(0.1, hole.rectangle.height + (inward ? kerfOffset * 2 : -kerfOffset * 2)),
        } : hole.rectangle,
      })),
    };
  }

  /**
   * Calculate export metadata
   */
  private calculateExportMetadata(
    geometry: BoxGeometry,
    exportData: string | Uint8Array,
    options: ExportOptions
  ): ExportResult['metadata'] {
    const bounds = this.svgGenerator.calculateLayoutBounds(geometry, options.spacing);
    const totalArea = geometry.faces.reduce((sum, face) => sum + (face.width * face.height), 0);

    let sheetUtilization: number | undefined;
    if (options.sheetSize) {
      const sheetArea = options.sheetSize.width * options.sheetSize.height;
      const layoutArea = bounds.width * bounds.height;
      sheetUtilization = (layoutArea / sheetArea) * 100;
    }

    const layers = options.separateLayers
      ? options.layers.filter(layer => layer.enabled).map(layer => layer.name)
      : ['Default'];

    const fileSize = typeof exportData === 'string'
      ? new Blob([exportData]).size
      : exportData.length;

    return {
      partCount: geometry.faces.length,
      totalArea,
      sheetUtilization,
      estimatedCutTime: geometry.estimatedCutTime,
      fileSize,
      layers,
      bounds: { width: bounds.width, height: bounds.height },
    };
  }

  /**
   * Create empty metadata for error cases
   */
  private createEmptyMetadata(): ExportResult['metadata'] {
    return {
      partCount: 0,
      totalArea: 0,
      estimatedCutTime: 0,
      fileSize: 0,
      layers: [],
      bounds: { width: 0, height: 0 },
    };
  }

  /**
   * Export to SVG format with layer separation
   */
  private async exportToSVG(
    geometry: BoxGeometry,
    options: ExportOptions
  ): Promise<GeometryResult<string>> {
    try {
      const { LaserSVGExporter } = await import('./svgExporter');
      const svgExporter = new LaserSVGExporter(options.precision);

      return await svgExporter.exportToSVG(geometry, options);
    } catch (error) {
      return {
        success: false,
        error: {
          type: 'calculation',
          message: `SVG export failed: ${error}`,
          code: 'SVG_EXPORT_FAILED',
        },
        warnings: [],
      };
    }
  }

  /**
   * Export to DXF format for CAD software compatibility
   */
  private async exportToDXF(
    geometry: BoxGeometry,
    options: ExportOptions
  ): Promise<GeometryResult<string>> {
    try {
      const { LaserDXFExporter } = await import('./dxfExporter');
      const dxfExporter = new LaserDXFExporter(options.precision, options.units);

      return await dxfExporter.exportToDXF(geometry, options);
    } catch (error) {
      return {
        success: false,
        error: {
          type: 'calculation',
          message: `DXF export failed: ${error}`,
          code: 'DXF_EXPORT_FAILED',
        },
        warnings: [],
      };
    }
  }

  /**
   * Export to PDF format with print layouts and cut guides
   */
  private async exportToPDF(
    geometry: BoxGeometry,
    options: ExportOptions
  ): Promise<GeometryResult<Uint8Array>> {
    try {
      const { LaserPDFExporter } = await import('./pdfExporter');
      const pdfExporter = new LaserPDFExporter(options.precision);

      return await pdfExporter.exportToPDF(geometry, options);
    } catch (error) {
      return {
        success: false,
        error: {
          type: 'calculation',
          message: `PDF export failed: ${error}`,
          code: 'PDF_EXPORT_FAILED',
        },
        warnings: [],
      };
    }
  }
}

/**
 * Utility functions for export operations
 */
export class ExportUtils {
  /**
   * Convert units between mm, inch, and px
   */
  static convertUnits(
    value: number,
    fromUnit: 'mm' | 'inch' | 'px',
    toUnit: 'mm' | 'inch' | 'px',
    dpi: number = 96
  ): number {
    // Convert to mm first
    let mmValue: number;
    switch (fromUnit) {
      case 'mm':
        mmValue = value;
        break;
      case 'inch':
        mmValue = value * 25.4;
        break;
      case 'px':
        mmValue = (value / dpi) * 25.4;
        break;
    }

    // Convert from mm to target unit
    switch (toUnit) {
      case 'mm':
        return mmValue;
      case 'inch':
        return mmValue / 25.4;
      case 'px':
        return (mmValue / 25.4) * dpi;
    }
  }

  /**
   * Optimize layout for sheet cutting
   */
  static optimizeLayout(
    faces: BoxFace[],
    sheetSize: { width: number; height: number },
    spacing: number = 5
  ): {
    layout: Array<{ face: BoxFace; x: number; y: number; rotated: boolean }>;
    utilization: number;
    sheetsNeeded: number;
  } {
    // Simple bin packing implementation
    // TODO: Implement more sophisticated nesting algorithms
    const layout: Array<{ face: BoxFace; x: number; y: number; rotated: boolean }> = [];
    let currentX = spacing;
    let currentY = spacing;
    let maxHeight = 0;
    let sheetsNeeded = 1;

    for (const face of faces) {
      // Check if part fits in current position
      if (currentX + face.width + spacing > sheetSize.width) {
        // Move to next row
        currentX = spacing;
        currentY += maxHeight + spacing;
        maxHeight = 0;

        // Check if we need a new sheet
        if (currentY + face.height + spacing > sheetSize.height) {
          sheetsNeeded++;
          currentY = spacing;
        }
      }

      layout.push({
        face,
        x: currentX,
        y: currentY,
        rotated: false,
      });

      currentX += face.width + spacing;
      maxHeight = Math.max(maxHeight, face.height);
    }

    // Calculate utilization
    const totalPartArea = faces.reduce((sum, face) => sum + (face.width * face.height), 0);
    const totalSheetArea = sheetSize.width * sheetSize.height * sheetsNeeded;
    const utilization = (totalPartArea / totalSheetArea) * 100;

    return {
      layout,
      utilization,
      sheetsNeeded,
    };
  }

  /**
   * Validate export file name
   */
  static validateFileName(fileName: string, format: ExportFormat): string {
    // Remove invalid characters
    let cleanName = fileName.replace(/[<>:"/\\|?*]/g, '_');

    // Ensure proper extension
    const hasExtension = cleanName.toLowerCase().endsWith(`.${format.extension}`);
    if (!hasExtension) {
      cleanName += `.${format.extension}`;
    }

    // Ensure reasonable length
    if (cleanName.length > 100) {
      const nameWithoutExt = cleanName.substring(0, cleanName.lastIndexOf('.'));
      const ext = cleanName.substring(cleanName.lastIndexOf('.'));
      cleanName = nameWithoutExt.substring(0, 95 - ext.length) + ext;
    }

    return cleanName;
  }
}