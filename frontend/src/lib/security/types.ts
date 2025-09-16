/**
 * Security Types and Interfaces
 */

// Security validation result
export interface ValidationResult {
  isValid: boolean;
  errors: string[];
  sanitizedValue?: unknown;
}

// File validation result
export interface FileValidationResult {
  isValid: boolean;
  errors: string[];
  file?: File;
  metadata?: FileMetadata;
}

// File metadata after security processing
export interface FileMetadata {
  originalName: string;
  sanitizedName: string;
  size: number;
  type: string;
  extension: string;
  isImage: boolean;
  isDangerous: boolean;
}

// CSRF token information
export interface CSRFToken {
  token: string;
  expiry: Date;
  headerName: string;
}

// Rate limiting state
export interface RateLimitState {
  remaining: number;
  reset: Date;
  limit: number;
  isLimited: boolean;
}

// Security configuration
export interface SecurityConfig {
  csrf: {
    headerName: string;
    cookieName: string;
    tokenLength: number;
  };
  fileUpload: {
    maxSize: number;
    allowedTypes: string[];
    allowedExtensions: string[];
    scanForMalware: boolean;
  };
  validation: {
    stripHtml: boolean;
    maxStringLength: number;
    allowUnicodeEmoji: boolean;
  };
  rateLimit: {
    showWarningAt: number; // Show warning when this % of limit is reached
    showErrorAt: number; // Show error when this % of limit is reached
  };
}

// API Response with security headers
export interface SecureApiResponse<T = unknown> {
  data: T;
  csrf?: CSRFToken;
  rateLimit?: RateLimitState;
  security: {
    timestamp: string;
    version: string;
  };
}

// Security event for logging
export interface SecurityEvent {
  type: 'validation_failed' | 'file_rejected' | 'rate_limit_exceeded' | 'xss_attempt' | 'csrf_invalid';
  severity: 'low' | 'medium' | 'high' | 'critical';
  details: Record<string, unknown>;
  timestamp: Date;
  userAgent?: string;
  ip?: string;
}