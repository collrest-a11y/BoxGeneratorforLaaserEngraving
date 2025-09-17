import { useEffect, useCallback, useMemo } from 'react';
import { useAppSelector, useAppDispatch } from '@/store/hooks';
import { generateBoxGeometry, validateBoxParameters } from '@/store/slices/geometrySlice';
import { addHistoryEntry } from '@/store/slices/historySlice';
import { addNotification } from '@/store/slices/uiSlice';
import { screenReader } from '@/utils/accessibility';
import { useDebounce } from './useDebounce';
import type { BoxParams } from '@/types/boxParams';

interface UseGeometryIntegrationOptions {
  autoGenerate?: boolean;
  debounceMs?: number;
  enableValidation?: boolean;
}

/**
 * Hook for integrating UI components with the geometry engine
 */
export function useGeometryIntegration(options: UseGeometryIntegrationOptions = {}) {
  const {
    autoGenerate = true,
    debounceMs = 1000,
    enableValidation = true,
  } = options;

  const dispatch = useAppDispatch();

  // Redux state
  const { current: boxParams } = useAppSelector(state => state.boxParams);
  const {
    current: geometry,
    isGenerating,
    validation,
    options: geometryOptions,
    error: geometryError,
  } = useAppSelector(state => state.geometry);

  // Debounced box parameters for auto-generation
  const debouncedBoxParams = useDebounce(boxParams, debounceMs);

  // Memoized validation check
  const isValidForGeneration = useMemo(() => {
    if (!boxParams) return false;

    const { dimensions, material } = boxParams;

    // Basic validation checks
    const hasValidDimensions = dimensions.width > 0 && dimensions.height > 0 && dimensions.depth > 0;
    const hasValidMaterial = material.thickness > 0 && material.kerf >= 0;

    return hasValidDimensions && hasValidMaterial;
  }, [boxParams]);

  // Generate geometry manually
  const generateGeometry = useCallback(async (
    params?: BoxParams,
    customOptions?: any
  ) => {
    const targetParams = params || boxParams;
    if (!targetParams) {
      screenReader.announceError('No box parameters available for generation');
      return null;
    }

    try {
      const result = await dispatch(generateBoxGeometry({
        boxParams: targetParams,
        customOptions,
      })).unwrap();

      // Add to history
      dispatch(addHistoryEntry({
        params: targetParams,
        action: 'Generated box geometry',
        actionType: 'update',
      }));

      screenReader.announceSuccess('Box geometry generated successfully');
      return result;
    } catch (error) {
      const errorMessage = typeof error === 'object' && error && 'error' in error
        ? (error as any).error
        : String(error);

      dispatch(addNotification({
        type: 'error',
        title: 'Geometry Generation Failed',
        message: errorMessage,
        autoHide: false,
      }));

      screenReader.announceError(`Geometry generation failed: ${errorMessage}`);
      return null;
    }
  }, [dispatch, boxParams]);

  // Validate parameters
  const validateParameters = useCallback(async (params?: BoxParams) => {
    const targetParams = params || boxParams;
    if (!targetParams) return null;

    try {
      const result = await dispatch(validateBoxParameters({
        boxParams: targetParams,
      })).unwrap();

      return result;
    } catch (error) {
      console.error('Validation failed:', error);
      return null;
    }
  }, [dispatch, boxParams]);

  // Auto-generate geometry when parameters change
  useEffect(() => {
    if (!autoGenerate || !debouncedBoxParams || !isValidForGeneration) {
      return;
    }

    generateGeometry(debouncedBoxParams);
  }, [debouncedBoxParams, autoGenerate, isValidForGeneration, generateGeometry]);

  // Auto-validate when validation is enabled
  useEffect(() => {
    if (!enableValidation || !boxParams) return;

    const timeoutId = setTimeout(() => {
      validateParameters(boxParams);
    }, 500); // Shorter debounce for validation

    return () => clearTimeout(timeoutId);
  }, [enableValidation, boxParams, validateParameters]);

  // Announce validation results
  useEffect(() => {
    if (!validation.isValid && validation.errors.length > 0) {
      const errorCount = validation.errors.length;
      screenReader.announce(
        `Validation found ${errorCount} error${errorCount > 1 ? 's' : ''}`
      );
    }
  }, [validation.errors.length, validation.isValid]);

  // Calculate geometry statistics
  const geometryStats = useMemo(() => {
    if (!geometry) return null;

    const totalArea = geometry.faces.reduce(
      (sum, face) => sum + (face.width * face.height),
      0
    );

    const materialUtilization = geometry.boundingBox.width * geometry.boundingBox.height > 0
      ? (totalArea / (geometry.boundingBox.width * geometry.boundingBox.height)) * 100
      : 0;

    return {
      faceCount: geometry.faces.length,
      totalArea: totalArea.toFixed(2),
      boundingArea: (geometry.boundingBox.width * geometry.boundingBox.height).toFixed(2),
      materialUtilization: materialUtilization.toFixed(1),
      estimatedCutTime: geometry.estimatedCutTime,
    };
  }, [geometry]);

  // Export current geometry
  const exportGeometry = useCallback(async (format: 'svg' | 'dxf' | 'pdf' = 'svg') => {
    if (!geometry) {
      screenReader.announceError('No geometry to export');
      return null;
    }

    try {
      // This would integrate with the export functionality
      // For now, we'll create a placeholder
      const exportData = {
        format,
        data: JSON.stringify(geometry, null, 2),
        filename: `box_${boxParams?.name || 'unnamed'}_${Date.now()}.${format}`,
      };

      screenReader.announceSuccess(`Geometry exported as ${format.toUpperCase()}`);
      return exportData;
    } catch (error) {
      screenReader.announceError(`Export failed: ${error}`);
      return null;
    }
  }, [geometry, boxParams]);

  // Get geometry preview data for 3D visualization
  const getPreviewData = useCallback(() => {
    if (!geometry || !boxParams) return null;

    return {
      dimensions: boxParams.dimensions,
      faces: geometry.faces.map(face => ({
        id: face.id,
        type: face.type,
        width: face.width,
        height: face.height,
        position: { x: 0, y: 0, z: 0 }, // Would be calculated based on face type
        joints: face.joints,
      })),
      material: boxParams.material,
      boundingBox: geometry.boundingBox,
    };
  }, [geometry, boxParams]);

  // Check if regeneration is needed
  const needsRegeneration = useMemo(() => {
    if (!boxParams || !geometry) return true;

    // Compare current params with last generation
    // This is a simplified check - in practice, you'd want more sophisticated comparison
    const lastGenerationTime = geometry.id ? new Date(geometry.id) : new Date(0);
    const paramsUpdateTime = new Date(boxParams.updatedAt);

    return paramsUpdateTime > lastGenerationTime;
  }, [boxParams, geometry]);

  return {
    // State
    geometry,
    geometryStats,
    validation,
    isGenerating,
    geometryError,
    isValidForGeneration,
    needsRegeneration,
    geometryOptions,

    // Actions
    generateGeometry,
    validateParameters,
    exportGeometry,
    getPreviewData,

    // Computed data
    previewData: getPreviewData(),
  };
}

/**
 * Hook specifically for template integration
 */
export function useTemplateIntegration() {
  const dispatch = useAppDispatch();
  const { generateGeometry } = useGeometryIntegration({ autoGenerate: false });

  const applyTemplate = useCallback(async (templateParams: Partial<BoxParams>) => {
    try {
      // Apply template parameters
      // This would dispatch appropriate actions to update box params

      // Generate geometry with template
      if (templateParams) {
        await generateGeometry(templateParams as BoxParams);
      }

      dispatch(addNotification({
        type: 'success',
        title: 'Template Applied',
        message: 'Template successfully applied and geometry generated',
        autoHide: true,
      }));

      screenReader.announceSuccess('Template applied and geometry generated');
    } catch (error) {
      dispatch(addNotification({
        type: 'error',
        title: 'Template Application Failed',
        message: String(error),
        autoHide: false,
      }));

      screenReader.announceError(`Template application failed: ${error}`);
    }
  }, [dispatch, generateGeometry]);

  return {
    applyTemplate,
  };
}

/**
 * Hook for 3D preview integration
 */
export function usePreviewIntegration() {
  const { previewData, geometry } = useGeometryIntegration();

  // Convert geometry to Three.js compatible format
  const getThreeJSGeometry = useCallback(() => {
    if (!previewData) return null;

    // This would convert the box geometry to Three.js meshes
    // Placeholder implementation
    return {
      meshes: previewData.faces.map(face => ({
        id: face.id,
        geometry: {
          width: face.width,
          height: face.height,
          depth: previewData.material.thickness,
        },
        position: face.position,
        material: {
          color: '#8B4513', // Wood brown
          opacity: 0.8,
          transparent: true,
        },
      })),
      boundingBox: previewData.boundingBox,
      scale: 1,
    };
  }, [previewData]);

  // Update 3D scene when geometry changes
  useEffect(() => {
    if (geometry) {
      // Trigger 3D scene update
      const event = new CustomEvent('geometryUpdated', {
        detail: { geometry, previewData },
      });
      window.dispatchEvent(event);
    }
  }, [geometry, previewData]);

  return {
    previewData,
    threeJSGeometry: getThreeJSGeometry(),
    hasPreviewData: !!previewData,
  };
}

/**
 * Hook for real-time parameter validation
 */
export function useParameterValidation() {
  const { validation, validateParameters } = useGeometryIntegration({
    autoGenerate: false,
    enableValidation: true,
  });

  const validateField = useCallback(async (
    field: keyof BoxParams,
    value: any,
    fullParams: BoxParams
  ) => {
    // Create updated params with the new field value
    const updatedParams = {
      ...fullParams,
      [field]: value,
    };

    return await validateParameters(updatedParams);
  }, [validateParameters]);

  const getFieldErrors = useCallback((field: string) => {
    return validation.errors.filter(error =>
      error.toLowerCase().includes(field.toLowerCase())
    );
  }, [validation.errors]);

  const getFieldWarnings = useCallback((field: string) => {
    return validation.warnings.filter(warning =>
      warning.toLowerCase().includes(field.toLowerCase())
    );
  }, [validation.warnings]);

  return {
    validation,
    validateField,
    getFieldErrors,
    getFieldWarnings,
    isValid: validation.isValid,
    hasErrors: validation.errors.length > 0,
    hasWarnings: validation.warnings.length > 0,
  };
}