/**
 * Custom hooks for geometry state management
 * Provides easy access to geometry generation and manipulation
 */

import { useCallback, useEffect } from 'react';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import {
  generateBoxGeometry,
  validateBoxParameters,
  clearGeometry,
  updateGenerationOptions,
  toggleLayoutOptimization,
  setExportData,
  clearExportData,
  selectCurrentGeometry,
  selectIsGenerating,
  selectValidation,
  selectGenerationOptions,
  selectLayout,
  selectExportData,
  selectGeometryError,
} from '@/store/slices/geometrySlice';
import type { BoxParams } from '@/types/boxParams';
import type { GeometryGenerationOptions } from '@/types/geometry';

/**
 * Main hook for geometry operations
 */
export const useGeometry = () => {
  const dispatch = useAppDispatch();

  // Selectors
  const currentGeometry = useAppSelector(selectCurrentGeometry);
  const isGenerating = useAppSelector(selectIsGenerating);
  const validation = useAppSelector(selectValidation);
  const generationOptions = useAppSelector(selectGenerationOptions);
  const layout = useAppSelector(selectLayout);
  const exportData = useAppSelector(selectExportData);
  const error = useAppSelector(selectGeometryError);

  // Actions
  const generateGeometry = useCallback(
    (boxParams: BoxParams, customOptions?: Partial<GeometryGenerationOptions>) => {
      return dispatch(generateBoxGeometry({ boxParams, customOptions }));
    },
    [dispatch]
  );

  const validateParameters = useCallback(
    (boxParams: BoxParams) => {
      return dispatch(validateBoxParameters({ boxParams }));
    },
    [dispatch]
  );

  const clearCurrentGeometry = useCallback(() => {
    dispatch(clearGeometry());
  }, [dispatch]);

  const updateOptions = useCallback(
    (options: Partial<GeometryGenerationOptions>) => {
      dispatch(updateGenerationOptions(options));
    },
    [dispatch]
  );

  const toggleOptimization = useCallback(
    (optimized: boolean) => {
      dispatch(toggleLayoutOptimization(optimized));
    },
    [dispatch]
  );

  const exportGeometry = useCallback(
    (format: 'svg' | 'dxf' | 'pdf', data: string) => {
      dispatch(setExportData({ format, data }));
    },
    [dispatch]
  );

  const clearExport = useCallback(() => {
    dispatch(clearExportData());
  }, [dispatch]);

  return {
    // State
    currentGeometry,
    isGenerating,
    validation,
    generationOptions,
    layout,
    exportData,
    error,

    // Actions
    generateGeometry,
    validateParameters,
    clearCurrentGeometry,
    updateOptions,
    toggleOptimization,
    exportGeometry,
    clearExport,

    // Computed properties
    hasGeometry: !!currentGeometry,
    isValid: validation.isValid,
    hasWarnings: validation.warnings.length > 0,
    hasErrors: validation.errors.length > 0,
    materialUtilization: layout.materialUtilization,
    canExport: !!currentGeometry && validation.isValid,
  };
};

/**
 * Hook for automatic geometry generation when box parameters change
 */
export const useAutoGeometry = (
  boxParams: BoxParams | null,
  enabled: boolean = true,
  debounceMs: number = 500
) => {
  const { generateGeometry, validateParameters } = useGeometry();

  useEffect(() => {
    if (!enabled || !boxParams) return;

    const timeoutId = setTimeout(() => {
      // First validate, then generate if valid
      validateParameters(boxParams).then((validationResult) => {
        if (validationResult.meta.requestStatus === 'fulfilled') {
          const validation = validationResult.payload as any;
          if (validation.isValid) {
            generateGeometry(boxParams);
          }
        }
      });
    }, debounceMs);

    return () => clearTimeout(timeoutId);
  }, [boxParams, enabled, debounceMs, generateGeometry, validateParameters]);
};

/**
 * Hook for geometry face operations
 */
export const useGeometryFaces = () => {
  const currentGeometry = useAppSelector(selectCurrentGeometry);
  const dispatch = useAppDispatch();

  const getFaceById = useCallback(
    (faceId: string) => {
      return currentGeometry?.faces.find(face => face.id === faceId);
    },
    [currentGeometry]
  );

  const getFacesByType = useCallback(
    (type: 'top' | 'bottom' | 'front' | 'back' | 'left' | 'right') => {
      return currentGeometry?.faces.filter(face => face.type === type) || [];
    },
    [currentGeometry]
  );

  const getFaceCount = useCallback(() => {
    return currentGeometry?.faces.length || 0;
  }, [currentGeometry]);

  const getTotalArea = useCallback(() => {
    return currentGeometry?.totalArea || 0;
  }, [currentGeometry]);

  const getFaceDimensions = useCallback(() => {
    if (!currentGeometry) return null;

    return currentGeometry.faces.map(face => ({
      id: face.id,
      type: face.type,
      width: face.width,
      height: face.height,
      area: face.width * face.height,
    }));
  }, [currentGeometry]);

  return {
    faces: currentGeometry?.faces || [],
    getFaceById,
    getFacesByType,
    getFaceCount,
    getTotalArea,
    getFaceDimensions,
    hasLid: getFacesByType('top').length > 0,
  };
};

/**
 * Hook for geometry validation helpers
 */
export const useGeometryValidation = () => {
  const validation = useAppSelector(selectValidation);

  const getErrorCount = useCallback(() => {
    return validation.errors.length;
  }, [validation.errors]);

  const getWarningCount = useCallback(() => {
    return validation.warnings.length;
  }, [validation.warnings]);

  const getFirstError = useCallback(() => {
    return validation.errors[0] || null;
  }, [validation.errors]);

  const getFirstWarning = useCallback(() => {
    return validation.warnings[0] || null;
  }, [validation.warnings]);

  const hasIssues = useCallback(() => {
    return validation.errors.length > 0 || validation.warnings.length > 0;
  }, [validation.errors, validation.warnings]);

  return {
    validation,
    isValid: validation.isValid,
    errors: validation.errors,
    warnings: validation.warnings,
    getErrorCount,
    getWarningCount,
    getFirstError,
    getFirstWarning,
    hasIssues,
  };
};

/**
 * Hook for material optimization calculations
 */
export const useMaterialOptimization = () => {
  const layout = useAppSelector(selectLayout);
  const currentGeometry = useAppSelector(selectCurrentGeometry);

  const calculateWaste = useCallback(() => {
    if (!layout.boundingBox || !currentGeometry) return 0;

    const boundingArea = layout.boundingBox.width * layout.boundingBox.height;
    const usedArea = currentGeometry.totalArea;
    return boundingArea - usedArea;
  }, [layout.boundingBox, currentGeometry]);

  const calculateEfficiency = useCallback(() => {
    return layout.materialUtilization;
  }, [layout.materialUtilization]);

  const getOptimizationSuggestions = useCallback(() => {
    const suggestions: string[] = [];

    if (layout.materialUtilization < 60) {
      suggestions.push('Consider rotating parts to improve material utilization');
    }

    if (layout.materialUtilization < 40) {
      suggestions.push('Layout is very inefficient - consider nesting parts more tightly');
    }

    if (currentGeometry && currentGeometry.faces.length > 6) {
      suggestions.push('Many parts detected - consider automatic layout optimization');
    }

    return suggestions;
  }, [layout.materialUtilization, currentGeometry]);

  return {
    layout,
    utilization: layout.materialUtilization,
    isOptimized: layout.optimized,
    boundingBox: layout.boundingBox,
    calculateWaste,
    calculateEfficiency,
    getOptimizationSuggestions,
  };
};

/**
 * Hook for export operations
 */
export const useGeometryExport = () => {
  const exportData = useAppSelector(selectExportData);
  const { exportGeometry, clearExport } = useGeometry();

  const canExport = useAppSelector(state =>
    state.geometry.current !== null && state.geometry.validation.isValid
  );

  const getExportHistory = useCallback(() => {
    return {
      lastExported: exportData.lastExported,
      format: exportData.format,
      hasData: !!exportData.data,
    };
  }, [exportData]);

  const downloadExport = useCallback(() => {
    if (!exportData.data || !exportData.format) return;

    const blob = new Blob([exportData.data], {
      type: exportData.format === 'svg' ? 'image/svg+xml' :
            exportData.format === 'dxf' ? 'application/dxf' :
            'application/pdf'
    });

    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `box-design.${exportData.format}`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }, [exportData]);

  return {
    exportData,
    canExport,
    exportGeometry,
    clearExport,
    getExportHistory,
    downloadExport,
  };
};

/**
 * Hook for performance monitoring
 */
export const useGeometryPerformance = () => {
  const currentGeometry = useAppSelector(selectCurrentGeometry);
  const isGenerating = useAppSelector(selectIsGenerating);

  const getComplexityMetrics = useCallback(() => {
    if (!currentGeometry) return null;

    const totalJoints = currentGeometry.joints.length;
    const totalFaces = currentGeometry.faces.length;
    const totalArea = currentGeometry.totalArea;

    let complexity: 'low' | 'medium' | 'high' = 'low';
    if (totalJoints > 20 || totalFaces > 8) complexity = 'medium';
    if (totalJoints > 50 || totalFaces > 12) complexity = 'high';

    return {
      totalJoints,
      totalFaces,
      totalArea,
      complexity,
      estimatedCutTime: currentGeometry.estimatedCutTime,
    };
  }, [currentGeometry]);

  return {
    isGenerating,
    getComplexityMetrics,
    hasGeometry: !!currentGeometry,
  };
};