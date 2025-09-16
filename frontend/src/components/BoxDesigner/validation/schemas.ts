import { z } from 'zod';
import { UNIT_TO_MM } from '@/lib/units';

// Custom refinement for dimension validation
const createDimensionValidator = (fieldName: string) =>
  z.number()
    .min(0.1, `${fieldName} must be at least 0.1`)
    .max(10000, `${fieldName} cannot exceed 10000`)
    .refine((val) => !isNaN(val), `${fieldName} must be a valid number`);

// Unit type validation
export const UnitSchema = z.enum(['mm', 'cm', 'in', 'ft'], {
  errorMap: () => ({ message: 'Unit must be mm, cm, in, or ft' }),
});

// Joint type validation
export const JointTypeSchema = z.enum(['finger', 'dado', 'rabbet', 'box', 'dovetail'], {
  errorMap: () => ({ message: 'Invalid joint type' }),
});

// Material type validation
export const MaterialTypeSchema = z.enum(['wood', 'acrylic', 'leather', 'metal', 'other'], {
  errorMap: () => ({ message: 'Invalid material type' }),
});

// Box dimensions schema
export const BoxDimensionsSchema = z.object({
  length: createDimensionValidator('Length'),
  width: createDimensionValidator('Width'),
  height: createDimensionValidator('Height'),
  unit: UnitSchema,
}).refine((data) => {
  // Convert all dimensions to mm for validation
  const lengthMm = data.length * UNIT_TO_MM[data.unit];
  const widthMm = data.width * UNIT_TO_MM[data.unit];
  const heightMm = data.height * UNIT_TO_MM[data.unit];

  // Minimum practical size: 5mm
  const minSizeMm = 5;
  if (lengthMm < minSizeMm || widthMm < minSizeMm || heightMm < minSizeMm) {
    return false;
  }

  // Maximum practical size: 2000mm (2 meters)
  const maxSizeMm = 2000;
  if (lengthMm > maxSizeMm || widthMm > maxSizeMm || heightMm > maxSizeMm) {
    return false;
  }

  return true;
}, {
  message: 'Dimensions must be between 5mm and 2000mm when converted to millimeters',
  path: ['dimensions']
});

// Box material schema
export const BoxMaterialSchema = z.object({
  type: MaterialTypeSchema,
  thickness: z.number()
    .min(0.1, 'Material thickness must be at least 0.1mm')
    .max(50, 'Material thickness cannot exceed 50mm'),
  name: z.string()
    .min(1, 'Material name is required')
    .max(100, 'Material name too long'),
  kerfCompensation: z.number()
    .min(0, 'Kerf compensation cannot be negative')
    .max(2, 'Kerf compensation cannot exceed 2mm'),
  density: z.number()
    .min(0.1, 'Density must be positive')
    .max(10000, 'Density too high')
    .optional(),
  color: z.string()
    .regex(/^#[0-9A-Fa-f]{6}$/, 'Color must be a valid hex color')
    .optional(),
});

// Box joint configuration schema
export const BoxJointConfigSchema = z.object({
  type: JointTypeSchema,
  fingerWidth: z.number()
    .min(0.5, 'Finger width must be at least 0.5mm')
    .max(50, 'Finger width cannot exceed 50mm')
    .optional(),
  fingerCount: z.number()
    .int('Finger count must be a whole number')
    .min(1, 'Must have at least 1 finger')
    .max(50, 'Cannot exceed 50 fingers')
    .optional(),
  margin: z.number()
    .min(0, 'Margin cannot be negative')
    .max(50, 'Margin cannot exceed 50mm'),
  kerf: z.number()
    .min(0, 'Kerf cannot be negative')
    .max(1, 'Kerf cannot exceed 1mm'),
}).refine((data) => {
  // Validation rules based on joint type
  if (data.type === 'finger' && data.fingerWidth && data.fingerWidth < 1) {
    return false;
  }

  if (data.type === 'box' && !data.fingerCount) {
    return false;
  }

  return true;
}, {
  message: 'Invalid joint configuration for selected type',
  path: ['joints']
});

// Box features schema
export const BoxFeaturesSchema = z.object({
  hasLid: z.boolean(),
  hasDividers: z.boolean(),
  dividerConfig: z.object({
    horizontal: z.number().int().min(0).max(10),
    vertical: z.number().int().min(0).max(10),
  }).optional(),
  hasHandles: z.boolean(),
  handleType: z.enum(['cut', 'attached']).optional(),
}).refine((data) => {
  // If dividers are enabled, config should be provided
  if (data.hasDividers && !data.dividerConfig) {
    return false;
  }

  // If handles are enabled, type should be specified
  if (data.hasHandles && !data.handleType) {
    return false;
  }

  return true;
}, {
  message: 'Invalid feature configuration',
  path: ['features']
});

// Complete box design schema
export const BoxDesignSchema = z.object({
  id: z.string().optional(),
  name: z.string()
    .min(1, 'Design name is required')
    .max(100, 'Design name too long'),
  dimensions: BoxDimensionsSchema,
  material: BoxMaterialSchema,
  joints: BoxJointConfigSchema,
  features: BoxFeaturesSchema,
  createdAt: z.string().optional(),
  updatedAt: z.string().optional(),
}).refine((data) => {
  // Cross-field validations

  // Finger width should not be larger than smallest dimension
  if (data.joints.type === 'finger' && data.joints.fingerWidth) {
    const smallestDim = Math.min(data.dimensions.length, data.dimensions.width, data.dimensions.height);
    const fingerWidthInSameUnit = data.joints.fingerWidth / UNIT_TO_MM[data.dimensions.unit];

    if (data.joints.fingerWidth > smallestDim / 2) {
      return false;
    }
  }

  // Material thickness should be reasonable compared to dimensions
  const thicknessInDimUnit = data.material.thickness / UNIT_TO_MM[data.dimensions.unit];
  const smallestDim = Math.min(data.dimensions.length, data.dimensions.width, data.dimensions.height);

  if (thicknessInDimUnit > smallestDim / 3) {
    return false;
  }

  // Joint margin should not be too large compared to dimensions
  const marginInDimUnit = data.joints.margin / UNIT_TO_MM[data.dimensions.unit];
  const smallestDim2D = Math.min(data.dimensions.length, data.dimensions.width);

  if (marginInDimUnit > smallestDim2D / 4) {
    return false;
  }

  return true;
}, {
  message: 'Design parameters are incompatible',
  path: ['design']
});

// Box export settings schema
export const BoxExportSettingsSchema = z.object({
  format: z.enum(['svg', 'dxf', 'pdf']),
  dpi: z.number()
    .int('DPI must be a whole number')
    .min(72, 'DPI must be at least 72')
    .max(600, 'DPI cannot exceed 600'),
  margins: z.object({
    top: z.number().min(0).max(50),
    right: z.number().min(0).max(50),
    bottom: z.number().min(0).max(50),
    left: z.number().min(0).max(50),
  }),
  layout: z.enum(['single', 'nested', 'separated']),
  includeScoreLines: z.boolean(),
  includeMarkings: z.boolean(),
  optimizeCutOrder: z.boolean(),
});

// Validation helper functions
export function validateBoxDesign(design: unknown) {
  try {
    return BoxDesignSchema.parse(design);
  } catch (error) {
    if (error instanceof z.ZodError) {
      return {
        success: false,
        errors: error.errors.map(err => ({
          field: err.path.join('.'),
          message: err.message,
          code: err.code,
        })),
      };
    }
    throw error;
  }
}

export function validateDimensions(dimensions: unknown) {
  try {
    return BoxDimensionsSchema.parse(dimensions);
  } catch (error) {
    if (error instanceof z.ZodError) {
      return {
        success: false,
        errors: error.errors.map(err => ({
          field: `dimensions.${err.path.join('.')}`,
          message: err.message,
          code: err.code,
        })),
      };
    }
    throw error;
  }
}

export function validateMaterial(material: unknown) {
  try {
    return BoxMaterialSchema.parse(material);
  } catch (error) {
    if (error instanceof z.ZodError) {
      return {
        success: false,
        errors: error.errors.map(err => ({
          field: `material.${err.path.join('.')}`,
          message: err.message,
          code: err.code,
        })),
      };
    }
    throw error;
  }
}

export function validateJoints(joints: unknown) {
  try {
    return BoxJointConfigSchema.parse(joints);
  } catch (error) {
    if (error instanceof z.ZodError) {
      return {
        success: false,
        errors: error.errors.map(err => ({
          field: `joints.${err.path.join('.')}`,
          message: err.message,
          code: err.code,
        })),
      };
    }
    throw error;
  }
}