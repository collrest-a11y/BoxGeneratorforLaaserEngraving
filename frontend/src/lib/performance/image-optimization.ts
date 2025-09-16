/**
 * Image processing pipeline optimization with progressive loading
 * Provides optimized image loading, processing, and caching for laser engraving images
 */

import React from 'react';

/**
 * Image optimization configuration
 */
export interface ImageOptimizationConfig {
  quality?: number;
  format?: 'webp' | 'avif' | 'jpeg' | 'png' | 'auto';
  sizes?: string;
  priority?: boolean;
  placeholder?: 'blur' | 'empty';
  blurDataURL?: string;
  progressive?: boolean;
  lazyLoad?: boolean;
}

/**
 * Image processing states
 */
export type ImageProcessingState =
  | 'idle'
  | 'loading'
  | 'processing'
  | 'optimizing'
  | 'completed'
  | 'error';

/**
 * Image metadata interface
 */
export interface ImageMetadata {
  width: number;
  height: number;
  size: number;
  format: string;
  aspectRatio: number;
  isOptimized: boolean;
  compressionRatio?: number;
  processingTime?: number;
}

/**
 * Progressive image loading hook
 */
export function useProgressiveImage(
  src: string,
  placeholderSrc?: string,
  options: ImageOptimizationConfig = {}
) {
  const [imageState, setImageState] = React.useState<{
    currentSrc: string;
    loading: boolean;
    loaded: boolean;
    error: boolean;
    metadata?: ImageMetadata;
  }>({
    currentSrc: placeholderSrc || '',
    loading: false,
    loaded: false,
    error: false,
  });

  React.useEffect(() => {
    if (!src) return;

    setImageState(prev => ({ ...prev, loading: true, error: false }));

    const img = new Image();

    img.onload = () => {
      const metadata: ImageMetadata = {
        width: img.naturalWidth,
        height: img.naturalHeight,
        size: 0, // Would need to be calculated differently
        format: getImageFormat(src),
        aspectRatio: img.naturalWidth / img.naturalHeight,
        isOptimized: isOptimizedImage(src),
      };

      setImageState({
        currentSrc: src,
        loading: false,
        loaded: true,
        error: false,
        metadata,
      });
    };

    img.onerror = () => {
      setImageState(prev => ({
        ...prev,
        loading: false,
        error: true,
      }));
    };

    // Apply optimization parameters
    const optimizedSrc = optimizeImageUrl(src, options);
    img.src = optimizedSrc;

    return () => {
      img.onload = null;
      img.onerror = null;
    };
  }, [src, options]);

  return imageState;
}

/**
 * Optimized image component with progressive loading
 */
interface OptimizedImageProps extends React.ImgHTMLAttributes<HTMLImageElement> {
  src: string;
  width?: number;
  height?: number;
  priority?: boolean;
  quality?: number;
  placeholder?: 'blur' | 'empty';
  blurDataURL?: string;
  onLoadingComplete?: (metadata: ImageMetadata) => void;
  onError?: (error: Error) => void;
}

export const OptimizedImage: React.FC<OptimizedImageProps> = ({
  src,
  width,
  height,
  priority = false,
  quality = 75,
  placeholder = 'empty',
  blurDataURL,
  onLoadingComplete,
  onError,
  className,
  style,
  ...props
}) => {
  const { currentSrc, loading, loaded, error, metadata } = useProgressiveImage(src, blurDataURL, {
    quality,
    priority,
    placeholder,
    blurDataURL,
  });

  React.useEffect(() => {
    if (loaded && metadata && onLoadingComplete) {
      onLoadingComplete(metadata);
    }
  }, [loaded, metadata, onLoadingComplete]);

  React.useEffect(() => {
    if (error && onError) {
      onError(new Error('Failed to load image'));
    }
  }, [error, onError]);

  if (error) {
    return (
      <div
        className={`bg-gray-200 flex items-center justify-center ${className}`}
        style={{
          width: width || '100%',
          height: height || 200,
          aspectRatio: width && height ? `${width}/${height}` : undefined,
          ...style
        }}
      >
        <span className="text-gray-500 text-sm">Failed to load image</span>
      </div>
    );
  }

  return (
    <img
      src={currentSrc}
      width={width}
      height={height}
      className={`transition-opacity duration-300 ${
        loaded ? 'opacity-100' : 'opacity-70'
      } ${loading ? 'animate-pulse' : ''} ${className}`}
      style={style}
      loading={priority ? 'eager' : 'lazy'}
      decoding="async"
      {...props}
    />
  );
};

/**
 * Image processing queue for batch operations
 */
export class ImageProcessingQueue {
  private queue: Array<{
    id: string;
    file: File;
    options: ImageProcessingOptions;
    resolve: (result: ProcessedImage) => void;
    reject: (error: Error) => void;
  }> = [];

  private processing = false;
  private maxConcurrent = 2;
  private currentlyProcessing = 0;

  async addToQueue(file: File, options: ImageProcessingOptions = {}): Promise<ProcessedImage> {
    return new Promise((resolve, reject) => {
      const id = generateId();
      this.queue.push({ id, file, options, resolve, reject });
      this.processNext();
    });
  }

  private async processNext(): Promise<void> {
    if (this.processing && this.currentlyProcessing >= this.maxConcurrent) return;
    if (this.queue.length === 0) return;

    const job = this.queue.shift()!;
    this.currentlyProcessing++;

    try {
      const result = await this.processImage(job.file, job.options);
      job.resolve(result);
    } catch (error) {
      job.reject(error as Error);
    } finally {
      this.currentlyProcessing--;
      this.processNext();
    }
  }

  private async processImage(file: File, options: ImageProcessingOptions): Promise<ProcessedImage> {
    const startTime = Date.now();

    // Create canvas for image processing
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Failed to get canvas context');

    // Load image
    const img = await loadImageFromFile(file);

    // Calculate dimensions
    const { width, height } = calculateOptimizedDimensions(
      img.naturalWidth,
      img.naturalHeight,
      options
    );

    canvas.width = width;
    canvas.height = height;

    // Apply optimizations
    await applyImageOptimizations(ctx, img, options);

    // Convert to blob
    const blob = await canvasToBlob(canvas, options.format, options.quality);

    const processingTime = Date.now() - startTime;
    const compressionRatio = file.size / blob.size;

    return {
      original: file,
      optimized: blob,
      metadata: {
        width,
        height,
        size: blob.size,
        format: options.format || 'jpeg',
        aspectRatio: width / height,
        isOptimized: true,
        compressionRatio,
        processingTime,
      },
      url: URL.createObjectURL(blob),
    };
  }
}

/**
 * Laser engraving specific image optimization
 */
export interface LaserOptimizationOptions {
  contrastBoost?: number;
  edgeEnhancement?: boolean;
  ditherPattern?: 'floyd-steinberg' | 'ordered' | 'none';
  resolution?: number; // DPI
  invertColors?: boolean;
  removeBackground?: boolean;
}

export async function optimizeForLaserEngraving(
  imageFile: File,
  options: LaserOptimizationOptions = {}
): Promise<ProcessedImage> {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Failed to get canvas context');

  const img = await loadImageFromFile(imageFile);

  canvas.width = img.naturalWidth;
  canvas.height = img.naturalHeight;

  // Draw original image
  ctx.drawImage(img, 0, 0);

  // Get image data for processing
  const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const data = imageData.data;

  // Apply laser-specific optimizations
  for (let i = 0; i < data.length; i += 4) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];

    // Convert to grayscale
    let gray = 0.299 * r + 0.587 * g + 0.114 * b;

    // Apply contrast boost
    if (options.contrastBoost) {
      gray = applyContrast(gray, options.contrastBoost);
    }

    // Invert colors if needed (for laser engraving)
    if (options.invertColors) {
      gray = 255 - gray;
    }

    data[i] = data[i + 1] = data[i + 2] = gray;
  }

  // Apply dithering if specified
  if (options.ditherPattern && options.ditherPattern !== 'none') {
    applyDithering(imageData, options.ditherPattern);
  }

  // Put processed data back
  ctx.putImageData(imageData, 0, 0);

  // Convert to blob
  const blob = await canvasToBlob(canvas, 'png', 1.0);

  return {
    original: imageFile,
    optimized: blob,
    metadata: {
      width: canvas.width,
      height: canvas.height,
      size: blob.size,
      format: 'png',
      aspectRatio: canvas.width / canvas.height,
      isOptimized: true,
      compressionRatio: imageFile.size / blob.size,
    },
    url: URL.createObjectURL(blob),
    laserOptimized: true,
  };
}

/**
 * Image cache with size-based eviction
 */
export class ImageCache {
  private cache = new Map<string, { blob: Blob; timestamp: number; size: number }>();
  private maxSizeBytes: number;
  private currentSize = 0;

  constructor(maxSizeMB: number = 50) {
    this.maxSizeBytes = maxSizeMB * 1024 * 1024;
  }

  set(key: string, blob: Blob): void {
    // Remove existing entry if it exists
    this.delete(key);

    // Evict entries if needed
    while (this.currentSize + blob.size > this.maxSizeBytes && this.cache.size > 0) {
      this.evictOldest();
    }

    // Add new entry
    this.cache.set(key, {
      blob,
      timestamp: Date.now(),
      size: blob.size,
    });
    this.currentSize += blob.size;
  }

  get(key: string): Blob | undefined {
    const entry = this.cache.get(key);
    if (entry) {
      // Update timestamp for LRU
      entry.timestamp = Date.now();
      return entry.blob;
    }
    return undefined;
  }

  delete(key: string): boolean {
    const entry = this.cache.get(key);
    if (entry) {
      this.currentSize -= entry.size;
      return this.cache.delete(key);
    }
    return false;
  }

  private evictOldest(): void {
    let oldestKey: string | null = null;
    let oldestTime = Date.now();

    for (const [key, entry] of this.cache.entries()) {
      if (entry.timestamp < oldestTime) {
        oldestTime = entry.timestamp;
        oldestKey = key;
      }
    }

    if (oldestKey) {
      this.delete(oldestKey);
    }
  }

  clear(): void {
    this.cache.clear();
    this.currentSize = 0;
  }

  getStats() {
    return {
      entries: this.cache.size,
      sizeBytes: this.currentSize,
      sizeMB: this.currentSize / (1024 * 1024),
      maxSizeMB: this.maxSizeBytes / (1024 * 1024),
    };
  }
}

// Helper interfaces and types
export interface ImageProcessingOptions {
  quality?: number;
  format?: string;
  maxWidth?: number;
  maxHeight?: number;
  maintainAspectRatio?: boolean;
  backgroundColor?: string;
}

export interface ProcessedImage {
  original: File;
  optimized: Blob;
  metadata: ImageMetadata;
  url: string;
  laserOptimized?: boolean;
}

// Helper functions
function generateId(): string {
  return Math.random().toString(36).substr(2, 9);
}

function getImageFormat(src: string): string {
  const extension = src.split('.').pop()?.toLowerCase();
  return extension || 'unknown';
}

function isOptimizedImage(src: string): boolean {
  return src.includes('_next/image') || src.includes('?w=') || src.includes('?quality=');
}

function optimizeImageUrl(src: string, options: ImageOptimizationConfig): string {
  if (src.startsWith('/_next/image')) return src;

  const params = new URLSearchParams();
  if (options.quality) params.set('quality', options.quality.toString());
  if (options.format && options.format !== 'auto') params.set('format', options.format);

  const separator = src.includes('?') ? '&' : '?';
  return `${src}${separator}${params.toString()}`;
}

function loadImageFromFile(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = URL.createObjectURL(file);
  });
}

function calculateOptimizedDimensions(
  originalWidth: number,
  originalHeight: number,
  options: ImageProcessingOptions
): { width: number; height: number } {
  let { width, height } = { width: originalWidth, height: originalHeight };

  if (options.maxWidth && width > options.maxWidth) {
    const ratio = options.maxWidth / width;
    width = options.maxWidth;
    height = Math.round(height * ratio);
  }

  if (options.maxHeight && height > options.maxHeight) {
    const ratio = options.maxHeight / height;
    height = options.maxHeight;
    width = Math.round(width * ratio);
  }

  return { width, height };
}

async function applyImageOptimizations(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  options: ImageProcessingOptions
): Promise<void> {
  // Set background color if specified
  if (options.backgroundColor) {
    ctx.fillStyle = options.backgroundColor;
    ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  }

  // Draw image with potential smoothing
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, ctx.canvas.width, ctx.canvas.height);
}

function canvasToBlob(
  canvas: HTMLCanvasElement,
  format: string = 'jpeg',
  quality: number = 0.8
): Promise<Blob> {
  return new Promise((resolve) => {
    canvas.toBlob(
      (blob) => resolve(blob!),
      `image/${format}`,
      quality
    );
  });
}

function applyContrast(value: number, contrast: number): number {
  return Math.max(0, Math.min(255, (value - 128) * contrast + 128));
}

function applyDithering(imageData: ImageData, pattern: string): void {
  // Simplified dithering implementation
  // In a real implementation, you'd want more sophisticated algorithms
  const { data, width, height } = imageData;

  if (pattern === 'floyd-steinberg') {
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const i = (y * width + x) * 4;
        const oldPixel = data[i];
        const newPixel = oldPixel < 128 ? 0 : 255;
        const error = oldPixel - newPixel;

        data[i] = data[i + 1] = data[i + 2] = newPixel;

        // Distribute error to neighboring pixels
        if (x + 1 < width) {
          const nextI = (y * width + x + 1) * 4;
          data[nextI] += error * 7 / 16;
        }
        // Add error distribution to other neighbors...
      }
    }
  }
}

// Global instances
export const imageCache = new ImageCache(50); // 50MB cache
export const processingQueue = new ImageProcessingQueue();