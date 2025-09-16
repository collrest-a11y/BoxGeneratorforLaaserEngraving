export interface AIModel {
  id: string;
  name: string;
  description: string;
  type: 'stable_diffusion' | 'dalle' | 'midjourney';
  version: string;
  capabilities: {
    maxResolution: { width: number; height: number };
    aspectRatios: string[];
    features: ('controlnet' | 'inpainting' | 'upscaling' | 'style_transfer')[];
  };
  isLocal: boolean;
  isActive: boolean;
  downloadProgress?: number;
  status: 'available' | 'downloading' | 'installing' | 'error' | 'inactive';
}

export interface GenerationParameters {
  // Core settings
  prompt: string;
  negativePrompt: string;
  model: string;

  // Quality settings
  steps: number;
  guidance: number;
  seed?: number;

  // Dimensions
  width: number;
  height: number;
  aspectRatio: string;

  // Advanced settings
  sampler: 'euler' | 'euler_a' | 'dpm_2' | 'dpm_2_a' | 'lms' | 'plms' | 'ddim';
  scheduler: 'normal' | 'karras' | 'exponential';

  // Laser optimization
  laserOptimization: {
    enabled: boolean;
    contrastBoost: number;
    edgeEnhancement: number;
    simplification: number;
    materialType: 'wood' | 'acrylic' | 'metal' | 'leather' | 'paper';
  };

  // Batch settings
  batchSize: number;
  variationStrength?: number;
}

export interface PromptTemplate {
  id: string;
  name: string;
  category: 'logos' | 'patterns' | 'illustrations' | 'text_art' | 'nature' | 'abstract' | 'custom';
  description: string;
  prompt: string;
  negativePrompt: string;
  recommendedParameters: Partial<GenerationParameters>;
  tags: string[];
  isLaserOptimized: boolean;
  thumbnail?: string;
}

export interface GenerationJob {
  id: string;
  status: 'queued' | 'processing' | 'completed' | 'failed' | 'cancelled';
  parameters: GenerationParameters;
  progress: number;

  // Timing
  queuedAt: Date;
  startedAt?: Date;
  completedAt?: Date;

  // Results
  results: GeneratedImage[];
  error?: string;

  // Metadata
  userId: string;
  priority: number;
  estimatedDuration?: number;
}

export interface GeneratedImage {
  id: string;
  jobId: string;
  url: string;
  thumbnailUrl: string;

  // Metadata
  seed: number;
  parameters: GenerationParameters;
  generatedAt: Date;

  // Quality metrics
  score?: number;
  laserCompatibility?: {
    score: number;
    issues: string[];
    suggestions: string[];
  };

  // User actions
  isFavorite: boolean;
  isSelected: boolean;
  tags: string[];
  notes?: string;
}

export interface BatchGenerationRequest {
  basePrompt: string;
  variations: {
    prompt: string;
    weight: number;
  }[];
  parameters: GenerationParameters;
  count: number;
}

export interface PromptSuggestion {
  text: string;
  category: string;
  confidence: number;
  reasoning: string;
}

export interface AIGeneratorState {
  // Models
  availableModels: AIModel[];
  activeModel: AIModel | null;

  // Generation
  currentParameters: GenerationParameters;
  promptTemplates: PromptTemplate[];
  promptHistory: string[];

  // Jobs and results
  jobs: GenerationJob[];
  currentJob: GenerationJob | null;
  generatedImages: GeneratedImage[];
  selectedImages: string[];

  // UI state
  isGenerating: boolean;
  showAdvanced: boolean;
  galleryView: 'grid' | 'list' | 'masonry';
  filterBy: {
    model?: string;
    category?: string;
    dateRange?: { start: Date; end: Date };
    favoriteOnly: boolean;
  };

  // Real-time updates
  queuePosition?: number;
  estimatedWaitTime?: number;
}

export interface PromptAnalysis {
  length: number;
  complexity: 'simple' | 'moderate' | 'complex';
  laserSuitability: {
    score: number;
    issues: string[];
    suggestions: string[];
  };
  estimatedQuality: number;
  suggestedImprovements: string[];
}

export const DEFAULT_GENERATION_PARAMETERS: GenerationParameters = {
  prompt: '',
  negativePrompt: 'blurry, low quality, distorted, deformed, text, watermark, signature, multiple objects, complex background',
  model: 'stable_diffusion_xl',
  steps: 25,
  guidance: 7.5,
  width: 512,
  height: 512,
  aspectRatio: '1:1',
  sampler: 'euler_a',
  scheduler: 'normal',
  laserOptimization: {
    enabled: true,
    contrastBoost: 0.8,
    edgeEnhancement: 0.6,
    simplification: 0.4,
    materialType: 'wood'
  },
  batchSize: 1
};

export const LASER_OPTIMIZED_NEGATIVE_PROMPTS = [
  'gradient backgrounds',
  'fine textures',
  'complex shading',
  'photo realistic details',
  'multiple colors',
  'soft edges',
  'transparent effects',
  'noise',
  'artifacts'
].join(', ');

export const PROMPT_CATEGORIES = [
  'logos',
  'patterns',
  'illustrations',
  'text_art',
  'nature',
  'abstract',
  'custom'
] as const;

export const MATERIAL_TYPES = [
  'wood',
  'acrylic',
  'metal',
  'leather',
  'paper'
] as const;

export const ASPECT_RATIOS = [
  { label: 'Square (1:1)', value: '1:1', width: 512, height: 512 },
  { label: 'Portrait (3:4)', value: '3:4', width: 512, height: 683 },
  { label: 'Landscape (4:3)', value: '4:3', width: 683, height: 512 },
  { label: 'Wide (16:9)', value: '16:9', width: 683, height: 384 },
  { label: 'Tall (9:16)', value: '9:16', width: 384, height: 683 },
  { label: 'Custom', value: 'custom', width: 512, height: 512 }
] as const;