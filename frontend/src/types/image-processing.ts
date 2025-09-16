export interface UploadedImage {
  id: string;
  name: string;
  size: number;
  type: string;
  url: string;
  width: number;
  height: number;
  uploadedAt: Date;
}

export interface ProcessingParameters {
  // Edge Detection
  edgeDetection: {
    algorithm: 'canny' | 'sobel' | 'roberts';
    threshold1: number;
    threshold2: number;
    sensitivity: number;
  };

  // Contrast & Brightness
  contrast: {
    value: number;
    brightness: number;
    gamma: number;
  };

  // Halftone & Dithering
  halftone: {
    enabled: boolean;
    pattern: 'floyd-steinberg' | 'atkinson' | 'ordered';
    density: number;
    dotSize: number;
  };

  // Line Art Conversion
  lineArt: {
    enabled: boolean;
    thickness: number;
    detailLevel: number;
    smoothing: number;
  };

  // Background Removal
  backgroundRemoval: {
    enabled: boolean;
    tolerance: number;
    feathering: number;
  };

  // Output Settings
  output: {
    format: 'png' | 'svg' | 'pdf';
    dpi: number;
    width: number;
    height: number;
    quality: number;
  };
}

export interface ProcessingJob {
  id: string;
  imageId: string;
  parameters: ProcessingParameters;
  status: 'pending' | 'processing' | 'completed' | 'failed' | 'cancelled';
  progress: number;
  startedAt?: Date;
  completedAt?: Date;
  error?: string;
  resultUrl?: string;
}

export interface ProcessingPreview {
  imageId: string;
  stage: string;
  url: string;
  timestamp: Date;
}

export interface TransformHistory {
  id: string;
  imageId: string;
  parameters: ProcessingParameters;
  previewUrl: string;
  createdAt: Date;
  name?: string;
}

export interface ImageProcessorState {
  uploadedImages: UploadedImage[];
  currentImage: UploadedImage | null;
  processingJobs: ProcessingJob[];
  currentJob: ProcessingJob | null;
  parameters: ProcessingParameters;
  preview: ProcessingPreview | null;
  history: TransformHistory[];
  isUploading: boolean;
  isProcessing: boolean;
}

export interface DragDropState {
  isDragActive: boolean;
  isDragReject: boolean;
  isDragAccept: boolean;
}

export interface UploadProgress {
  loaded: number;
  total: number;
  percentage: number;
}

export const SUPPORTED_IMAGE_TYPES = [
  'image/jpeg',
  'image/png',
  'image/gif',
  'image/bmp',
  'image/tiff',
  'image/svg+xml'
] as const;

export const MAX_FILE_SIZE = 50 * 1024 * 1024; // 50MB
export const MAX_BATCH_SIZE = 10;

export const DEFAULT_PROCESSING_PARAMETERS: ProcessingParameters = {
  edgeDetection: {
    algorithm: 'canny',
    threshold1: 50,
    threshold2: 150,
    sensitivity: 0.5
  },
  contrast: {
    value: 1.0,
    brightness: 0,
    gamma: 1.0
  },
  halftone: {
    enabled: false,
    pattern: 'floyd-steinberg',
    density: 0.5,
    dotSize: 2
  },
  lineArt: {
    enabled: false,
    thickness: 1,
    detailLevel: 0.5,
    smoothing: 0.2
  },
  backgroundRemoval: {
    enabled: false,
    tolerance: 0.1,
    feathering: 5
  },
  output: {
    format: 'png',
    dpi: 300,
    width: 1000,
    height: 1000,
    quality: 95
  }
};