/**
 * Tests for export validation system
 */

import { ExportValidator } from '../exportValidator';
import { MaterialPresetManager } from '../materialPresets';
import { LayerManager } from '../layerManager';
import { ExportEngine } from '../exportEngine';
import type { BoxGeometry, MaterialGeometry } from '@/types/geometry';

describe('ExportValidator', () => {
  let validator: ExportValidator;
  let materialManager: MaterialPresetManager;
  let layerManager: LayerManager;
  let exportEngine: ExportEngine;

  beforeEach(() => {
    validator = new ExportValidator();
    materialManager = new MaterialPresetManager();
    layerManager = new LayerManager();
    exportEngine = new ExportEngine();
  });

  const createValidGeometry = (): BoxGeometry => ({
    id: 'test-box',
    dimensions: { width: 100, height: 50, depth: 30 },
    material: {
      thickness: 3.0,
      kerf: 0.15,
      burn: 0.075,
      minFeatureSize: 1.0,
    },
    faces: [
      {
        id: 'bottom',
        type: 'bottom',
        width: 100,
        height: 30,
        thickness: 3.0,
        joints: [],
        holes: [],
        engravings: [],
      },
    ],
    joints: [],
    boundingBox: { topLeft: { x: 0, y: 0 }, width: 100, height: 30 },
    totalArea: 3000,
    estimatedCutTime: 2.0,
  });

  describe('validateExport', () => {
    test('should pass validation for valid configuration', () => {
      const geometry = createValidGeometry();
      const options = exportEngine.getDefaultOptions('svg');

      const validation = validator.validateExport(geometry, options);

      expect(validation.overall).toBe('pass');
      expect(validation.summary.criticalIssues).toBe(0);
      expect(validation.summary.estimatedSuccess).toBeGreaterThan(80);
    });

    test('should detect geometry issues', () => {
      const geometry = createValidGeometry();
      // Add very small part
      geometry.faces.push({
        id: 'tiny-part',
        type: 'front',
        width: 2, // Too small
        height: 2,
        thickness: 3.0,
        joints: [],
        holes: [],
        engravings: [],
      });

      const options = exportEngine.getDefaultOptions('svg');
      const validation = validator.validateExport(geometry, options);

      expect(validation.categories.geometry.issues).toContainEqual(
        expect.objectContaining({
          code: 'SMALL_PART',
          severity: 'medium',
        })
      );
    });

    test('should detect material issues', () => {
      const geometry = createValidGeometry();
      geometry.material.kerf = -0.1; // Invalid kerf

      const options = exportEngine.getDefaultOptions('svg');
      const validation = validator.validateExport(geometry, options);

      expect(validation.categories.material.status).toBe('fail');
      expect(validation.categories.material.issues).toContainEqual(
        expect.objectContaining({
          code: 'INVALID_KERF',
          type: 'error',
        })
      );
    });

    test('should detect export configuration issues', () => {
      const geometry = createValidGeometry();
      const options = exportEngine.getDefaultOptions('svg');
      options.separateLayers = true;
      options.layers = []; // No layers defined

      const validation = validator.validateExport(geometry, options);

      expect(validation.categories.export.status).toBe('fail');
      expect(validation.categories.export.issues).toContainEqual(
        expect.objectContaining({
          code: 'NO_LAYERS',
          type: 'error',
        })
      );
    });

    test('should detect software compatibility issues', () => {
      const geometry = createValidGeometry();
      const options = exportEngine.getDefaultOptions('dxf');
      const softwareProfile = layerManager.getSoftwareProfile('glowforge');

      const validation = validator.validateExport(geometry, options, undefined, softwareProfile);

      expect(validation.categories.software.issues).toContainEqual(
        expect.objectContaining({
          code: 'UNSUPPORTED_FORMAT',
          type: 'error',
        })
      );
    });

    test('should detect manufacturing issues', () => {
      const geometry = createValidGeometry();
      // Add hole that's too large relative to part
      geometry.faces[0].holes = [
        {
          id: 'large-hole',
          position: { x: 50, y: 15 },
          shape: 'circle',
          circle: { center: { x: 50, y: 15 }, radius: 40 }, // Too large
          kerfCompensated: false,
        },
      ];

      const options = exportEngine.getDefaultOptions('svg');
      const validation = validator.validateExport(geometry, options);

      expect(validation.categories.manufacturing.issues).toContainEqual(
        expect.objectContaining({
          code: 'HOLE_TOO_LARGE',
          type: 'error',
        })
      );
    });

    test('should warn about toxic materials', () => {
      const geometry = createValidGeometry();
      const options = exportEngine.getDefaultOptions('svg');
      const materialPreset = materialManager.getPreset('mdf-3mm'); // MDF has medium toxicity

      const validation = validator.validateExport(geometry, options, materialPreset);

      expect(validation.categories.material.issues).toContainEqual(
        expect.objectContaining({
          code: 'TOXIC_MATERIAL',
          type: 'warning',
        })
      );
    });
  });

  describe('generateOptimizations', () => {
    test('should generate optimization recommendations', () => {
      const geometry = createValidGeometry();
      const options = exportEngine.getDefaultOptions('svg');

      const optimizations = validator.generateOptimizations(geometry, options);

      expect(optimizations.fileSize.current).toBeGreaterThanOrEqual(0);
      expect(optimizations.fileSize.optimized).toBeGreaterThanOrEqual(0);
      expect(optimizations.fileSize.savings).toBeGreaterThanOrEqual(0);

      expect(optimizations.cuttingTime.current).toBeGreaterThan(0);
      expect(optimizations.cuttingTime.optimized).toBeGreaterThan(0);
      expect(optimizations.cuttingTime.savings).toBeGreaterThanOrEqual(0);

      expect(optimizations.materialUsage.utilization).toBeGreaterThanOrEqual(0);
      expect(optimizations.materialUsage.suggestions).toBeInstanceOf(Array);

      expect(optimizations.quality.score).toBeGreaterThanOrEqual(0);
      expect(optimizations.quality.score).toBeLessThanOrEqual(100);
      expect(optimizations.quality.improvements).toBeInstanceOf(Array);
    });

    test('should suggest improvements for poor configurations', () => {
      const geometry = createValidGeometry();
      const options = exportEngine.getDefaultOptions('svg');
      options.applyKerf = false; // Poor choice
      options.precision = 1; // Low precision

      const optimizations = validator.generateOptimizations(geometry, options);

      expect(optimizations.quality.improvements).toContain(
        'Enable kerf compensation for better fit'
      );
      expect(optimizations.quality.improvements).toContain(
        'Increase precision for better accuracy'
      );
    });

    test('should calculate material utilization correctly', () => {
      const geometry = createValidGeometry();
      const options = exportEngine.getDefaultOptions('svg');
      options.sheetSize = { width: 200, height: 100 };

      const optimizations = validator.generateOptimizations(geometry, options);

      expect(optimizations.materialUsage.utilization).toBeGreaterThan(0);
      expect(optimizations.materialUsage.utilization).toBeLessThanOrEqual(100);
      expect(optimizations.materialUsage.waste).toBeGreaterThanOrEqual(0);
    });
  });

  describe('edge cases', () => {
    test('should handle empty geometry', () => {
      const geometry = createValidGeometry();
      geometry.faces = [];

      const options = exportEngine.getDefaultOptions('svg');
      const validation = validator.validateExport(geometry, options);

      expect(validation.categories.geometry.status).toBe('fail');
    });

    test('should handle extreme precision values', () => {
      const geometry = createValidGeometry();
      const options = exportEngine.getDefaultOptions('svg');
      options.precision = 10; // Very high

      const validation = validator.validateExport(geometry, options);

      expect(validation.categories.export.issues).toContainEqual(
        expect.objectContaining({
          code: 'INVALID_PRECISION',
          type: 'warning',
        })
      );
    });

    test('should handle very large parts', () => {
      const geometry = createValidGeometry();
      geometry.faces[0].width = 600; // Very large
      geometry.faces[0].height = 600;

      const options = exportEngine.getDefaultOptions('svg');
      const validation = validator.validateExport(geometry, options);

      expect(validation.categories.geometry.issues).toContainEqual(
        expect.objectContaining({
          code: 'LARGE_PART',
          type: 'warning',
        })
      );
    });

    test('should handle conflicting layer colors', () => {
      const geometry = createValidGeometry();
      const options = exportEngine.getDefaultOptions('svg');
      // Set duplicate colors
      options.layers[0].color = '#FF0000';
      options.layers[1].color = '#FF0000';

      const validation = validator.validateExport(geometry, options);

      expect(validation.categories.export.issues).toContainEqual(
        expect.objectContaining({
          code: 'DUPLICATE_LAYER_COLORS',
          type: 'warning',
        })
      );
    });

    test('should handle sheet size constraints', () => {
      const geometry = createValidGeometry();
      const options = exportEngine.getDefaultOptions('svg');
      options.sheetSize = { width: 50, height: 50 }; // Too small

      const validation = validator.validateExport(geometry, options);

      expect(validation.categories.export.issues).toContainEqual(
        expect.objectContaining({
          code: 'EXCEEDS_SHEET_SIZE',
          type: 'error',
        })
      );
    });
  });

  describe('validation categories', () => {
    test('should provide detailed geometry validation', () => {
      const geometry = createValidGeometry();
      // Add various issues
      geometry.faces.push({
        id: 'problematic',
        type: 'front',
        width: 1, // Too small
        height: 1000, // Too large in one dimension
        thickness: 3.0,
        joints: [],
        holes: [
          {
            id: 'tiny-hole',
            position: { x: 0.5, y: 0.5 },
            shape: 'circle',
            circle: { center: { x: 0.5, y: 0.5 }, radius: 0.1 }, // Too small
            kerfCompensated: false,
          },
        ],
        engravings: [],
      });

      const options = exportEngine.getDefaultOptions('svg');
      const validation = validator.validateExport(geometry, options);

      expect(validation.categories.geometry.issues.length).toBeGreaterThan(1);
      expect(validation.categories.geometry.score).toBeLessThan(100);
    });

    test('should provide material safety warnings', () => {
      const geometry = createValidGeometry();
      const options = exportEngine.getDefaultOptions('svg');

      // Create a high-toxicity material preset
      const dangerousMaterial = materialManager.getPreset('mdf-3mm');

      const validation = validator.validateExport(geometry, options, dangerousMaterial);

      expect(validation.categories.material.issues).toContainEqual(
        expect.objectContaining({
          severity: 'high',
          type: 'warning',
        })
      );
    });

    test('should validate software feature support', () => {
      const geometry = createValidGeometry();
      const options = exportEngine.getDefaultOptions('svg');
      options.layers.forEach(layer => {
        layer.power = 80; // Set power settings
        layer.speed = 1000; // Set speed settings
      });

      const softwareProfile = layerManager.getSoftwareProfile('k40whisperer');
      const validation = validator.validateExport(geometry, options, undefined, softwareProfile);

      // K40 Whisperer doesn't support variable power
      expect(validation.categories.software.issues).toContainEqual(
        expect.objectContaining({
          code: 'POWER_NOT_SUPPORTED',
          type: 'warning',
        })
      );
    });
  });

  describe('validation scoring', () => {
    test('should score perfect configuration highly', () => {
      const geometry = createValidGeometry();
      const options = exportEngine.getDefaultOptions('svg');
      const materialPreset = materialManager.getPreset('plywood-3mm');
      const softwareProfile = layerManager.getSoftwareProfile('lightburn');

      const validation = validator.validateExport(geometry, options, materialPreset, softwareProfile);

      expect(validation.summary.estimatedSuccess).toBeGreaterThan(90);
      Object.values(validation.categories).forEach(category => {
        expect(category.score).toBeGreaterThan(80);
      });
    });

    test('should penalize configurations with critical issues', () => {
      const geometry = createValidGeometry();
      geometry.material.thickness = -1; // Critical issue

      const options = exportEngine.getDefaultOptions('svg');
      const validation = validator.validateExport(geometry, options);

      expect(validation.summary.criticalIssues).toBeGreaterThan(0);
      expect(validation.summary.estimatedSuccess).toBeLessThan(50);
      expect(validation.overall).toBe('fail');
    });

    test('should appropriately weight different issue types', () => {
      const geometry = createValidGeometry();
      const options = exportEngine.getDefaultOptions('svg');

      // Add warning-level issue
      options.precision = 7; // High but not critical

      const validation = validator.validateExport(geometry, options);

      expect(validation.overall).toBe('warning');
      expect(validation.summary.estimatedSuccess).toBeGreaterThan(70);
      expect(validation.summary.estimatedSuccess).toBeLessThan(100);
    });
  });
});