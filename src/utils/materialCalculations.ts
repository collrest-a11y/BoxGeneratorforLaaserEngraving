/**
 * Material thickness and kerf compensation mathematics
 * Based on Boxes.py burn correction and material handling algorithms
 */

import type {
  MaterialGeometry,
  Point2D,
  Vector2D,
  GeometryResult,
  GeometryError,
} from '@/types/geometry';
import { Point, Vector, PolygonGeometry } from './geometry';

/**
 * Material calculation utilities
 */
export class MaterialCalculations {
  /**
   * Calculate kerf compensation value
   * Based on Boxes.py burn correction methodology
   */
  static calculateKerfCompensation(
    kerfWidth: number,
    materialThickness: number,
    cutQuality: 'rough' | 'standard' | 'fine' = 'standard'
  ): number {
    // Base kerf compensation is half the kerf width
    let compensation = kerfWidth / 2;

    // Adjust based on cut quality
    switch (cutQuality) {
      case 'rough':
        compensation *= 1.2; // More compensation for rough cuts
        break;
      case 'fine':
        compensation *= 0.8; // Less compensation for fine cuts
        break;
      default:
        // Standard - no adjustment
        break;
    }

    // Minimum compensation should not be less than 0.01mm
    return Math.max(compensation, 0.01);
  }

  /**
   * Calculate material burn correction
   * Accounts for laser beam physics and material properties
   */
  static calculateBurnCorrection(
    material: MaterialGeometry,
    laserPower: number = 100,
    cuttingSpeed: number = 100
  ): number {
    let burnFactor = 1.0;

    // Adjust based on laser settings
    // Higher power increases burn, higher speed decreases burn
    burnFactor *= (laserPower / 100) * (100 / cuttingSpeed);

    // Apply to base kerf compensation
    return material.kerf * burnFactor;
  }

  /**
   * Validate material constraints for laser cutting
   */
  static validateMaterialConstraints(
    material: MaterialGeometry,
    featureSize: number
  ): GeometryResult<boolean> {
    const warnings: string[] = [];
    const errors: GeometryError[] = [];

    // Check minimum feature size
    if (featureSize < material.minFeatureSize) {
      errors.push({
        type: 'constraint',
        message: `Feature size ${featureSize}mm is below minimum ${material.minFeatureSize}mm for this material`,
        code: 'FEATURE_TOO_SMALL',
        context: { featureSize, minFeatureSize: material.minFeatureSize },
      });
    }

    // Check relative to material thickness
    if (featureSize < material.thickness * 0.5) {
      warnings.push(
        `Feature size ${featureSize}mm is less than half material thickness (${material.thickness}mm). This may cause weak joints.`
      );
    }

    // Check kerf compensation vs feature size
    if (material.burn * 2 >= featureSize) {
      errors.push({
        type: 'constraint',
        message: `Kerf compensation (${material.burn * 2}mm) is larger than feature size (${featureSize}mm)`,
        code: 'KERF_TOO_LARGE',
        context: { kerfCompensation: material.burn * 2, featureSize },
      });
    }

    return {
      success: errors.length === 0,
      data: errors.length === 0,
      error: errors[0],
      warnings,
    };
  }

  /**
   * Calculate adjusted dimensions for material thickness
   * Accounts for how thickness affects joint calculations
   */
  static adjustForThickness(
    nominalDimension: number,
    material: MaterialGeometry,
    jointType: 'inside' | 'outside' | 'centered' = 'inside'
  ): number {
    switch (jointType) {
      case 'inside':
        // Inside dimension - subtract material thickness
        return nominalDimension - material.thickness;
      case 'outside':
        // Outside dimension - add material thickness
        return nominalDimension + material.thickness;
      case 'centered':
        // Centered - no adjustment needed
        return nominalDimension;
      default:
        return nominalDimension;
    }
  }

  /**
   * Calculate thickness-dependent joint spacing
   * Based on Boxes.py finger joint scaling
   */
  static calculateThicknessScaledSpacing(
    baseSpacing: number,
    materialThickness: number,
    referenceThickness: number = 3.0
  ): number {
    // Scale spacing proportionally with thickness
    // This maintains visual proportions across different material thicknesses
    const scaleFactor = materialThickness / referenceThickness;
    return baseSpacing * scaleFactor;
  }

  /**
   * Calculate optimal finger joint dimensions for material
   * Based on Boxes.py finger joint calculations
   */
  static calculateFingerJointDimensions(
    edgeLength: number,
    material: MaterialGeometry,
    fingerRatio: number = 1.0, // Finger to space ratio
    minFingers: number = 2
  ): GeometryResult<{
    fingerCount: number;
    fingerWidth: number;
    spaceWidth: number;
    totalUsedLength: number;
    remainingLength: number;
  }> {
    try {
      // Base finger width scaled to material thickness
      const baseFingerWidth = this.calculateThicknessScaledSpacing(
        material.thickness * 2,
        material.thickness
      );

      // Calculate space width based on finger ratio
      const spaceWidth = baseFingerWidth / fingerRatio;

      // Calculate how many fingers fit
      const fingerPairWidth = baseFingerWidth + spaceWidth;
      let fingerCount = Math.floor((edgeLength + spaceWidth) / fingerPairWidth);

      // Ensure minimum finger count
      fingerCount = Math.max(fingerCount, minFingers);

      // Adjust finger width to fit exactly
      const adjustedFingerWidth = (edgeLength - (fingerCount - 1) * spaceWidth) / fingerCount;

      // Validate adjusted dimensions
      const validation = this.validateMaterialConstraints(material, adjustedFingerWidth);
      if (!validation.success) {
        return validation as GeometryResult<any>;
      }

      const totalUsedLength = fingerCount * adjustedFingerWidth + (fingerCount - 1) * spaceWidth;
      const remainingLength = edgeLength - totalUsedLength;

      return {
        success: true,
        data: {
          fingerCount,
          fingerWidth: adjustedFingerWidth,
          spaceWidth,
          totalUsedLength,
          remainingLength,
        },
        warnings: validation.warnings,
      };
    } catch (error) {
      return {
        success: false,
        error: {
          type: 'calculation',
          message: `Failed to calculate finger joint dimensions: ${error}`,
          code: 'FINGER_CALCULATION_FAILED',
        },
        warnings: [],
      };
    }
  }

  /**
   * Apply kerf compensation to a point array (polygon outline)
   */
  static applyKerfToPoints(
    points: Point2D[],
    material: MaterialGeometry,
    inward: boolean = true
  ): GeometryResult<Point2D[]> {
    try {
      if (points.length < 3) {
        return {
          success: false,
          error: {
            type: 'validation',
            message: 'Need at least 3 points to apply kerf compensation',
            code: 'INSUFFICIENT_POINTS',
          },
          warnings: [],
        };
      }

      const polygon = PolygonGeometry.fromPoints(points);
      const offset = inward ? -material.burn : material.burn;
      const compensated = polygon.offset(offset);

      return {
        success: true,
        data: compensated.points.map(p => p.toPoint2D()),
        warnings: [],
      };
    } catch (error) {
      return {
        success: false,
        error: {
          type: 'calculation',
          message: `Failed to apply kerf compensation: ${error}`,
          code: 'KERF_APPLICATION_FAILED',
        },
        warnings: [],
      };
    }
  }

  /**
   * Calculate offset for parallel line at given distance
   * Used for kerf compensation on straight edges
   */
  static calculateParallelOffset(
    startPoint: Point2D,
    endPoint: Point2D,
    offsetDistance: number,
    leftSide: boolean = true
  ): { start: Point2D; end: Point2D } {
    const edge = Vector.fromPoints(startPoint, endPoint);
    const normal = edge.normalize().perpendicular();
    const offset = normal.scale(leftSide ? offsetDistance : -offsetDistance);

    return {
      start: Point.from(startPoint).add(offset).toPoint2D(),
      end: Point.from(endPoint).add(offset).toPoint2D(),
    };
  }

  /**
   * Calculate corner offset for two intersecting edges
   * Handles kerf compensation at corners
   */
  static calculateCornerOffset(
    prevPoint: Point2D,
    currentPoint: Point2D,
    nextPoint: Point2D,
    offsetDistance: number
  ): Point2D {
    const edge1 = Vector.fromPoints(currentPoint, prevPoint).normalize();
    const edge2 = Vector.fromPoints(currentPoint, nextPoint).normalize();

    // Calculate bisector
    const bisector = edge1.add(edge2).normalize();

    // Calculate angle between edges
    const cosAngle = edge1.dot(edge2);
    const angle = Math.acos(Math.max(-1, Math.min(1, cosAngle)));

    // Calculate offset distance along bisector
    let offsetDist = offsetDistance;
    if (Math.sin(angle / 2) !== 0) {
      offsetDist = offsetDistance / Math.sin(angle / 2);
    }

    // Apply offset
    return Point.from(currentPoint).add(bisector.scale(offsetDist)).toPoint2D();
  }

  /**
   * Calculate material utilization metrics
   */
  static calculateMaterialUtilization(
    partAreas: number[],
    sheetWidth: number,
    sheetHeight: number,
    material: MaterialGeometry
  ): {
    totalPartArea: number;
    sheetArea: number;
    utilizationPercentage: number;
    wasteArea: number;
    estimatedCost: number;
  } {
    const totalPartArea = partAreas.reduce((sum, area) => sum + area, 0);
    const sheetArea = sheetWidth * sheetHeight;
    const utilizationPercentage = (totalPartArea / sheetArea) * 100;
    const wasteArea = sheetArea - totalPartArea;

    // Simple cost estimation (would need actual material pricing)
    const costPerSquareMm = 0.001; // Example cost
    const estimatedCost = sheetArea * costPerSquareMm;

    return {
      totalPartArea,
      sheetArea,
      utilizationPercentage,
      wasteArea,
      estimatedCost,
    };
  }

  /**
   * Validate joint clearance with material properties
   */
  static validateJointClearance(
    jointGap: number,
    material: MaterialGeometry,
    assemblyTolerance: 'tight' | 'normal' | 'loose' = 'normal'
  ): GeometryResult<boolean> {
    const warnings: string[] = [];

    // Define tolerance ranges
    const tolerances = {
      tight: { min: 0.0, max: 0.1 },
      normal: { min: 0.1, max: 0.3 },
      loose: { min: 0.3, max: 0.8 },
    };

    const tolerance = tolerances[assemblyTolerance];

    if (jointGap < tolerance.min) {
      warnings.push(`Joint gap ${jointGap}mm may be too tight for ${assemblyTolerance} assembly`);
    }

    if (jointGap > tolerance.max) {
      warnings.push(`Joint gap ${jointGap}mm may be too loose for ${assemblyTolerance} assembly`);
    }

    // Check relative to kerf
    if (jointGap < material.burn) {
      return {
        success: false,
        error: {
          type: 'constraint',
          message: `Joint gap ${jointGap}mm is smaller than kerf compensation ${material.burn}mm`,
          code: 'GAP_TOO_SMALL',
        },
        warnings,
      };
    }

    return {
      success: true,
      data: true,
      warnings,
    };
  }
}

/**
 * Specialized calculations for different material types
 */
export class MaterialTypeCalculations {
  /**
   * Get recommended settings for material type
   */
  static getRecommendedSettings(materialType: string, thickness: number): Partial<MaterialGeometry> {
    const settings: Record<string, (thickness: number) => Partial<MaterialGeometry>> = {
      plywood: (t) => ({
        kerf: Math.max(0.1, t * 0.03),
        minFeatureSize: Math.max(1.0, t * 0.3),
        burn: Math.max(0.05, t * 0.015),
      }),
      acrylic: (t) => ({
        kerf: Math.max(0.15, t * 0.05),
        minFeatureSize: Math.max(0.8, t * 0.25),
        burn: Math.max(0.075, t * 0.025),
      }),
      mdf: (t) => ({
        kerf: Math.max(0.08, t * 0.025),
        minFeatureSize: Math.max(1.2, t * 0.4),
        burn: Math.max(0.04, t * 0.0125),
      }),
      cardboard: (t) => ({
        kerf: Math.max(0.05, t * 0.02),
        minFeatureSize: Math.max(0.5, t * 0.2),
        burn: Math.max(0.025, t * 0.01),
      }),
    };

    const calculator = settings[materialType.toLowerCase()];
    return calculator ? calculator(thickness) : {
      kerf: thickness * 0.03,
      minFeatureSize: thickness * 0.3,
      burn: thickness * 0.015,
    };
  }

  /**
   * Calculate material-specific joint adjustments
   */
  static calculateMaterialAdjustments(
    materialType: string,
    nominalDimensions: { width: number; height: number; depth: number },
    thickness: number
  ): { width: number; height: number; depth: number } {
    // Different materials require different adjustments
    const adjustmentFactors: Record<string, number> = {
      plywood: 0.98, // Slight shrinkage
      acrylic: 1.0, // No adjustment
      mdf: 0.97, // More shrinkage
      cardboard: 0.99, // Minimal shrinkage
    };

    const factor = adjustmentFactors[materialType.toLowerCase()] || 1.0;

    return {
      width: nominalDimensions.width * factor,
      height: nominalDimensions.height * factor,
      depth: nominalDimensions.depth * factor,
    };
  }
}

/**
 * Quality control calculations for material processing
 */
export class QualityControlCalculations {
  /**
   * Calculate cut quality metrics
   */
  static calculateCutQuality(
    material: MaterialGeometry,
    laserSettings: {
      power: number;
      speed: number;
      passes: number;
    }
  ): {
    expectedKerf: number;
    expectedBurn: number;
    qualityScore: number;
    recommendations: string[];
  } {
    const { power, speed, passes } = laserSettings;
    const recommendations: string[] = [];

    // Calculate expected kerf based on settings
    let expectedKerf = material.kerf;
    if (power > 80) {
      expectedKerf *= 1.2;
      recommendations.push('High power may increase kerf width');
    }
    if (speed < 50) {
      expectedKerf *= 1.1;
      recommendations.push('Low speed may increase burn');
    }

    // Calculate expected burn
    const expectedBurn = expectedKerf / 2;

    // Quality score (0-100)
    let qualityScore = 100;
    if (power > 90) qualityScore -= 10;
    if (speed < 30) qualityScore -= 15;
    if (passes > 1) qualityScore -= 5 * (passes - 1);

    qualityScore = Math.max(0, Math.min(100, qualityScore));

    return {
      expectedKerf,
      expectedBurn,
      qualityScore,
      recommendations,
    };
  }

  /**
   * Estimate cutting time for geometry
   */
  static estimateCuttingTime(
    perimeter: number,
    area: number,
    material: MaterialGeometry,
    cuttingSpeed: number = 100 // mm/min
  ): {
    cuttingTime: number; // minutes
    pierceTime: number; // minutes
    totalTime: number; // minutes
  } {
    // Cutting time based on perimeter
    const cuttingTime = perimeter / cuttingSpeed;

    // Pierce time (estimated 2 seconds per pierce point)
    const pierceCount = Math.ceil(perimeter / 100); // Estimate pierce points
    const pierceTime = (pierceCount * 2) / 60; // Convert to minutes

    return {
      cuttingTime,
      pierceTime,
      totalTime: cuttingTime + pierceTime,
    };
  }
}