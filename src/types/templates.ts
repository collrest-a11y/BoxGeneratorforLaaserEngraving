import type { BoxParams } from './boxParams';

/**
 * Template definitions for predefined box types
 */

export interface BoxTemplate {
  id: string;
  name: string;
  description: string;
  category: TemplateCategory;
  thumbnail?: string;
  tags: string[];
  difficulty: 'beginner' | 'intermediate' | 'advanced';
  estimatedCutTime: number; // in minutes
  params: Partial<BoxParams>;
  features: string[];
  materials: string[]; // Recommended materials
  author?: string;
  version: string;
  createdAt: Date;
  updatedAt: Date;
}

export type TemplateCategory =
  | 'basic'
  | 'storage'
  | 'decorative'
  | 'functional'
  | 'modular'
  | 'specialized'
  | 'community';

export interface TemplateFilter {
  categories: TemplateCategory[];
  difficulties: BoxTemplate['difficulty'][];
  materials: string[];
  maxCutTime?: number;
  searchQuery?: string;
  tags: string[];
}

export interface TemplateLibraryState {
  templates: BoxTemplate[];
  favorites: string[]; // Template IDs
  recent: string[]; // Recently used template IDs
  filter: TemplateFilter;
  loading: boolean;
  error: string | null;
}

/**
 * Drag and drop interfaces for template functionality
 */

export interface DragTemplate {
  id: string;
  type: 'template';
  template: BoxTemplate;
}

export interface DropTarget {
  id: string;
  type: 'design-area' | 'parameters' | 'favorites';
  accepts: ('template' | 'joint' | 'engraving')[];
}

export interface DragDropContext {
  isDragging: boolean;
  dragItem: DragTemplate | null;
  dropTarget: DropTarget | null;
}

/**
 * Template application result
 */

export interface TemplateApplicationResult {
  success: boolean;
  appliedParams: Partial<BoxParams>;
  warnings: string[];
  conflicts: {
    field: string;
    templateValue: any;
    currentValue: any;
    resolved: 'template' | 'current' | 'merge';
  }[];
}