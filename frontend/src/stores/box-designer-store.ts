import { create } from 'zustand';
import { devtools } from 'zustand/middleware';
import {
  BoxDesign,
  BoxDimensions,
  BoxMaterial,
  BoxJointConfig,
  BoxTemplate,
  ValidationError,
  UnitType,
} from '@/types';

interface BoxDesignerState {
  currentDesign: BoxDesign | null;
  templates: BoxTemplate[];
  selectedTemplate: BoxTemplate | null;
  isLoading: boolean;
  validationErrors: ValidationError[];
  previewUpdateId: number; // Incremented to trigger preview updates
}

interface BoxDesignerActions {
  // Design management
  setDesign: (design: BoxDesign) => void;
  clearDesign: () => void;
  setFromTemplate: (template: BoxTemplate) => void;

  // Individual property setters
  setDimensions: (dimensions: BoxDimensions) => void;
  setMaterial: (material: BoxMaterial) => void;
  setJoints: (joints: BoxJointConfig) => void;
  setName: (name: string) => void;

  // Template management
  setTemplates: (templates: BoxTemplate[]) => void;
  selectTemplate: (template: BoxTemplate | null) => void;

  // Validation
  validateDesign: () => boolean;
  clearValidationErrors: () => void;

  // Unit conversion
  convertUnits: (fromUnit: UnitType, toUnit: UnitType) => void;

  // Loading state
  setLoading: (loading: boolean) => void;

  // Preview updates
  triggerPreviewUpdate: () => void;
}

export type BoxDesignerStore = BoxDesignerState & BoxDesignerActions;

// Default values
const createDefaultDesign = (): BoxDesign => ({
  name: 'New Box Design',
  dimensions: {
    length: 100,
    width: 80,
    height: 60,
    unit: 'mm' as UnitType,
  },
  material: {
    type: 'wood',
    thickness: 3,
    name: 'Plywood',
    kerfCompensation: 0.1,
    color: '#D2B48C',
  },
  joints: {
    type: 'finger',
    margin: 5,
    kerf: 0.1,
  },
  features: {
    hasLid: false,
    hasDividers: false,
    hasHandles: false,
  },
});

// Unit conversion factors to mm
const unitToMm: Record<UnitType, number> = {
  mm: 1,
  cm: 10,
  in: 25.4,
  ft: 304.8,
};

// Validation functions
const validateDimensions = (dimensions: BoxDimensions): ValidationError[] => {
  const errors: ValidationError[] = [];

  if (dimensions.length <= 0) {
    errors.push({
      field: 'dimensions.length',
      message: 'Length must be greater than 0',
      code: 'INVALID_LENGTH',
    });
  }

  if (dimensions.width <= 0) {
    errors.push({
      field: 'dimensions.width',
      message: 'Width must be greater than 0',
      code: 'INVALID_WIDTH',
    });
  }

  if (dimensions.height <= 0) {
    errors.push({
      field: 'dimensions.height',
      message: 'Height must be greater than 0',
      code: 'INVALID_HEIGHT',
    });
  }

  // Check minimum practical sizes (5mm minimum)
  const minSize = 5 / unitToMm[dimensions.unit];
  if (dimensions.length < minSize) {
    errors.push({
      field: 'dimensions.length',
      message: `Length too small (minimum ${minSize.toFixed(1)}${dimensions.unit})`,
      code: 'LENGTH_TOO_SMALL',
    });
  }

  return errors;
};

const validateMaterial = (material: BoxMaterial): ValidationError[] => {
  const errors: ValidationError[] = [];

  if (material.thickness <= 0) {
    errors.push({
      field: 'material.thickness',
      message: 'Material thickness must be greater than 0',
      code: 'INVALID_THICKNESS',
    });
  }

  if (material.thickness > 50) {
    errors.push({
      field: 'material.thickness',
      message: 'Material thickness too large (maximum 50mm)',
      code: 'THICKNESS_TOO_LARGE',
    });
  }

  if (material.kerfCompensation < 0) {
    errors.push({
      field: 'material.kerfCompensation',
      message: 'Kerf compensation cannot be negative',
      code: 'INVALID_KERF',
    });
  }

  return errors;
};

const validateJoints = (joints: BoxJointConfig, material: BoxMaterial): ValidationError[] => {
  const errors: ValidationError[] = [];

  if (joints.margin < 0) {
    errors.push({
      field: 'joints.margin',
      message: 'Joint margin cannot be negative',
      code: 'INVALID_MARGIN',
    });
  }

  if (joints.fingerWidth && joints.fingerWidth < material.thickness) {
    errors.push({
      field: 'joints.fingerWidth',
      message: 'Finger width should be at least material thickness',
      code: 'FINGER_WIDTH_TOO_SMALL',
    });
  }

  if (joints.fingerCount && joints.fingerCount < 1) {
    errors.push({
      field: 'joints.fingerCount',
      message: 'Finger count must be at least 1',
      code: 'INVALID_FINGER_COUNT',
    });
  }

  return errors;
};

export const useBoxDesigner = create<BoxDesignerStore>()(
  devtools(
    (set, get) => ({
      // Initial state
      currentDesign: createDefaultDesign(),
      templates: [],
      selectedTemplate: null,
      isLoading: false,
      validationErrors: [],
      previewUpdateId: 0,

      // Design management
      setDesign: (design) => {
        set({ currentDesign: design, previewUpdateId: get().previewUpdateId + 1 }, false, 'setDesign');
      },

      clearDesign: () => {
        set({
          currentDesign: createDefaultDesign(),
          selectedTemplate: null,
          validationErrors: [],
          previewUpdateId: get().previewUpdateId + 1,
        }, false, 'clearDesign');
      },

      setFromTemplate: (template) => {
        const design: BoxDesign = {
          ...createDefaultDesign(),
          name: template.name,
          template,
          dimensions: template.defaultDimensions,
          material: { ...createDefaultDesign().material, ...template.defaultMaterial },
          joints: template.defaultJoints,
        };

        set({
          currentDesign: design,
          selectedTemplate: template,
          validationErrors: [],
          previewUpdateId: get().previewUpdateId + 1,
        }, false, 'setFromTemplate');
      },

      // Individual property setters
      setDimensions: (dimensions) => {
        const current = get().currentDesign;
        if (!current) return;

        const updated = { ...current, dimensions };
        set({
          currentDesign: updated,
          previewUpdateId: get().previewUpdateId + 1,
        }, false, 'setDimensions');
      },

      setMaterial: (material) => {
        const current = get().currentDesign;
        if (!current) return;

        const updated = { ...current, material };
        set({
          currentDesign: updated,
          previewUpdateId: get().previewUpdateId + 1,
        }, false, 'setMaterial');
      },

      setJoints: (joints) => {
        const current = get().currentDesign;
        if (!current) return;

        const updated = { ...current, joints };
        set({
          currentDesign: updated,
          previewUpdateId: get().previewUpdateId + 1,
        }, false, 'setJoints');
      },

      setName: (name) => {
        const current = get().currentDesign;
        if (!current) return;

        const updated = { ...current, name };
        set({ currentDesign: updated }, false, 'setName');
      },

      // Template management
      setTemplates: (templates) => {
        set({ templates }, false, 'setTemplates');
      },

      selectTemplate: (template) => {
        set({ selectedTemplate: template }, false, 'selectTemplate');
      },

      // Validation
      validateDesign: () => {
        const { currentDesign } = get();
        if (!currentDesign) {
          set({ validationErrors: [] }, false, 'validateDesign');
          return false;
        }

        const errors: ValidationError[] = [
          ...validateDimensions(currentDesign.dimensions),
          ...validateMaterial(currentDesign.material),
          ...validateJoints(currentDesign.joints, currentDesign.material),
        ];

        set({ validationErrors: errors }, false, 'validateDesign');
        return errors.length === 0;
      },

      clearValidationErrors: () => {
        set({ validationErrors: [] }, false, 'clearValidationErrors');
      },

      // Unit conversion
      convertUnits: (fromUnit, toUnit) => {
        const { currentDesign } = get();
        if (!currentDesign || fromUnit === toUnit) return;

        const conversionFactor = unitToMm[fromUnit] / unitToMm[toUnit];

        const updatedDimensions: BoxDimensions = {
          ...currentDesign.dimensions,
          length: currentDesign.dimensions.length * conversionFactor,
          width: currentDesign.dimensions.width * conversionFactor,
          height: currentDesign.dimensions.height * conversionFactor,
          unit: toUnit,
        };

        const updated = { ...currentDesign, dimensions: updatedDimensions };
        set({
          currentDesign: updated,
          previewUpdateId: get().previewUpdateId + 1,
        }, false, 'convertUnits');
      },

      // Loading state
      setLoading: (loading) => {
        set({ isLoading: loading }, false, 'setLoading');
      },

      // Preview updates
      triggerPreviewUpdate: () => {
        set({ previewUpdateId: get().previewUpdateId + 1 }, false, 'triggerPreviewUpdate');
      },
    }),
    {
      name: 'box-designer-store',
    }
  )
);