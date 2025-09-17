/**
 * Tests for geometry Redux slice integration
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { configureStore } from '@reduxjs/toolkit';
import geometryReducer, {
  generateBoxGeometry,
  validateBoxParameters,
  clearGeometry,
  updateGenerationOptions,
  toggleLayoutOptimization,
  setExportData,
  clearExportData,
} from '../geometrySlice';
import type { BoxParams } from '@/types/boxParams';
import type { GeometryGenerationOptions } from '@/types/geometry';

// Mock store for testing
const createTestStore = () => {
  return configureStore({
    reducer: {
      geometry: geometryReducer,
    },
    middleware: (getDefaultMiddleware) =>
      getDefaultMiddleware({
        serializableCheck: {
          ignoredPaths: ['geometry.lastGenerated', 'geometry.export.lastExported'],
        },
      }),
  });
};

const createTestBoxParams = (): BoxParams => ({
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
});

describe('geometrySlice', () => {
  let store: ReturnType<typeof createTestStore>;

  beforeEach(() => {
    store = createTestStore();
  });

  describe('initial state', () => {
    it('should have correct initial state', () => {
      const state = store.getState().geometry;

      expect(state.current).toBeNull();
      expect(state.isGenerating).toBe(false);
      expect(state.lastGenerated).toBeNull();
      expect(state.validation.isValid).toBe(false);
      expect(state.validation.errors).toEqual([]);
      expect(state.validation.warnings).toEqual([]);
      expect(state.options).toBeNull();
      expect(state.faces).toEqual({});
      expect(state.layout.optimized).toBe(false);
      expect(state.layout.boundingBox).toBeNull();
      expect(state.layout.materialUtilization).toBe(0);
      expect(state.export.lastExported).toBeNull();
      expect(state.export.format).toBeNull();
      expect(state.export.data).toBeNull();
      expect(state.error).toBeNull();
    });
  });

  describe('synchronous actions', () => {
    it('should clear geometry', () => {
      // First set some state
      store.dispatch(setExportData({ format: 'svg', data: '<svg></svg>' }));

      // Then clear
      store.dispatch(clearGeometry());

      const state = store.getState().geometry;
      expect(state.current).toBeNull();
      expect(state.faces).toEqual({});
      expect(state.lastGenerated).toBeNull();
      expect(state.error).toBeNull();
      expect(state.validation.isValid).toBe(false);
    });

    it('should update generation options', () => {
      const options: Partial<GeometryGenerationOptions> = {
        precision: 2,
        includeGuides: true,
      };

      // Set initial options
      store.dispatch(updateGenerationOptions({
        material: {
          thickness: 3,
          kerf: 0.2,
          burn: 0.1,
          minFeatureSize: 1.0,
        },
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
      }));

      // Update options
      store.dispatch(updateGenerationOptions(options));

      const state = store.getState().geometry;
      expect(state.options?.precision).toBe(2);
      expect(state.options?.includeGuides).toBe(true);
      expect(state.options?.kerfCompensation).toBe(true); // Should preserve existing
    });

    it('should toggle layout optimization', () => {
      store.dispatch(toggleLayoutOptimization(true));

      let state = store.getState().geometry;
      expect(state.layout.optimized).toBe(true);

      store.dispatch(toggleLayoutOptimization(false));

      state = store.getState().geometry;
      expect(state.layout.optimized).toBe(false);
    });

    it('should set export data', () => {
      const exportData = {
        format: 'svg' as const,
        data: '<svg><rect width="100" height="100" /></svg>',
      };

      store.dispatch(setExportData(exportData));

      const state = store.getState().geometry;
      expect(state.export.format).toBe('svg');
      expect(state.export.data).toBe(exportData.data);
      expect(state.export.lastExported).toBeInstanceOf(Date);
    });

    it('should clear export data', () => {
      // Set data first
      store.dispatch(setExportData({
        format: 'svg',
        data: '<svg></svg>',
      }));

      // Clear it
      store.dispatch(clearExportData());

      const state = store.getState().geometry;
      expect(state.export.format).toBeNull();
      expect(state.export.data).toBeNull();
      expect(state.export.lastExported).toBeNull();
    });
  });

  describe('async actions', () => {
    it('should handle generateBoxGeometry.pending', () => {
      const boxParams = createTestBoxParams();

      store.dispatch(generateBoxGeometry({ boxParams }));

      const state = store.getState().geometry;
      expect(state.isGenerating).toBe(true);
      expect(state.error).toBeNull();
    });

    it('should validate box parameters', async () => {
      const boxParams = createTestBoxParams();

      const result = await store.dispatch(validateBoxParameters({ boxParams }));

      expect(result.type).toBe('geometry/validate/fulfilled');

      const state = store.getState().geometry;
      expect(state.validation.isValid).toBe(true);
      expect(state.validation.errors).toEqual([]);
    });

    it('should handle validation errors', async () => {
      const invalidBoxParams = createTestBoxParams();
      invalidBoxParams.dimensions.width = -10; // Invalid dimension

      const result = await store.dispatch(validateBoxParameters({ boxParams: invalidBoxParams }));

      expect(result.type).toBe('geometry/validate/fulfilled');

      const state = store.getState().geometry;
      expect(state.validation.isValid).toBe(false);
      expect(state.validation.errors.length).toBeGreaterThan(0);
    });

    it('should generate box geometry successfully', async () => {
      const boxParams = createTestBoxParams();

      const result = await store.dispatch(generateBoxGeometry({ boxParams }));

      expect(result.type).toBe('geometry/generateBox/fulfilled');

      const state = store.getState().geometry;
      expect(state.isGenerating).toBe(false);
      expect(state.current).toBeDefined();
      expect(state.validation.isValid).toBe(true);
      expect(state.lastGenerated).toBeInstanceOf(Date);
    });

    it('should handle geometry generation with custom options', async () => {
      const boxParams = createTestBoxParams();
      const customOptions: Partial<GeometryGenerationOptions> = {
        precision: 2,
        includeGuides: true,
      };

      const result = await store.dispatch(generateBoxGeometry({
        boxParams,
        customOptions,
      }));

      expect(result.type).toBe('geometry/generateBox/fulfilled');

      const state = store.getState().geometry;
      expect(state.options?.precision).toBe(2);
      expect(state.options?.includeGuides).toBe(true);
    });

    it('should update layout information after generation', async () => {
      const boxParams = createTestBoxParams();

      await store.dispatch(generateBoxGeometry({ boxParams }));

      const state = store.getState().geometry;
      expect(state.layout.boundingBox).toBeDefined();
      expect(state.layout.boundingBox?.width).toBeGreaterThan(0);
      expect(state.layout.boundingBox?.height).toBeGreaterThan(0);
      expect(state.layout.materialUtilization).toBeGreaterThan(0);
    });

    it('should initialize face data after generation', async () => {
      const boxParams = createTestBoxParams();

      await store.dispatch(generateBoxGeometry({ boxParams }));

      const state = store.getState().geometry;
      expect(Object.keys(state.faces).length).toBeGreaterThan(0);

      // Check that each face has the expected structure
      Object.values(state.faces).forEach(face => {
        expect(face).toHaveProperty('paths');
        expect(face).toHaveProperty('holes');
        expect(face).toHaveProperty('engravings');
        expect(Array.isArray(face.paths)).toBe(true);
        expect(Array.isArray(face.holes)).toBe(true);
        expect(Array.isArray(face.engravings)).toBe(true);
      });
    });

    it('should handle generation failure gracefully', async () => {
      const invalidBoxParams = createTestBoxParams();
      // Create conditions that would cause generation to fail
      invalidBoxParams.material.thickness = -1; // Invalid thickness

      const result = await store.dispatch(generateBoxGeometry({ boxParams: invalidBoxParams }));

      expect(result.type).toBe('geometry/generateBox/rejected');

      const state = store.getState().geometry;
      expect(state.isGenerating).toBe(false);
      expect(state.error).toBeDefined();
      expect(state.validation.isValid).toBe(false);
      expect(state.validation.errors.length).toBeGreaterThan(0);
    });

    it('should preserve warnings from generation', async () => {
      const boxParams = createTestBoxParams();
      // Create conditions that would generate warnings
      boxParams.dimensions.width = 500; // Very large compared to height
      boxParams.dimensions.height = 10;

      const result = await store.dispatch(generateBoxGeometry({ boxParams }));

      if (result.type === 'geometry/generateBox/fulfilled') {
        const state = store.getState().geometry;
        // Should still be valid but may have warnings
        expect(state.validation.isValid).toBe(true);
        // May have warnings about aspect ratio
        expect(Array.isArray(state.validation.warnings)).toBe(true);
      }
    });
  });

  describe('selectors integration', () => {
    it('should work with Redux selectors', async () => {
      const boxParams = createTestBoxParams();

      await store.dispatch(generateBoxGeometry({ boxParams }));

      const state = store.getState();

      // Test that selectors would work
      expect(state.geometry.current).toBeDefined();
      expect(state.geometry.isGenerating).toBe(false);
      expect(state.geometry.validation.isValid).toBe(true);
      expect(state.geometry.options).toBeDefined();
      expect(state.geometry.layout.boundingBox).toBeDefined();
      expect(state.geometry.export.format).toBeNull();
      expect(state.geometry.error).toBeNull();
    });
  });

  describe('state persistence concerns', () => {
    it('should handle Date serialization properly', async () => {
      const boxParams = createTestBoxParams();

      await store.dispatch(generateBoxGeometry({ boxParams }));

      // Simulate serialization/deserialization
      const state = store.getState().geometry;
      const serialized = JSON.stringify(state);
      const deserialized = JSON.parse(serialized);

      // Dates should be serialized as strings
      expect(typeof deserialized.lastGenerated).toBe('string');

      // Should be able to reconstruct Date objects
      if (deserialized.lastGenerated) {
        const reconstructedDate = new Date(deserialized.lastGenerated);
        expect(reconstructedDate).toBeInstanceOf(Date);
        expect(reconstructedDate.getTime()).toBeGreaterThan(0);
      }
    });

    it('should maintain state consistency across actions', async () => {
      const boxParams = createTestBoxParams();

      // Generate geometry
      await store.dispatch(generateBoxGeometry({ boxParams }));

      let state = store.getState().geometry;
      const geometryId = state.current?.id;
      const faceCount = Object.keys(state.faces).length;

      // Update options
      store.dispatch(updateGenerationOptions({ precision: 2 }));

      state = store.getState().geometry;
      expect(state.current?.id).toBe(geometryId); // Should preserve geometry
      expect(Object.keys(state.faces).length).toBe(faceCount); // Should preserve faces
      expect(state.options?.precision).toBe(2); // Should update options

      // Clear geometry
      store.dispatch(clearGeometry());

      state = store.getState().geometry;
      expect(state.current).toBeNull();
      expect(Object.keys(state.faces).length).toBe(0);
      expect(state.lastGenerated).toBeNull();
    });
  });
});