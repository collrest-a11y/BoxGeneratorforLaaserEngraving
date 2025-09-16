/**
 * Image processing utilities for performance optimization
 */

export interface ImageDimensions {
  width: number;
  height: number;
}

export interface ResizeOptions {
  maxWidth: number;
  maxHeight: number;
  quality: number;
  format?: 'jpeg' | 'png' | 'webp';
}

/**
 * Get image dimensions without loading the full image
 */
export function getImageDimensions(file: File): Promise<ImageDimensions> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);

    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve({
        width: img.naturalWidth,
        height: img.naturalHeight
      });
    };

    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Failed to load image'));
    };

    img.src = url;
  });
}

/**
 * Create a thumbnail/preview version of an image for performance
 */
export function createImageThumbnail(
  file: File,
  options: ResizeOptions
): Promise<string> {
  return new Promise((resolve, reject) => {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      reject(new Error('Canvas context not available'));
      return;
    }

    const img = new Image();
    const url = URL.createObjectURL(file);

    img.onload = () => {
      // Calculate new dimensions while maintaining aspect ratio
      const { width: newWidth, height: newHeight } = calculateResizeDimensions(
        img.naturalWidth,
        img.naturalHeight,
        options.maxWidth,
        options.maxHeight
      );

      canvas.width = newWidth;
      canvas.height = newHeight;

      // Use high-quality image scaling
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';

      // Draw the resized image
      ctx.drawImage(img, 0, 0, newWidth, newHeight);

      // Convert to data URL
      const format = options.format === 'jpeg' ? 'image/jpeg' :
                    options.format === 'webp' ? 'image/webp' : 'image/png';
      const dataUrl = canvas.toDataURL(format, options.quality / 100);

      URL.revokeObjectURL(url);
      resolve(dataUrl);
    };

    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Failed to load image for thumbnail creation'));
    };

    img.src = url;
  });
}

/**
 * Calculate new dimensions while maintaining aspect ratio
 */
export function calculateResizeDimensions(
  originalWidth: number,
  originalHeight: number,
  maxWidth: number,
  maxHeight: number
): ImageDimensions {
  const aspectRatio = originalWidth / originalHeight;

  let newWidth = originalWidth;
  let newHeight = originalHeight;

  // Scale down if necessary
  if (newWidth > maxWidth) {
    newWidth = maxWidth;
    newHeight = newWidth / aspectRatio;
  }

  if (newHeight > maxHeight) {
    newHeight = maxHeight;
    newWidth = newHeight * aspectRatio;
  }

  return {
    width: Math.round(newWidth),
    height: Math.round(newHeight)
  };
}

/**
 * Check if an image is considered "large" and might need optimization
 */
export function isLargeImage(width: number, height: number, fileSize: number): boolean {
  const megapixels = (width * height) / 1000000;
  const megabytes = fileSize / (1024 * 1024);

  return megapixels > 8 || megabytes > 10; // 8MP or 10MB
}

/**
 * Compress an image file for upload optimization
 */
export function compressImage(
  file: File,
  options: ResizeOptions & { targetSize?: number }
): Promise<File> {
  return new Promise((resolve, reject) => {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      reject(new Error('Canvas context not available'));
      return;
    }

    const img = new Image();
    const url = URL.createObjectURL(file);

    img.onload = () => {
      const { width: newWidth, height: newHeight } = calculateResizeDimensions(
        img.naturalWidth,
        img.naturalHeight,
        options.maxWidth,
        options.maxHeight
      );

      canvas.width = newWidth;
      canvas.height = newHeight;

      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, 0, 0, newWidth, newHeight);

      // Try different quality levels if target size is specified
      let quality = options.quality / 100;

      const attemptCompression = (currentQuality: number): void => {
        canvas.toBlob((blob) => {
          if (!blob) {
            reject(new Error('Failed to compress image'));
            return;
          }

          // Check if we meet the target size or quality is too low
          if (!options.targetSize ||
              blob.size <= options.targetSize ||
              currentQuality <= 0.1) {
            const compressedFile = new File([blob], file.name, {
              type: blob.type,
              lastModified: Date.now()
            });
            URL.revokeObjectURL(url);
            resolve(compressedFile);
          } else {
            // Try with lower quality
            attemptCompression(currentQuality - 0.1);
          }
        }, options.format === 'png' ? 'image/png' : 'image/jpeg', currentQuality);
      };

      attemptCompression(quality);
    };

    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Failed to load image for compression'));
    };

    img.src = url;
  });
}

/**
 * Create a lazy-loading image element with intersection observer
 */
export function createLazyImage(
  src: string,
  options: {
    placeholder?: string;
    className?: string;
    alt?: string;
    onLoad?: () => void;
    onError?: () => void;
  } = {}
): HTMLImageElement {
  const img = document.createElement('img');

  img.className = options.className || '';
  img.alt = options.alt || '';

  if (options.placeholder) {
    img.src = options.placeholder;
  }

  // Set up intersection observer for lazy loading
  const observer = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) {
        const target = entry.target as HTMLImageElement;
        target.src = src;

        target.onload = () => {
          target.classList.add('loaded');
          options.onLoad?.();
        };

        target.onerror = () => {
          options.onError?.();
        };

        observer.unobserve(target);
      }
    });
  });

  observer.observe(img);

  return img;
}

/**
 * Debounce function for parameter changes to avoid excessive processing
 */
export function debounce<T extends (...args: any[]) => any>(
  func: T,
  wait: number
): (...args: Parameters<T>) => void {
  let timeout: NodeJS.Timeout | null = null;

  return (...args: Parameters<T>) => {
    if (timeout) {
      clearTimeout(timeout);
    }

    timeout = setTimeout(() => {
      func(...args);
    }, wait);
  };
}

/**
 * Memory usage monitor for large image operations
 */
export class MemoryMonitor {
  private static instance: MemoryMonitor;
  private maxMemoryUsage: number;
  private currentUsage: number = 0;

  private constructor() {
    // Estimate maximum safe memory usage (in MB)
    this.maxMemoryUsage = this.estimateMaxMemory();
  }

  static getInstance(): MemoryMonitor {
    if (!MemoryMonitor.instance) {
      MemoryMonitor.instance = new MemoryMonitor();
    }
    return MemoryMonitor.instance;
  }

  private estimateMaxMemory(): number {
    // Conservative estimate based on device capabilities
    const memoryInfo = (performance as any).memory;
    if (memoryInfo) {
      return Math.min(memoryInfo.jsHeapSizeLimit / (1024 * 1024) * 0.7, 512);
    }
    // Default conservative limit
    return 256;
  }

  canLoadImage(width: number, height: number): boolean {
    // Estimate memory needed for image (4 bytes per pixel for RGBA)
    const estimatedMemory = (width * height * 4) / (1024 * 1024);
    return this.currentUsage + estimatedMemory < this.maxMemoryUsage;
  }

  trackImageLoad(width: number, height: number): void {
    const memoryUsed = (width * height * 4) / (1024 * 1024);
    this.currentUsage += memoryUsed;
  }

  trackImageUnload(width: number, height: number): void {
    const memoryUsed = (width * height * 4) / (1024 * 1024);
    this.currentUsage = Math.max(0, this.currentUsage - memoryUsed);
  }

  getCurrentUsage(): number {
    return this.currentUsage;
  }

  getMaxUsage(): number {
    return this.maxMemoryUsage;
  }
}