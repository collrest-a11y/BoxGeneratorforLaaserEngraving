import { UnitType, BoxDimensions } from '@/types';

// Unit conversion factors to millimeters
export const UNIT_TO_MM: Record<UnitType, number> = {
  mm: 1,
  cm: 10,
  in: 25.4,
  ft: 304.8,
};

// Unit display information
export const UNIT_INFO: Record<UnitType, { label: string; precision: number; step: number }> = {
  mm: { label: 'Millimeters', precision: 1, step: 0.1 },
  cm: { label: 'Centimeters', precision: 1, step: 0.1 },
  in: { label: 'Inches', precision: 2, step: 0.01 },
  ft: { label: 'Feet', precision: 3, step: 0.001 },
};

/**
 * Convert a value from one unit to another
 */
export function convertValue(value: number, fromUnit: UnitType, toUnit: UnitType): number {
  if (fromUnit === toUnit) return value;

  // Convert to mm first, then to target unit
  const mmValue = value * UNIT_TO_MM[fromUnit];
  const targetValue = mmValue / UNIT_TO_MM[toUnit];

  // Round to appropriate precision
  const precision = UNIT_INFO[toUnit].precision;
  return Math.round(targetValue * Math.pow(10, precision)) / Math.pow(10, precision);
}

/**
 * Convert box dimensions from one unit to another
 */
export function convertDimensions(
  dimensions: BoxDimensions,
  toUnit: UnitType
): BoxDimensions {
  if (dimensions.unit === toUnit) return dimensions;

  return {
    length: convertValue(dimensions.length, dimensions.unit, toUnit),
    width: convertValue(dimensions.width, dimensions.unit, toUnit),
    height: convertValue(dimensions.height, dimensions.unit, toUnit),
    unit: toUnit,
  };
}

/**
 * Format a dimension value for display
 */
export function formatDimension(value: number, unit: UnitType): string {
  const precision = UNIT_INFO[unit].precision;
  return `${value.toFixed(precision)} ${unit}`;
}

/**
 * Get the appropriate step value for input controls
 */
export function getStepValue(unit: UnitType): number {
  return UNIT_INFO[unit].step;
}

/**
 * Validate if a dimension value is reasonable for the given unit
 */
export function validateDimensionValue(value: number, unit: UnitType): {
  isValid: boolean;
  error?: string;
} {
  if (value <= 0) {
    return { isValid: false, error: 'Value must be greater than 0' };
  }

  // Convert to mm for universal validation
  const mmValue = value * UNIT_TO_MM[unit];

  // Minimum practical size: 1mm
  if (mmValue < 1) {
    return {
      isValid: false,
      error: `Value too small (minimum ${formatDimension(convertValue(1, 'mm', unit), unit)})`
    };
  }

  // Maximum practical size: 2000mm (2 meters)
  if (mmValue > 2000) {
    return {
      isValid: false,
      error: `Value too large (maximum ${formatDimension(convertValue(2000, 'mm', unit), unit)})`
    };
  }

  return { isValid: true };
}

/**
 * Calculate the volume of a box in the specified unit cubed
 */
export function calculateVolume(dimensions: BoxDimensions): number {
  return dimensions.length * dimensions.width * dimensions.height;
}

/**
 * Calculate the surface area of a box (all 6 faces)
 */
export function calculateSurfaceArea(dimensions: BoxDimensions): number {
  const { length, width, height } = dimensions;
  return 2 * (length * width + length * height + width * height);
}

/**
 * Calculate material usage (surface area with some waste factor)
 */
export function calculateMaterialUsage(
  dimensions: BoxDimensions,
  materialThickness: number,
  wasteFactor: number = 1.1
): {
  surfaceArea: number;
  materialAreaNeeded: number;
  efficiency: number;
} {
  const surfaceArea = calculateSurfaceArea(dimensions);
  const materialAreaNeeded = surfaceArea * wasteFactor;
  const efficiency = surfaceArea / materialAreaNeeded;

  return {
    surfaceArea,
    materialAreaNeeded,
    efficiency,
  };
}

/**
 * Get display text for unit conversion
 */
export function getConversionText(fromUnit: UnitType, toUnit: UnitType): string {
  if (fromUnit === toUnit) return '';

  const factor = UNIT_TO_MM[fromUnit] / UNIT_TO_MM[toUnit];

  if (factor === 1) return '';

  if (factor > 1) {
    return `1 ${fromUnit} = ${factor} ${toUnit}`;
  } else {
    return `1 ${fromUnit} = ${factor.toFixed(4)} ${toUnit}`;
  }
}

/**
 * Auto-suggest appropriate unit based on dimension values
 */
export function suggestUnit(maxDimension: number, currentUnit: UnitType): UnitType {
  const mmValue = maxDimension * UNIT_TO_MM[currentUnit];

  // If very small (< 10mm), suggest mm
  if (mmValue < 10) return 'mm';

  // If small (< 100mm), suggest mm or cm
  if (mmValue < 100) return currentUnit === 'in' || currentUnit === 'ft' ? 'in' : 'mm';

  // If medium (< 500mm), suggest cm or inches
  if (mmValue < 500) return currentUnit === 'in' || currentUnit === 'ft' ? 'in' : 'cm';

  // If large (> 500mm), suggest larger units
  return currentUnit === 'mm' || currentUnit === 'cm' ? 'cm' : 'in';
}