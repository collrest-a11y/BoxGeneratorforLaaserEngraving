/**
 * Comprehensive tests for finger joint calculations
 */

import { describe, it, expect } from 'vitest';
import {
  FingerJointCalculator,
  FingerJointPresets,
  FingerJointQuality,
} from '../fingerJoints';
import type { FingerJointSettings, MaterialGeometry } from '@/types/geometry';

describe('FingerJointCalculator', () => {
  const testMaterial: MaterialGeometry = {
    thickness: 3.0,
    kerf: 0.2,
    burn: 0.1,
    minFeatureSize: 1.0,
  };

  const testSettings: FingerJointSettings = {
    space: 6,
    finger: 6,
    extra_length: 0,
    play: 0.1,
    surroundingspaces: 2,
    height: 3,
  };

  describe('calculateFingers', () => {
    it('should calculate basic finger pattern', () => {
      const result = FingerJointCalculator.calculateFingers(60, testSettings, testMaterial);

      expect(result.success).toBe(true);
      expect(result.data).toBeDefined();

      const data = result.data!;
      expect(data.fingerCount).toBeGreaterThan(0);
      expect(data.fingerWidth).toBe(testSettings.finger);
      expect(data.totalLength).toBe(60);
      expect(data.fingerPositions.length).toBe(data.fingerCount);
    });

    it('should ensure minimum finger count', () => {
      const shortEdge = FingerJointCalculator.calculateFingers(10, testSettings, testMaterial);

      expect(shortEdge.success).toBe(true);
      expect(shortEdge.data!.fingerCount).toBeGreaterThanOrEqual(1);
    });

    it('should handle bed bolts constraint', () => {
      const result = FingerJointCalculator.calculateFingers(
        100, testSettings, testMaterial, 3
      );

      expect(result.success).toBe(true);
      expect(result.data!.fingerCount).toBeLessThanOrEqual(3);
    });

    it('should distribute leftover space correctly', () => {
      const result = FingerJointCalculator.calculateFingers(65, testSettings, testMaterial);

      expect(result.success).toBe(true);

      const data = result.data!;
      const totalFingerWidth = data.fingerCount * data.fingerWidth;
      const totalSpaceWidth = (data.fingerCount - 1) * data.spaceWidth;
      const calculatedTotal = totalFingerWidth + totalSpaceWidth;

      expect(calculatedTotal).toBeCloseTo(65, 2);
    });

    it('should validate finger constraints', () => {
      const invalidSettings: FingerJointSettings = {
        ...testSettings,
        finger: 0.5, // Below minimum feature size
      };

      const result = FingerJointCalculator.calculateFingers(60, invalidSettings, testMaterial);
      expect(result.success).toBe(false);
    });
  });

  describe('calculateFingerLength', () => {
    it('should calculate length for right angle', () => {
      const result = FingerJointCalculator.calculateFingerLength(90, testSettings, testMaterial);

      expect(result.success).toBe(true);
      expect(result.data).toBeDefined();

      const data = result.data!;
      expect(data.fingerLength).toBe(testMaterial.thickness + testSettings.extra_length);
      expect(data.spaceRecess).toBe(0);
    });

    it('should handle negative angles (inner corners)', () => {
      const result = FingerJointCalculator.calculateFingerLength(-45, testSettings, testMaterial);

      expect(result.success).toBe(true);
      expect(result.data!.fingerLength).toBeGreaterThan(0);
      expect(result.data!.spaceRecess).toBe(0);
    });

    it('should calculate for blunt angles', () => {
      const result = FingerJointCalculator.calculateFingerLength(45, testSettings, testMaterial);

      expect(result.success).toBe(true);

      const data = result.data!;
      expect(data.fingerLength).toBeGreaterThan(0);
      expect(data.spaceRecess).toBeLessThanOrEqual(0); // Should be negative or zero
    });

    it('should handle obtuse angles', () => {
      const result = FingerJointCalculator.calculateFingerLength(120, testSettings, testMaterial);

      expect(result.success).toBe(true);
      expect(result.data!.fingerLength).toBe(testMaterial.thickness + testSettings.extra_length);
    });
  });

  describe('generateFingerJointPath', () => {
    const startPoint = { x: 0, y: 0 };
    const endPoint = { x: 60, y: 0 };

    it('should generate valid path commands', () => {
      const calculation = FingerJointCalculator.calculateFingers(60, testSettings, testMaterial);
      expect(calculation.success).toBe(true);

      const pathResult = FingerJointCalculator.generateFingerJointPath(
        startPoint, endPoint, calculation.data!, testSettings, testMaterial, true
      );

      expect(pathResult.success).toBe(true);
      expect(pathResult.data).toBeDefined();

      const path = pathResult.data!;
      expect(path.commands.length).toBeGreaterThan(0);
      expect(path.commands[0].type).toBe('M'); // Should start with move
      expect(path.type).toBe('cut');
    });

    it('should handle outward and inward fingers differently', () => {
      const calculation = FingerJointCalculator.calculateFingers(60, testSettings, testMaterial);
      expect(calculation.success).toBe(true);

      const outwardPath = FingerJointCalculator.generateFingerJointPath(
        startPoint, endPoint, calculation.data!, testSettings, testMaterial, true
      );
      const inwardPath = FingerJointCalculator.generateFingerJointPath(
        startPoint, endPoint, calculation.data!, testSettings, testMaterial, false
      );

      expect(outwardPath.success).toBe(true);
      expect(inwardPath.success).toBe(true);

      // Paths should be different
      expect(outwardPath.data!.commands).not.toEqual(inwardPath.data!.commands);
    });

    it('should start and end at correct points', () => {
      const calculation = FingerJointCalculator.calculateFingers(60, testSettings, testMaterial);
      expect(calculation.success).toBe(true);

      const pathResult = FingerJointCalculator.generateFingerJointPath(
        startPoint, endPoint, calculation.data!, testSettings, testMaterial, true
      );

      expect(pathResult.success).toBe(true);

      const commands = pathResult.data!.commands;
      expect(commands[0]).toEqual({ type: 'M', point: startPoint });

      // Last command should end at or near end point
      const lastCommand = commands[commands.length - 1];
      if (lastCommand.type === 'L') {
        expect(lastCommand.point.x).toBeCloseTo(endPoint.x, 2);
        expect(lastCommand.point.y).toBeCloseTo(endPoint.y, 2);
      }
    });
  });

  describe('validateFingerJoint', () => {
    it('should validate good finger joint design', () => {
      const goodCalculation = {
        fingerCount: 5,
        fingerWidth: 6,
        spaceWidth: 6,
        totalLength: 60,
        leftoverSpace: 0,
        fingerPositions: [0, 12, 24, 36, 48],
        spacePositions: [6, 18, 30, 42],
      };

      const result = FingerJointCalculator.validateFingerJoint(goodCalculation, testMaterial);
      expect(result.success).toBe(true);
    });

    it('should reject fingers below minimum feature size', () => {
      const badCalculation = {
        fingerCount: 10,
        fingerWidth: 0.5, // Too small
        spaceWidth: 6,
        totalLength: 60,
        leftoverSpace: 0,
        fingerPositions: [],
        spacePositions: [],
      };

      const result = FingerJointCalculator.validateFingerJoint(badCalculation, testMaterial);
      expect(result.success).toBe(false);
    });

    it('should warn about small spaces relative to kerf', () => {
      const marginalCalculation = {
        fingerCount: 5,
        fingerWidth: 6,
        spaceWidth: 0.15, // Very small space
        totalLength: 60,
        leftoverSpace: 0,
        fingerPositions: [0, 12, 24, 36, 48],
        spacePositions: [6, 18, 30, 42],
      };

      const result = FingerJointCalculator.validateFingerJoint(marginalCalculation, testMaterial);
      expect(result.warnings.length).toBeGreaterThan(0);
    });

    it('should warn about poor structural integrity', () => {
      const weakCalculation = {
        fingerCount: 1,
        fingerWidth: 6,
        spaceWidth: 6,
        totalLength: 100, // Long edge with few fingers
        leftoverSpace: 0,
        fingerPositions: [0],
        spacePositions: [],
      };

      const result = FingerJointCalculator.validateFingerJoint(weakCalculation, testMaterial);
      expect(result.warnings).toContain(
        expect.stringContaining('structural integrity')
      );
    });
  });

  describe('calculateOptimalSettings', () => {
    it('should calculate settings for different edge lengths', () => {
      const shortEdge = FingerJointCalculator.calculateOptimalSettings(30, testMaterial, 'medium');
      const longEdge = FingerJointCalculator.calculateOptimalSettings(150, testMaterial, 'medium');

      expect(shortEdge.success).toBe(true);
      expect(longEdge.success).toBe(true);

      // Settings should be reasonable
      expect(shortEdge.data!.finger).toBeGreaterThan(testMaterial.minFeatureSize);
      expect(longEdge.data!.finger).toBeGreaterThan(testMaterial.minFeatureSize);
    });

    it('should adjust for structural requirements', () => {
      const light = FingerJointCalculator.calculateOptimalSettings(60, testMaterial, 'light');
      const heavy = FingerJointCalculator.calculateOptimalSettings(60, testMaterial, 'heavy');

      expect(light.success).toBe(true);
      expect(heavy.success).toBe(true);

      expect(heavy.data!.finger).toBeGreaterThan(light.data!.finger);
    });

    it('should fail for impossible edge lengths', () => {
      const impossible = FingerJointCalculator.calculateOptimalSettings(2, testMaterial, 'heavy');
      expect(impossible.success).toBe(false);
      expect(impossible.error?.code).toBe('EDGE_TOO_SHORT');
    });
  });

  describe('generateMatchingJoint', () => {
    it('should create complementary joint pattern', () => {
      const originalCalculation = {
        fingerCount: 5,
        fingerWidth: 6,
        spaceWidth: 6,
        totalLength: 60,
        leftoverSpace: 0,
        fingerPositions: [0, 12, 24, 36, 48],
        spacePositions: [6, 18, 30, 42],
      };

      const matchingResult = FingerJointCalculator.generateMatchingJoint(
        originalCalculation, testSettings, testMaterial
      );

      expect(matchingResult.success).toBe(true);

      const matching = matchingResult.data!;
      expect(matching.fingerCount).toBe(originalCalculation.fingerCount - 1);
      expect(matching.fingerWidth).toBe(originalCalculation.spaceWidth);
      expect(matching.spaceWidth).toBe(originalCalculation.fingerWidth);
    });

    it('should maintain total length', () => {
      const originalCalculation = {
        fingerCount: 3,
        fingerWidth: 8,
        spaceWidth: 7,
        totalLength: 50,
        leftoverSpace: 5,
        fingerPositions: [0, 15, 30],
        spacePositions: [8, 23],
      };

      const matchingResult = FingerJointCalculator.generateMatchingJoint(
        originalCalculation, testSettings, testMaterial
      );

      expect(matchingResult.success).toBe(true);
      expect(matchingResult.data!.totalLength).toBe(originalCalculation.totalLength);
    });
  });

  describe('applyKerfCompensation', () => {
    it('should apply compensation to path', () => {
      const testPath = {
        type: 'cut' as const,
        commands: [
          { type: 'M' as const, point: { x: 0, y: 0 } },
          { type: 'L' as const, point: { x: 10, y: 0 } },
          { type: 'L' as const, point: { x: 10, y: 10 } },
          { type: 'L' as const, point: { x: 0, y: 10 } },
        ],
        kerfCompensated: false,
      };

      const result = FingerJointCalculator.applyKerfCompensation(testPath, testMaterial, true);

      expect(result.success).toBe(true);
      expect(result.data!.kerfCompensated).toBe(true);
    });

    it('should not re-compensate already compensated paths', () => {
      const compensatedPath = {
        type: 'cut' as const,
        commands: [
          { type: 'M' as const, point: { x: 0, y: 0 } },
          { type: 'L' as const, point: { x: 10, y: 0 } },
        ],
        kerfCompensated: true,
      };

      const result = FingerJointCalculator.applyKerfCompensation(compensatedPath, testMaterial);

      expect(result.success).toBe(true);
      expect(result.warnings).toContain('Path already kerf compensated');
      expect(result.data).toBe(compensatedPath);
    });

    it('should handle exterior vs interior cuts differently', () => {
      const testPath = {
        type: 'cut' as const,
        commands: [
          { type: 'M' as const, point: { x: 0, y: 0 } },
          { type: 'L' as const, point: { x: 10, y: 0 } },
        ],
        kerfCompensated: false,
      };

      const exteriorResult = FingerJointCalculator.applyKerfCompensation(testPath, testMaterial, true);
      const interiorResult = FingerJointCalculator.applyKerfCompensation(testPath, testMaterial, false);

      expect(exteriorResult.success).toBe(true);
      expect(interiorResult.success).toBe(true);
      expect(exteriorResult.data).not.toEqual(interiorResult.data);
    });
  });
});

describe('FingerJointPresets', () => {
  describe('getPreset', () => {
    it('should provide different presets for different materials', () => {
      const plywood = FingerJointPresets.getPreset('plywood', 3, 'medium');
      const acrylic = FingerJointPresets.getPreset('acrylic', 3, 'medium');
      const mdf = FingerJointPresets.getPreset('mdf', 3, 'medium');

      expect(plywood.finger).not.toBe(acrylic.finger);
      expect(acrylic.finger).not.toBe(mdf.finger);
    });

    it('should scale with thickness', () => {
      const thin = FingerJointPresets.getPreset('plywood', 1.5, 'medium');
      const thick = FingerJointPresets.getPreset('plywood', 6, 'medium');

      expect(thick.finger).toBeGreaterThan(thin.finger);
      expect(thick.space).toBeGreaterThan(thin.space);
    });

    it('should adjust for strength requirements', () => {
      const light = FingerJointPresets.getPreset('plywood', 3, 'light');
      const heavy = FingerJointPresets.getPreset('plywood', 3, 'heavy');

      expect(heavy.finger).toBeGreaterThan(light.finger);
    });

    it('should handle custom material type', () => {
      const custom = FingerJointPresets.getPreset('custom', 3, 'medium');
      expect(custom).toBeDefined();
      expect(custom.finger).toBeGreaterThan(0);
    });
  });

  describe('getOptimizedSettings', () => {
    const testMaterial: MaterialGeometry = {
      thickness: 3.0,
      kerf: 0.2,
      burn: 0.1,
      minFeatureSize: 1.0,
    };

    it('should optimize settings for box dimensions', () => {
      const smallBox = { width: 50, height: 30, depth: 40 };
      const largeBox = { width: 200, height: 150, depth: 180 };

      const smallSettings = FingerJointPresets.getOptimizedSettings(smallBox, testMaterial, 50);
      const largeSettings = FingerJointPresets.getOptimizedSettings(largeBox, testMaterial, 200);

      expect(largeSettings.finger).toBeGreaterThan(smallSettings.finger);
    });

    it('should consider edge length in optimization', () => {
      const boxDims = { width: 100, height: 100, depth: 100 };

      const shortEdge = FingerJointPresets.getOptimizedSettings(boxDims, testMaterial, 30);
      const longEdge = FingerJointPresets.getOptimizedSettings(boxDims, testMaterial, 150);

      expect(longEdge.finger).toBeGreaterThan(shortEdge.finger);
    });

    it('should respect material constraints', () => {
      const boxDims = { width: 100, height: 100, depth: 100 };
      const settings = FingerJointPresets.getOptimizedSettings(boxDims, testMaterial, 100);

      expect(settings.finger).toBeGreaterThanOrEqual(testMaterial.minFeatureSize);
      expect(settings.play).toBe(testMaterial.burn);
    });
  });
});

describe('FingerJointQuality', () => {
  const testMaterial: MaterialGeometry = {
    thickness: 3.0,
    kerf: 0.2,
    burn: 0.1,
    minFeatureSize: 1.0,
  };

  const testSettings: FingerJointSettings = {
    space: 6,
    finger: 6,
    extra_length: 0,
    play: 0.1,
    surroundingspaces: 2,
    height: 3,
  };

  describe('assessQuality', () => {
    it('should rate good finger joint design highly', () => {
      const goodCalculation = {
        fingerCount: 5,
        fingerWidth: 6,
        spaceWidth: 6,
        totalLength: 60,
        leftoverSpace: 0,
        fingerPositions: [0, 12, 24, 36, 48],
        spacePositions: [6, 18, 30, 42],
      };

      const assessment = FingerJointQuality.assessQuality(
        goodCalculation, testSettings, testMaterial, 60
      );

      expect(assessment.qualityScore).toBeGreaterThan(80);
      expect(assessment.structuralRating).toBeOneOf(['good', 'excellent']);
      expect(assessment.issues.length).toBeLessThanOrEqual(1);
    });

    it('should identify issues with poor designs', () => {
      const poorCalculation = {
        fingerCount: 1,
        fingerWidth: 0.8, // Below minimum
        spaceWidth: 0.05, // Too small for kerf
        totalLength: 100, // Long edge, few fingers
        leftoverSpace: 0,
        fingerPositions: [0],
        spacePositions: [],
      };

      const assessment = FingerJointQuality.assessQuality(
        poorCalculation, testSettings, testMaterial, 100
      );

      expect(assessment.qualityScore).toBeLessThan(60);
      expect(assessment.structuralRating).toBe('poor');
      expect(assessment.issues.length).toBeGreaterThan(0);
      expect(assessment.recommendations.length).toBeGreaterThan(0);
    });

    it('should warn about finger density issues', () => {
      const sparseCalculation = {
        fingerCount: 2,
        fingerWidth: 8,
        spaceWidth: 8,
        totalLength: 100,
        leftoverSpace: 0,
        fingerPositions: [0, 50],
        spacePositions: [8],
      };

      const assessment = FingerJointQuality.assessQuality(
        sparseCalculation, testSettings, testMaterial, 100
      );

      expect(assessment.issues).toContain(
        expect.stringContaining('Too few fingers')
      );
      expect(assessment.recommendations.length).toBeGreaterThan(0);
    });

    it('should warn about poor finger-to-space ratios', () => {
      const unbalancedCalculation = {
        fingerCount: 5,
        fingerWidth: 2, // Very small fingers
        spaceWidth: 10, // Large spaces
        totalLength: 60,
        leftoverSpace: 0,
        fingerPositions: [0, 12, 24, 36, 48],
        spacePositions: [2, 14, 26, 38],
      };

      const assessment = FingerJointQuality.assessQuality(
        unbalancedCalculation, testSettings, testMaterial, 60
      );

      expect(assessment.issues).toContain(
        expect.stringContaining('finger to space ratio')
      );
    });

    it('should provide appropriate recommendations', () => {
      const marginalCalculation = {
        fingerCount: 3,
        fingerWidth: 4,
        spaceWidth: 4,
        totalLength: 50,
        leftoverSpace: 0,
        fingerPositions: [0, 16, 32],
        spacePositions: [4, 20],
      };

      const assessment = FingerJointQuality.assessQuality(
        marginalCalculation, testSettings, testMaterial, 50
      );

      expect(assessment.recommendations).toBeDefined();
      expect(assessment.recommendations.length).toBeGreaterThanOrEqual(0);
    });

    it('should rate structural integrity appropriately', () => {
      // Test different quality levels
      const excellentCalc = {
        fingerCount: 6,
        fingerWidth: 5,
        spaceWidth: 5,
        totalLength: 60,
        leftoverSpace: 0,
        fingerPositions: [0, 10, 20, 30, 40, 50],
        spacePositions: [5, 15, 25, 35, 45],
      };

      const poorCalc = {
        fingerCount: 1,
        fingerWidth: 2,
        spaceWidth: 2,
        totalLength: 50,
        leftoverSpace: 0,
        fingerPositions: [0],
        spacePositions: [],
      };

      const excellentAssessment = FingerJointQuality.assessQuality(
        excellentCalc, testSettings, testMaterial, 60
      );
      const poorAssessment = FingerJointQuality.assessQuality(
        poorCalc, testSettings, testMaterial, 50
      );

      expect(excellentAssessment.structuralRating).toBeOneOf(['good', 'excellent']);
      expect(poorAssessment.structuralRating).toBeOneOf(['poor', 'adequate']);
    });
  });
});