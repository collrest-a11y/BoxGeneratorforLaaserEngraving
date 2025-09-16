// User types
export interface User {
  id: string;
  email: string;
  name: string;
  role: 'admin' | 'user';
  createdAt: string;
  updatedAt: string;
}

// Project types for laser engraving
export interface Project {
  id: string;
  name: string;
  description?: string;
  ownerId: string;
  settings: ProjectSettings;
  files: ProjectFile[];
  createdAt: string;
  updatedAt: string;
}

export interface ProjectSettings {
  material: Material;
  dimensions: Dimensions;
  laserSettings: LaserSettings;
}

export interface Material {
  type: 'wood' | 'acrylic' | 'leather' | 'metal' | 'other';
  thickness: number; // in mm
  name: string;
}

export interface Dimensions {
  width: number; // in mm
  height: number; // in mm
  depth?: number; // in mm
}

export interface LaserSettings {
  power: number; // percentage
  speed: number; // mm/min
  passes: number;
}

export interface ProjectFile {
  id: string;
  name: string;
  type: 'svg' | 'dxf' | 'png' | 'jpg';
  size: number; // in bytes
  url: string;
  uploadedAt: string;
}

// Form types
export interface FormFieldProps {
  error?: string;
  label?: string;
  required?: boolean;
}

// API types
export interface ApiResponse<T = unknown> {
  data: T;
  message: string;
  success: boolean;
}

export interface ApiError {
  message: string;
  code: string;
  details?: Record<string, unknown>;
}

// Box Designer types
export type UnitType = 'mm' | 'cm' | 'in' | 'ft';

export type JointType = 'finger' | 'dado' | 'rabbet' | 'box' | 'dovetail';

export interface BoxDimensions {
  length: number;
  width: number;
  height: number;
  unit: UnitType;
}

export interface BoxJointConfig {
  type: JointType;
  fingerWidth?: number; // For finger joints - auto calculated if not specified
  fingerCount?: number; // Alternative to fingerWidth
  margin: number; // Edge margin in same unit as dimensions
  kerf: number; // Laser kerf compensation
}

export interface BoxMaterial extends Material {
  kerfCompensation: number; // Material-specific kerf compensation
  density?: number; // kg/m³ for weight calculations
  color?: string; // For preview rendering
}

export interface BoxTemplate {
  id: string;
  name: string;
  description: string;
  category: 'basic' | 'advanced' | 'decorative' | 'functional';
  thumbnail?: string;
  defaultDimensions: BoxDimensions;
  defaultMaterial: Partial<BoxMaterial>;
  defaultJoints: BoxJointConfig;
  features: string[]; // e.g., ['lid', 'dividers', 'handles']
  complexity: 'beginner' | 'intermediate' | 'advanced';
}

export interface BoxDesign {
  id?: string;
  name: string;
  template?: BoxTemplate;
  dimensions: BoxDimensions;
  material: BoxMaterial;
  joints: BoxJointConfig;
  features: {
    hasLid: boolean;
    hasDividers: boolean;
    dividerConfig?: {
      horizontal: number;
      vertical: number;
    };
    hasHandles: boolean;
    handleType?: 'cut' | 'attached';
  };
  createdAt?: string;
  updatedAt?: string;
}

export interface BoxPanel {
  id: string;
  name: string; // 'front', 'back', 'left', 'right', 'top', 'bottom'
  type: 'side' | 'top' | 'bottom' | 'divider';
  dimensions: {
    width: number;
    height: number;
  };
  cutPath: string; // SVG path data
  scorePath?: string; // Optional score lines
  markPath?: string; // Optional marking lines
}

export interface BoxExportSettings {
  format: 'svg' | 'dxf' | 'pdf';
  dpi: number;
  margins: {
    top: number;
    right: number;
    bottom: number;
    left: number;
  };
  layout: 'single' | 'nested' | 'separated';
  includeScoreLines: boolean;
  includeMarkings: boolean;
  optimizeCutOrder: boolean;
}

// Validation error types
export interface ValidationError {
  field: string;
  message: string;
  code: string;
}

export interface BoxValidationResult {
  isValid: boolean;
  errors: ValidationError[];
  warnings: ValidationError[];
}

// Component props
export interface BaseComponentProps {
  className?: string;
  children?: React.ReactNode;
}