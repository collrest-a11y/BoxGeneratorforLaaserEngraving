/**
 * Tests for material recommendation engine with kerf calibration integration
 */

import {
  MaterialRecommendationEngine,
  type RecommendationCriteria,
  type KerfCalibrationData,
  type MaterialRecommendation,
} from '../materialRecommendationEngine';
import { MATERIAL_PRESETS, LASER_SETUPS } from '../materialPresets';
import type { KerfTestResult } from '../kerfTestGenerator';

// Mock localStorage
const localStorageMock = (() => {
  let store: Record<string, string> = {};
  return {
    getItem: jest.fn((key: string) => store[key] || null),
    setItem: jest.fn((key: string, value: string) => {
      store[key] = value;
    }),
    removeItem: jest.fn((key: string) => {
      delete store[key];
    }),
    clear: jest.fn(() => {
      store = {};
    }),
  };
})();

Object.defineProperty(window, 'localStorage', {
  value: localStorageMock,
});

describe('MaterialRecommendationEngine', () => {
  let engine: MaterialRecommendationEngine;

  beforeEach(() => {
    localStorageMock.clear();
    engine = new MaterialRecommendationEngine();
  });

  describe('basic recommendations', () => {
    test('should return all materials when no criteria specified', () => {
      const recommendations = engine.getRecommendations({});

      expect(recommendations.length).toBe(MATERIAL_PRESETS.length);
      recommendations.forEach(rec => {
        expect(rec.score).toBeGreaterThan(0);
        expect(rec.rank).toBeGreaterThan(0);
        expect(rec.material).toBeDefined();
        expect(rec.effectiveKerf).toBeGreaterThan(0);
      });
    });

    test('should filter by thickness requirements', () => {
      const criteria: RecommendationCriteria = {
        thickness: { min: 2.5, max: 3.5 },
      };

      const recommendations = engine.getRecommendations(criteria);

      recommendations.forEach(rec => {
        expect(rec.material.thickness).toBeGreaterThanOrEqual(2.5);
        expect(rec.material.thickness).toBeLessThanOrEqual(3.5);
      });
    });

    test('should filter by safety requirements', () => {
      const criteria: RecommendationCriteria = {
        safety: 'strict',
      };

      const recommendations = engine.getRecommendations(criteria);

      recommendations.forEach(rec => {
        expect(['none', 'low']).toContain(rec.material.cuttingProfile.toxicity);
      });
    });

    test('should filter by laser compatibility', () => {
      const k40Laser = LASER_SETUPS.find(l => l.id === 'k40-co2')!;
      const criteria: RecommendationCriteria = {
        laserSetup: k40Laser,
      };

      const recommendations = engine.getRecommendations(criteria);

      recommendations.forEach(rec => {
        // Should not exceed laser power by more than 20%
        expect(rec.material.recommendedPower).toBeLessThanOrEqual(k40Laser.power * 1.2);
      });
    });

    test('should rank materials by score', () => {
      const recommendations = engine.getRecommendations({});

      for (let i = 1; i < recommendations.length; i++) {
        expect(recommendations[i].score).toBeLessThanOrEqual(recommendations[i - 1].score);
        expect(recommendations[i].rank).toBe(i + 1);
      }
    });
  });

  describe('calibration data management', () => {
    test('should add and retrieve calibration data', () => {
      const calibrationData: KerfCalibrationData = {
        materialId: 'plywood-3mm',
        laserSetupId: 'k40-co2',
        testResults: [] as KerfTestResult[],
        calibratedKerf: 0.12,
        confidenceLevel: 0.85,
        lastUpdated: new Date(),
        usageCount: 1,
      };

      engine.addCalibrationData(calibrationData);
      const retrieved = engine.getCalibrationData('plywood-3mm', 'k40-co2');

      expect(retrieved).toEqual(calibrationData);
    });

    test('should return null for non-existent calibration data', () => {
      const retrieved = engine.getCalibrationData('nonexistent-material');
      expect(retrieved).toBeNull();
    });

    test('should update usage statistics', () => {
      const calibrationData: KerfCalibrationData = {
        materialId: 'plywood-3mm',
        testResults: [],
        calibratedKerf: 0.12,
        confidenceLevel: 0.85,
        lastUpdated: new Date('2023-01-01'),
        usageCount: 1,
      };

      engine.addCalibrationData(calibrationData);
      engine.updateUsageStats('plywood-3mm');

      const updated = engine.getCalibrationData('plywood-3mm');
      expect(updated?.usageCount).toBe(2);
      expect(updated?.lastUpdated.getTime()).toBeGreaterThan(new Date('2023-01-01').getTime());
    });

    test('should identify materials needing calibration', () => {
      // Add calibration data for one material
      const calibrationData: KerfCalibrationData = {
        materialId: MATERIAL_PRESETS[0].id,
        testResults: [],
        calibratedKerf: 0.12,
        confidenceLevel: 0.9,
        lastUpdated: new Date(),
        usageCount: 1,
      };

      engine.addCalibrationData(calibrationData);

      const needingCalibration = engine.getMaterialsNeedingCalibration();

      // Should not include the calibrated material
      expect(needingCalibration.find(m => m.id === MATERIAL_PRESETS[0].id)).toBeUndefined();

      // Should include other materials
      expect(needingCalibration.length).toBe(MATERIAL_PRESETS.length - 1);
    });

    test('should include low-confidence materials in needing calibration', () => {
      const lowConfidenceData: KerfCalibrationData = {
        materialId: MATERIAL_PRESETS[0].id,
        testResults: [],
        calibratedKerf: 0.12,
        confidenceLevel: 0.3, // Low confidence
        lastUpdated: new Date(),
        usageCount: 1,
      };

      engine.addCalibrationData(lowConfidenceData);

      const needingCalibration = engine.getMaterialsNeedingCalibration();

      // Should include the low-confidence material
      expect(needingCalibration.find(m => m.id === MATERIAL_PRESETS[0].id)).toBeDefined();
    });
  });

  describe('kerf extrapolation', () => {
    test('should extrapolate kerf from similar materials', () => {
      // Add calibration for similar material
      const plywood3mm = MATERIAL_PRESETS.find(m => m.id === 'plywood-3mm')!;
      const mdf3mm = MATERIAL_PRESETS.find(m => m.id === 'mdf-3mm')!;

      if (plywood3mm && mdf3mm) {
        const calibrationData: KerfCalibrationData = {
          materialId: plywood3mm.id,
          testResults: [],
          calibratedKerf: 0.12,
          confidenceLevel: 0.9,
          lastUpdated: new Date(),
          usageCount: 1,
        };

        engine.addCalibrationData(calibrationData);

        const extrapolated = engine.extrapolateKerfData(mdf3mm);

        expect(extrapolated).toBeDefined();
        expect(extrapolated!.kerf).toBeCloseTo(0.12, 2);
        expect(extrapolated!.confidence).toBeGreaterThan(0);
        expect(extrapolated!.confidence).toBeLessThan(1);
      }
    });

    test('should return null when no similar materials have calibration data', () => {
      const acrylic = MATERIAL_PRESETS.find(m => m.type === 'acrylic')!;

      const extrapolated = engine.extrapolateKerfData(acrylic);
      expect(extrapolated).toBeNull();
    });

    test('should weight extrapolation by similarity and confidence', () => {
      const targetMaterial = MATERIAL_PRESETS.find(m => m.type === 'wood')!;
      const similarMaterials = MATERIAL_PRESETS.filter(m =>
        m.type === 'wood' && m.id !== targetMaterial.id
      );

      if (similarMaterials.length >= 2) {
        // Add calibration with different confidence levels
        engine.addCalibrationData({
          materialId: similarMaterials[0].id,
          testResults: [],
          calibratedKerf: 0.10,
          confidenceLevel: 0.9,
          lastUpdated: new Date(),
          usageCount: 1,
        });

        engine.addCalibrationData({
          materialId: similarMaterials[1].id,
          testResults: [],
          calibratedKerf: 0.20,
          confidenceLevel: 0.5,
          lastUpdated: new Date(),
          usageCount: 1,
        });

        const extrapolated = engine.extrapolateKerfData(targetMaterial);

        expect(extrapolated).toBeDefined();
        // Should be weighted toward the higher confidence value
        expect(extrapolated!.kerf).toBeCloseTo(0.10, 1);
      }
    });
  });

  describe('recommendation scoring', () => {
    test('should score calibrated materials higher', () => {
      // Add calibration for one material
      const calibrationData: KerfCalibrationData = {
        materialId: MATERIAL_PRESETS[0].id,
        testResults: [],
        calibratedKerf: 0.12,
        confidenceLevel: 0.9,
        lastUpdated: new Date(),
        usageCount: 1,
      };

      engine.addCalibrationData(calibrationData);

      const recommendations = engine.getRecommendations({});

      const calibratedRec = recommendations.find(r => r.material.id === MATERIAL_PRESETS[0].id)!;
      const uncalibratedRec = recommendations.find(r => r.material.id !== MATERIAL_PRESETS[0].id)!;

      expect(calibratedRec.calibrationStatus).toBe('calibrated');
      expect(uncalibratedRec.calibrationStatus).toBe('uncalibrated');
      expect(calibratedRec.score).toBeGreaterThan(uncalibratedRec.score);
    });

    test('should score laser-compatible materials higher', () => {
      const k40Laser = LASER_SETUPS.find(l => l.id === 'k40-co2')!;
      const criteria: RecommendationCriteria = {
        laserSetup: k40Laser,
      };

      const recommendations = engine.getRecommendations(criteria);

      // Materials with laser-specific settings should score higher
      const materialsWithSettings = recommendations.filter(r =>
        r.material.laserSettings[k40Laser.id]
      );
      const materialsWithoutSettings = recommendations.filter(r =>
        !r.material.laserSettings[k40Laser.id]
      );

      if (materialsWithSettings.length > 0 && materialsWithoutSettings.length > 0) {
        const avgWithSettings = materialsWithSettings.reduce((sum, r) => sum + r.score, 0) / materialsWithSettings.length;
        const avgWithoutSettings = materialsWithoutSettings.reduce((sum, r) => sum + r.score, 0) / materialsWithoutSettings.length;

        expect(avgWithSettings).toBeGreaterThan(avgWithoutSettings);
      }
    });

    test('should provide relevant strengths and weaknesses', () => {
      const recommendations = engine.getRecommendations({});

      recommendations.forEach(rec => {
        expect(Array.isArray(rec.strengths)).toBe(true);
        expect(Array.isArray(rec.weaknesses)).toBe(true);
        expect(Array.isArray(rec.warnings)).toBe(true);
        expect(Array.isArray(rec.recommendations)).toBe(true);
      });

      // Find materials with specific characteristics
      const excellentEdgeRec = recommendations.find(r =>
        r.material.cuttingProfile.edgeQuality === 'excellent'
      );
      if (excellentEdgeRec) {
        expect(excellentEdgeRec.strengths.some(s => s.includes('edge quality'))).toBe(true);
      }

      const highToxicityRec = recommendations.find(r =>
        r.material.cuttingProfile.toxicity === 'high'
      );
      if (highToxicityRec) {
        expect(highToxicityRec.weaknesses.some(w => w.includes('toxic'))).toBe(true);
      }
    });

    test('should calculate realistic performance metrics', () => {
      const recommendations = engine.getRecommendations({});

      recommendations.forEach(rec => {
        expect(rec.expectedPrecision).toBeGreaterThan(0);
        expect(rec.expectedPrecision).toBeLessThan(1); // Should be reasonable
        expect(rec.expectedCutTime).toBeGreaterThan(0);
        expect(rec.expectedCost).toBeGreaterThan(0);
        expect(rec.kerfConfidence).toBeGreaterThanOrEqual(0);
        expect(rec.kerfConfidence).toBeLessThanOrEqual(1);
      });
    });
  });

  describe('application-specific recommendations', () => {
    test('should recommend appropriate materials for presentation projects', () => {
      const criteria: RecommendationCriteria = {
        appearance: 'presentation',
      };

      const recommendations = engine.getRecommendations(criteria);

      // Acrylic should rank highly for presentation
      const acrylicRecs = recommendations.filter(r => r.material.type === 'acrylic');
      const cardboardRecs = recommendations.filter(r => r.material.type === 'cardboard');

      if (acrylicRecs.length > 0 && cardboardRecs.length > 0) {
        const bestAcrylic = Math.min(...acrylicRecs.map(r => r.rank));
        const bestCardboard = Math.min(...cardboardRecs.map(r => r.rank));

        expect(bestAcrylic).toBeLessThan(bestCardboard);
      }
    });

    test('should recommend appropriate materials for prototyping', () => {
      const criteria: RecommendationCriteria = {
        appearance: 'prototype',
        budget: 'low',
      };

      const recommendations = engine.getRecommendations(criteria);

      // Cardboard should rank highly for prototyping
      const cardboardRecs = recommendations.filter(r => r.material.type === 'cardboard');

      if (cardboardRecs.length > 0) {
        expect(cardboardRecs[0].rank).toBeLessThanOrEqual(3); // Should be in top 3
      }
    });

    test('should consider joint type requirements', () => {
      const criteria: RecommendationCriteria = {
        jointType: 'finger',
        assemblyTolerance: 'tight',
      };

      const recommendations = engine.getRecommendations(criteria);

      // Materials with fine features should score higher
      const fineFeatureMaterials = recommendations.filter(r =>
        r.material.minFeatureSize < 1.0
      );
      const coarseFeatureMaterials = recommendations.filter(r =>
        r.material.minFeatureSize >= 1.0
      );

      if (fineFeatureMaterials.length > 0 && coarseFeatureMaterials.length > 0) {
        const avgFineScore = fineFeatureMaterials.reduce((sum, r) => sum + r.score, 0) / fineFeatureMaterials.length;
        const avgCoarseScore = coarseFeatureMaterials.reduce((sum, r) => sum + r.score, 0) / coarseFeatureMaterials.length;

        expect(avgFineScore).toBeGreaterThan(avgCoarseScore);
      }
    });
  });

  describe('data persistence', () => {
    test('should save calibration data to localStorage', () => {
      const calibrationData: KerfCalibrationData = {
        materialId: 'test-material',
        testResults: [],
        calibratedKerf: 0.12,
        confidenceLevel: 0.85,
        lastUpdated: new Date(),
        usageCount: 1,
      };

      engine.addCalibrationData(calibrationData);

      expect(localStorageMock.setItem).toHaveBeenCalledWith(
        'materialCalibrationData',
        expect.any(String)
      );
    });

    test('should load calibration data from localStorage', () => {
      const calibrationData: KerfCalibrationData = {
        materialId: 'test-material',
        testResults: [],
        calibratedKerf: 0.12,
        confidenceLevel: 0.85,
        lastUpdated: new Date(),
        usageCount: 1,
      };

      // Simulate existing data in localStorage
      const mockData = new Map([['test-material', [calibrationData]]]);
      localStorageMock.getItem.mockReturnValue(JSON.stringify(Array.from(mockData.entries())));

      const newEngine = new MaterialRecommendationEngine();
      const retrieved = newEngine.getCalibrationData('test-material');

      expect(retrieved?.materialId).toBe('test-material');
      expect(retrieved?.calibratedKerf).toBe(0.12);
    });

    test('should handle localStorage errors gracefully', () => {
      localStorageMock.getItem.mockImplementation(() => {
        throw new Error('Storage error');
      });

      // Should not throw an error
      expect(() => new MaterialRecommendationEngine()).not.toThrow();
    });

    test('should export and import calibration data', () => {
      const calibrationData: KerfCalibrationData = {
        materialId: 'test-material',
        testResults: [],
        calibratedKerf: 0.12,
        confidenceLevel: 0.85,
        lastUpdated: new Date(),
        usageCount: 1,
      };

      engine.addCalibrationData(calibrationData);

      const exported = engine.exportCalibrationData();
      expect(typeof exported).toBe('string');
      expect(JSON.parse(exported)).toBeDefined();

      engine.clearCalibrationData();
      expect(engine.getCalibrationData('test-material')).toBeNull();

      const imported = engine.importCalibrationData(exported);
      expect(imported).toBe(true);
      expect(engine.getCalibrationData('test-material')).toBeDefined();
    });

    test('should handle invalid import data', () => {
      const result = engine.importCalibrationData('invalid json');
      expect(result).toBe(false);
    });

    test('should clear all calibration data', () => {
      const calibrationData: KerfCalibrationData = {
        materialId: 'test-material',
        testResults: [],
        calibratedKerf: 0.12,
        confidenceLevel: 0.85,
        lastUpdated: new Date(),
        usageCount: 1,
      };

      engine.addCalibrationData(calibrationData);
      expect(engine.getCalibrationData('test-material')).toBeDefined();

      engine.clearCalibrationData();
      expect(engine.getCalibrationData('test-material')).toBeNull();
      expect(localStorageMock.removeItem).toHaveBeenCalledWith('materialCalibrationData');
    });
  });

  describe('edge cases and error handling', () => {
    test('should handle empty criteria gracefully', () => {
      const recommendations = engine.getRecommendations({});
      expect(recommendations.length).toBeGreaterThan(0);
    });

    test('should handle criteria with no matching materials', () => {
      const criteria: RecommendationCriteria = {
        thickness: { min: 100, max: 200 }, // Unrealistic thickness
      };

      const recommendations = engine.getRecommendations(criteria);
      expect(recommendations.length).toBe(0);
    });

    test('should handle materials with missing properties gracefully', () => {
      // This tests the robustness of the scoring algorithm
      const recommendations = engine.getRecommendations({});

      recommendations.forEach(rec => {
        expect(rec.score).not.toBeNaN();
        expect(rec.expectedPrecision).not.toBeNaN();
        expect(rec.expectedCutTime).not.toBeNaN();
        expect(rec.expectedCost).not.toBeNaN();
      });
    });

    test('should handle very high required precision gracefully', () => {
      const criteria: RecommendationCriteria = {
        requiredPrecision: 0.001, // Very tight tolerance
      };

      const recommendations = engine.getRecommendations(criteria);
      expect(recommendations.length).toBeGreaterThan(0);

      // Should include recommendations for tight tolerances
      const hasRecommendation = recommendations.some(rec =>
        rec.recommendations.some(r => r.includes('test cuts'))
      );
      expect(hasRecommendation).toBe(true);
    });
  });
});