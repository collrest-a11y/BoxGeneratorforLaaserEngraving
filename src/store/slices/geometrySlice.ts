/**
 * Redux slice for managing generated box geometry
 * Integrates the core geometry engine with Redux state management
 */

import { createSlice, createAsyncThunk, PayloadAction } from '@reduxjs/toolkit';
import type {
  BoxGeometry,
  MaterialGeometry,
  GeometryGenerationOptions,
  GeometryResult,
  FingerJointSettings,
  BoxFace,
} from '@/types/geometry';
import type { BoxParams } from '@/types/boxParams';
import { BoxGenerator, BoxValidation } from '@/utils/boxGeneration';
import { FingerJointPresets } from '@/utils/fingerJoints';
import { MaterialTypeCalculations } from '@/utils/materialCalculations';

interface GeometryState {
  // Current generated geometry
  current: BoxGeometry | null;

  // Generation status
  isGenerating: boolean;
  lastGenerated: Date | null;

  // Validation results
  validation: {
    isValid: boolean;
    errors: string[];
    warnings: string[];
  };

  // Generation options
  options: GeometryGenerationOptions | null;

  // Face-specific data
  faces: {
    [faceId: string]: {
      paths: any[]; // GeometryPath[]
      holes: any[]; // Hole[]
      engravings: any[]; // GeometryEngraving[]
    };
  };

  // Layout optimization
  layout: {
    optimized: boolean;
    boundingBox: { width: number; height: number } | null;
    materialUtilization: number;
  };

  // Export data
  export: {
    lastExported: Date | null;
    format: 'svg' | 'dxf' | 'pdf' | null;
    data: string | null;
  };

  // Errors
  error: string | null;
}

const initialState: GeometryState = {
  current: null,
  isGenerating: false,
  lastGenerated: null,
  validation: {
    isValid: false,
    errors: [],
    warnings: [],
  },
  options: null,
  faces: {},
  layout: {
    optimized: false,
    boundingBox: null,
    materialUtilization: 0,
  },
  export: {
    lastExported: null,
    format: null,
    data: null,
  },
  error: null,
};

/**
 * Async thunk for generating box geometry
 */
export const generateBoxGeometry = createAsyncThunk(
  'geometry/generateBox',
  async (
    params: {
      boxParams: BoxParams;
      customOptions?: Partial<GeometryGenerationOptions>
    },
    { rejectWithValue }
  ) => {
    try {
      const { boxParams, customOptions } = params;

      // Convert box params to material geometry
      const materialGeometry: MaterialGeometry = {
        thickness: boxParams.material.thickness,
        kerf: boxParams.material.kerf,
        burn: boxParams.material.kerf / 2, // Default burn as half kerf
        minFeatureSize: Math.max(1.0, boxParams.material.thickness * 0.3),
      };

      // Get recommended settings for material type
      const recommendedMaterialSettings = MaterialTypeCalculations.getRecommendedSettings(
        boxParams.material.type,
        boxParams.material.thickness
      );

      // Merge recommended settings
      Object.assign(materialGeometry, recommendedMaterialSettings);

      // Get joint settings
      let jointSettings: FingerJointSettings;
      if (boxParams.joints.type === 'finger') {
        jointSettings = FingerJointPresets.getPreset(
          boxParams.material.type as any,
          boxParams.material.thickness,
          'medium'
        );

        // Apply custom finger settings if provided
        if (boxParams.joints.fingerWidth) {
          jointSettings.finger = boxParams.joints.fingerWidth;
          jointSettings.space = boxParams.joints.fingerWidth; // Default 1:1 ratio
        }
      } else {
        // Default fallback
        jointSettings = FingerJointPresets.getPreset('custom', boxParams.material.thickness);
      }

      // Create generation options
      const options: GeometryGenerationOptions = {
        material: materialGeometry,
        jointSettings,
        kerfCompensation: true,
        optimizeLayout: true,
        includeGuides: false,
        precision: 3,
        ...customOptions,
      };

      // Validate parameters before generation
      const dimensionValidation = BoxValidation.validateBoxParameters(
        boxParams.dimensions,
        materialGeometry
      );

      const materialValidation = BoxValidation.validateMaterial(materialGeometry);

      if (!dimensionValidation.success) {
        return rejectWithValue({
          error: dimensionValidation.error?.message || 'Invalid box dimensions',
          warnings: dimensionValidation.warnings,
        });
      }

      if (!materialValidation.success) {
        return rejectWithValue({
          error: materialValidation.error?.message || 'Invalid material properties',
          warnings: materialValidation.warnings,
        });
      }

      // Generate the box geometry
      const result = BoxGenerator.generateBox(boxParams, options);

      if (!result.success) {
        return rejectWithValue({
          error: result.error?.message || 'Failed to generate box geometry',
          warnings: result.warnings,
        });
      }

      return {
        geometry: result.data!,
        options,
        warnings: [...dimensionValidation.warnings, ...materialValidation.warnings, ...result.warnings],
      };
    } catch (error) {
      return rejectWithValue({
        error: `Unexpected error during geometry generation: ${error}`,
        warnings: [],
      });
    }
  }
);

/**
 * Async thunk for validating box parameters
 */
export const validateBoxParameters = createAsyncThunk(
  'geometry/validate',
  async (params: { boxParams: BoxParams }, { rejectWithValue }) => {
    try {
      const { boxParams } = params;

      const materialGeometry: MaterialGeometry = {
        thickness: boxParams.material.thickness,
        kerf: boxParams.material.kerf,
        burn: boxParams.material.kerf / 2,
        minFeatureSize: Math.max(1.0, boxParams.material.thickness * 0.3),
      };

      const dimensionValidation = BoxValidation.validateBoxParameters(
        boxParams.dimensions,
        materialGeometry
      );

      const materialValidation = BoxValidation.validateMaterial(materialGeometry);

      const errors: string[] = [];
      const warnings: string[] = [];

      if (!dimensionValidation.success) {
        errors.push(dimensionValidation.error?.message || 'Invalid dimensions');
      }
      warnings.push(...dimensionValidation.warnings);

      if (!materialValidation.success) {
        errors.push(materialValidation.error?.message || 'Invalid material');
      }
      warnings.push(...materialValidation.warnings);

      return {
        isValid: errors.length === 0,
        errors,
        warnings,
      };
    } catch (error) {
      return rejectWithValue(`Validation error: ${error}`);
    }
  }
);

const geometrySlice = createSlice({
  name: 'geometry',
  initialState,
  reducers: {
    // Clear current geometry
    clearGeometry: (state) => {
      state.current = null;
      state.faces = {};
      state.lastGenerated = null;
      state.error = null;
      state.validation = {
        isValid: false,
        errors: [],
        warnings: [],
      };
    },

    // Update generation options
    updateGenerationOptions: (state, action: PayloadAction<Partial<GeometryGenerationOptions>>) => {
      if (state.options) {
        state.options = { ...state.options, ...action.payload };
      }
    },

    // Update specific face data
    updateFaceData: (state, action: PayloadAction<{ faceId: string; data: Partial<BoxFace> }>) => {
      const { faceId, data } = action.payload;
      if (state.current) {
        const faceIndex = state.current.faces.findIndex(face => face.id === faceId);
        if (faceIndex !== -1) {
          state.current.faces[faceIndex] = { ...state.current.faces[faceIndex], ...data };
        }
      }
    },

    // Toggle layout optimization
    toggleLayoutOptimization: (state, action: PayloadAction<boolean>) => {
      state.layout.optimized = action.payload;
      if (state.options) {
        state.options.optimizeLayout = action.payload;
      }
    },

    // Update material utilization
    updateMaterialUtilization: (state, action: PayloadAction<number>) => {
      state.layout.materialUtilization = action.payload;
    },

    // Set export data
    setExportData: (state, action: PayloadAction<{ format: 'svg' | 'dxf' | 'pdf'; data: string }>) => {
      const { format, data } = action.payload;
      state.export.format = format;
      state.export.data = data;
      state.export.lastExported = new Date();
    },

    // Clear export data
    clearExportData: (state) => {
      state.export.format = null;
      state.export.data = null;
      state.export.lastExported = null;
    },

    // Set error
    setError: (state, action: PayloadAction<string>) => {
      state.error = action.payload;
    },

    // Clear error
    clearError: (state) => {
      state.error = null;
    },

    // Reset to initial state
    resetGeometry: () => {
      return initialState;
    },
  },
  extraReducers: (builder) => {
    // Generate box geometry
    builder
      .addCase(generateBoxGeometry.pending, (state) => {
        state.isGenerating = true;
        state.error = null;
      })
      .addCase(generateBoxGeometry.fulfilled, (state, action) => {
        state.isGenerating = false;
        state.current = action.payload.geometry;
        state.options = action.payload.options;
        state.lastGenerated = new Date();
        state.validation = {
          isValid: true,
          errors: [],
          warnings: action.payload.warnings,
        };

        // Update layout information
        state.layout.boundingBox = {
          width: action.payload.geometry.boundingBox.width,
          height: action.payload.geometry.boundingBox.height,
        };

        // Calculate material utilization
        const totalFaceArea = action.payload.geometry.faces.reduce(
          (sum, face) => sum + (face.width * face.height), 0
        );
        const boundingArea = action.payload.geometry.boundingBox.width *
                            action.payload.geometry.boundingBox.height;
        state.layout.materialUtilization = boundingArea > 0 ?
          (totalFaceArea / boundingArea) * 100 : 0;

        // Initialize face data
        state.faces = {};
        action.payload.geometry.faces.forEach(face => {
          state.faces[face.id] = {
            paths: [],
            holes: face.holes,
            engravings: face.engravings,
          };
        });
      })
      .addCase(generateBoxGeometry.rejected, (state, action) => {
        state.isGenerating = false;
        state.error = action.payload?.error || 'Failed to generate geometry';
        state.validation = {
          isValid: false,
          errors: [action.payload?.error || 'Generation failed'],
          warnings: action.payload?.warnings || [],
        };
      });

    // Validate box parameters
    builder
      .addCase(validateBoxParameters.fulfilled, (state, action) => {
        state.validation = action.payload;
      })
      .addCase(validateBoxParameters.rejected, (state, action) => {
        state.validation = {
          isValid: false,
          errors: [action.payload as string],
          warnings: [],
        };
      });
  },
});

export const {
  clearGeometry,
  updateGenerationOptions,
  updateFaceData,
  toggleLayoutOptimization,
  updateMaterialUtilization,
  setExportData,
  clearExportData,
  setError,
  clearError,
  resetGeometry,
} = geometrySlice.actions;

export default geometrySlice.reducer;

// Selectors
export const selectCurrentGeometry = (state: { geometry: GeometryState }) => state.geometry.current;
export const selectIsGenerating = (state: { geometry: GeometryState }) => state.geometry.isGenerating;
export const selectValidation = (state: { geometry: GeometryState }) => state.geometry.validation;
export const selectGenerationOptions = (state: { geometry: GeometryState }) => state.geometry.options;
export const selectLayout = (state: { geometry: GeometryState }) => state.geometry.layout;
export const selectExportData = (state: { geometry: GeometryState }) => state.geometry.export;
export const selectGeometryError = (state: { geometry: GeometryState }) => state.geometry.error;