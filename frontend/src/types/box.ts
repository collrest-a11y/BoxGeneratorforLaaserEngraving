/**
 * Core box parameter types for the laser cutting application
 * Shared across UI, 3D visualization, and export functionality
 */

export interface BoxDimensions {
  length: number;
  width: number;
  height: number;
}

export interface MaterialProperties {
  thickness: number;
  kerfWidth: number; // Laser kerf compensation
  type: string; // Material type for templates
}

export type JointType = 'finger' | 'dado' | 'rabbet' | 'box' | 'custom';

export interface JointConfiguration {
  type: JointType;
  fingerWidth?: number; // For finger joints
  fingerCount?: number; // Alternative to width
  margin: number; // Safety margin from edges
  autoCalculate: boolean; // Auto-calculate finger width
}

export interface BoxPanel {
  id: string;
  name: string; // 'front', 'back', 'left', 'right', 'top', 'bottom'
  width: number;
  height: number;
  thickness: number;
  cutPaths: SVGPath[];
  scorePaths: SVGPath[];
  markPaths: SVGPath[];
}

export interface SVGPath {
  id: string;
  d: string; // SVG path data
  type: 'cut' | 'score' | 'mark';
  layer?: string; // For laser cutting organization
}

export interface BoxConfiguration {
  dimensions: BoxDimensions;
  material: MaterialProperties;
  joints: JointConfiguration;
  hasLid: boolean;
  hasBottom: boolean;
  units: 'mm' | 'inch';
}

export interface GeneratedBox {
  id: string;
  configuration: BoxConfiguration;
  panels: BoxPanel[];
  metadata: {
    totalMaterialArea: number;
    estimatedCutTime: number;
    created: Date;
    modified: Date;
  };
}

export interface ExportOptions {
  format: 'svg' | 'dxf' | 'pdf';
  scale: number;
  margins: {
    top: number;
    right: number;
    bottom: number;
    left: number;
  };
  includeMarks: boolean;
  includeScore: boolean;
  separateLayers: boolean;
  optimizePaths: boolean;
}

export interface BoxTemplate {
  id: string;
  name: string;
  description: string;
  category: string;
  thumbnail?: string;
  defaultConfiguration: Partial<BoxConfiguration>;
  parameters: {
    [key: string]: {
      type: 'number' | 'boolean' | 'select';
      default: any;
      min?: number;
      max?: number;
      options?: string[];
      description: string;
    };
  };
}

// For real-time preview updates
export interface PreviewUpdateEvent {
  type: 'dimension' | 'material' | 'joint' | 'complete';
  configuration: BoxConfiguration;
  timestamp: number;
}

// 3D Visualization specific types
export interface Camera3DSettings {
  position: [number, number, number];
  target: [number, number, number];
  zoom: number;
}

export interface Viewport3DState {
  camera: Camera3DSettings;
  showWireframe: boolean;
  showDimensions: boolean;
  exploded: boolean;
  explodeDistance: number;
}