/**
 * Comprehensive tests for material calculations
 */

import { describe, it, expect } from 'vitest';
import { MaterialCalculations, MaterialTypeCalculations, QualityControlCalculations } from '../materialCalculations';
import type { MaterialGeometry } from '@/types/geometry';

describe('MaterialCalculations', () => {
  const testMaterial: MaterialGeometry = {
    thickness: 3.0,
    kerf: 0.2,
    burn: 0.1,
    minFeatureSize: 1.0,
  };

  describe('calculateKerfCompensation', () => {
    it('should calculate basic kerf compensation', () => {
      const compensation = MaterialCalculations.calculateKerfCompensation(0.2, 3.0);
      expect(compensation).toBe(0.1); // Half of kerf width
    });

    it('should adjust for cut quality', () => {
      const roughCompensation = MaterialCalculations.calculateKerfCompensation(0.2, 3.0, 'rough');
      const fineCompensation = MaterialCalculations.calculateKerfCompensation(0.2, 3.0, 'fine');
      const standardCompensation = MaterialCalculations.calculateKerfCompensation(0.2, 3.0, 'standard');

      expect(roughCompensation).toBeGreaterThan(standardCompensation);
      expect(fineCompensation).toBeLessThan(standardCompensation);
    });

    it('should enforce minimum compensation', () => {
      const compensation = MaterialCalculations.calculateKerfCompensation(0.001, 3.0);
      expect(compensation).toBe(0.01); // Should not go below minimum
    });
  });

  describe('calculateBurnCorrection', () => {
    it('should calculate burn correction based on laser settings', () => {
      const standardBurn = MaterialCalculations.calculateBurnCorrection(testMaterial, 100, 100);
      const highPowerBurn = MaterialCalculations.calculateBurnCorrection(testMaterial, 150, 100);
      const fastCutBurn = MaterialCalculations.calculateBurnCorrection(testMaterial, 100, 150);

      expect(highPowerBurn).toBeGreaterThan(standardBurn);
      expect(fastCutBurn).toBeLessThan(standardBurn);
    });

    it('should use material kerf as base', () => {
      const burn = MaterialCalculations.calculateBurnCorrection(testMaterial, 100, 100);
      expect(burn).toBe(testMaterial.kerf * 1.0); // Should equal kerf for standard settings
    });
  });

  describe('validateMaterialConstraints', () => {
    it('should validate valid feature sizes', () => {
      const result = MaterialCalculations.validateMaterialConstraints(testMaterial, 2.0);
      expect(result.success).toBe(true);
    });

    it('should reject features below minimum size', () => {
      const result = MaterialCalculations.validateMaterialConstraints(testMaterial, 0.5);
      expect(result.success).toBe(false);
      expect(result.error?.code).toBe('FEATURE_TOO_SMALL');
    });

    it('should warn about features smaller than half thickness', () => {
      const result = MaterialCalculations.validateMaterialConstraints(testMaterial, 1.2);
      expect(result.success).toBe(true);
      expect(result.warnings.length).toBeGreaterThan(0);
    });

    it('should reject features with excessive kerf compensation', () => {
      const thinMaterial: MaterialGeometry = {
        ...testMaterial,
        burn: 0.6, // Large burn relative to feature
      };
      const result = MaterialCalculations.validateMaterialConstraints(thinMaterial, 1.0);
      expect(result.success).toBe(false);
      expect(result.error?.code).toBe('KERF_TOO_LARGE');
    });
  });

  describe('adjustForThickness', () => {
    it('should adjust inside dimensions', () => {
      const adjusted = MaterialCalculations.adjustForThickness(100, testMaterial, 'inside');
      expect(adjusted).toBe(97); // 100 - 3
    });

    it('should adjust outside dimensions', () => {
      const adjusted = MaterialCalculations.adjustForThickness(100, testMaterial, 'outside');
      expect(adjusted).toBe(103); // 100 + 3
    });

    it('should not adjust centered dimensions', () => {
      const adjusted = MaterialCalculations.adjustForThickness(100, testMaterial, 'centered');
      expect(adjusted).toBe(100);
    });
  });

  describe('calculateThicknessScaledSpacing', () => {
    it('should scale spacing proportionally with thickness', () => {
      const baseSpacing = 6; // For 3mm reference thickness
      const scaledSpacing = MaterialCalculations.calculateThicknessScaledSpacing(baseSpacing, 6, 3);
      expect(scaledSpacing).toBe(12); // Double thickness = double spacing
    });

    it('should handle reference thickness properly', () => {
      const baseSpacing = 9;
      const scaledSpacing = MaterialCalculations.calculateThicknessScaledSpacing(baseSpacing, 3, 3);
      expect(scaledSpacing).toBe(9); // Same thickness = same spacing
    });
  });

  describe('calculateFingerJointDimensions', () => {
    it('should calculate basic finger joint dimensions', () => {
      const result = MaterialCalculations.calculateFingerJointDimensions(60, testMaterial);

      expect(result.success).toBe(true);
      expect(result.data).toBeDefined();

      const data = result.data!;
      expect(data.fingerCount).toBeGreaterThanOrEqual(2);
      expect(data.fingerWidth).toBeGreaterThan(0);
      expect(data.spaceWidth).toBeGreaterThan(0);
      expect(data.totalUsedLength).toBeLessThanOrEqual(60);
    });

    it('should respect minimum finger count', () => {
      const result = MaterialCalculations.calculateFingerJointDimensions(10, testMaterial, 1.0, 3);

      expect(result.success).toBe(true);
      expect(result.data!.fingerCount).toBeGreaterThanOrEqual(3);
    });

    it('should adjust finger ratio', () => {
      const result1 = MaterialCalculations.calculateFingerJointDimensions(60, testMaterial, 2.0);
      const result2 = MaterialCalculations.calculateFingerJointDimensions(60, testMaterial, 0.5);

      expect(result1.success).toBe(true);
      expect(result2.success).toBe(true);

      // Different ratios should produce different space widths
      expect(result1.data!.spaceWidth).not.toBe(result2.data!.spaceWidth);
    });

    it('should fail for impossible dimensions', () => {
      const tinyEdge = MaterialCalculations.calculateFingerJointDimensions(1, testMaterial);
      expect(tinyEdge.success).toBe(false);
    });
  });

  describe('applyKerfToPoints', () => {
    const testPoints = [
      { x: 0, y: 0 },
      { x: 10, y: 0 },
      { x: 10, y: 10 },
      { x: 0, y: 10 },
    ];

    it('should apply kerf compensation to polygon points', () => {
      const result = MaterialCalculations.applyKerfToPoints(testPoints, testMaterial, true);

      expect(result.success).toBe(true);
      expect(result.data).toBeDefined();
      expect(result.data!.length).toBe(4);
    });

    it('should handle insufficient points', () => {
      const insufficientPoints = [{ x: 0, y: 0 }, { x: 1, y: 1 }];
      const result = MaterialCalculations.applyKerfToPoints(insufficientPoints, testMaterial);

      expect(result.success).toBe(false);
      expect(result.error?.code).toBe('INSUFFICIENT_POINTS');
    });

    it('should differentiate between inward and outward compensation', () => {
      const inwardResult = MaterialCalculations.applyKerfToPoints(testPoints, testMaterial, true);
      const outwardResult = MaterialCalculations.applyKerfToPoints(testPoints, testMaterial, false);

      expect(inwardResult.success).toBe(true);
      expect(outwardResult.success).toBe(true);

      // Results should be different
      expect(inwardResult.data).not.toEqual(outwardResult.data);
    });
  });

  describe('calculateParallelOffset', () => {
    it('should calculate parallel offset correctly', () => {
      const start = { x: 0, y: 0 };
      const end = { x: 10, y: 0 };
      const offset = MaterialCalculations.calculateParallelOffset(start, end, 1, true);

      // Should offset upward (left side of vector pointing right)
      expect(offset.start.x).toBe(0);
      expect(offset.start.y).toBe(1);
      expect(offset.end.x).toBe(10);
      expect(offset.end.y).toBe(1);
    });

    it('should handle different sides', () => {
      const start = { x: 0, y: 0 };
      const end = { x: 10, y: 0 };
      const leftOffset = MaterialCalculations.calculateParallelOffset(start, end, 1, true);
      const rightOffset = MaterialCalculations.calculateParallelOffset(start, end, 1, false);

      expect(leftOffset.start.y).toBe(-rightOffset.start.y);
    });
  });

  describe('calculateCornerOffset', () => {
    it('should calculate corner offset for right angle', () => {
      const prev = { x: -1, y: 0 };
      const current = { x: 0, y: 0 };
      const next = { x: 0, y: 1 };

      const offset = MaterialCalculations.calculateCornerOffset(prev, current, next, 1);

      expect(offset).toBeDefined();
      expect(offset.x).not.toBe(0); // Should be offset
      expect(offset.y).not.toBe(0);
    });

    it('should handle acute angles', () => {
      const prev = { x: -1, y: 0 };
      const current = { x: 0, y: 0 };
      const next = { x: 0.5, y: 1 };

      const offset = MaterialCalculations.calculateCornerOffset(prev, current, next, 1);
      expect(offset).toBeDefined();
    });
  });

  describe('calculateMaterialUtilization', () => {
    it('should calculate material utilization metrics', () => {
      const partAreas = [100, 200, 150];
      const sheetWidth = 300;
      const sheetHeight = 200;

      const utilization = MaterialCalculations.calculateMaterialUtilization(
        partAreas, sheetWidth, sheetHeight, testMaterial
      );

      expect(utilization.totalPartArea).toBe(450);
      expect(utilization.sheetArea).toBe(60000);
      expect(utilization.utilizationPercentage).toBeCloseTo(0.75, 2);
      expect(utilization.wasteArea).toBe(59550);
      expect(utilization.estimatedCost).toBeGreaterThan(0);
    });

    it('should handle zero part areas', () => {
      const utilization = MaterialCalculations.calculateMaterialUtilization(
        [], 100, 100, testMaterial
      );

      expect(utilization.totalPartArea).toBe(0);
      expect(utilization.utilizationPercentage).toBe(0);
    });
  });

  describe('validateJointClearance', () => {
    it('should validate normal joint clearance', () => {
      const result = MaterialCalculations.validateJointClearance(0.2, testMaterial, 'normal');
      expect(result.success).toBe(true);
    });

    it('should reject clearance smaller than kerf', () => {
      const result = MaterialCalculations.validateJointClearance(0.05, testMaterial, 'normal');
      expect(result.success).toBe(false);
      expect(result.error?.code).toBe('GAP_TOO_SMALL');
    });

    it('should warn about extreme tolerances', () => {
      const tightResult = MaterialCalculations.validateJointClearance(0.05, testMaterial, 'tight');
      const looseResult = MaterialCalculations.validateJointClearance(1.0, testMaterial, 'loose');

      // Both should pass but may have warnings
      expect(tightResult.warnings.length + looseResult.warnings.length).toBeGreaterThan(0);
    });
  });
});

describe('MaterialTypeCalculations', () => {
  describe('getRecommendedSettings', () => {
    it('should provide different settings for different materials', () => {
      const plywoodSettings = MaterialTypeCalculations.getRecommendedSettings('plywood', 3);
      const acrylicSettings = MaterialTypeCalculations.getRecommendedSettings('acrylic', 3);
      const mdfSettings = MaterialTypeCalculations.getRecommendedSettings('mdf', 3);

      expect(plywoodSettings.kerf).toBeDefined();
      expect(acrylicSettings.kerf).toBeDefined();
      expect(mdfSettings.kerf).toBeDefined();

      // Different materials should have different properties
      expect(plywoodSettings.kerf).not.toBe(acrylicSettings.kerf);
    });

    it('should scale settings with thickness', () => {
      const thin = MaterialTypeCalculations.getRecommendedSettings('plywood', 1);
      const thick = MaterialTypeCalculations.getRecommendedSettings('plywood', 6);

      expect(thick.kerf).toBeGreaterThan(thin.kerf!);
      expect(thick.minFeatureSize).toBeGreaterThan(thin.minFeatureSize!);
    });

    it('should handle unknown materials', () => {
      const unknownSettings = MaterialTypeCalculations.getRecommendedSettings('unknown', 3);
      expect(unknownSettings.kerf).toBeDefined();
      expect(unknownSettings.minFeatureSize).toBeDefined();
      expect(unknownSettings.burn).toBeDefined();
    });
  });

  describe('calculateMaterialAdjustments', () => {
    const dimensions = { width: 100, height: 50, depth: 75 };

    it('should apply material-specific adjustments', () => {
      const plywoodAdjusted = MaterialTypeCalculations.calculateMaterialAdjustments(
        'plywood', dimensions, 3
      );
      const acrylicAdjusted = MaterialTypeCalculations.calculateMaterialAdjustments(
        'acrylic', dimensions, 3
      );

      expect(plywoodAdjusted.width).not.toBe(acrylicAdjusted.width);
    });

    it('should maintain dimension proportions', () => {
      const adjusted = MaterialTypeCalculations.calculateMaterialAdjustments(
        'plywood', dimensions, 3
      );

      const originalRatio = dimensions.width / dimensions.height;
      const adjustedRatio = adjusted.width / adjusted.height;

      expect(adjustedRatio).toBeCloseTo(originalRatio, 6);
    });
  });
});

describe('QualityControlCalculations', () => {
  const testMaterial: MaterialGeometry = {
    thickness: 3.0,
    kerf: 0.2,
    burn: 0.1,
    minFeatureSize: 1.0,
  };

  describe('calculateCutQuality', () => {
    it('should calculate quality metrics for standard settings', () => {
      const quality = QualityControlCalculations.calculateCutQuality(testMaterial, {
        power: 100,
        speed: 100,
        passes: 1,
      });

      expect(quality.expectedKerf).toBeCloseTo(testMaterial.kerf, 2);
      expect(quality.expectedBurn).toBeCloseTo(testMaterial.kerf / 2, 2);
      expect(quality.qualityScore).toBe(100);
      expect(quality.recommendations).toBeDefined();
    });

    it('should penalize high power settings', () => {
      const highPowerQuality = QualityControlCalculations.calculateCutQuality(testMaterial, {
        power: 95,
        speed: 100,
        passes: 1,
      });

      const standardQuality = QualityControlCalculations.calculateCutQuality(testMaterial, {
        power: 75,
        speed: 100,
        passes: 1,
      });

      expect(highPowerQuality.qualityScore).toBeLessThan(standardQuality.qualityScore);
      expect(highPowerQuality.recommendations.length).toBeGreaterThan(0);
    });

    it('should penalize slow speeds', () => {
      const slowQuality = QualityControlCalculations.calculateCutQuality(testMaterial, {
        power: 100,
        speed: 20,
        passes: 1,
      });

      expect(slowQuality.qualityScore).toBeLessThan(100);
      expect(slowQuality.recommendations).toContain(
        expect.stringContaining('Low speed')
      );
    });

    it('should penalize multiple passes', () => {
      const multiPassQuality = QualityControlCalculations.calculateCutQuality(testMaterial, {
        power: 100,
        speed: 100,
        passes: 3,
      });

      expect(multiPassQuality.qualityScore).toBeLessThan(100);
    });

    it('should bound quality score between 0 and 100', () => {
      const extremeQuality = QualityControlCalculations.calculateCutQuality(testMaterial, {
        power: 200,
        speed: 10,
        passes: 10,
      });

      expect(extremeQuality.qualityScore).toBeGreaterThanOrEqual(0);
      expect(extremeQuality.qualityScore).toBeLessThanOrEqual(100);
    });
  });

  describe('estimateCuttingTime', () => {
    it('should estimate cutting time based on perimeter', () => {
      const timeEstimate = QualityControlCalculations.estimateCuttingTime(
        100, // 100mm perimeter
        100, // 100mm² area
        testMaterial,
        500 // 500 mm/min cutting speed
      );

      expect(timeEstimate.cuttingTime).toBeCloseTo(0.2, 2); // 100/500 = 0.2 minutes
      expect(timeEstimate.pierceTime).toBeGreaterThan(0);
      expect(timeEstimate.totalTime).toBeGreaterThan(timeEstimate.cuttingTime);
    });

    it('should adjust cutting speed for material thickness', () => {
      const thinMaterial: MaterialGeometry = { ...testMaterial, thickness: 1 };
      const thickMaterial: MaterialGeometry = { ...testMaterial, thickness: 10 };

      const thinTime = QualityControlCalculations.estimateCuttingTime(100, 100, thinMaterial);
      const thickTime = QualityControlCalculations.estimateCuttingTime(100, 100, thickMaterial);

      expect(thickTime.cuttingTime).toBeGreaterThan(thinTime.cuttingTime);
    });

    it('should estimate pierce points based on perimeter', () => {
      const shortPerimeter = QualityControlCalculations.estimateCuttingTime(50, 100, testMaterial);
      const longPerimeter = QualityControlCalculations.estimateCuttingTime(500, 100, testMaterial);

      expect(longPerimeter.pierceTime).toBeGreaterThan(shortPerimeter.pierceTime);
    });
  });
});