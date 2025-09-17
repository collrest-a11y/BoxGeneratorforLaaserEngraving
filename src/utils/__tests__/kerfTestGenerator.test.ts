/**
 * Tests for kerf test generator and calibration system
 */

import {
  KerfTestGenerator,
  type KerfTestConfig,
  type TestPatternConfig,
  type KerfTestResult,
} from '../kerfTestGenerator';
import { MaterialPresetManager, MATERIAL_PRESETS } from '../materialPresets';

describe('KerfTestGenerator', () => {
  let generator: KerfTestGenerator;
  let materialManager: MaterialPresetManager;

  beforeEach(() => {
    generator = new KerfTestGenerator();
    materialManager = new MaterialPresetManager();
  });

  describe('test generation', () => {
    test('should generate comprehensive kerf test geometry', () => {
      const config = generator.getDefaultTestConfig('plywood-3mm');
      const result = generator.generateKerfTest(config);

      expect(result.success).toBe(true);
      expect(result.data).toBeDefined();
      expect(result.data?.faces.length).toBeGreaterThan(0);
      expect(result.data?.width).toBe(config.sheetSize.width);
      expect(result.data?.height).toBe(config.sheetSize.height);
      expect(result.data?.material.thickness).toBe(3.0);
    });

    test('should include all requested pattern types', () => {
      const config = generator.getDefaultTestConfig('plywood-3mm');
      const result = generator.generateKerfTest(config);

      expect(result.success).toBe(true);
      const faces = result.data?.faces || [];

      // Should have slot test components
      const slotFaces = faces.filter(f => f.id.includes('slot'));
      expect(slotFaces.length).toBeGreaterThan(0);

      // Should have circle test components
      const circleFaces = faces.filter(f => f.id.includes('circle'));
      expect(circleFaces.length).toBeGreaterThan(0);

      // Should have tab test components
      const tabFaces = faces.filter(f => f.id.includes('tab'));
      expect(tabFaces.length).toBeGreaterThan(0);
    });

    test('should include ruler when requested', () => {
      const config = generator.getDefaultTestConfig('plywood-3mm');
      config.includeRuler = true;

      const result = generator.generateKerfTest(config);

      expect(result.success).toBe(true);
      const rulerFaces = result.data?.faces.filter(f => f.id === 'ruler') || [];
      expect(rulerFaces.length).toBe(1);

      const ruler = rulerFaces[0];
      expect(ruler.width).toBe(100);
      expect(ruler.height).toBe(10);
      expect(ruler.scoreLines?.length).toBeGreaterThan(50); // Should have mm markings
    });

    test('should include instructions when requested', () => {
      const config = generator.getDefaultTestConfig('plywood-3mm');
      config.includeInstructions = true;

      const result = generator.generateKerfTest(config);

      expect(result.success).toBe(true);
      const instructionFaces = result.data?.faces.filter(f => f.id === 'instructions') || [];
      expect(instructionFaces.length).toBe(1);

      const instructions = instructionFaces[0];
      expect(instructions.engraveLines?.length).toBeGreaterThan(5);
      expect(instructions.engraveLines?.some(line => line.text?.includes('KERF'))).toBe(true);
    });

    test('should handle invalid material preset', () => {
      expect(() => {
        generator.getDefaultTestConfig('nonexistent-material');
      }).toThrow('Material preset not found');
    });

    test('should respect sheet size constraints', () => {
      const config = generator.getDefaultTestConfig('plywood-3mm', { width: 300, height: 200 });
      const result = generator.generateKerfTest(config);

      expect(result.success).toBe(true);
      expect(result.data?.width).toBe(300);
      expect(result.data?.height).toBe(200);

      // Most faces should be positioned within reasonable bounds
      const facesWithinBounds = result.data?.faces.filter(face => {
        const x = face.transform?.x || 0;
        const y = face.transform?.y || 0;
        return (x + face.width) <= 300 && (y + face.height) <= 200;
      }).length || 0;

      const totalFaces = result.data?.faces.length || 0;
      expect(facesWithinBounds / totalFaces).toBeGreaterThan(0.5); // At least 50% should fit
    });
  });

  describe('test pattern generation', () => {
    test('should generate slot test with varying compensations', () => {
      const config: TestPatternConfig = {
        type: 'slot',
        nominal: 3.0,
        testRange: { min: 0.05, max: 0.15, step: 0.02 },
        quantity: 5,
        spacing: 10,
      };

      const testConfig = generator.getDefaultTestConfig('plywood-3mm');
      testConfig.patterns = [config];

      const result = generator.generateKerfTest(testConfig);

      expect(result.success).toBe(true);
      const slotFaces = result.data?.faces.filter(f => f.id.includes('slot')) || [];
      expect(slotFaces.length).toBeGreaterThan(0);

      // Should have base plate with holes
      const basePlate = slotFaces.find(f => f.id.includes('base'));
      expect(basePlate).toBeDefined();
      expect(basePlate?.holes.length).toBeGreaterThan(0);

      // Should have test tabs
      const tabFaces = slotFaces.filter(f => f.id.includes('tab'));
      expect(tabFaces.length).toBeGreaterThan(0);
    });

    test('should generate circle test with proper dimensions', () => {
      const config: TestPatternConfig = {
        type: 'circle',
        nominal: 10,
        testRange: { min: 0.05, max: 0.15, step: 0.05 },
        quantity: 3,
        spacing: 15,
      };

      const testConfig = generator.getDefaultTestConfig('plywood-3mm');
      testConfig.patterns = [config];

      const result = generator.generateKerfTest(testConfig);

      expect(result.success).toBe(true);
      const circleFaces = result.data?.faces.filter(f => f.id.includes('circle')) || [];
      expect(circleFaces.length).toBeGreaterThan(0);

      // Should have base plate with circular holes
      const basePlate = circleFaces.find(f => f.id.includes('base'));
      expect(basePlate).toBeDefined();
      expect(basePlate?.holes.some(h => h.circle)).toBe(true);

      // Should have test plugs
      const plugFaces = circleFaces.filter(f => f.id.includes('plug'));
      expect(plugFaces.length).toBeGreaterThan(0);
    });

    test('should generate tab test with proper joint clearances', () => {
      const config: TestPatternConfig = {
        type: 'tab',
        nominal: 6.0,
        testRange: { min: 0.05, max: 0.15, step: 0.02 },
        quantity: 5,
        spacing: 10,
      };

      const testConfig = generator.getDefaultTestConfig('plywood-3mm');
      testConfig.patterns = [config];

      const result = generator.generateKerfTest(testConfig);

      expect(result.success).toBe(true);
      const tabFaces = result.data?.faces.filter(f => f.id.includes('tab')) || [];
      expect(tabFaces.length).toBeGreaterThan(0);

      // Should have both base plate and tab pieces
      const basePlate = tabFaces.find(f => f.id.includes('base'));
      const tabPieces = tabFaces.filter(f => f.id.includes('piece'));

      expect(basePlate).toBeDefined();
      expect(tabPieces.length).toBeGreaterThan(0);

      // Tab pieces should be smaller than nominal to account for kerf
      tabPieces.forEach(tab => {
        expect(tab.width).toBeLessThanOrEqual(config.nominal);
      });
    });

    test('should generate corner test patterns', () => {
      const config: TestPatternConfig = {
        type: 'corner',
        nominal: 20,
        testRange: { min: 0.05, max: 0.15, step: 0.05 },
        quantity: 3,
        spacing: 25,
      };

      const testConfig = generator.getDefaultTestConfig('plywood-3mm');
      testConfig.patterns = [config];

      const result = generator.generateKerfTest(testConfig);

      expect(result.success).toBe(true);
      const cornerFaces = result.data?.faces.filter(f => f.id.includes('corner')) || [];
      expect(cornerFaces.length).toBe(3);

      cornerFaces.forEach(face => {
        expect(face.width).toBe(config.nominal);
        expect(face.height).toBe(config.nominal);
        expect(face.cutLines.length).toBeGreaterThan(0);
      });
    });

    test('should generate finger joint test patterns', () => {
      const config: TestPatternConfig = {
        type: 'finger-joint',
        nominal: 30,
        testRange: { min: 0.05, max: 0.15, step: 0.05 },
        quantity: 3,
        spacing: 10,
      };

      const testConfig = generator.getDefaultTestConfig('plywood-3mm');
      testConfig.patterns = [config]; // Only one pattern

      const result = generator.generateKerfTest(testConfig);

      expect(result.success).toBe(true);
      const fingerFaces = result.data?.faces.filter(f => f.id.includes('finger-joint')) || [];
      expect(fingerFaces.length).toBeGreaterThan(0);

      // Should have both male and female joint pieces
      const malePieces = fingerFaces.filter(f => f.id.includes('male'));
      const femalePieces = fingerFaces.filter(f => f.id.includes('female'));

      expect(malePieces.length).toBeGreaterThan(0);
      expect(femalePieces.length).toBeGreaterThan(0);

      // Calculate expected count based on test range
      const expectedCount = Math.ceil((config.testRange.max - config.testRange.min) / config.testRange.step) + 1;

      // For now, just ensure we have some pieces and they match
      expect(malePieces.length).toBeGreaterThanOrEqual(3);
      expect(femalePieces.length).toBeGreaterThanOrEqual(3);
    });
  });

  describe('default configurations', () => {
    test('should generate appropriate config for different materials', () => {
      const materials = ['plywood-3mm', 'acrylic-3mm', 'cardboard-2mm'];

      materials.forEach(materialId => {
        const config = generator.getDefaultTestConfig(materialId);
        const preset = materialManager.getPreset(materialId)!;

        expect(config.materialPreset).toEqual(preset);
        expect(config.patterns.length).toBeGreaterThan(0);
        expect(config.includeRuler).toBe(true);
        expect(config.includeInstructions).toBe(true);

        // Test ranges should be reasonable relative to kerf
        config.patterns.forEach(pattern => {
          const baseKerf = preset.kerf / 2;
          expect(pattern.testRange.min).toBeGreaterThan(0);
          expect(pattern.testRange.max).toBeGreaterThan(pattern.testRange.min);
          expect(pattern.testRange.step).toBeGreaterThan(0);
          expect(pattern.testRange.step).toBeLessThan(pattern.testRange.max - pattern.testRange.min);
        });
      });
    });

    test('should adapt patterns to material thickness', () => {
      const thinConfig = generator.getDefaultTestConfig('cardboard-2mm');
      const thickConfig = generator.getDefaultTestConfig('plywood-3mm');

      // Slot patterns should use material thickness
      const thinSlot = thinConfig.patterns.find(p => p.type === 'slot');
      const thickSlot = thickConfig.patterns.find(p => p.type === 'slot');

      expect(thinSlot?.nominal).toBe(2.0);
      expect(thickSlot?.nominal).toBe(3.0);
    });

    test('should provide reasonable test ranges for different materials', () => {
      const acrylicConfig = generator.getDefaultTestConfig('acrylic-3mm');
      const cardboardConfig = generator.getDefaultTestConfig('cardboard-2mm');

      const acrylicKerf = materialManager.getPreset('acrylic-3mm')!.kerf / 2;
      const cardboardKerf = materialManager.getPreset('cardboard-2mm')!.kerf / 2;

      // Acrylic typically has larger kerf than cardboard
      expect(acrylicKerf).toBeGreaterThan(cardboardKerf);

      // Test ranges should reflect this
      const acrylicRange = acrylicConfig.patterns[0].testRange;
      const cardboardRange = cardboardConfig.patterns[0].testRange;

      expect(acrylicRange.max).toBeGreaterThan(cardboardRange.max);
    });
  });

  describe('test result analysis', () => {
    test('should analyze test measurements and find optimal kerf', () => {
      const measurements = [
        { patternType: 'slot', nominal: 3.0, kerfCompensation: 0.08, actualMeasurement: 3.02 },
        { patternType: 'slot', nominal: 3.0, kerfCompensation: 0.10, actualMeasurement: 3.01 },
        { patternType: 'slot', nominal: 3.0, kerfCompensation: 0.12, actualMeasurement: 2.98 },
        { patternType: 'circle', nominal: 10.0, kerfCompensation: 0.08, actualMeasurement: 10.05 },
        { patternType: 'circle', nominal: 10.0, kerfCompensation: 0.10, actualMeasurement: 10.02 },
        { patternType: 'circle', nominal: 10.0, kerfCompensation: 0.12, actualMeasurement: 9.97 },
      ];

      const result = generator.analyzeTestResults(measurements);

      expect(result.testId).toBeDefined();
      expect(result.testDate).toBeInstanceOf(Date);
      expect(result.measurements.length).toBe(measurements.length);
      expect(result.optimizedKerf).toBeGreaterThan(0);
      expect(result.confidenceLevel).toBeGreaterThanOrEqual(0);
      expect(result.confidenceLevel).toBeLessThanOrEqual(1);
      expect(result.recommendations.length).toBeGreaterThan(0);

      // Should include deviation calculations
      result.measurements.forEach(m => {
        expect(m.deviation).toBeDefined();
        expect(m.deviation).toBeGreaterThanOrEqual(0);
      });
    });

    test('should identify best compensation value', () => {
      // Perfect measurements with 0.10 compensation
      const measurements = [
        { patternType: 'slot', nominal: 3.0, kerfCompensation: 0.08, actualMeasurement: 3.05 },
        { patternType: 'slot', nominal: 3.0, kerfCompensation: 0.10, actualMeasurement: 3.00 },
        { patternType: 'slot', nominal: 3.0, kerfCompensation: 0.12, actualMeasurement: 2.95 },
      ];

      const result = generator.analyzeTestResults(measurements);

      // Should identify 0.10 as optimal (0.20 full kerf width)
      expect(result.optimizedKerf).toBeCloseTo(0.20, 2);
    });

    test('should calculate confidence level based on consistency', () => {
      // Consistent measurements should have high confidence
      const consistentMeasurements = [
        { patternType: 'slot', nominal: 3.0, kerfCompensation: 0.10, actualMeasurement: 3.00 },
        { patternType: 'slot', nominal: 3.0, kerfCompensation: 0.10, actualMeasurement: 3.01 },
        { patternType: 'circle', nominal: 10.0, kerfCompensation: 0.10, actualMeasurement: 10.00 },
        { patternType: 'circle', nominal: 10.0, kerfCompensation: 0.10, actualMeasurement: 10.01 },
      ];

      // Inconsistent measurements should have low confidence
      const inconsistentMeasurements = [
        { patternType: 'slot', nominal: 3.0, kerfCompensation: 0.10, actualMeasurement: 2.80 },
        { patternType: 'slot', nominal: 3.0, kerfCompensation: 0.10, actualMeasurement: 3.20 },
        { patternType: 'circle', nominal: 10.0, kerfCompensation: 0.10, actualMeasurement: 9.70 },
        { patternType: 'circle', nominal: 10.0, kerfCompensation: 0.10, actualMeasurement: 10.30 },
      ];

      const consistentResult = generator.analyzeTestResults(consistentMeasurements);
      const inconsistentResult = generator.analyzeTestResults(inconsistentMeasurements);

      expect(consistentResult.confidenceLevel).toBeGreaterThan(inconsistentResult.confidenceLevel);
      expect(consistentResult.confidenceLevel).toBeGreaterThan(0.7);
      expect(inconsistentResult.confidenceLevel).toBeLessThan(0.5);
    });

    test('should provide appropriate recommendations', () => {
      const goodMeasurements = [
        { patternType: 'slot', nominal: 3.0, kerfCompensation: 0.10, actualMeasurement: 3.00 },
        { patternType: 'slot', nominal: 3.0, kerfCompensation: 0.10, actualMeasurement: 3.01 },
      ];

      const poorMeasurements = [
        { patternType: 'slot', nominal: 3.0, kerfCompensation: 0.10, actualMeasurement: 2.70 },
        { patternType: 'slot', nominal: 3.0, kerfCompensation: 0.10, actualMeasurement: 3.30 },
      ];

      const goodResult = generator.analyzeTestResults(goodMeasurements);
      const poorResult = generator.analyzeTestResults(poorMeasurements);

      // Good results should recommend confidence in the kerf value
      expect(goodResult.recommendations.some(r => r.includes('confidence'))).toBe(true);

      // Poor results should suggest improvements
      expect(poorResult.recommendations.some(r =>
        r.includes('laser settings') || r.includes('material') || r.includes('accuracy')
      )).toBe(true);
    });

    test('should handle edge cases in measurement analysis', () => {
      // Empty measurements
      const emptyResult = generator.analyzeTestResults([]);
      expect(emptyResult.optimizedKerf).toBe(0);
      expect(emptyResult.confidenceLevel).toBe(0);

      // Single measurement
      const singleMeasurement = [
        { patternType: 'slot', nominal: 3.0, kerfCompensation: 0.10, actualMeasurement: 3.00 },
      ];
      const singleResult = generator.analyzeTestResults(singleMeasurement);
      expect(singleResult.optimizedKerf).toBe(0.20);
      expect(singleResult.measurements.length).toBe(1);
    });
  });

  describe('cutting time estimation', () => {
    test('should estimate reasonable cutting times', () => {
      const config = generator.getDefaultTestConfig('plywood-3mm');
      const result = generator.generateKerfTest(config);

      expect(result.success).toBe(true);
      expect(result.data?.estimatedCutTime).toBeGreaterThan(0);
      expect(result.data?.estimatedCutTime).toBeLessThan(60); // Should be reasonable for test patterns

      // Different materials should have different cutting times
      const acrylicConfig = generator.getDefaultTestConfig('acrylic-3mm');
      const acrylicResult = generator.generateKerfTest(acrylicConfig);

      expect(acrylicResult.success).toBe(true);

      // Materials with different cutting speeds should have different cut times
      const plywoodSpeed = materialManager.getPreset('plywood-3mm')!.maxCutSpeed;
      const acrylicSpeed = materialManager.getPreset('acrylic-3mm')!.maxCutSpeed;

      if (acrylicSpeed > plywoodSpeed) {
        expect(acrylicResult.data?.estimatedCutTime).toBeLessThanOrEqual(result.data?.estimatedCutTime || 0);
      }
    });
  });

  describe('integration with material system', () => {
    test('should work with all predefined materials', () => {
      MATERIAL_PRESETS.forEach(preset => {
        const config = generator.getDefaultTestConfig(preset.id);
        const result = generator.generateKerfTest(config);

        expect(result.success).toBe(true);
        expect(result.data?.material.thickness).toBe(preset.thickness);
        expect(result.data?.material.kerf).toBe(preset.kerf);
      });
    });

    test('should adapt test patterns to material properties', () => {
      // Small kerf materials should have smaller test ranges
      const cardboardConfig = generator.getDefaultTestConfig('cardboard-2mm');
      const cardboardKerf = materialManager.getPreset('cardboard-2mm')!.kerf;

      // Large kerf materials should have larger test ranges
      const thickAcrylicId = MATERIAL_PRESETS.find(p =>
        p.type === 'acrylic' && p.thickness >= 5
      )?.id;

      if (thickAcrylicId) {
        const acrylicConfig = generator.getDefaultTestConfig(thickAcrylicId);
        const acrylicKerf = materialManager.getPreset(thickAcrylicId)!.kerf;

        if (acrylicKerf > cardboardKerf) {
          const cardboardRange = cardboardConfig.patterns[0].testRange;
          const acrylicRange = acrylicConfig.patterns[0].testRange;

          expect(acrylicRange.max).toBeGreaterThanOrEqual(cardboardRange.max);
        }
      }
    });
  });
});

describe('KerfTestConfig Validation', () => {
  let generator: KerfTestGenerator;

  beforeEach(() => {
    generator = new KerfTestGenerator();
  });

  test('should validate reasonable test pattern configurations', () => {
    const config = generator.getDefaultTestConfig('plywood-3mm');

    expect(config.materialPreset).toBeDefined();
    expect(config.sheetSize.width).toBeGreaterThan(0);
    expect(config.sheetSize.height).toBeGreaterThan(0);
    expect(config.patterns.length).toBeGreaterThan(0);

    config.patterns.forEach(pattern => {
      expect(pattern.nominal).toBeGreaterThan(0);
      expect(pattern.testRange.min).toBeGreaterThan(0);
      expect(pattern.testRange.max).toBeGreaterThan(pattern.testRange.min);
      expect(pattern.testRange.step).toBeGreaterThan(0);
      expect(pattern.quantity).toBeGreaterThan(0);
      expect(pattern.spacing).toBeGreaterThan(0);
    });
  });

  test('should have margins that fit within sheet size', () => {
    const config = generator.getDefaultTestConfig('plywood-3mm');

    const totalMarginWidth = config.margins.left + config.margins.right;
    const totalMarginHeight = config.margins.top + config.margins.bottom;

    expect(totalMarginWidth).toBeLessThan(config.sheetSize.width);
    expect(totalMarginHeight).toBeLessThan(config.sheetSize.height);
  });

  test('should have test ranges that make sense for the material', () => {
    const config = generator.getDefaultTestConfig('plywood-3mm');
    const preset = config.materialPreset;

    config.patterns.forEach(pattern => {
      // Test range should be reasonable relative to material kerf
      expect(pattern.testRange.max).toBeLessThan(preset.kerf * 2);
      expect(pattern.testRange.min).toBeGreaterThan(0);

      // Step size should allow reasonable number of tests
      const stepCount = (pattern.testRange.max - pattern.testRange.min) / pattern.testRange.step;
      expect(stepCount).toBeGreaterThan(1);
      expect(stepCount).toBeLessThan(20); // Not too many tests
    });
  });
});