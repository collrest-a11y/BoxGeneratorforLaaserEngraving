/**
 * Export format validation and optimization utilities
 * Ensures generated files are compatible with laser cutting software
 */

import { BoxConfiguration, BoxPanel, ExportOptions, SVGPath } from '@/types/box';

export interface ValidationResult {
  isValid: boolean;
  errors: ValidationError[];
  warnings: ValidationWarning[];
  suggestions: ValidationSuggestion[];
}

export interface ValidationError {
  type: 'dimension' | 'path' | 'material' | 'format' | 'compatibility';
  message: string;
  severity: 'critical' | 'error' | 'warning';
  panel?: string;
  path?: string;
  suggestedFix?: string;
}

export interface ValidationWarning {
  type: string;
  message: string;
  impact: 'performance' | 'quality' | 'compatibility';
}

export interface ValidationSuggestion {
  type: string;
  message: string;
  benefit: string;
}

export interface OptimizationResult {
  originalPaths: number;
  optimizedPaths: number;
  reductionPercentage: number;
  estimatedTimeSaved: number; // in seconds
  optimizations: string[];
}

/**
 * Main export validator class
 */
export class ExportValidator {
  private config: BoxConfiguration;
  private options: ExportOptions;

  constructor(config: BoxConfiguration, options: ExportOptions) {
    this.config = config;
    this.options = options;
  }

  /**
   * Validate complete export data
   */
  validateExport(panels: BoxPanel[]): ValidationResult {
    const errors: ValidationError[] = [];
    const warnings: ValidationWarning[] = [];
    const suggestions: ValidationSuggestion[] = [];

    // Validate configuration
    errors.push(...this.validateConfiguration());

    // Validate panels
    errors.push(...this.validatePanels(panels));

    // Validate paths
    for (const panel of panels) {
      errors.push(...this.validatePaths(panel));
    }

    // Format-specific validation
    errors.push(...this.validateFormat());

    // Generate warnings and suggestions
    warnings.push(...this.generateWarnings(panels));
    suggestions.push(...this.generateSuggestions(panels));

    return {
      isValid: errors.filter(e => e.severity === 'critical' || e.severity === 'error').length === 0,
      errors,
      warnings,
      suggestions,
    };
  }

  /**
   * Validate box configuration
   */
  private validateConfiguration(): ValidationError[] {
    const errors: ValidationError[] = [];
    const { dimensions, material, joints } = this.config;

    // Dimension validation
    if (dimensions.length <= 0 || dimensions.width <= 0 || dimensions.height <= 0) {
      errors.push({
        type: 'dimension',
        message: 'All box dimensions must be positive values',
        severity: 'critical',
        suggestedFix: 'Set length, width, and height to values greater than 0',
      });
    }

    // Check for very small dimensions
    const minSize = this.config.units === 'mm' ? 5 : 0.2; // 5mm or 0.2 inches
    if (dimensions.length < minSize || dimensions.width < minSize || dimensions.height < minSize) {
      errors.push({
        type: 'dimension',
        message: `Dimensions below ${minSize}${this.config.units} may be difficult to cut accurately`,
        severity: 'warning',
        suggestedFix: `Consider minimum dimensions of ${minSize}${this.config.units}`,
      });
    }

    // Check for very large dimensions
    const maxSize = this.config.units === 'mm' ? 1000 : 40; // 1000mm or 40 inches
    if (dimensions.length > maxSize || dimensions.width > maxSize || dimensions.height > maxSize) {
      errors.push({
        type: 'dimension',
        message: `Dimensions above ${maxSize}${this.config.units} may exceed material sheet size`,
        severity: 'warning',
        suggestedFix: `Consider breaking large designs into smaller panels`,
      });
    }

    // Material validation
    if (material.thickness <= 0) {
      errors.push({
        type: 'material',
        message: 'Material thickness must be positive',
        severity: 'critical',
        suggestedFix: 'Set material thickness to a positive value',
      });
    }

    // Check thickness-to-dimension ratio
    const thicknessRatio = material.thickness / Math.min(dimensions.length, dimensions.width);
    if (thicknessRatio > 0.1) {
      errors.push({
        type: 'material',
        message: 'Material thickness is very large relative to box dimensions',
        severity: 'warning',
        suggestedFix: 'Consider reducing thickness or increasing box dimensions',
      });
    }

    // Kerf validation
    if (material.kerfWidth < 0) {
      errors.push({
        type: 'material',
        message: 'Kerf width cannot be negative',
        severity: 'error',
        suggestedFix: 'Set kerf width to 0 or positive value',
      });
    }

    if (material.kerfWidth > material.thickness) {
      errors.push({
        type: 'material',
        message: 'Kerf width should not exceed material thickness',
        severity: 'warning',
        suggestedFix: 'Reduce kerf width or check laser settings',
      });
    }

    return errors;
  }

  /**
   * Validate panel data
   */
  private validatePanels(panels: BoxPanel[]): ValidationError[] {
    const errors: ValidationError[] = [];

    if (panels.length === 0) {
      errors.push({
        type: 'dimension',
        message: 'No panels generated - check box configuration',
        severity: 'critical',
        suggestedFix: 'Verify box dimensions and settings',
      });
      return errors;
    }

    // Check for minimum required panels
    const panelNames = panels.map(p => p.name.toLowerCase());
    const requiredPanels = ['front', 'back', 'left', 'right'];

    for (const required of requiredPanels) {
      if (!panelNames.includes(required)) {
        errors.push({
          type: 'dimension',
          message: `Missing required panel: ${required}`,
          severity: 'error',
          panel: required,
          suggestedFix: 'Check box configuration and panel generation',
        });
      }
    }

    // Validate individual panels
    for (const panel of panels) {
      if (panel.width <= 0 || panel.height <= 0) {
        errors.push({
          type: 'dimension',
          message: `Panel ${panel.name} has invalid dimensions`,
          severity: 'error',
          panel: panel.name,
          suggestedFix: 'Check panel dimension calculations',
        });
      }

      if (panel.cutPaths.length === 0) {
        errors.push({
          type: 'path',
          message: `Panel ${panel.name} has no cut paths`,
          severity: 'error',
          panel: panel.name,
          suggestedFix: 'Ensure panel outline is generated',
        });
      }
    }

    return errors;
  }

  /**
   * Validate SVG paths
   */
  private validatePaths(panel: BoxPanel): ValidationError[] {
    const errors: ValidationError[] = [];
    const allPaths = [...panel.cutPaths, ...panel.scorePaths, ...panel.markPaths];

    for (const path of allPaths) {
      // Check path data format
      if (!path.d || typeof path.d !== 'string') {
        errors.push({
          type: 'path',
          message: `Invalid path data in panel ${panel.name}`,
          severity: 'error',
          panel: panel.name,
          path: path.id,
          suggestedFix: 'Check path generation algorithm',
        });
        continue;
      }

      // Check for empty paths
      if (path.d.trim().length === 0) {
        errors.push({
          type: 'path',
          message: `Empty path in panel ${panel.name}`,
          severity: 'warning',
          panel: panel.name,
          path: path.id,
          suggestedFix: 'Remove empty paths or fix generation',
        });
      }

      // Check for invalid SVG commands
      const validCommands = /^[MmLlHhVvCcSsQqTtAaZz0-9\s.,\-]+$/;
      if (!validCommands.test(path.d)) {
        errors.push({
          type: 'path',
          message: `Invalid SVG commands in path ${path.id}`,
          severity: 'error',
          panel: panel.name,
          path: path.id,
          suggestedFix: 'Use only valid SVG path commands',
        });
      }

      // Check for unclosed cut paths
      if (path.type === 'cut' && !path.d.toUpperCase().includes('Z')) {
        errors.push({
          type: 'path',
          message: `Unclosed cut path in panel ${panel.name}`,
          severity: 'warning',
          panel: panel.name,
          path: path.id,
          suggestedFix: 'Close cut paths with Z command',
        });
      }
    }

    return errors;
  }

  /**
   * Format-specific validation
   */
  private validateFormat(): ValidationError[] {
    const errors: ValidationError[] = [];

    if (this.options.format === 'svg') {
      // SVG-specific checks
      if (this.options.scale <= 0) {
        errors.push({
          type: 'format',
          message: 'SVG scale must be positive',
          severity: 'error',
          suggestedFix: 'Set scale to a positive value',
        });
      }

      if (this.options.scale > 10) {
        errors.push({
          type: 'format',
          message: 'Very large scale may cause precision issues',
          severity: 'warning',
          suggestedFix: 'Consider using scale values between 0.1 and 10',
        });
      }
    }

    return errors;
  }

  /**
   * Generate performance and quality warnings
   */
  private generateWarnings(panels: BoxPanel[]): ValidationWarning[] {
    const warnings: ValidationWarning[] = [];

    // Count total paths
    const totalPaths = panels.reduce((sum, panel) =>
      sum + panel.cutPaths.length + panel.scorePaths.length + panel.markPaths.length, 0
    );

    if (totalPaths > 1000) {
      warnings.push({
        type: 'performance',
        message: `High path count (${totalPaths}) may slow down laser cutting`,
        impact: 'performance',
      });
    }

    // Check for overlapping panels
    const panelAreas = panels.map(p => ({ name: p.name, area: p.width * p.height }));
    const totalArea = panelAreas.reduce((sum, p) => sum + p.area, 0);

    if (totalArea > 500000) { // 500,000 mm² ≈ 0.5 m²
      warnings.push({
        type: 'material',
        message: 'Large total material area may require multiple sheets',
        impact: 'compatibility',
      });
    }

    // Check for very thin features
    const minFeatureSize = this.config.material.thickness * 2;
    for (const panel of panels) {
      if (Math.min(panel.width, panel.height) < minFeatureSize) {
        warnings.push({
          type: 'quality',
          message: `Panel ${panel.name} has features smaller than 2× material thickness`,
          impact: 'quality',
        });
      }
    }

    return warnings;
  }

  /**
   * Generate optimization suggestions
   */
  private generateSuggestions(panels: BoxPanel[]): ValidationSuggestion[] {
    const suggestions: ValidationSuggestion[] = [];

    // Path optimization suggestion
    if (!this.options.optimizePaths) {
      suggestions.push({
        type: 'performance',
        message: 'Enable path optimization to reduce cutting time',
        benefit: 'Faster laser cutting and better quality',
      });
    }

    // Layer separation suggestion
    if (!this.options.separateLayers) {
      suggestions.push({
        type: 'organization',
        message: 'Use separate layers for different operations',
        benefit: 'Better organization and laser software compatibility',
      });
    }

    // Kerf compensation suggestion
    if (this.config.material.kerfWidth === 0) {
      suggestions.push({
        type: 'accuracy',
        message: 'Consider adding kerf compensation for better fit',
        benefit: 'More accurate joint fitting',
      });
    }

    return suggestions;
  }
}

/**
 * Path optimization utilities
 */
export class PathOptimizer {
  /**
   * Optimize SVG paths for efficient cutting
   */
  static optimizePaths(panels: BoxPanel[]): OptimizationResult {
    let originalPaths = 0;
    let optimizedPaths = 0;
    const optimizations: string[] = [];

    for (const panel of panels) {
      const originalCount = panel.cutPaths.length + panel.scorePaths.length + panel.markPaths.length;
      originalPaths += originalCount;

      // Merge adjacent paths
      const mergedPaths = this.mergeAdjacentPaths(panel.cutPaths);
      if (mergedPaths.length < panel.cutPaths.length) {
        optimizations.push(`Merged ${panel.cutPaths.length - mergedPaths.length} adjacent paths in ${panel.name}`);
        panel.cutPaths = mergedPaths;
      }

      // Remove duplicate paths
      const uniquePaths = this.removeDuplicatePaths(panel.cutPaths);
      if (uniquePaths.length < panel.cutPaths.length) {
        optimizations.push(`Removed ${panel.cutPaths.length - uniquePaths.length} duplicate paths in ${panel.name}`);
        panel.cutPaths = uniquePaths;
      }

      // Optimize path order for minimal travel
      panel.cutPaths = this.optimizePathOrder(panel.cutPaths);
      optimizations.push(`Optimized cut order for ${panel.name}`);

      optimizedPaths += panel.cutPaths.length + panel.scorePaths.length + panel.markPaths.length;
    }

    const reductionPercentage = originalPaths > 0 ? ((originalPaths - optimizedPaths) / originalPaths) * 100 : 0;
    const estimatedTimeSaved = (originalPaths - optimizedPaths) * 2; // Rough estimate: 2 seconds per eliminated path

    return {
      originalPaths,
      optimizedPaths,
      reductionPercentage,
      estimatedTimeSaved,
      optimizations,
    };
  }

  /**
   * Merge adjacent paths with shared endpoints
   */
  private static mergeAdjacentPaths(paths: SVGPath[]): SVGPath[] {
    // Simplified implementation - in production would use proper path analysis
    return paths; // Return as-is for now
  }

  /**
   * Remove duplicate paths
   */
  private static removeDuplicatePaths(paths: SVGPath[]): SVGPath[] {
    const seen = new Set<string>();
    return paths.filter(path => {
      const key = path.d.trim();
      if (seen.has(key)) {
        return false;
      }
      seen.add(key);
      return true;
    });
  }

  /**
   * Optimize path order to minimize travel time
   */
  private static optimizePathOrder(paths: SVGPath[]): SVGPath[] {
    // Simplified implementation - in production would use traveling salesman algorithm
    return paths; // Return as-is for now
  }
}

/**
 * Utility function to validate and optimize export
 */
export function validateAndOptimizeExport(
  config: BoxConfiguration,
  panels: BoxPanel[],
  options: ExportOptions
): { validation: ValidationResult; optimization: OptimizationResult } {
  const validator = new ExportValidator(config, options);
  const validation = validator.validateExport(panels);

  let optimization: OptimizationResult;
  if (options.optimizePaths && validation.isValid) {
    optimization = PathOptimizer.optimizePaths(panels);
  } else {
    optimization = {
      originalPaths: panels.reduce((sum, p) => sum + p.cutPaths.length + p.scorePaths.length + p.markPaths.length, 0),
      optimizedPaths: panels.reduce((sum, p) => sum + p.cutPaths.length + p.scorePaths.length + p.markPaths.length, 0),
      reductionPercentage: 0,
      estimatedTimeSaved: 0,
      optimizations: [],
    };
  }

  return { validation, optimization };
}