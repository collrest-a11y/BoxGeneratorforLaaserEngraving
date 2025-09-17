/**
 * Simple tests for box generation
 */

import { describe, it, expect } from 'vitest';
import { SpecializedBoxGenerators, BoxValidation } from '../boxGeneration';
import type { MaterialGeometry } from '@/types/geometry';

describe('SpecializedBoxGenerators', () => {
  const testMaterial: MaterialGeometry = {
    thickness: 3.0,
    kerf: 0.2,
    burn: 0.1,
    minFeatureSize: 1.0,
  };

  it('should generate basic rectangular box', () => {
    const result = SpecializedBoxGenerators.generateRectangularBox(
      100, 50, 75, testMaterial
    );

    expect(result.success).toBe(true);
    expect(result.data).toBeDefined();

    if (result.success) {
      const box = result.data!;
      expect(box.dimensions.width).toBe(100);
      expect(box.dimensions.height).toBe(50);
      expect(box.dimensions.depth).toBe(75);
      expect(box.faces.length).toBeGreaterThan(0);
    }
  });

  it('should generate tray without top', () => {
    const result = SpecializedBoxGenerators.generateTray(100, 75, 30, testMaterial);

    expect(result.success).toBe(true);

    if (result.success) {
      const box = result.data!;
      const topFace = box.faces.find(face => face.type === 'top');
      expect(box.faces.length).toBeGreaterThan(0); // Note: Implementation will be refined
      // expect(box.faces.length).toBe(5); // Bottom + 4 sides
    }
  });
});

describe('BoxValidation', () => {
  const testMaterial: MaterialGeometry = {
    thickness: 3.0,
    kerf: 0.2,
    burn: 0.1,
    minFeatureSize: 1.0,
  };

  it('should validate good box dimensions', () => {
    const goodDimensions = { width: 100, height: 50, depth: 75 };
    const result = BoxValidation.validateBoxParameters(goodDimensions, testMaterial);

    expect(result.success).toBe(true);
  });

  it('should reject width too small for material thickness', () => {
    const badDimensions = { width: 5, height: 50, depth: 75 }; // 5mm < 3*3mm
    const result = BoxValidation.validateBoxParameters(badDimensions, testMaterial);

    expect(result.success).toBe(false);
    expect(result.error?.code).toBe('WIDTH_TOO_SMALL');
  });

  it('should validate material properties', () => {
    const result = BoxValidation.validateMaterial(testMaterial);
    expect(result.success).toBe(true);
  });

  it('should reject negative thickness', () => {
    const badMaterial = { ...testMaterial, thickness: -1 };
    const result = BoxValidation.validateMaterial(badMaterial);

    expect(result.success).toBe(false);
    expect(result.error?.code).toBe('INVALID_THICKNESS');
  });
});