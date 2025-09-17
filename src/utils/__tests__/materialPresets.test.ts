/**
 * Tests for material presets and kerf compensation system
 */

import { MaterialPresetManager, MATERIAL_PRESETS, LASER_SETUPS } from '../materialPresets';

describe('MaterialPresetManager', () => {
  let manager: MaterialPresetManager;

  beforeEach(() => {
    manager = new MaterialPresetManager();
  });

  describe('preset management', () => {
    test('should load default presets', () => {
      const presets = manager.getPresets();
      expect(presets.length).toBeGreaterThan(0);
      expect(presets).toEqual(MATERIAL_PRESETS);
    });

    test('should get preset by ID', () => {
      const preset = manager.getPreset('plywood-3mm');
      expect(preset).toBeDefined();
      expect(preset?.id).toBe('plywood-3mm');
      expect(preset?.name).toBe('3mm Plywood');
      expect(preset?.thickness).toBe(3.0);
    });

    test('should return null for invalid preset ID', () => {
      const preset = manager.getPreset('nonexistent');
      expect(preset).toBeNull();
    });

    test('should filter presets by type', () => {
      const woodPresets = manager.getPresetsByType('wood');
      expect(woodPresets.length).toBeGreaterThan(0);
      woodPresets.forEach(preset => {
        expect(preset.type).toBe('wood');
      });

      const acrylicPresets = manager.getPresetsByType('acrylic');
      expect(acrylicPresets.length).toBeGreaterThan(0);
      acrylicPresets.forEach(preset => {
        expect(preset.type).toBe('acrylic');
      });
    });
  });

  describe('optimized export settings', () => {
    test('should generate export settings for valid preset', () => {
      const result = manager.getOptimizedExportSettings('plywood-3mm');

      expect(result.success).toBe(true);
      expect(result.data).toBeDefined();
      expect(result.data?.applyKerf).toBe(true);
      expect(result.data?.kerfMethod).toBe('outside');
      expect(result.data?.layers).toBeDefined();
      expect(result.data?.layers.length).toBeGreaterThan(0);
    });

    test('should handle invalid preset ID', () => {
      const result = manager.getOptimizedExportSettings('invalid-preset');

      expect(result.success).toBe(false);
      expect(result.error?.code).toBe('PRESET_NOT_FOUND');
    });

    test('should optimize for specific laser setup', () => {
      const result = manager.getOptimizedExportSettings('acrylic-3mm', 'k40-co2');

      expect(result.success).toBe(true);
      expect(result.data?.sheetSize).toBeDefined();
      expect(result.data?.sheetSize?.width).toBe(300);
      expect(result.data?.sheetSize?.height).toBe(200);
    });

    test('should generate appropriate layer settings', () => {
      const result = manager.getOptimizedExportSettings('plywood-3mm');

      expect(result.success).toBe(true);
      const layers = result.data?.layers;
      expect(layers).toBeDefined();

      const cutLayer = layers?.find(l => l.type === 'cut');
      const engraveLayer = layers?.find(l => l.type === 'engrave');

      expect(cutLayer).toBeDefined();
      expect(engraveLayer).toBeDefined();
      expect(cutLayer?.priority).toBeGreaterThan(engraveLayer?.priority || 0);
    });
  });

  describe('kerf compensation calculation', () => {
    test('should calculate kerf compensation for preset', () => {
      const result = manager.calculateKerfCompensation('plywood-3mm');

      expect(result.success).toBe(true);
      expect(result.data).toBeGreaterThan(0);
      expect(result.data).toBeLessThan(1); // Reasonable kerf value
    });

    test('should adjust for laser settings', () => {
      const normalResult = manager.calculateKerfCompensation('plywood-3mm');
      const highPowerResult = manager.calculateKerfCompensation(
        'plywood-3mm',
        undefined,
        { power: 100, speed: 500 }
      );

      expect(normalResult.success).toBe(true);
      expect(highPowerResult.success).toBe(true);
      expect(highPowerResult.data).toBeGreaterThan(normalResult.data!);
    });

    test('should handle invalid preset', () => {
      const result = manager.calculateKerfCompensation('invalid');

      expect(result.success).toBe(false);
      expect(result.error?.code).toBe('PRESET_NOT_FOUND');
    });

    test('should adjust for material type', () => {
      const woodResult = manager.calculateKerfCompensation('plywood-3mm');
      const acrylicResult = manager.calculateKerfCompensation('acrylic-3mm');

      expect(woodResult.success).toBe(true);
      expect(acrylicResult.success).toBe(true);
      // Acrylic typically has higher kerf due to melting
      expect(acrylicResult.data).toBeGreaterThan(woodResult.data!);
    });
  });

  describe('material recommendations', () => {
    test('should recommend materials based on requirements', () => {
      const recommendations = manager.getRecommendations({
        thickness: { min: 2, max: 4 },
        safety: 'strict',
        appearance: 'presentation',
      });

      expect(recommendations.length).toBeGreaterThan(0);

      // Should exclude toxic materials for strict safety
      recommendations.forEach(preset => {
        expect(['none', 'low']).toContain(preset.cuttingProfile.toxicity);
      });

      // Should prefer materials in thickness range
      recommendations.forEach(preset => {
        expect(preset.thickness).toBeGreaterThanOrEqual(2);
        expect(preset.thickness).toBeLessThanOrEqual(4);
      });
    });

    test('should prioritize acrylic for presentation', () => {
      const recommendations = manager.getRecommendations({
        appearance: 'presentation',
      });

      const acrylicCount = recommendations.filter(p => p.type === 'acrylic').length;
      const cardboardCount = recommendations.filter(p => p.type === 'cardboard').length;

      // Acrylic should be ranked higher for presentation
      if (acrylicCount > 0 && cardboardCount > 0) {
        const firstAcrylic = recommendations.findIndex(p => p.type === 'acrylic');
        const firstCardboard = recommendations.findIndex(p => p.type === 'cardboard');
        expect(firstAcrylic).toBeLessThan(firstCardboard);
      }
    });

    test('should recommend cardboard for prototyping', () => {
      const recommendations = manager.getRecommendations({
        appearance: 'prototype',
        budget: 'low',
      });

      // Should include cardboard options
      const hasCardboard = recommendations.some(p => p.type === 'cardboard');
      expect(hasCardboard).toBe(true);
    });
  });

  describe('preset validation', () => {
    test('should validate correct presets', () => {
      const preset = manager.getPreset('plywood-3mm');
      const validation = manager.validatePreset(preset!);

      expect(validation.success).toBe(true);
      expect(validation.data).toBe(true);
    });

    test('should detect invalid thickness', () => {
      const invalidPreset = {
        ...manager.getPreset('plywood-3mm')!,
        thickness: -1,
      };

      const validation = manager.validatePreset(invalidPreset);

      expect(validation.success).toBe(false);
      expect(validation.error?.code).toBe('INVALID_THICKNESS');
    });

    test('should detect invalid kerf', () => {
      const invalidPreset = {
        ...manager.getPreset('plywood-3mm')!,
        kerf: -0.1,
      };

      const validation = manager.validatePreset(invalidPreset);

      expect(validation.success).toBe(false);
      expect(validation.error?.code).toBe('INVALID_KERF');
    });

    test('should warn about unusual kerf values', () => {
      const unusualPreset = {
        ...manager.getPreset('plywood-3mm')!,
        kerf: 5.0, // Larger than thickness
      };

      const validation = manager.validatePreset(unusualPreset);

      expect(validation.success).toBe(true);
      expect(validation.warnings.length).toBeGreaterThan(0);
      expect(validation.warnings[0]).toContain('larger than material thickness');
    });

    test('should warn about small feature sizes', () => {
      const invalidPreset = {
        ...manager.getPreset('plywood-3mm')!,
        minFeatureSize: 0.05, // Very small
      };

      const validation = manager.validatePreset(invalidPreset);

      expect(validation.success).toBe(true);
      expect(validation.warnings.some(w => w.includes('twice the kerf'))).toBe(true);
    });
  });

  describe('custom presets', () => {
    test('should add custom preset', () => {
      const customPreset = {
        id: 'custom-test',
        name: 'Test Material',
        type: 'custom' as const,
        thickness: 2.0,
        kerf: 0.1,
        minFeatureSize: 0.8,
        maxCutSpeed: 600,
        recommendedPower: 75,
        description: 'Test material for unit tests',
        density: 0.5,
        thermalProperties: {
          thermalConductivity: 0.1,
        },
        cuttingProfile: {
          hazeProduction: 'low' as const,
          edgeQuality: 'good' as const,
          flamability: 'low' as const,
          toxicity: 'none' as const,
        },
        exportSettings: {
          kerfCompensation: 'outside' as const,
          layerOptimization: true,
          speedOptimization: false,
        },
        laserSettings: {},
      };

      manager.addCustomPreset(customPreset);

      const retrieved = manager.getPreset('custom-test');
      expect(retrieved).toEqual(customPreset);
    });
  });

  describe('laser setup integration', () => {
    test('should get laser setup by ID', () => {
      const setup = manager.getLaserSetup('k40-co2');
      expect(setup).toBeDefined();
      expect(setup?.id).toBe('k40-co2');
      expect(setup?.name).toBe('K40 CO2 Laser');
      expect(setup?.power).toBe(40);
    });

    test('should handle invalid laser setup ID', () => {
      const setup = manager.getLaserSetup('nonexistent');
      expect(setup).toBeNull();
    });
  });
});

describe('Material Presets Data Validation', () => {
  test('should have valid preset structure', () => {
    MATERIAL_PRESETS.forEach(preset => {
      expect(preset.id).toBeDefined();
      expect(preset.name).toBeDefined();
      expect(preset.type).toMatch(/^(wood|acrylic|metal|fabric|cardboard|custom)$/);
      expect(preset.thickness).toBeGreaterThan(0);
      expect(preset.kerf).toBeGreaterThanOrEqual(0);
      expect(preset.minFeatureSize).toBeGreaterThan(0);
      expect(preset.maxCutSpeed).toBeGreaterThan(0);
      expect(preset.recommendedPower).toBeGreaterThan(0);
      expect(preset.recommendedPower).toBeLessThanOrEqual(100);
      expect(preset.description).toBeDefined();
      expect(preset.density).toBeGreaterThan(0);
      expect(preset.thermalProperties).toBeDefined();
      expect(preset.cuttingProfile).toBeDefined();
      expect(preset.exportSettings).toBeDefined();
      expect(preset.laserSettings).toBeDefined();
    });
  });

  test('should have unique preset IDs', () => {
    const ids = MATERIAL_PRESETS.map(p => p.id);
    const uniqueIds = new Set(ids);
    expect(uniqueIds.size).toBe(ids.length);
  });

  test('should have valid cutting profiles', () => {
    MATERIAL_PRESETS.forEach(preset => {
      expect(['low', 'medium', 'high']).toContain(preset.cuttingProfile.hazeProduction);
      expect(['excellent', 'good', 'fair', 'poor']).toContain(preset.cuttingProfile.edgeQuality);
      expect(['low', 'medium', 'high']).toContain(preset.cuttingProfile.flamability);
      expect(['none', 'low', 'medium', 'high']).toContain(preset.cuttingProfile.toxicity);
    });
  });

  test('should have valid export settings', () => {
    MATERIAL_PRESETS.forEach(preset => {
      expect(['inside', 'outside', 'both']).toContain(preset.exportSettings.kerfCompensation);
      expect(typeof preset.exportSettings.layerOptimization).toBe('boolean');
      expect(typeof preset.exportSettings.speedOptimization).toBe('boolean');
    });
  });

  test('should have consistent laser settings', () => {
    MATERIAL_PRESETS.forEach(preset => {
      Object.values(preset.laserSettings).forEach(settings => {
        expect(settings.power).toBeGreaterThan(0);
        expect(settings.power).toBeLessThanOrEqual(100);
        expect(settings.speed).toBeGreaterThan(0);
        expect(settings.passes).toBeGreaterThan(0);
        expect(typeof settings.airAssist).toBe('boolean');
      });
    });
  });
});

describe('Laser Setups Data Validation', () => {
  test('should have valid laser setup structure', () => {
    LASER_SETUPS.forEach(setup => {
      expect(setup.id).toBeDefined();
      expect(setup.name).toBeDefined();
      expect(['CO2', 'fiber', 'diode']).toContain(setup.type);
      expect(setup.power).toBeGreaterThan(0);
      expect(setup.bedSize.width).toBeGreaterThan(0);
      expect(setup.bedSize.height).toBeGreaterThan(0);
      expect(setup.accuracy).toBeGreaterThan(0);
      expect(setup.kerf).toBeGreaterThan(0);
      expect(setup.softwareCompatibility).toBeInstanceOf(Array);
      expect(setup.softwareCompatibility.length).toBeGreaterThan(0);
    });
  });

  test('should have unique setup IDs', () => {
    const ids = LASER_SETUPS.map(s => s.id);
    const uniqueIds = new Set(ids);
    expect(uniqueIds.size).toBe(ids.length);
  });

  test('should have reasonable bed sizes', () => {
    LASER_SETUPS.forEach(setup => {
      // Bed sizes should be reasonable (between 10cm and 2m)
      expect(setup.bedSize.width).toBeGreaterThan(100);
      expect(setup.bedSize.width).toBeLessThan(2000);
      expect(setup.bedSize.height).toBeGreaterThan(100);
      expect(setup.bedSize.height).toBeLessThan(2000);
    });
  });

  test('should have appropriate accuracy values', () => {
    LASER_SETUPS.forEach(setup => {
      // Accuracy should be between 0.01mm and 1mm
      expect(setup.accuracy).toBeGreaterThan(0.001);
      expect(setup.accuracy).toBeLessThan(1.0);
    });
  });
});