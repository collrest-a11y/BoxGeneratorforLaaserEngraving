import type { BoxParams, BoxParamsValidationResult, BoxParamsValidationError } from '@/types/boxParams';

/**
 * Validation utilities for BoxParams
 */

const VALIDATION_RULES = {
  dimensions: {
    min: 1,
    max: 10000, // 10 meters in mm
  },
  material: {
    thickness: {
      min: 0.1,
      max: 50, // 5cm max thickness
    },
    kerf: {
      min: 0,
      max: 2, // 2mm max kerf
    },
  },
  joints: {
    fingerWidth: {
      min: 1,
      max: 100,
    },
    tabWidth: {
      min: 1,
      max: 100,
    },
    tabHeight: {
      min: 1,
      max: 50,
    },
  },
  engraving: {
    depth: {
      min: 0.1,
      max: 10,
    },
  },
} as const;

export function validateBoxParams(params: BoxParams): BoxParamsValidationResult {
  const errors: BoxParamsValidationError[] = [];
  const warnings: string[] = [];

  // Validate dimensions
  validateDimensions(params, errors, warnings);

  // Validate material properties
  validateMaterial(params, errors, warnings);

  // Validate joints
  validateJoints(params, errors, warnings);

  // Validate lid configuration
  validateLid(params, errors, warnings);

  // Validate engravings
  validateEngravings(params, errors, warnings);

  // Cross-validation checks
  performCrossValidation(params, errors, warnings);

  return {
    isValid: errors.length === 0,
    errors,
    warnings,
  };
}

function validateDimensions(
  params: BoxParams,
  errors: BoxParamsValidationError[],
  warnings: string[]
): void {
  const { dimensions } = params;

  // Check minimum dimensions
  if (dimensions.width < VALIDATION_RULES.dimensions.min) {
    errors.push({
      field: 'dimensions.width',
      message: `Width must be at least ${VALIDATION_RULES.dimensions.min}${dimensions.unit}`,
      code: 'DIMENSION_TOO_SMALL',
    });
  }

  if (dimensions.height < VALIDATION_RULES.dimensions.min) {
    errors.push({
      field: 'dimensions.height',
      message: `Height must be at least ${VALIDATION_RULES.dimensions.min}${dimensions.unit}`,
      code: 'DIMENSION_TOO_SMALL',
    });
  }

  if (dimensions.depth < VALIDATION_RULES.dimensions.min) {
    errors.push({
      field: 'dimensions.depth',
      message: `Depth must be at least ${VALIDATION_RULES.dimensions.min}${dimensions.unit}`,
      code: 'DIMENSION_TOO_SMALL',
    });
  }

  // Check maximum dimensions
  const maxForUnit = convertToMm(VALIDATION_RULES.dimensions.max, 'mm', dimensions.unit);

  if (dimensions.width > maxForUnit) {
    errors.push({
      field: 'dimensions.width',
      message: `Width exceeds maximum of ${maxForUnit}${dimensions.unit}`,
      code: 'DIMENSION_TOO_LARGE',
    });
  }

  if (dimensions.height > maxForUnit) {
    errors.push({
      field: 'dimensions.height',
      message: `Height exceeds maximum of ${maxForUnit}${dimensions.unit}`,
      code: 'DIMENSION_TOO_LARGE',
    });
  }

  if (dimensions.depth > maxForUnit) {
    errors.push({
      field: 'dimensions.depth',
      message: `Depth exceeds maximum of ${maxForUnit}${dimensions.unit}`,
      code: 'DIMENSION_TOO_LARGE',
    });
  }

  // Warnings for unusual aspect ratios
  const aspectRatioWH = dimensions.width / dimensions.height;
  const aspectRatioWD = dimensions.width / dimensions.depth;
  const aspectRatioHD = dimensions.height / dimensions.depth;

  if (aspectRatioWH > 10 || aspectRatioWH < 0.1) {
    warnings.push('Unusual width-to-height aspect ratio detected');
  }

  if (aspectRatioWD > 10 || aspectRatioWD < 0.1) {
    warnings.push('Unusual width-to-depth aspect ratio detected');
  }

  if (aspectRatioHD > 10 || aspectRatioHD < 0.1) {
    warnings.push('Unusual height-to-depth aspect ratio detected');
  }
}

function validateMaterial(
  params: BoxParams,
  errors: BoxParamsValidationError[],
  warnings: string[]
): void {
  const { material } = params;

  // Validate thickness
  if (material.thickness < VALIDATION_RULES.material.thickness.min) {
    errors.push({
      field: 'material.thickness',
      message: `Material thickness must be at least ${VALIDATION_RULES.material.thickness.min}mm`,
      code: 'THICKNESS_TOO_SMALL',
    });
  }

  if (material.thickness > VALIDATION_RULES.material.thickness.max) {
    errors.push({
      field: 'material.thickness',
      message: `Material thickness exceeds maximum of ${VALIDATION_RULES.material.thickness.max}mm`,
      code: 'THICKNESS_TOO_LARGE',
    });
  }

  // Validate kerf
  if (material.kerf < VALIDATION_RULES.material.kerf.min) {
    errors.push({
      field: 'material.kerf',
      message: `Kerf must be at least ${VALIDATION_RULES.material.kerf.min}mm`,
      code: 'KERF_TOO_SMALL',
    });
  }

  if (material.kerf > VALIDATION_RULES.material.kerf.max) {
    errors.push({
      field: 'material.kerf',
      message: `Kerf exceeds maximum of ${VALIDATION_RULES.material.kerf.max}mm`,
      code: 'KERF_TOO_LARGE',
    });
  }

  // Material-specific warnings
  if (material.type === 'acrylic' && material.thickness < 2) {
    warnings.push('Thin acrylic may crack during cutting');
  }

  if (material.type === 'cardboard' && material.thickness > 5) {
    warnings.push('Thick cardboard may be difficult to cut cleanly');
  }

  if (material.kerf > material.thickness / 2) {
    warnings.push('Kerf is very large relative to material thickness');
  }
}

function validateJoints(
  params: BoxParams,
  errors: BoxParamsValidationError[],
  warnings: string[]
): void {
  const { joints, material } = params;

  if (joints.type === 'finger' && joints.fingerWidth) {
    if (joints.fingerWidth < VALIDATION_RULES.joints.fingerWidth.min) {
      errors.push({
        field: 'joints.fingerWidth',
        message: `Finger width must be at least ${VALIDATION_RULES.joints.fingerWidth.min}mm`,
        code: 'FINGER_WIDTH_TOO_SMALL',
      });
    }

    if (joints.fingerWidth > VALIDATION_RULES.joints.fingerWidth.max) {
      errors.push({
        field: 'joints.fingerWidth',
        message: `Finger width exceeds maximum of ${VALIDATION_RULES.joints.fingerWidth.max}mm`,
        code: 'FINGER_WIDTH_TOO_LARGE',
      });
    }

    // Warning for finger width vs material thickness
    if (joints.fingerWidth < material.thickness * 2) {
      warnings.push('Finger width is quite small relative to material thickness');
    }

    if (joints.fingerWidth > material.thickness * 10) {
      warnings.push('Finger width is quite large relative to material thickness');
    }
  }

  if (joints.type === 'tab') {
    if (joints.tabWidth && joints.tabWidth < VALIDATION_RULES.joints.tabWidth.min) {
      errors.push({
        field: 'joints.tabWidth',
        message: `Tab width must be at least ${VALIDATION_RULES.joints.tabWidth.min}mm`,
        code: 'TAB_WIDTH_TOO_SMALL',
      });
    }

    if (joints.tabHeight && joints.tabHeight < VALIDATION_RULES.joints.tabHeight.min) {
      errors.push({
        field: 'joints.tabHeight',
        message: `Tab height must be at least ${VALIDATION_RULES.joints.tabHeight.min}mm`,
        code: 'TAB_HEIGHT_TOO_SMALL',
      });
    }
  }
}

function validateLid(
  params: BoxParams,
  errors: BoxParamsValidationError[],
  warnings: string[]
): void {
  const { lid, material } = params;

  if (lid.type === 'hinged' && lid.hingeType === 'living') {
    if (material.type === 'acrylic') {
      warnings.push('Living hinges in acrylic may break with repeated use');
    }

    if (material.thickness > 3) {
      warnings.push('Living hinges work better with thinner materials');
    }
  }

  if (lid.thickness && lid.thickness !== material.thickness) {
    warnings.push('Lid thickness differs from box material thickness');
  }
}

function validateEngravings(
  params: BoxParams,
  errors: BoxParamsValidationError[],
  warnings: string[]
): void {
  const { engravings, material } = params;

  engravings.forEach((engraving, index) => {
    if (engraving.depth > material.thickness * 0.8) {
      warnings.push(`Engraving ${index + 1} is very deep relative to material thickness`);
    }

    if (engraving.depth < VALIDATION_RULES.engraving.depth.min) {
      errors.push({
        field: `engravings.${index}.depth`,
        message: `Engraving depth must be at least ${VALIDATION_RULES.engraving.depth.min}mm`,
        code: 'ENGRAVING_TOO_SHALLOW',
      });
    }

    if (engraving.depth > VALIDATION_RULES.engraving.depth.max) {
      errors.push({
        field: `engravings.${index}.depth`,
        message: `Engraving depth exceeds maximum of ${VALIDATION_RULES.engraving.depth.max}mm`,
        code: 'ENGRAVING_TOO_DEEP',
      });
    }
  });
}

function performCrossValidation(
  params: BoxParams,
  errors: BoxParamsValidationError[],
  warnings: string[]
): void {
  const { dimensions, material, joints } = params;

  // Check if joints will fit on the box faces
  if (joints.type === 'finger' && joints.fingerWidth) {
    const minDimension = Math.min(dimensions.width, dimensions.height, dimensions.depth);
    const minDimensionMm = convertToMm(minDimension, dimensions.unit, 'mm');

    if (joints.fingerWidth > minDimensionMm / 2) {
      warnings.push('Finger joints may be too large for the smallest box dimension');
    }
  }

  // Check material thickness vs dimensions
  const dimensionsInMm = {
    width: convertToMm(dimensions.width, dimensions.unit, 'mm'),
    height: convertToMm(dimensions.height, dimensions.unit, 'mm'),
    depth: convertToMm(dimensions.depth, dimensions.unit, 'mm'),
  };

  const minDimensionMm = Math.min(dimensionsInMm.width, dimensionsInMm.height, dimensionsInMm.depth);

  if (material.thickness > minDimensionMm / 10) {
    warnings.push('Material thickness is quite large relative to box dimensions');
  }
}

// Unit conversion helper
function convertToMm(value: number, fromUnit: string, toUnit: string): number {
  if (fromUnit === toUnit) return value;

  // Convert to mm first
  let mmValue = value;
  switch (fromUnit) {
    case 'cm':
      mmValue = value * 10;
      break;
    case 'in':
      mmValue = value * 25.4;
      break;
    case 'mm':
    default:
      mmValue = value;
      break;
  }

  // Convert from mm to target unit
  switch (toUnit) {
    case 'cm':
      return mmValue / 10;
    case 'in':
      return mmValue / 25.4;
    case 'mm':
    default:
      return mmValue;
  }
}

/**
 * Quick validation check for critical errors only
 */
export function hasValidationErrors(params: BoxParams): boolean {
  const result = validateBoxParams(params);
  return !result.isValid;
}

/**
 * Get validation errors for a specific field
 */
export function getFieldErrors(params: BoxParams, fieldPath: string): BoxParamsValidationError[] {
  const result = validateBoxParams(params);
  return result.errors.filter(error => error.field === fieldPath);
}