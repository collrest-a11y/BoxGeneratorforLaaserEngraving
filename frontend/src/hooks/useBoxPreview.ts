'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { BoxConfiguration, BoxPanel, PreviewUpdateEvent } from '@/types/box';

interface UseBoxPreviewOptions {
  updateDelay?: number; // Debounce delay in ms
  maxUpdateFrequency?: number; // Max updates per second
  enableDebounce?: boolean;
}

interface BoxPreviewState {
  configuration: BoxConfiguration;
  panels: BoxPanel[];
  isGenerating: boolean;
  lastUpdate: Date | null;
  updateCount: number;
  error: string | null;
}

/**
 * Hook for managing real-time box preview updates with performance optimization
 */
export function useBoxPreview(
  initialConfiguration: BoxConfiguration,
  options: UseBoxPreviewOptions = {}
) {
  const {
    updateDelay = 300,
    maxUpdateFrequency = 5, // 5 updates per second max
    enableDebounce = true,
  } = options;

  const [state, setState] = useState<BoxPreviewState>({
    configuration: initialConfiguration,
    panels: [],
    isGenerating: false,
    lastUpdate: null,
    updateCount: 0,
    error: null,
  });

  const debounceRef = useRef<NodeJS.Timeout | null>(null);
  const lastUpdateTimeRef = useRef<number>(0);
  const updateQueueRef = useRef<BoxConfiguration | null>(null);

  /**
   * Generate box panels from configuration
   * This would typically call the backend box generation service
   */
  const generatePanels = useCallback(async (config: BoxConfiguration): Promise<BoxPanel[]> => {
    // Placeholder implementation - in production this would call the backend
    // For now, generate simple rectangular panels based on dimensions

    const { dimensions, material } = config;
    const { length, width, height, thickness } = { ...dimensions, ...material };

    const panels: BoxPanel[] = [];

    // Bottom panel
    if (config.hasBottom) {
      panels.push({
        id: 'bottom',
        name: 'Bottom',
        width: length,
        height: width,
        thickness,
        cutPaths: [
          {
            id: 'bottom-outline',
            d: `M 0 0 L ${length} 0 L ${length} ${width} L 0 ${width} Z`,
            type: 'cut',
            layer: 'cut',
          },
        ],
        scorePaths: [],
        markPaths: [],
      });
    }

    // Top panel (lid)
    if (config.hasLid) {
      panels.push({
        id: 'top',
        name: 'Top',
        width: length,
        height: width,
        thickness,
        cutPaths: [
          {
            id: 'top-outline',
            d: `M 0 0 L ${length} 0 L ${length} ${width} L 0 ${width} Z`,
            type: 'cut',
            layer: 'cut',
          },
        ],
        scorePaths: [],
        markPaths: [],
      });
    }

    // Side panels
    const sideHeight = config.hasBottom ? height : height + thickness;

    // Front panel
    panels.push({
      id: 'front',
      name: 'Front',
      width: length,
      height: sideHeight,
      thickness,
      cutPaths: [
        {
          id: 'front-outline',
          d: `M 0 0 L ${length} 0 L ${length} ${sideHeight} L 0 ${sideHeight} Z`,
          type: 'cut',
          layer: 'cut',
        },
      ],
      scorePaths: [],
      markPaths: [],
    });

    // Back panel
    panels.push({
      id: 'back',
      name: 'Back',
      width: length,
      height: sideHeight,
      thickness,
      cutPaths: [
        {
          id: 'back-outline',
          d: `M 0 0 L ${length} 0 L ${length} ${sideHeight} L 0 ${sideHeight} Z`,
          type: 'cut',
          layer: 'cut',
        },
      ],
      scorePaths: [],
      markPaths: [],
    });

    // Left panel
    panels.push({
      id: 'left',
      name: 'Left',
      width: width - thickness * 2, // Account for front/back panel thickness
      height: sideHeight,
      thickness,
      cutPaths: [
        {
          id: 'left-outline',
          d: `M 0 0 L ${width - thickness * 2} 0 L ${width - thickness * 2} ${sideHeight} L 0 ${sideHeight} Z`,
          type: 'cut',
          layer: 'cut',
        },
      ],
      scorePaths: [],
      markPaths: [],
    });

    // Right panel
    panels.push({
      id: 'right',
      name: 'Right',
      width: width - thickness * 2, // Account for front/back panel thickness
      height: sideHeight,
      thickness,
      cutPaths: [
        {
          id: 'right-outline',
          d: `M 0 0 L ${width - thickness * 2} 0 L ${width - thickness * 2} ${sideHeight} L 0 ${sideHeight} Z`,
          type: 'cut',
          layer: 'cut',
        },
      ],
      scorePaths: [],
      markPaths: [],
    });

    // Add finger joints if specified
    if (config.joints.type === 'finger') {
      panels.forEach(panel => {
        panel.cutPaths = panel.cutPaths.map(path => ({
          ...path,
          d: addFingerJoints(path.d, config.joints),
        }));
      });
    }

    return panels;
  }, []);

  /**
   * Update box configuration with throttling and debouncing
   */
  const updateConfiguration = useCallback((newConfig: BoxConfiguration) => {
    const now = Date.now();
    const timeSinceLastUpdate = now - lastUpdateTimeRef.current;
    const minInterval = 1000 / maxUpdateFrequency;

    // Store the latest configuration in queue
    updateQueueRef.current = newConfig;

    // Clear existing debounce timer
    if (debounceRef.current) {
      clearTimeout(debounceRef.current);
    }

    const processUpdate = async () => {
      const configToProcess = updateQueueRef.current;
      if (!configToProcess) return;

      // Clear queue since we're processing this update
      updateQueueRef.current = null;

      try {
        setState(prev => ({ ...prev, isGenerating: true, error: null }));

        const panels = await generatePanels(configToProcess);

        setState(prev => ({
          ...prev,
          configuration: configToProcess,
          panels,
          isGenerating: false,
          lastUpdate: new Date(),
          updateCount: prev.updateCount + 1,
        }));

        lastUpdateTimeRef.current = Date.now();

      } catch (error) {
        const errorMessage = error instanceof Error ? error.message : 'Failed to generate box';

        setState(prev => ({
          ...prev,
          isGenerating: false,
          error: errorMessage,
        }));
      }
    };

    if (enableDebounce) {
      // If enough time has passed, update immediately
      if (timeSinceLastUpdate >= minInterval) {
        processUpdate();
      } else {
        // Otherwise, debounce the update
        debounceRef.current = setTimeout(processUpdate, updateDelay);
      }
    } else {
      // Immediate update without debouncing
      processUpdate();
    }
  }, [generatePanels, updateDelay, maxUpdateFrequency, enableDebounce]);

  /**
   * Force immediate update without debouncing
   */
  const forceUpdate = useCallback(() => {
    if (debounceRef.current) {
      clearTimeout(debounceRef.current);
    }
    updateConfiguration(state.configuration);
  }, [state.configuration, updateConfiguration]);

  /**
   * Reset to initial configuration
   */
  const reset = useCallback(() => {
    if (debounceRef.current) {
      clearTimeout(debounceRef.current);
    }
    updateConfiguration(initialConfiguration);
  }, [initialConfiguration, updateConfiguration]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (debounceRef.current) {
        clearTimeout(debounceRef.current);
      }
    };
  }, []);

  // Initial panel generation
  useEffect(() => {
    updateConfiguration(initialConfiguration);
  }, []);

  return {
    configuration: state.configuration,
    panels: state.panels,
    isGenerating: state.isGenerating,
    lastUpdate: state.lastUpdate,
    updateCount: state.updateCount,
    error: state.error,
    updateConfiguration,
    forceUpdate,
    reset,
  };
}

/**
 * Add finger joints to a simple rectangular path
 * This is a simplified implementation - production would be more sophisticated
 */
function addFingerJoints(pathData: string, joints: BoxConfiguration['joints']): string {
  // Very simplified finger joint implementation
  // In production, this would be a complex algorithm considering:
  // - Joint spacing
  // - Material thickness
  // - Corner handling
  // - Kerf compensation

  if (!joints.autoCalculate) {
    return pathData;
  }

  // For now, just return the original path
  // Real implementation would modify the path to include finger patterns
  return pathData;
}

/**
 * Performance monitoring hook
 */
export function usePreviewPerformance() {
  const [metrics, setMetrics] = useState({
    averageUpdateTime: 0,
    updateCount: 0,
    lastUpdateDuration: 0,
  });

  const measureUpdate = useCallback(async (updateFn: () => Promise<void>) => {
    const startTime = performance.now();

    await updateFn();

    const endTime = performance.now();
    const duration = endTime - startTime;

    setMetrics(prev => {
      const newCount = prev.updateCount + 1;
      const newAverage = (prev.averageUpdateTime * prev.updateCount + duration) / newCount;

      return {
        averageUpdateTime: newAverage,
        updateCount: newCount,
        lastUpdateDuration: duration,
      };
    });
  }, []);

  return { metrics, measureUpdate };
}