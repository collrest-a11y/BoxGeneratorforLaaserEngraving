/**
 * Export validation and optimization utilities
 * Ensures export quality and compatibility with laser cutting requirements
 */

import type {
  BoxGeometry,
  BoxFace,
  MaterialGeometry,
  Point2D,
  GeometryResult,
  PathCommand,
} from '@/types/geometry';
import type { ExportOptions, ExportResult } from './exportEngine';
import type { MaterialPreset } from './materialPresets';
import type { LaserSoftwareProfile } from './layerManager';

/**
 * Validation categories
 */
export interface ValidationReport {
  overall: 'pass' | 'warning' | 'fail';
  categories: {
    geometry: ValidationCategory;
    material: ValidationCategory;
    export: ValidationCategory;
    software: ValidationCategory;
    manufacturing: ValidationCategory;
  };
  summary: {
    totalIssues: number;
    criticalIssues: number;
    estimatedSuccess: number; // percentage
  };
}

/**
 * Individual validation category
 */
export interface ValidationCategory {
  status: 'pass' | 'warning' | 'fail';
  issues: ValidationIssue[];
  score: number; // 0-100
}

/**
 * Validation issue
 */
export interface ValidationIssue {
  type: 'error' | 'warning' | 'info';
  code: string;
  message: string;
  description?: string;
  suggestion?: string;
  affectedItems?: string[];
  severity: 'critical' | 'high' | 'medium' | 'low';
}

/**
 * Optimization recommendations
 */
export interface OptimizationReport {
  fileSize: {
    current: number; // bytes
    optimized: number; // bytes
    savings: number; // percentage
  };
  cuttingTime: {
    current: number; // minutes
    optimized: number; // minutes
    savings: number; // percentage
  };
  materialUsage: {
    utilization: number; // percentage
    waste: number; // mm²
    suggestions: string[];
  };
  quality: {
    score: number; // 0-100
    improvements: string[];
  };
}

/**
 * Main export validator
 */
export class ExportValidator {
  /**
   * Validate complete export configuration
   */
  validateExport(
    geometry: BoxGeometry,
    options: ExportOptions,
    materialPreset?: MaterialPreset,
    softwareProfile?: LaserSoftwareProfile
  ): ValidationReport {
    const geometryValidation = this.validateGeometry(geometry);
    const materialValidation = this.validateMaterial(geometry.material, materialPreset);
    const exportValidation = this.validateExportOptions(options, geometry);
    const softwareValidation = this.validateSoftwareCompatibility(options, softwareProfile);
    const manufacturingValidation = this.validateManufacturing(geometry, options, materialPreset);

    const categories = {
      geometry: geometryValidation,
      material: materialValidation,
      export: exportValidation,
      software: softwareValidation,
      manufacturing: manufacturingValidation,
    };

    const totalIssues = Object.values(categories).reduce(
      (sum, category) => sum + category.issues.length,
      0
    );

    const criticalIssues = Object.values(categories).reduce(
      (sum, category) => sum + category.issues.filter(issue => issue.severity === 'critical').length,
      0
    );

    const avgScore = Object.values(categories).reduce(
      (sum, category) => sum + category.score,
      0
    ) / Object.keys(categories).length;

    const overallStatus = criticalIssues > 0 ? 'fail' :
                         totalIssues > 5 ? 'warning' : 'pass';

    return {
      overall: overallStatus,
      categories,
      summary: {
        totalIssues,
        criticalIssues,
        estimatedSuccess: Math.max(0, avgScore - (criticalIssues * 20)),
      },
    };
  }

  /**
   * Validate geometry for laser cutting
   */
  private validateGeometry(geometry: BoxGeometry): ValidationCategory {
    const issues: ValidationIssue[] = [];

    // Check for minimum dimensions
    for (const face of geometry.faces) {
      if (face.width < 5 || face.height < 5) {
        issues.push({
          type: 'warning',
          code: 'SMALL_PART',
          message: `Face ${face.id} is very small (${face.width}×${face.height}mm)`,
          description: 'Small parts may be difficult to handle and may not cut properly',
          suggestion: 'Consider increasing minimum part size to 10×10mm',
          affectedItems: [face.id],
          severity: 'medium',
        });
      }

      // Check for very large parts
      if (face.width > 500 || face.height > 500) {
        issues.push({
          type: 'warning',
          code: 'LARGE_PART',
          message: `Face ${face.id} is very large (${face.width}×${face.height}mm)`,
          description: 'Large parts may not fit on standard laser beds',
          suggestion: 'Consider splitting into smaller parts or check bed size compatibility',
          affectedItems: [face.id],
          severity: 'medium',
        });
      }

      // Check holes relative to face size
      for (const hole of face.holes) {
        if (hole.circle && hole.circle.radius * 2 > Math.min(face.width, face.height) * 0.8) {
          issues.push({
            type: 'error',
            code: 'HOLE_TOO_LARGE',
            message: `Hole ${hole.id} in face ${face.id} is too large relative to part size`,
            description: 'Large holes may weaken the part structure',
            suggestion: 'Reduce hole size or increase part dimensions',
            affectedItems: [face.id, hole.id],
            severity: 'high',
          });
        }
      }
    }

    // Check for duplicate faces
    const faceSignatures = new Map<string, string[]>();
    for (const face of geometry.faces) {
      const signature = `${face.width.toFixed(2)}×${face.height.toFixed(2)}`;
      if (!faceSignatures.has(signature)) {
        faceSignatures.set(signature, []);
      }
      faceSignatures.get(signature)!.push(face.id);
    }

    for (const [signature, faceIds] of faceSignatures) {
      if (faceIds.length > 2) {
        issues.push({
          type: 'info',
          code: 'DUPLICATE_FACES',
          message: `Multiple faces with same dimensions: ${signature}`,
          description: `${faceIds.length} faces have identical dimensions`,
          suggestion: 'Consider optimizing layout to group identical parts',
          affectedItems: faceIds,
          severity: 'low',
        });
      }
    }

    const score = Math.max(0, 100 - (issues.length * 10));
    const status = issues.some(i => i.type === 'error') ? 'fail' :
                  issues.some(i => i.type === 'warning') ? 'warning' : 'pass';

    return { status, issues, score };
  }

  /**
   * Validate material properties
   */
  private validateMaterial(
    material: MaterialGeometry,
    preset?: MaterialPreset
  ): ValidationCategory {
    const issues: ValidationIssue[] = [];

    // Basic material validation
    if (material.thickness <= 0) {
      issues.push({
        type: 'error',
        code: 'INVALID_THICKNESS',
        message: 'Material thickness must be positive',
        severity: 'critical',
      });
    }

    if (material.kerf < 0) {
      issues.push({
        type: 'error',
        code: 'INVALID_KERF',
        message: 'Kerf width cannot be negative',
        severity: 'critical',
      });
    }

    if (material.kerf > material.thickness) {
      issues.push({
        type: 'warning',
        code: 'KERF_LARGER_THAN_THICKNESS',
        message: `Kerf (${material.kerf}mm) is larger than thickness (${material.thickness}mm)`,
        description: 'This is unusual and may indicate incorrect settings',
        suggestion: 'Verify kerf and thickness values',
        severity: 'high',
      });
    }

    // Preset-specific validation
    if (preset) {
      if (Math.abs(material.thickness - preset.thickness) > 0.1) {
        issues.push({
          type: 'warning',
          code: 'THICKNESS_MISMATCH',
          message: `Material thickness (${material.thickness}mm) differs from preset (${preset.thickness}mm)`,
          suggestion: 'Verify material thickness or use correct preset',
          severity: 'medium',
        });
      }

      // Safety warnings
      if (preset.cuttingProfile.toxicity === 'high') {
        issues.push({
          type: 'warning',
          code: 'TOXIC_MATERIAL',
          message: 'Material produces toxic fumes when cut',
          description: 'Proper ventilation and safety equipment required',
          suggestion: 'Ensure adequate ventilation and use appropriate PPE',
          severity: 'high',
        });
      }

      if (preset.cuttingProfile.flamability === 'high') {
        issues.push({
          type: 'warning',
          code: 'FLAMMABLE_MATERIAL',
          message: 'Material is highly flammable',
          description: 'Risk of fire during cutting',
          suggestion: 'Monitor cutting process closely and have fire safety equipment ready',
          severity: 'high',
        });
      }
    }

    const score = Math.max(0, 100 - (issues.length * 15));
    const status = issues.some(i => i.type === 'error') ? 'fail' :
                  issues.some(i => i.severity === 'high') ? 'warning' : 'pass';

    return { status, issues, score };
  }

  /**
   * Validate export options
   */
  private validateExportOptions(
    options: ExportOptions,
    geometry: BoxGeometry
  ): ValidationCategory {
    const issues: ValidationIssue[] = [];

    // Check precision
    if (options.precision < 1 || options.precision > 6) {
      issues.push({
        type: 'warning',
        code: 'INVALID_PRECISION',
        message: `Precision ${options.precision} is outside recommended range (1-6)`,
        suggestion: 'Use precision between 2-4 for most applications',
        severity: 'low',
      });
    }

    // Check layer configuration
    if (options.separateLayers && options.layers.length === 0) {
      issues.push({
        type: 'error',
        code: 'NO_LAYERS',
        message: 'Layer separation enabled but no layers defined',
        severity: 'critical',
      });
    }

    // Check enabled layers
    const enabledLayers = options.layers.filter(layer => layer.enabled);
    if (enabledLayers.length === 0) {
      issues.push({
        type: 'error',
        code: 'NO_ENABLED_LAYERS',
        message: 'No layers are enabled for export',
        severity: 'critical',
      });
    }

    // Check for conflicting layer colors
    const colors = new Set<string>();
    const duplicateColors: string[] = [];
    for (const layer of enabledLayers) {
      if (colors.has(layer.color)) {
        duplicateColors.push(layer.color);
      }
      colors.add(layer.color);
    }

    if (duplicateColors.length > 0) {
      issues.push({
        type: 'warning',
        code: 'DUPLICATE_LAYER_COLORS',
        message: 'Multiple layers use the same color',
        description: 'May cause confusion in laser software',
        suggestion: 'Use unique colors for each layer type',
        severity: 'medium',
      });
    }

    // Check sheet size vs content
    if (options.sheetSize) {
      const bounds = this.calculateLayoutBounds(geometry, options.spacing);
      if (bounds.width > options.sheetSize.width || bounds.height > options.sheetSize.height) {
        issues.push({
          type: 'error',
          code: 'EXCEEDS_SHEET_SIZE',
          message: `Layout (${bounds.width.toFixed(1)}×${bounds.height.toFixed(1)}mm) exceeds sheet size (${options.sheetSize.width}×${options.sheetSize.height}mm)`,
          suggestion: 'Reduce part size, increase spacing, or use larger sheet',
          severity: 'high',
        });
      }
    }

    const score = Math.max(0, 100 - (issues.length * 12));
    const status = issues.some(i => i.type === 'error') ? 'fail' :
                  issues.some(i => i.severity === 'high') ? 'warning' : 'pass';

    return { status, issues, score };
  }

  /**
   * Validate software compatibility
   */
  private validateSoftwareCompatibility(
    options: ExportOptions,
    profile?: LaserSoftwareProfile
  ): ValidationCategory {
    const issues: ValidationIssue[] = [];

    if (!profile) {
      issues.push({
        type: 'info',
        code: 'NO_SOFTWARE_PROFILE',
        message: 'No laser software profile specified',
        description: 'Export may not be optimized for specific software',
        suggestion: 'Select target laser software for optimized export',
        severity: 'low',
      });

      return { status: 'pass', issues, score: 80 };
    }

    // Check format compatibility
    if (!profile.supportedFormats.includes(options.format.type)) {
      issues.push({
        type: 'error',
        code: 'UNSUPPORTED_FORMAT',
        message: `${profile.name} does not support ${options.format.type.toUpperCase()} format`,
        suggestion: `Use ${profile.preferredFormat.toUpperCase()} format instead`,
        severity: 'critical',
      });
    }

    // Check layer count
    if (options.layers.length > profile.maxLayers) {
      issues.push({
        type: 'error',
        code: 'TOO_MANY_LAYERS',
        message: `${options.layers.length} layers exceed ${profile.name} limit of ${profile.maxLayers}`,
        suggestion: 'Consolidate or reduce number of layers',
        severity: 'high',
      });
    }

    // Check feature support
    const enabledLayers = options.layers.filter(layer => layer.enabled);

    for (const layer of enabledLayers) {
      if (layer.power && !profile.supportsPowerSettings) {
        issues.push({
          type: 'warning',
          code: 'POWER_NOT_SUPPORTED',
          message: `${profile.name} does not support power settings`,
          description: `Layer "${layer.name}" power setting will be ignored`,
          severity: 'medium',
        });
      }

      if (layer.speed && !profile.supportsSpeedSettings) {
        issues.push({
          type: 'warning',
          code: 'SPEED_NOT_SUPPORTED',
          message: `${profile.name} does not support speed settings`,
          description: `Layer "${layer.name}" speed setting will be ignored`,
          severity: 'medium',
        });
      }
    }

    // Check color support
    if (!profile.supportsCustomColors) {
      const customColors = enabledLayers.filter(layer =>
        layer.color !== profile.defaultCutColor &&
        layer.color !== profile.defaultEngraveColor &&
        layer.color !== profile.defaultScoreColor
      );

      if (customColors.length > 0) {
        issues.push({
          type: 'warning',
          code: 'CUSTOM_COLORS_NOT_SUPPORTED',
          message: `${profile.name} does not support custom colors`,
          description: 'Layer colors will be converted to software defaults',
          severity: 'low',
        });
      }
    }

    const score = Math.max(0, 100 - (issues.length * 10));
    const status = issues.some(i => i.type === 'error') ? 'fail' :
                  issues.some(i => i.severity === 'high') ? 'warning' : 'pass';

    return { status, issues, score };
  }

  /**
   * Validate manufacturing feasibility
   */
  private validateManufacturing(
    geometry: BoxGeometry,
    options: ExportOptions,
    preset?: MaterialPreset
  ): ValidationCategory {
    const issues: ValidationIssue[] = [];

    // Check feature sizes vs material constraints
    for (const face of geometry.faces) {
      const minFeatureSize = geometry.material.minFeatureSize;

      // Check holes
      for (const hole of face.holes) {
        if (hole.circle && hole.circle.radius * 2 < minFeatureSize) {
          issues.push({
            type: 'error',
            code: 'FEATURE_TOO_SMALL',
            message: `Hole ${hole.id} diameter (${(hole.circle.radius * 2).toFixed(2)}mm) is below minimum feature size (${minFeatureSize}mm)`,
            suggestion: 'Increase hole size or use different material',
            affectedItems: [face.id, hole.id],
            severity: 'high',
          });
        }
      }

      // Check thin walls
      const wallThickness = Math.min(face.width, face.height);
      if (wallThickness < geometry.material.thickness * 2) {
        issues.push({
          type: 'warning',
          code: 'THIN_WALL',
          message: `Face ${face.id} has thin walls (${wallThickness.toFixed(2)}mm)`,
          description: 'Thin walls may be fragile or difficult to cut cleanly',
          suggestion: 'Consider increasing wall thickness',
          affectedItems: [face.id],
          severity: 'medium',
        });
      }
    }

    // Check joint compatibility
    let totalJointLength = 0;
    for (const face of geometry.faces) {
      for (const joint of face.joints) {
        if (joint.type === 'finger') {
          const edgeLength = joint.edge === 'top' || joint.edge === 'bottom' ? face.width : face.height;
          totalJointLength += edgeLength;
        }
      }
    }

    // Estimate cutting complexity
    const totalPerimeter = geometry.faces.reduce(
      (sum, face) => sum + 2 * (face.width + face.height),
      0
    );

    const holeCount = geometry.faces.reduce(
      (sum, face) => sum + face.holes.length,
      0
    );

    if (holeCount > 20) {
      issues.push({
        type: 'warning',
        code: 'MANY_HOLES',
        message: `Design has ${holeCount} holes`,
        description: 'Many holes increase cutting time and complexity',
        suggestion: 'Consider reducing number of holes if possible',
        severity: 'low',
      });
    }

    // Check material utilization
    if (options.sheetSize) {
      const bounds = this.calculateLayoutBounds(geometry, options.spacing);
      const layoutArea = bounds.width * bounds.height;
      const sheetArea = options.sheetSize.width * options.sheetSize.height;
      const utilization = (layoutArea / sheetArea) * 100;

      if (utilization < 30) {
        issues.push({
          type: 'info',
          code: 'LOW_MATERIAL_UTILIZATION',
          message: `Low material utilization: ${utilization.toFixed(1)}%`,
          description: 'Consider optimizing layout or adding more parts',
          suggestion: 'Rearrange parts or add additional components to improve efficiency',
          severity: 'low',
        });
      }
    }

    // Assembly complexity
    const uniqueFaceTypes = new Set(geometry.faces.map(face => face.type));
    if (uniqueFaceTypes.size > 6) {
      issues.push({
        type: 'info',
        code: 'COMPLEX_ASSEMBLY',
        message: 'Design has many different face types',
        description: 'Complex assemblies may be challenging to put together',
        suggestion: 'Consider adding assembly guides or instructions',
        severity: 'low',
      });
    }

    const score = Math.max(0, 100 - (issues.length * 8));
    const status = issues.some(i => i.type === 'error') ? 'fail' :
                  issues.some(i => i.severity === 'high') ? 'warning' : 'pass';

    return { status, issues, score };
  }

  /**
   * Calculate layout bounds
   */
  private calculateLayoutBounds(geometry: BoxGeometry, spacing: number): { width: number; height: number } {
    let totalWidth = 0;
    let maxHeight = 0;

    for (const face of geometry.faces) {
      totalWidth += face.width + spacing;
      maxHeight = Math.max(maxHeight, face.height);
    }

    if (totalWidth > 0) {
      totalWidth -= spacing; // Remove trailing spacing
    }

    return { width: totalWidth, height: maxHeight };
  }

  /**
   * Generate optimization recommendations
   */
  generateOptimizations(
    geometry: BoxGeometry,
    options: ExportOptions,
    exportResult?: ExportResult
  ): OptimizationReport {
    const currentFileSize = exportResult?.metadata.fileSize || 0;
    const currentCuttingTime = geometry.estimatedCutTime;

    // Calculate optimized values
    const optimizedFileSize = this.estimateOptimizedFileSize(currentFileSize, options);
    const optimizedCuttingTime = this.estimateOptimizedCuttingTime(currentCuttingTime, geometry, options);

    // Material usage analysis
    const materialAnalysis = this.analyzeMaterialUsage(geometry, options);

    // Quality score
    const qualityScore = this.calculateQualityScore(geometry, options);

    return {
      fileSize: {
        current: currentFileSize,
        optimized: optimizedFileSize,
        savings: currentFileSize > 0 ? ((currentFileSize - optimizedFileSize) / currentFileSize) * 100 : 0,
      },
      cuttingTime: {
        current: currentCuttingTime,
        optimized: optimizedCuttingTime,
        savings: ((currentCuttingTime - optimizedCuttingTime) / currentCuttingTime) * 100,
      },
      materialUsage: materialAnalysis,
      quality: {
        score: qualityScore,
        improvements: this.generateQualityImprovements(geometry, options),
      },
    };
  }

  /**
   * Estimate optimized file size
   */
  private estimateOptimizedFileSize(currentSize: number, options: ExportOptions): number {
    let optimization = 1.0;

    // Precision optimization
    if (options.precision > 3) {
      optimization *= 0.8; // Reducing precision saves space
    }

    // Format optimization
    if (options.format.type === 'svg') {
      optimization *= 0.9; // SVG can be optimized
    }

    return Math.round(currentSize * optimization);
  }

  /**
   * Estimate optimized cutting time
   */
  private estimateOptimizedCuttingTime(
    currentTime: number,
    geometry: BoxGeometry,
    options: ExportOptions
  ): number {
    let optimization = 1.0;

    // Layer optimization
    if (options.separateLayers && options.optimizeForSpeed) {
      optimization *= 0.85; // Layer optimization saves time
    }

    // Path optimization
    const hasComplexPaths = geometry.faces.some(face =>
      face.engravings.length > 0 || face.holes.length > 3
    );

    if (!hasComplexPaths) {
      optimization *= 0.9; // Simple geometries cut faster
    }

    return currentTime * optimization;
  }

  /**
   * Analyze material usage
   */
  private analyzeMaterialUsage(
    geometry: BoxGeometry,
    options: ExportOptions
  ): OptimizationReport['materialUsage'] {
    const partArea = geometry.faces.reduce(
      (sum, face) => sum + (face.width * face.height),
      0
    );

    let sheetArea = 0;
    let utilization = 0;

    if (options.sheetSize) {
      sheetArea = options.sheetSize.width * options.sheetSize.height;
      const bounds = this.calculateLayoutBounds(geometry, options.spacing);
      const layoutArea = bounds.width * bounds.height;
      utilization = (partArea / layoutArea) * 100;
    }

    const waste = sheetArea - partArea;

    const suggestions: string[] = [];

    if (utilization < 50) {
      suggestions.push('Consider tighter part nesting to improve material utilization');
    }

    if (options.spacing > 5) {
      suggestions.push('Reduce spacing between parts to save material');
    }

    if (geometry.faces.length < 10 && utilization < 70) {
      suggestions.push('Add more parts to the same layout to improve efficiency');
    }

    return {
      utilization,
      waste,
      suggestions,
    };
  }

  /**
   * Calculate overall quality score
   */
  private calculateQualityScore(geometry: BoxGeometry, options: ExportOptions): number {
    let score = 100;

    // Geometry quality factors
    const avgFaceSize = geometry.faces.reduce(
      (sum, face) => sum + (face.width * face.height),
      0
    ) / geometry.faces.length;

    if (avgFaceSize < 100) score -= 10; // Very small parts
    if (avgFaceSize > 10000) score -= 5; // Very large parts

    // Material compatibility
    const hasSmallFeatures = geometry.faces.some(face =>
      face.holes.some(hole =>
        hole.circle && hole.circle.radius * 2 < geometry.material.minFeatureSize
      )
    );

    if (hasSmallFeatures) score -= 20;

    // Export quality
    if (options.precision < 2) score -= 10;
    if (options.precision > 4) score -= 5;

    if (!options.applyKerf) score -= 15;

    return Math.max(0, score);
  }

  /**
   * Generate quality improvement suggestions
   */
  private generateQualityImprovements(
    geometry: BoxGeometry,
    options: ExportOptions
  ): string[] {
    const improvements: string[] = [];

    if (!options.applyKerf) {
      improvements.push('Enable kerf compensation for better fit');
    }

    if (options.precision < 2) {
      improvements.push('Increase precision for better accuracy');
    }

    if (!options.separateLayers) {
      improvements.push('Enable layer separation for better laser software compatibility');
    }

    const hasComplexGeometry = geometry.faces.some(face =>
      face.holes.length > 5 || face.engravings.length > 2
    );

    if (hasComplexGeometry) {
      improvements.push('Consider simplifying complex geometry for easier cutting');
    }

    if (geometry.faces.length > 20) {
      improvements.push('Consider splitting large designs into multiple files');
    }

    return improvements;
  }
}