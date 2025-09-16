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

// Component props
export interface BaseComponentProps {
  className?: string;
  children?: React.ReactNode;
}