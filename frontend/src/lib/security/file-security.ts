/**
 * Secure File Handling and Validation
 *
 * Provides comprehensive file security including:
 * - File type validation with MIME type checking
 * - File size validation
 * - Dangerous file detection
 * - File name sanitization
 * - Metadata extraction and validation
 */

import { FileValidationResult, FileMetadata } from './types';
import {
  SECURITY_CONFIG,
  DANGEROUS_EXTENSIONS,
  DANGEROUS_CONTENT_TYPES,
  FILE_SIZE_LIMITS,
} from './config';

/**
 * Validates a file for security and compliance with upload policies
 */
export async function validateFile(file: File): Promise<FileValidationResult> {
  const errors: string[] = [];
  let metadata: FileMetadata;

  try {
    // Extract and validate metadata
    metadata = await extractFileMetadata(file);

    // Check file size
    const sizeValidation = validateFileSize(file, metadata);
    if (!sizeValidation.isValid) {
      errors.push(...sizeValidation.errors);
    }

    // Check file type and extension
    const typeValidation = validateFileType(file, metadata);
    if (!typeValidation.isValid) {
      errors.push(...typeValidation.errors);
    }

    // Check for dangerous file characteristics
    const dangerValidation = validateFileSafety(metadata);
    if (!dangerValidation.isValid) {
      errors.push(...dangerValidation.errors);
    }

    // Validate file name
    const nameValidation = validateFileName(metadata.originalName);
    if (!nameValidation.isValid) {
      errors.push(...nameValidation.errors);
    }

    // Additional validation for images
    if (metadata.isImage) {
      const imageValidation = await validateImageFile(file);
      if (!imageValidation.isValid) {
        errors.push(...imageValidation.errors);
      }
    }

    return {
      isValid: errors.length === 0,
      errors,
      file: errors.length === 0 ? file : undefined,
      metadata,
    };
  } catch (error) {
    return {
      isValid: false,
      errors: [`File validation failed: ${error instanceof Error ? error.message : 'Unknown error'}`],
    };
  }
}

/**
 * Extracts and processes file metadata
 */
export async function extractFileMetadata(file: File): Promise<FileMetadata> {
  const originalName = file.name;
  const size = file.size;
  const type = file.type;
  const extension = getFileExtension(originalName);
  const isImage = type.startsWith('image/');

  // Sanitize the file name
  const sanitizedName = sanitizeFileName(originalName);

  // Check if file is potentially dangerous
  const isDangerous = checkIfDangerous(type, extension);

  return {
    originalName,
    sanitizedName,
    size,
    type,
    extension,
    isImage,
    isDangerous,
  };
}

/**
 * Validates file size against configured limits
 */
function validateFileSize(file: File, metadata: FileMetadata) {
  const errors: string[] = [];

  // Check against global maximum
  if (file.size > SECURITY_CONFIG.fileUpload.maxSize) {
    errors.push(`File size ${formatFileSize(file.size)} exceeds maximum allowed size of ${formatFileSize(SECURITY_CONFIG.fileUpload.maxSize)}`);
  }

  // Check against type-specific limits
  if (FILE_SIZE_LIMITS[metadata.type]) {
    const typeLimit = FILE_SIZE_LIMITS[metadata.type];
    if (file.size > typeLimit) {
      errors.push(`File size ${formatFileSize(file.size)} exceeds limit for ${metadata.type} files (${formatFileSize(typeLimit)})`);
    }
  }

  // Check for zero-byte files
  if (file.size === 0) {
    errors.push('File is empty (0 bytes)');
  }

  return {
    isValid: errors.length === 0,
    errors,
  };
}

/**
 * Validates file type against allowed types
 */
function validateFileType(file: File, metadata: FileMetadata) {
  const errors: string[] = [];

  // Check MIME type allowlist
  if (!SECURITY_CONFIG.fileUpload.allowedTypes.includes(metadata.type)) {
    errors.push(`File type '${metadata.type}' is not allowed`);
  }

  // Check extension allowlist
  if (!SECURITY_CONFIG.fileUpload.allowedExtensions.includes(metadata.extension.toLowerCase())) {
    errors.push(`File extension '${metadata.extension}' is not allowed`);
  }

  // Check for dangerous content types
  if (DANGEROUS_CONTENT_TYPES.includes(metadata.type)) {
    errors.push(`File content type '${metadata.type}' is potentially dangerous`);
  }

  // Check for dangerous extensions
  if (DANGEROUS_EXTENSIONS.includes(metadata.extension.toLowerCase())) {
    errors.push(`File extension '${metadata.extension}' is potentially dangerous`);
  }

  // Verify MIME type matches extension
  const mimeValidation = validateMimeTypeConsistency(metadata.type, metadata.extension);
  if (!mimeValidation.isValid) {
    errors.push(...mimeValidation.errors);
  }

  return {
    isValid: errors.length === 0,
    errors,
  };
}

/**
 * Validates file safety characteristics
 */
function validateFileSafety(metadata: FileMetadata) {
  const errors: string[] = [];

  if (metadata.isDangerous) {
    errors.push('File is flagged as potentially dangerous');
  }

  // Check for suspicious file name patterns
  if (containsSuspiciousFileName(metadata.originalName)) {
    errors.push('File name contains suspicious patterns');
  }

  // Check for double extensions
  if (hasDoubleExtension(metadata.originalName)) {
    errors.push('File has multiple extensions, which is not allowed');
  }

  return {
    isValid: errors.length === 0,
    errors,
  };
}

/**
 * Validates file names for security
 */
function validateFileName(fileName: string) {
  const errors: string[] = [];

  // Check length
  if (fileName.length > 255) {
    errors.push('File name is too long (maximum 255 characters)');
  }

  if (fileName.length === 0) {
    errors.push('File name cannot be empty');
  }

  // Check for reserved names (Windows)
  const reservedNames = /^(CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])(\.|$)/i;
  if (reservedNames.test(fileName)) {
    errors.push('File name uses a reserved system name');
  }

  // Check for dangerous characters
  const dangerousChars = /[<>:"/\\|?*\x00-\x1f]/;
  if (dangerousChars.test(fileName)) {
    errors.push('File name contains invalid characters');
  }

  // Check for path traversal attempts
  if (fileName.includes('..') || fileName.includes('./') || fileName.includes('.\\')) {
    errors.push('File name contains path traversal sequences');
  }

  return {
    isValid: errors.length === 0,
    errors,
  };
}

/**
 * Additional validation for image files
 */
async function validateImageFile(file: File) {
  const errors: string[] = [];

  try {
    // Basic image validation by attempting to load it
    if (file.type.startsWith('image/')) {
      const imageValidation = await validateImageContent(file);
      if (!imageValidation.isValid) {
        errors.push(...imageValidation.errors);
      }
    }

    // Check for SVG-specific security issues
    if (file.type === 'image/svg+xml') {
      const svgValidation = await validateSVGContent(file);
      if (!svgValidation.isValid) {
        errors.push(...svgValidation.errors);
      }
    }
  } catch (error) {
    errors.push(`Image validation failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
  }

  return {
    isValid: errors.length === 0,
    errors,
  };
}

/**
 * Validates image content by attempting to load it
 */
function validateImageContent(file: File): Promise<{ isValid: boolean; errors: string[] }> {
  return new Promise((resolve) => {
    const img = new Image();
    const url = URL.createObjectURL(file);

    img.onload = () => {
      URL.revokeObjectURL(url);

      // Check for reasonable image dimensions
      if (img.width > 10000 || img.height > 10000) {
        resolve({
          isValid: false,
          errors: ['Image dimensions are too large (maximum 10000x10000 pixels)'],
        });
      } else if (img.width < 1 || img.height < 1) {
        resolve({
          isValid: false,
          errors: ['Invalid image dimensions'],
        });
      } else {
        resolve({ isValid: true, errors: [] });
      }
    };

    img.onerror = () => {
      URL.revokeObjectURL(url);
      resolve({
        isValid: false,
        errors: ['File is not a valid image or is corrupted'],
      });
    };

    // Set a timeout for loading
    setTimeout(() => {
      URL.revokeObjectURL(url);
      resolve({
        isValid: false,
        errors: ['Image validation timed out'],
      });
    }, 5000);

    img.src = url;
  });
}

/**
 * Validates SVG content for security issues
 */
async function validateSVGContent(file: File): Promise<{ isValid: boolean; errors: string[] }> {
  const errors: string[] = [];

  try {
    const content = await file.text();

    // Check for script tags
    if (/<script[^>]*>.*?<\/script>/i.test(content)) {
      errors.push('SVG contains script elements');
    }

    // Check for on* event handlers
    if (/on\w+\s*=/i.test(content)) {
      errors.push('SVG contains event handlers');
    }

    // Check for javascript: URLs
    if (/javascript\s*:/i.test(content)) {
      errors.push('SVG contains JavaScript URLs');
    }

    // Check for data: URLs with scripts
    if (/data:.*javascript/i.test(content)) {
      errors.push('SVG contains JavaScript data URLs');
    }

    // Check for external references
    if (/<(image|use|foreignObject)[^>]*href\s*=\s*["']?https?:/i.test(content)) {
      errors.push('SVG contains external references');
    }

  } catch (error) {
    errors.push(`Failed to read SVG content: ${error instanceof Error ? error.message : 'Unknown error'}`);
  }

  return {
    isValid: errors.length === 0,
    errors,
  };
}

/**
 * Utility functions
 */

function getFileExtension(fileName: string): string {
  const lastDot = fileName.lastIndexOf('.');
  return lastDot === -1 ? '' : fileName.substring(lastDot).toLowerCase();
}

function sanitizeFileName(fileName: string): string {
  // Remove dangerous characters
  let sanitized = fileName.replace(/[<>:"/\\|?*\x00-\x1f]/g, '_');

  // Remove path traversal sequences
  sanitized = sanitized.replace(/\.\./g, '');

  // Limit length
  if (sanitized.length > 255) {
    const extension = getFileExtension(sanitized);
    const nameWithoutExt = sanitized.substring(0, sanitized.lastIndexOf('.'));
    sanitized = nameWithoutExt.substring(0, 255 - extension.length) + extension;
  }

  return sanitized.trim();
}

function checkIfDangerous(mimeType: string, extension: string): boolean {
  return (
    DANGEROUS_CONTENT_TYPES.includes(mimeType) ||
    DANGEROUS_EXTENSIONS.includes(extension.toLowerCase())
  );
}

function containsSuspiciousFileName(fileName: string): boolean {
  const suspiciousPatterns = [
    /\$\{.*\}/, // Template injection
    /%[0-9a-f]{2}/i, // URL encoding
    /&#x?[0-9a-f]+;/i, // HTML entities
    /\\u[0-9a-f]{4}/i, // Unicode escapes
  ];

  return suspiciousPatterns.some(pattern => pattern.test(fileName));
}

function hasDoubleExtension(fileName: string): boolean {
  const parts = fileName.split('.');
  return parts.length > 2;
}

function validateMimeTypeConsistency(mimeType: string, extension: string) {
  const errors: string[] = [];

  // Common MIME type to extension mappings
  const mimeExtensionMap: Record<string, string[]> = {
    'image/jpeg': ['.jpg', '.jpeg'],
    'image/png': ['.png'],
    'image/gif': ['.gif'],
    'image/webp': ['.webp'],
    'image/svg+xml': ['.svg'],
    'application/pdf': ['.pdf'],
    'text/plain': ['.txt'],
    'application/json': ['.json'],
  };

  const expectedExtensions = mimeExtensionMap[mimeType];
  if (expectedExtensions && !expectedExtensions.includes(extension.toLowerCase())) {
    errors.push(`MIME type '${mimeType}' does not match file extension '${extension}'`);
  }

  return {
    isValid: errors.length === 0,
    errors,
  };
}

function formatFileSize(bytes: number): string {
  if (bytes === 0) return '0 Bytes';

  const k = 1024;
  const sizes = ['Bytes', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));

  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
}

/**
 * File upload progress tracking with security considerations
 */
export interface UploadProgress {
  loaded: number;
  total: number;
  percentage: number;
  speed: number; // bytes per second
  timeRemaining: number; // seconds
}

export class SecureFileUploader {
  private abortController: AbortController | null = null;
  private startTime: number = 0;

  async uploadFile(
    file: File,
    uploadUrl: string,
    onProgress?: (progress: UploadProgress) => void,
    csrfToken?: string
  ): Promise<Response> {
    // Validate file before upload
    const validation = await validateFile(file);
    if (!validation.isValid) {
      throw new Error(`File validation failed: ${validation.errors.join(', ')}`);
    }

    this.abortController = new AbortController();
    this.startTime = Date.now();

    const formData = new FormData();
    formData.append('file', file, validation.metadata?.sanitizedName);

    const headers: Record<string, string> = {};
    if (csrfToken) {
      headers['X-CSRF-Token'] = csrfToken;
    }

    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();

      xhr.upload.addEventListener('progress', (event) => {
        if (event.lengthComputable && onProgress) {
          const elapsed = (Date.now() - this.startTime) / 1000;
          const speed = event.loaded / elapsed;
          const timeRemaining = (event.total - event.loaded) / speed;

          onProgress({
            loaded: event.loaded,
            total: event.total,
            percentage: (event.loaded / event.total) * 100,
            speed,
            timeRemaining,
          });
        }
      });

      xhr.addEventListener('load', () => {
        if (xhr.status >= 200 && xhr.status < 300) {
          resolve(new Response(xhr.responseText, {
            status: xhr.status,
            statusText: xhr.statusText,
            headers: new Headers(xhr.getAllResponseHeaders()),
          }));
        } else {
          reject(new Error(`Upload failed with status ${xhr.status}: ${xhr.statusText}`));
        }
      });

      xhr.addEventListener('error', () => {
        reject(new Error('Upload failed due to network error'));
      });

      xhr.addEventListener('abort', () => {
        reject(new Error('Upload was aborted'));
      });

      // Set up abort signal
      this.abortController?.signal.addEventListener('abort', () => {
        xhr.abort();
      });

      xhr.open('POST', uploadUrl);

      // Set headers
      Object.entries(headers).forEach(([key, value]) => {
        xhr.setRequestHeader(key, value);
      });

      xhr.send(formData);
    });
  }

  abort(): void {
    this.abortController?.abort();
  }
}