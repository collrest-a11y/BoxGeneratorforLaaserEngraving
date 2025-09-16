import React from 'react';
import { BoxDesign, BoxPanel } from '@/types';
import { useBoxDesigner } from '@/stores/box-designer-store';
import { convertValue, UNIT_TO_MM } from '@/lib/units';

// Preview update performance optimization
const PREVIEW_DEBOUNCE_MS = 100;

interface UseBoxPreviewOptions {
  enableRealTimeUpdates?: boolean;
  debounceMs?: number;
}

interface BoxPreviewData {
  panels: BoxPanel[];
  totalMaterialArea: number;
  estimatedCutTime: number; // in seconds
  warnings: string[];
  isValid: boolean;
}

export function useBoxPreview(options: UseBoxPreviewOptions = {}) {
  const {
    enableRealTimeUpdates = true,
    debounceMs = PREVIEW_DEBOUNCE_MS,
  } = options;

  const { currentDesign, previewUpdateId, validationErrors } = useBoxDesigner();

  const [previewData, setPreviewData] = React.useState<BoxPreviewData | null>(null);
  const [isGenerating, setIsGenerating] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  // Debounced preview generation
  const debouncedGenerate = React.useMemo(
    () => debounce(generatePreview, debounceMs),
    [debounceMs]
  );

  React.useEffect(() => {
    if (!enableRealTimeUpdates || !currentDesign) {
      setPreviewData(null);
      return;
    }

    // Trigger preview generation when design or updateId changes
    debouncedGenerate(currentDesign);
  }, [currentDesign, previewUpdateId, enableRealTimeUpdates, debouncedGenerate]);

  async function generatePreview(design: BoxDesign): Promise<void> {
    setIsGenerating(true);
    setError(null);

    try {
      // Simulate preview generation (in real app, this would call an API)
      const preview = await generateBoxPreview(design);
      setPreviewData(preview);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to generate preview');
      setPreviewData(null);
    } finally {
      setIsGenerating(false);
    }
  }

  const forceUpdate = React.useCallback(() => {
    if (currentDesign) {
      generatePreview(currentDesign);
    }
  }, [currentDesign]);

  return {
    previewData,
    isGenerating,
    error,
    forceUpdate,
    hasValidDesign: !!currentDesign && validationErrors.length === 0,
  };
}

// Simulate box preview generation
async function generateBoxPreview(design: BoxDesign): Promise<BoxPreviewData> {
  // Add artificial delay to simulate API call
  await new Promise(resolve => setTimeout(resolve, 100));

  const { dimensions, material, joints } = design;

  // Convert dimensions to mm for calculations
  const lengthMm = convertValue(dimensions.length, dimensions.unit, 'mm');
  const widthMm = convertValue(dimensions.width, dimensions.unit, 'mm');
  const heightMm = convertValue(dimensions.height, dimensions.unit, 'mm');

  // Generate panel data
  const panels: BoxPanel[] = [
    {
      id: 'front',
      name: 'Front Panel',
      type: 'side',
      dimensions: { width: lengthMm, height: heightMm },
      cutPath: generatePanelPath(lengthMm, heightMm, joints),
    },
    {
      id: 'back',
      name: 'Back Panel',
      type: 'side',
      dimensions: { width: lengthMm, height: heightMm },
      cutPath: generatePanelPath(lengthMm, heightMm, joints),
    },
    {
      id: 'left',
      name: 'Left Panel',
      type: 'side',
      dimensions: { width: widthMm, height: heightMm },
      cutPath: generatePanelPath(widthMm, heightMm, joints),
    },
    {
      id: 'right',
      name: 'Right Panel',
      type: 'side',
      dimensions: { width: widthMm, height: heightMm },
      cutPath: generatePanelPath(widthMm, heightMm, joints),
    },
    {
      id: 'bottom',
      name: 'Bottom Panel',
      type: 'bottom',
      dimensions: { width: lengthMm, height: widthMm },
      cutPath: generatePanelPath(lengthMm, widthMm, joints),
    },
    {
      id: 'top',
      name: 'Top Panel',
      type: 'top',
      dimensions: { width: lengthMm, height: widthMm },
      cutPath: generatePanelPath(lengthMm, widthMm, joints),
    },
  ];

  // Calculate total material area
  const totalMaterialArea = panels.reduce((total, panel) => {
    return total + (panel.dimensions.width * panel.dimensions.height);
  }, 0);

  // Estimate cut time (rough calculation: 1mm/second at 1000mm/min)
  const totalPerimeter = panels.reduce((total, panel) => {
    return total + 2 * (panel.dimensions.width + panel.dimensions.height);
  }, 0);
  const estimatedCutTime = totalPerimeter / 16.67; // 1000mm/min = 16.67mm/s

  // Generate warnings
  const warnings: string[] = [];

  if (material.thickness > Math.min(lengthMm, widthMm, heightMm) / 4) {
    warnings.push('Material thickness is very large compared to box dimensions');
  }

  if (joints.type === 'finger' && joints.fingerWidth && joints.fingerWidth < material.thickness) {
    warnings.push('Finger width is smaller than material thickness - may be weak');
  }

  if (totalMaterialArea > 300000) { // 300,000 mm² = ~A3 size
    warnings.push('Design requires large material sheet - check your laser bed size');
  }

  return {
    panels,
    totalMaterialArea,
    estimatedCutTime,
    warnings,
    isValid: warnings.length === 0,
  };
}

// Generate simplified SVG path for a panel with joints
function generatePanelPath(width: number, height: number, joints: any): string {
  // This is a simplified version - real implementation would generate proper finger joints
  const margin = joints.margin || 0;
  const adjustedWidth = width - 2 * margin;
  const adjustedHeight = height - 2 * margin;

  // Basic rectangle path
  return `M ${margin} ${margin}
          L ${margin + adjustedWidth} ${margin}
          L ${margin + adjustedWidth} ${margin + adjustedHeight}
          L ${margin} ${margin + adjustedHeight}
          Z`;
}

// Utility function for debouncing
function debounce<T extends (...args: any[]) => any>(
  func: T,
  wait: number
): (...args: Parameters<T>) => void {
  let timeout: NodeJS.Timeout;

  return (...args: Parameters<T>) => {
    clearTimeout(timeout);
    timeout = setTimeout(() => func(...args), wait);
  };
}