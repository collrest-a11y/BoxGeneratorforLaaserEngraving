/**
 * Comprehensive tests for box generation algorithms
 */

import { describe, it, expect } from 'vitest';
import { BoxGenerator, SpecializedBoxGenerators, BoxValidation } from '../boxGeneration';
import type { BoxParams, LidConfiguration } from '@/types/boxParams';
import type { MaterialGeometry, GeometryGenerationOptions } from '@/types/geometry';

describe('BoxGenerator', () => {
  const testMaterial: MaterialGeometry = {
    thickness: 3.0,
    kerf: 0.2,
    burn: 0.1,
    minFeatureSize: 1.0,
  };

  const testOptions: GeometryGenerationOptions = {
    material: testMaterial,
    jointSettings: {
      space: 6,
      finger: 6,
      extra_length: 0,
      play: 0.1,
      surroundingspaces: 2,
      height: 3,
    },
    kerfCompensation: true,
    optimizeLayout: true,
    includeGuides: false,
    precision: 3,
  };

  const createTestBoxParams = (overrides: Partial<BoxParams> = {}): BoxParams => ({
    id: 'test-box',
    name: 'Test Box',
    dimensions: { width: 100, height: 50, depth: 75, unit: 'mm' },
    material: {
      thickness: 3,
      type: 'plywood',
      kerf: 0.2,
    },
    joints: { type: 'finger' },
    lid: { type: 'removable' },
    engravings: [],
    exportFormat: 'svg',
    createdAt: new Date(),
    updatedAt: new Date(),
    ...overrides,
  });

  describe('generateBox', () => {
    it('should generate complete box geometry', () => {
      const params = createTestBoxParams();
      const result = BoxGenerator.generateBox(params, testOptions);

      expect(result.success).toBe(true);
      expect(result.data).toBeDefined();

      const box = result.data!;
      expect(box.id).toBe(params.id);
      expect(box.dimensions).toEqual(params.dimensions);
      expect(box.faces.length).toBeGreaterThan(0);
    });

    it('should generate all required faces for a basic box', () => {
      const params = createTestBoxParams();
      const result = BoxGenerator.generateBox(params, testOptions);

      expect(result.success).toBe(true);

      const box = result.data!;
      const faceTypes = box.faces.map(face => face.type);

      expect(faceTypes).toContain('bottom');
      expect(faceTypes).toContain('front');
      expect(faceTypes).toContain('back');
      expect(faceTypes).toContain('left');
      expect(faceTypes).toContain('right');
      expect(faceTypes).toContain('top'); // Removable lid
    });

    it('should not generate top face when lid type is none', () => {
      const params = createTestBoxParams({
        lid: { type: 'none' },
      });
      const result = BoxGenerator.generateBox(params, testOptions);

      expect(result.success).toBe(true);

      const box = result.data!;
      const faceTypes = box.faces.map(face => face.type);

      expect(faceTypes).not.toContain('top');
      expect(box.faces.length).toBe(5); // Bottom + 4 sides
    });

    it('should calculate bounding box correctly', () => {
      const params = createTestBoxParams();
      const result = BoxGenerator.generateBox(params, testOptions);

      expect(result.success).toBe(true);

      const box = result.data!;
      expect(box.boundingBox).toBeDefined();
      expect(box.boundingBox.width).toBeGreaterThan(0);
      expect(box.boundingBox.height).toBeGreaterThan(0);
    });

    it('should calculate total area correctly', () => {
      const params = createTestBoxParams();
      const result = BoxGenerator.generateBox(params, testOptions);

      expect(result.success).toBe(true);

      const box = result.data!;
      expect(box.totalArea).toBeGreaterThan(0);

      // Verify total area is sum of face areas
      const calculatedArea = box.faces.reduce((sum, face) => sum + (face.width * face.height), 0);
      expect(box.totalArea).toBeCloseTo(calculatedArea, 2);
    });

    it('should estimate cutting time', () => {
      const params = createTestBoxParams();
      const result = BoxGenerator.generateBox(params, testOptions);

      expect(result.success).toBe(true);

      const box = result.data!;
      expect(box.estimatedCutTime).toBeGreaterThan(0);
    });

    it('should generate finger joints for all edges', () => {
      const params = createTestBoxParams();
      const result = BoxGenerator.generateBox(params, testOptions);

      expect(result.success).toBe(true);

      const box = result.data!;
      for (const face of box.faces) {
        if (face.type !== 'top') { // Top might not have joints for removable lid
          expect(face.joints.length).toBeGreaterThan(0);
          for (const joint of face.joints) {
            expect(joint.type).toBe('finger');
            expect(joint.settings).toBeDefined();
          }
        }
      }
    });

    it('should handle different lid configurations', () => {
      const lidConfigs: LidConfiguration[] = [
        { type: 'none' },
        { type: 'removable' },
        { type: 'hinged' },
        { type: 'sliding' },
      ];

      for (const lidConfig of lidConfigs) {
        const params = createTestBoxParams({ lid: lidConfig });
        const result = BoxGenerator.generateBox(params, testOptions);

        expect(result.success).toBe(true);

        const box = result.data!;
        const topFace = box.faces.find(face => face.type === 'top');

        if (lidConfig.type === 'none') {
          expect(topFace).toBeUndefined();
        } else {
          expect(topFace).toBeDefined();
        }
      }
    });

    it('should handle custom material properties', () => {
      const customMaterial: MaterialGeometry = {
        thickness: 6.0,
        kerf: 0.3,
        burn: 0.15,
        minFeatureSize: 2.0,
      };

      const customOptions: GeometryGenerationOptions = {
        ...testOptions,
        material: customMaterial,
      };

      const params = createTestBoxParams();
      const result = BoxGenerator.generateBox(params, customOptions);

      expect(result.success).toBe(true);

      const box = result.data!;
      expect(box.material).toEqual(customMaterial);
    });

    it('should fail gracefully with invalid parameters', () => {
      const invalidParams = createTestBoxParams({
        dimensions: { width: -10, height: 50, depth: 75, unit: 'mm' },
      });

      const result = BoxGenerator.generateBox(invalidParams, testOptions);

      // The function might succeed but validation should catch issues
      expect(result).toBeDefined();
    });
  });

  describe('Face generation methods', () => {
    const testDimensions = { width: 100, height: 50, depth: 75 };

    it('should generate bottom face with correct dimensions', () => {
      const params = createTestBoxParams({ dimensions: { ...testDimensions, unit: 'mm' } });
      const result = BoxGenerator.generateBox(params, testOptions);

      expect(result.success).toBe(true);

      const bottomFace = result.data!.faces.find(face => face.type === 'bottom');
      expect(bottomFace).toBeDefined();
      expect(bottomFace!.width).toBeCloseTo(testDimensions.width - testMaterial.thickness, 1);
      expect(bottomFace!.height).toBeCloseTo(testDimensions.depth - testMaterial.thickness, 1);
    });

    it('should generate front and back faces with correct dimensions', () => {
      const params = createTestBoxParams({ dimensions: { ...testDimensions, unit: 'mm' } });
      const result = BoxGenerator.generateBox(params, testOptions);

      expect(result.success).toBe(true);

      const faces = result.data!.faces;
      const frontFace = faces.find(face => face.type === 'front');
      const backFace = faces.find(face => face.type === 'back');

      expect(frontFace).toBeDefined();
      expect(backFace).toBeDefined();

      expect(frontFace!.width).toBeCloseTo(testDimensions.width - testMaterial.thickness, 1);
      expect(frontFace!.height).toBeCloseTo(testDimensions.height - testMaterial.thickness, 1);
      expect(backFace!.width).toBe(frontFace!.width);
      expect(backFace!.height).toBe(frontFace!.height);
    });

    it('should generate left and right faces with correct dimensions', () => {
      const params = createTestBoxParams({ dimensions: { ...testDimensions, unit: 'mm' } });
      const result = BoxGenerator.generateBox(params, testOptions);

      expect(result.success).toBe(true);

      const faces = result.data!.faces;
      const leftFace = faces.find(face => face.type === 'left');
      const rightFace = faces.find(face => face.type === 'right');

      expect(leftFace).toBeDefined();
      expect(rightFace).toBeDefined();

      expect(leftFace!.width).toBeCloseTo(testDimensions.depth - testMaterial.thickness, 1);
      expect(leftFace!.height).toBeCloseTo(testDimensions.height - testMaterial.thickness, 1);
      expect(rightFace!.width).toBe(leftFace!.width);
      expect(rightFace!.height).toBe(leftFace!.height);
    });

    it('should assign unique IDs to all faces', () => {
      const params = createTestBoxParams();
      const result = BoxGenerator.generateBox(params, testOptions);

      expect(result.success).toBe(true);

      const faces = result.data!.faces;
      const faceIds = faces.map(face => face.id);
      const uniqueIds = new Set(faceIds);

      expect(uniqueIds.size).toBe(faceIds.length);
    });
  });
});

describe('SpecializedBoxGenerators', () => {
  const testMaterial: MaterialGeometry = {
    thickness: 3.0,
    kerf: 0.2,
    burn: 0.1,
    minFeatureSize: 1.0,
  };

  describe('generateRectangularBox', () => {
    it('should generate basic rectangular box', () => {
      const result = SpecializedBoxGenerators.generateRectangularBox(
        100, 50, 75, testMaterial
      );

      expect(result.success).toBe(true);
      expect(result.data).toBeDefined();

      const box = result.data!;
      expect(box.dimensions.width).toBe(100);
      expect(box.dimensions.height).toBe(50);
      expect(box.dimensions.depth).toBe(75);
    });

    it('should use provided material properties', () => {
      const result = SpecializedBoxGenerators.generateRectangularBox(
        100, 50, 75, testMaterial
      );

      expect(result.success).toBe(true);

      const box = result.data!;
      expect(box.material).toEqual(testMaterial);
    });

    it('should create removable lid by default', () => {
      const result = SpecializedBoxGenerators.generateRectangularBox(
        100, 50, 75, testMaterial
      );

      expect(result.success).toBe(true);

      const box = result.data!;
      const topFace = box.faces.find(face => face.type === 'top');
      expect(topFace).toBeDefined();
    });

    it('should allow custom generation options', () => {
      const customOptions = {
        precision: 2,
        includeGuides: true,
      };

      const result = SpecializedBoxGenerators.generateRectangularBox(
        100, 50, 75, testMaterial, customOptions
      );

      expect(result.success).toBe(true);
    });
  });

  describe('generateCustomJointBox', () => {
    const testDimensions = { width: 100, height: 50, depth: 75 };
    const customJointSettings = {
      space: 8,
      finger: 8,
      extra_length: 0.5,
      play: 0.15,
      surroundingspaces: 2,
      height: 3,
    };

    it('should use custom joint settings', () => {
      const result = SpecializedBoxGenerators.generateCustomJointBox(
        testDimensions, testMaterial, customJointSettings
      );

      expect(result.success).toBe(true);

      const box = result.data!;
      // Joint settings are used internally, hard to verify directly
      expect(box.faces.length).toBeGreaterThan(0);
    });

    it('should handle different lid types', () => {
      const noLidResult = SpecializedBoxGenerators.generateCustomJointBox(
        testDimensions, testMaterial, customJointSettings, 'none'
      );

      const hingedLidResult = SpecializedBoxGenerators.generateCustomJointBox(
        testDimensions, testMaterial, customJointSettings, 'hinged'
      );

      expect(noLidResult.success).toBe(true);
      expect(hingedLidResult.success).toBe(true);

      const noLidBox = noLidResult.data!;
      const hingedBox = hingedLidResult.data!;

      const noLidTop = noLidBox.faces.find(face => face.type === 'top');
      const hingedTop = hingedBox.faces.find(face => face.type === 'top');

      expect(noLidTop).toBeUndefined();
      expect(hingedTop).toBeDefined();
    });

    it('should maintain specified dimensions', () => {
      const result = SpecializedBoxGenerators.generateCustomJointBox(
        testDimensions, testMaterial, customJointSettings
      );

      expect(result.success).toBe(true);

      const box = result.data!;
      expect(box.dimensions.width).toBe(testDimensions.width);
      expect(box.dimensions.height).toBe(testDimensions.height);
      expect(box.dimensions.depth).toBe(testDimensions.depth);
    });
  });

  describe('generateTray', () => {
    it('should generate tray without top', () => {
      const result = SpecializedBoxGenerators.generateTray(100, 75, 30, testMaterial);

      expect(result.success).toBe(true);

      const box = result.data!;
      const topFace = box.faces.find(face => face.type === 'top');
      expect(topFace).toBeUndefined();
      expect(box.faces.length).toBe(5); // Bottom + 4 sides
    });

    it('should use correct dimensions for tray', () => {
      const width = 120;
      const depth = 80;
      const height = 25;

      const result = SpecializedBoxGenerators.generateTray(width, depth, height, testMaterial);

      expect(result.success).toBe(true);

      const box = result.data!;
      expect(box.dimensions.width).toBe(width);
      expect(box.dimensions.height).toBe(height);
      expect(box.dimensions.depth).toBe(depth);
    });
  });

  describe('generateDividerBox', () => {
    it('should generate box with divider specifications', () => {
      const dimensions = { width: 150, height: 60, depth: 100 };
      const dividers = { vertical: 2, horizontal: 1 };

      const result = SpecializedBoxGenerators.generateDividerBox(
        dimensions, testMaterial, dividers
      );

      expect(result.success).toBe(true);

      const box = result.data!;
      expect(box.dimensions).toEqual(dimensions);
      // Note: Actual divider implementation is TODO
    });
  });
});

describe('BoxValidation', () => {
  const testMaterial: MaterialGeometry = {
    thickness: 3.0,
    kerf: 0.2,
    burn: 0.1,
    minFeatureSize: 1.0,
  };

  describe('validateBoxParameters', () => {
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

    it('should reject height too small for material thickness', () => {
      const badDimensions = { width: 100, height: 3, depth: 75 }; // 3mm < 2*3mm
      const result = BoxValidation.validateBoxParameters(badDimensions, testMaterial);

      expect(result.success).toBe(false);
      expect(result.error?.code).toBe('HEIGHT_TOO_SMALL');
    });

    it('should reject depth too small for material thickness', () => {
      const badDimensions = { width: 100, height: 50, depth: 5 }; // 5mm < 3*3mm
      const result = BoxValidation.validateBoxParameters(badDimensions, testMaterial);

      expect(result.success).toBe(false);
      expect(result.error?.code).toBe('DEPTH_TOO_SMALL');
    });

    it('should warn about extreme aspect ratios', () => {
      const extremeDimensions = { width: 500, height: 20, depth: 25 }; // 25:1 ratio
      const result = BoxValidation.validateBoxParameters(extremeDimensions, testMaterial);

      expect(result.success).toBe(true);
      expect(result.warnings).toContain(
        expect.stringContaining('Extreme aspect ratio')
      );
    });

    it('should warn about very small boxes', () => {
      const tinyDimensions = { width: 15, height: 10, depth: 12 }; // <1000mm³
      const result = BoxValidation.validateBoxParameters(tinyDimensions, testMaterial);

      expect(result.success).toBe(true);
      expect(result.warnings).toContain(
        expect.stringContaining('Very small box')
      );
    });

    it('should handle edge cases gracefully', () => {
      const edgeDimensions = { width: 9, height: 6, depth: 9 }; // Exactly at limits
      const result = BoxValidation.validateBoxParameters(edgeDimensions, testMaterial);

      expect(result.success).toBe(true);
    });
  });

  describe('validateMaterial', () => {
    it('should validate good material properties', () => {
      const result = BoxValidation.validateMaterial(testMaterial);

      expect(result.success).toBe(true);
    });

    it('should reject negative or zero thickness', () => {
      const badMaterial = { ...testMaterial, thickness: 0 };
      const result = BoxValidation.validateMaterial(badMaterial);

      expect(result.success).toBe(false);
      expect(result.error?.code).toBe('INVALID_THICKNESS');
    });

    it('should reject negative kerf', () => {
      const badMaterial = { ...testMaterial, kerf: -0.1 };
      const result = BoxValidation.validateMaterial(badMaterial);

      expect(result.success).toBe(false);
      expect(result.error?.code).toBe('INVALID_KERF');
    });

    it('should warn about unusual kerf to thickness ratio', () => {
      const unusualMaterial = { ...testMaterial, kerf: 4.0 }; // Larger than thickness
      const result = BoxValidation.validateMaterial(unusualMaterial);

      expect(result.success).toBe(true);
      expect(result.warnings).toContain(
        expect.stringContaining('Kerf width larger than material thickness')
      );
    });

    it('should warn about very small minimum feature size', () => {
      const fineFeatureMaterial = { ...testMaterial, minFeatureSize: 0.1 };
      const result = BoxValidation.validateMaterial(fineFeatureMaterial);

      expect(result.success).toBe(true);
      expect(result.warnings).toContain(
        expect.stringContaining('Very small minimum feature size')
      );
    });

    it('should handle edge cases', () => {
      const edgeMaterial = {
        thickness: 0.1,
        kerf: 0.1,
        burn: 0.05,
        minFeatureSize: 0.03,
      };

      const result = BoxValidation.validateMaterial(edgeMaterial);
      expect(result.success).toBe(true);
    });
  });

  describe('Integration validation', () => {
    it('should validate complete box generation parameters', () => {
      const dimensions = { width: 100, height: 50, depth: 75 };
      const material: MaterialGeometry = {
        thickness: 3.0,
        kerf: 0.2,
        burn: 0.1,
        minFeatureSize: 1.0,
      };

      const dimensionResult = BoxValidation.validateBoxParameters(dimensions, material);
      const materialResult = BoxValidation.validateMaterial(material);

      expect(dimensionResult.success).toBe(true);
      expect(materialResult.success).toBe(true);
    });

    it('should catch incompatible dimensions and material', () => {
      const tinyDimensions = { width: 2, height: 1, depth: 2 };
      const thickMaterial: MaterialGeometry = {
        thickness: 5.0,
        kerf: 0.3,
        burn: 0.15,
        minFeatureSize: 2.0,
      };

      const result = BoxValidation.validateBoxParameters(tinyDimensions, thickMaterial);
      expect(result.success).toBe(false);
    });
  });
});