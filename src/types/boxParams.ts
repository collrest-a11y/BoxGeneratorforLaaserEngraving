/**
 * Box parameter types for laser engraving box generation
 */

export interface Dimensions {
  width: number;
  height: number;
  depth: number;
  unit: 'mm' | 'cm' | 'in';
}

export interface MaterialProperties {
  thickness: number;
  type: 'plywood' | 'acrylic' | 'cardboard' | 'mdf' | 'custom';
  kerf: number; // Laser kerf width adjustment
}

export interface JointSettings {
  type: 'finger' | 'tab' | 'living_hinge' | 'custom';
  fingerWidth?: number;
  tabWidth?: number;
  tabHeight?: number;
}

export interface Engraving {
  id: string;
  text?: string;
  imageUrl?: string;
  position: { x: number; y: number };
  size: { width: number; height: number };
  face: 'top' | 'bottom' | 'front' | 'back' | 'left' | 'right';
  depth: number; // Engraving depth
}

export interface LidConfiguration {
  type: 'none' | 'hinged' | 'removable' | 'sliding';
  thickness?: number;
  hingeType?: 'living' | 'separate';
  lockMechanism?: 'friction' | 'magnet' | 'latch';
}

export interface BoxParams {
  id: string;
  name: string;
  dimensions: Dimensions;
  material: MaterialProperties;
  joints: JointSettings;
  lid: LidConfiguration;
  engravings: Engraving[];
  exportFormat: 'svg' | 'dxf' | 'pdf';
  createdAt: Date;
  updatedAt: Date;
}

export interface BoxParamsValidationError {
  field: keyof BoxParams | string;
  message: string;
  code: string;
}

export interface BoxParamsValidationResult {
  isValid: boolean;
  errors: BoxParamsValidationError[];
  warnings: string[];
}

/**
 * AI Analysis types for image-to-design conversion
 */

export interface ImageAnalysisRequest {
  imageData: string; // Base64 encoded image
  analysisType: 'sketch' | 'photo' | 'technical_drawing' | 'auto';
  userPrompt?: string;
}

export interface AIInsight {
  type: 'dimension' | 'material' | 'joint' | 'feature' | 'warning';
  confidence: number; // 0-1
  description: string;
  suggestedValue?: any;
  reasoning: string;
}

export interface ImageAnalysisResponse {
  suggestedParams: Partial<BoxParams>;
  insights: AIInsight[];
  confidence: number; // Overall confidence 0-1
  alternativeDesigns?: Partial<BoxParams>[];
  processingTime: number;
}

export interface AIRefinementRequest {
  currentParams: BoxParams;
  userFeedback: string;
  refinementType: 'dimension' | 'material' | 'joint' | 'engraving' | 'general';
}

export interface AIRefinementResponse {
  refinedParams: Partial<BoxParams>;
  explanation: string;
  confidence: number;
  appliedChanges: string[];
}

/**
 * Rate limiting and cost management types
 */

export interface UsageStats {
  imagesAnalyzed: number;
  refinementsProcessed: number;
  tokensUsed: number;
  costEstimate: number; // In USD
  resetDate: Date;
}

export interface RateLimitInfo {
  remaining: number;
  resetTime: Date;
  limit: number;
  windowType: 'hourly' | 'daily' | 'monthly';
}

export interface APIError {
  code: string;
  message: string;
  details?: Record<string, any>;
  retryAfter?: number;
}