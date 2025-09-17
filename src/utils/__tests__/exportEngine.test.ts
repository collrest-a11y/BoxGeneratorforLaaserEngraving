/**
 * Comprehensive tests for the export engine
 */

import { ExportEngine, EXPORT_FORMATS, DEFAULT_LASER_LAYERS } from '../exportEngine';
import { MaterialPresetManager } from '../materialPresets';
import { LayerManager } from '../layerManager';
import { ExportValidator } from '../exportValidator';
import type { BoxGeometry, MaterialGeometry, BoxFace } from '@/types/geometry';

// Mock geometry for testing
const createMockGeometry = (): BoxGeometry => ({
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
    {
      id: 'front',
      type: 'front',
      width: 100,
      height: 50,
      thickness: 3.0,
      joints: [],
      holes: [
        {
          id: 'hole1',
          position: { x: 50, y: 25 },
          shape: 'circle',
          circle: { center: { x: 50, y: 25 }, radius: 5 },
          kerfCompensated: false,
        },
      ],
      engravings: [],
    },
  ],
  joints: [],
  boundingBox: { topLeft: { x: 0, y: 0 }, width: 220, height: 50 },
  totalArea: 5000,
  estimatedCutTime: 5.0,
});

describe('ExportEngine', () => {
  let exportEngine: ExportEngine;
  let mockGeometry: BoxGeometry;

  beforeEach(() => {
    exportEngine = new ExportEngine();
    mockGeometry = createMockGeometry();
  });

  describe('getDefaultOptions', () => {
    test('should return valid SVG default options', () => {
      const options = exportEngine.getDefaultOptions('svg');

      expect(options.format.type).toBe('svg');
      expect(options.format.supportsLayers).toBe(true);
      expect(options.format.supportsKerf).toBe(true);
      expect(options.applyKerf).toBe(true);
      expect(options.separateLayers).toBe(true);
      expect(options.precision).toBe(3);
      expect(options.units).toBe('mm');
      expect(options.layers).toHaveLength(4); // Cut, Score, Engrave, Guide
    });

    test('should return valid DXF default options', () => {
      const options = exportEngine.getDefaultOptions('dxf');

      expect(options.format.type).toBe('dxf');
      expect(options.format.supportsLayers).toBe(true);
      expect(options.format.supportsKerf).toBe(true);
    });

    test('should return valid PDF default options', () => {
      const options = exportEngine.getDefaultOptions('pdf');

      expect(options.format.type).toBe('pdf');
      expect(options.format.supportsLayers).toBe(false);
      expect(options.includeDimensions).toBe(true);
      expect(options.format.maxDimensions).toEqual({ width: 210, height: 297 });
    });
  });

  describe('exportGeometry', () => {
    test('should successfully export to SVG format', async () => {
      const options = exportEngine.getDefaultOptions('svg');
      const result = await exportEngine.exportGeometry(mockGeometry, options);

      expect(result.success).toBe(true);
      expect(result.data).toBeDefined();
      expect(typeof result.data).toBe('string');
      expect(result.format.type).toBe('svg');
      expect(result.metadata.partCount).toBe(2);
      expect(result.metadata.fileSize).toBeGreaterThan(0);
    });

    test('should successfully export to DXF format', async () => {
      const options = exportEngine.getDefaultOptions('dxf');
      const result = await exportEngine.exportGeometry(mockGeometry, options);

      expect(result.success).toBe(true);
      expect(result.data).toBeDefined();
      expect(typeof result.data).toBe('string');
      expect(result.format.type).toBe('dxf');
    });

    test('should successfully export to PDF format', async () => {
      const options = exportEngine.getDefaultOptions('pdf');
      const result = await exportEngine.exportGeometry(mockGeometry, options);

      expect(result.success).toBe(true);
      expect(result.data).toBeDefined();
      expect(result.data instanceof Uint8Array).toBe(true);
      expect(result.format.type).toBe('pdf');
    });

    test('should apply kerf compensation when enabled', async () => {
      const options = exportEngine.getDefaultOptions('svg');
      options.applyKerf = true;
      options.kerfMethod = 'outside';

      const result = await exportEngine.exportGeometry(mockGeometry, options);

      expect(result.success).toBe(true);
      expect(result.warnings).toBeDefined();
    });

    test('should handle invalid geometry gracefully', async () => {
      const invalidGeometry: BoxGeometry = {
        ...mockGeometry,
        faces: [],
      };

      const options = exportEngine.getDefaultOptions('svg');
      const result = await exportEngine.exportGeometry(invalidGeometry, options);

      expect(result.success).toBe(false);
      expect(result.error).toContain('No faces to export');
    });

    test('should validate layer configuration', async () => {
      const options = exportEngine.getDefaultOptions('svg');
      options.separateLayers = true;
      options.layers = []; // No layers defined

      const result = await exportEngine.exportGeometry(mockGeometry, options);

      expect(result.success).toBe(false);
      expect(result.error).toContain('No layers');
    });

    test('should handle sheet size constraints', async () => {
      const options = exportEngine.getDefaultOptions('pdf');
      options.sheetSize = { width: 50, height: 50 }; // Too small for layout

      const result = await exportEngine.exportGeometry(mockGeometry, options);

      expect(result.success).toBe(false);
      expect(result.warnings.some(w => w.includes('exceed'))).toBe(true);
    });
  });

  describe('metadata calculation', () => {
    test('should calculate correct metadata', async () => {
      const options = exportEngine.getDefaultOptions('svg');
      const result = await exportEngine.exportGeometry(mockGeometry, options);

      expect(result.success).toBe(true);
      expect(result.metadata.partCount).toBe(mockGeometry.faces.length);
      expect(result.metadata.totalArea).toBe(mockGeometry.totalArea);
      expect(result.metadata.estimatedCutTime).toBe(mockGeometry.estimatedCutTime);
      expect(result.metadata.layers).toEqual(['Cut', 'Score', 'Engrave', 'Guide']);
      expect(result.metadata.bounds.width).toBeGreaterThan(0);
      expect(result.metadata.bounds.height).toBeGreaterThan(0);
    });

    test('should calculate sheet utilization when sheet size provided', async () => {
      const options = exportEngine.getDefaultOptions('svg');
      options.sheetSize = { width: 300, height: 200 };

      const result = await exportEngine.exportGeometry(mockGeometry, options);

      expect(result.success).toBe(true);
      expect(result.metadata.sheetUtilization).toBeDefined();
      expect(result.metadata.sheetUtilization).toBeGreaterThan(0);
      expect(result.metadata.sheetUtilization).toBeLessThanOrEqual(100);
    });
  });

  describe('format-specific features', () => {
    test('should include layers in SVG export when enabled', async () => {
      const options = exportEngine.getDefaultOptions('svg');
      options.separateLayers = true;

      const result = await exportEngine.exportGeometry(mockGeometry, options);

      expect(result.success).toBe(true);
      expect(result.metadata.layers.length).toBeGreaterThan(1);
    });

    test('should respect PDF page size limitations', async () => {
      const largeGeometry: BoxGeometry = {
        ...mockGeometry,
        faces: [
          {
            id: 'large-face',
            type: 'bottom',
            width: 400, // Larger than A4
            height: 400,
            thickness: 3.0,
            joints: [],
            holes: [],
            engravings: [],
          },
        ],
      };

      const options = exportEngine.getDefaultOptions('pdf');
      const result = await exportEngine.exportGeometry(largeGeometry, options);

      expect(result.warnings.some(w => w.includes('exceed'))).toBe(true);
    });
  });

  describe('error handling', () => {
    test('should handle malformed export options', async () => {
      const options = exportEngine.getDefaultOptions('svg');
      options.precision = -1; // Invalid precision

      const result = await exportEngine.exportGeometry(mockGeometry, options);

      expect(result.warnings.some(w => w.includes('precision'))).toBe(true);
    });

    test('should validate material constraints', async () => {
      const invalidMaterial: MaterialGeometry = {
        thickness: -1, // Invalid
        kerf: -0.1, // Invalid
        burn: 0.075,
        minFeatureSize: 1.0,
      };

      const geometryWithInvalidMaterial: BoxGeometry = {
        ...mockGeometry,
        material: invalidMaterial,
      };

      const options = exportEngine.getDefaultOptions('svg');
      const result = await exportEngine.exportGeometry(geometryWithInvalidMaterial, options);

      expect(result.success).toBe(false);
    });
  });
});

describe('Export Format Definitions', () => {
  test('should have valid format definitions', () => {
    Object.values(EXPORT_FORMATS).forEach(format => {
      expect(format.type).toBeDefined();
      expect(format.name).toBeDefined();
      expect(format.extension).toBeDefined();
      expect(format.mimeType).toBeDefined();
      expect(typeof format.supportsLayers).toBe('boolean');
      expect(typeof format.supportsKerf).toBe('boolean');
    });
  });

  test('should have unique format types', () => {
    const types = Object.values(EXPORT_FORMATS).map(f => f.type);
    const uniqueTypes = new Set(types);
    expect(uniqueTypes.size).toBe(types.length);
  });
});

describe('Default Laser Layers', () => {
  test('should have valid default layer configuration', () => {
    expect(DEFAULT_LASER_LAYERS).toHaveLength(4);

    DEFAULT_LASER_LAYERS.forEach(layer => {
      expect(layer.name).toBeDefined();
      expect(layer.type).toMatch(/^(cut|score|engrave|guide)$/);
      expect(layer.color).toMatch(/^#[0-9A-Fa-f]{6}$/);
      expect(layer.strokeWidth).toBeGreaterThan(0);
      expect(layer.priority).toBeGreaterThanOrEqual(0);
      expect(typeof layer.enabled).toBe('boolean');
    });
  });

  test('should have correct cutting order priorities', () => {
    const cutLayer = DEFAULT_LASER_LAYERS.find(l => l.type === 'cut');
    const engraveLayer = DEFAULT_LASER_LAYERS.find(l => l.type === 'engrave');

    expect(cutLayer).toBeDefined();
    expect(engraveLayer).toBeDefined();
    expect(cutLayer!.priority).toBeGreaterThan(engraveLayer!.priority);
  });
});

describe('Integration Tests', () => {
  let materialManager: MaterialPresetManager;
  let layerManager: LayerManager;
  let validator: ExportValidator;

  beforeEach(() => {
    materialManager = new MaterialPresetManager();
    layerManager = new LayerManager();
    validator = new ExportValidator();
  });

  test('should integrate with material presets', async () => {
    const exportEngine = new ExportEngine();
    const options = exportEngine.getDefaultOptions('svg');

    // Get optimized settings for plywood
    const optimizedSettings = materialManager.getOptimizedExportSettings('plywood-3mm');
    expect(optimizedSettings.success).toBe(true);

    // Apply optimized settings
    Object.assign(options, optimizedSettings.data);

    const result = await exportEngine.exportGeometry(mockGeometry, options);
    expect(result.success).toBe(true);
  });

  test('should integrate with laser software profiles', async () => {
    const exportEngine = new ExportEngine();
    const options = exportEngine.getDefaultOptions('svg');

    // Optimize for LightBurn
    const optimizedLayers = layerManager.optimizeForSoftware(
      options.layers,
      'lightburn'
    );

    options.layers = optimizedLayers;

    const result = await exportEngine.exportGeometry(mockGeometry, options);
    expect(result.success).toBe(true);
  });

  test('should validate complete export configuration', () => {
    const options = exportEngine.getDefaultOptions('svg');
    const materialPreset = materialManager.getPreset('plywood-3mm');
    const softwareProfile = layerManager.getSoftwareProfile('lightburn');

    const validation = validator.validateExport(
      mockGeometry,
      options,
      materialPreset!,
      softwareProfile!
    );

    expect(validation.overall).toMatch(/^(pass|warning|fail)$/);
    expect(validation.categories).toBeDefined();
    expect(validation.summary.estimatedSuccess).toBeGreaterThanOrEqual(0);
    expect(validation.summary.estimatedSuccess).toBeLessThanOrEqual(100);
  });

  test('should generate optimization recommendations', () => {
    const options = exportEngine.getDefaultOptions('svg');

    const optimizations = validator.generateOptimizations(
      mockGeometry,
      options
    );

    expect(optimizations.fileSize).toBeDefined();
    expect(optimizations.cuttingTime).toBeDefined();
    expect(optimizations.materialUsage).toBeDefined();
    expect(optimizations.quality).toBeDefined();
    expect(optimizations.quality.score).toBeGreaterThanOrEqual(0);
    expect(optimizations.quality.score).toBeLessThanOrEqual(100);
  });
});

describe('Performance Tests', () => {
  test('should export small geometry quickly', async () => {
    const exportEngine = new ExportEngine();
    const options = exportEngine.getDefaultOptions('svg');

    const startTime = Date.now();
    const result = await exportEngine.exportGeometry(mockGeometry, options);
    const endTime = Date.now();

    expect(result.success).toBe(true);
    expect(endTime - startTime).toBeLessThan(2000); // Should complete in under 2 seconds
  });

  test('should handle complex geometry efficiently', async () => {
    const complexGeometry: BoxGeometry = {
      ...mockGeometry,
      faces: Array.from({ length: 20 }, (_, i) => ({
        id: `face-${i}`,
        type: 'bottom' as const,
        width: 50 + i,
        height: 30 + i,
        thickness: 3.0,
        joints: [],
        holes: Array.from({ length: 5 }, (_, j) => ({
          id: `hole-${i}-${j}`,
          position: { x: 10 + j * 8, y: 15 },
          shape: 'circle' as const,
          circle: { center: { x: 10 + j * 8, y: 15 }, radius: 2 },
          kerfCompensated: false,
        })),
        engravings: [],
      })),
    };

    const exportEngine = new ExportEngine();
    const options = exportEngine.getDefaultOptions('svg');

    const startTime = Date.now();
    const result = await exportEngine.exportGeometry(complexGeometry, options);
    const endTime = Date.now();

    expect(result.success).toBe(true);
    expect(endTime - startTime).toBeLessThan(5000); // Should complete in under 5 seconds
  });
});