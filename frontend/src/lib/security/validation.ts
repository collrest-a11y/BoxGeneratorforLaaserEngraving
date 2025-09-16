/**
 * Comprehensive Input Validation using Zod
 *
 * Provides secure validation schemas for all user inputs with:
 * - Input sanitization
 * - Length limits
 * - Type safety
 * - XSS prevention
 * - SQL injection prevention
 */

import { z } from 'zod';
import { ValidationResult } from './types';
import { SECURITY_CONFIG } from './config';

// Base string validation with security constraints
const secureString = (maxLength = SECURITY_CONFIG.validation.maxStringLength) =>
  z
    .string()
    .max(maxLength, `Input must be ${maxLength} characters or less`)
    .transform((str) => sanitizeString(str))
    .refine((str) => !containsSuspiciousPatterns(str), {
      message: 'Input contains potentially dangerous content',
    });

// Email validation with additional security checks
export const emailSchema = z
  .string()
  .email('Invalid email format')
  .max(254, 'Email must be 254 characters or less')
  .transform((email) => email.toLowerCase().trim())
  .refine((email) => !containsSuspiciousPatterns(email), {
    message: 'Email contains potentially dangerous content',
  });

// Password validation with security requirements
export const passwordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .max(128, 'Password must be 128 characters or less')
  .regex(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]/, {
    message: 'Password must contain at least one uppercase letter, one lowercase letter, one number, and one special character',
  });

// URL validation with allowlist for domains
export const urlSchema = z
  .string()
  .url('Invalid URL format')
  .refine((url) => {
    const parsedUrl = new URL(url);
    // Only allow HTTPS in production
    if (process.env.NODE_ENV === 'production' && parsedUrl.protocol !== 'https:') {
      return false;
    }
    // Block dangerous protocols
    const dangerousProtocols = ['javascript:', 'data:', 'vbscript:', 'file:'];
    return !dangerousProtocols.includes(parsedUrl.protocol);
  }, 'URL protocol not allowed');

// File name validation
export const fileNameSchema = z
  .string()
  .min(1, 'File name is required')
  .max(255, 'File name must be 255 characters or less')
  .transform((name) => sanitizeFileName(name))
  .refine((name) => !containsDangerousFileName(name), {
    message: 'File name contains potentially dangerous content',
  });

// Numeric validation with bounds
export const positiveNumberSchema = z
  .number()
  .positive('Value must be positive')
  .finite('Value must be finite')
  .safe('Value exceeds safe integer range');

export const dimensionSchema = z
  .number()
  .min(0.1, 'Dimension must be at least 0.1')
  .max(1000, 'Dimension must be 1000 or less')
  .finite('Dimension must be finite');

// Box generation specific schemas
export const boxDimensionsSchema = z.object({
  width: dimensionSchema,
  height: dimensionSchema,
  depth: dimensionSchema,
  thickness: z.number().min(0.1).max(10).finite(),
});

export const materialPropertiesSchema = z.object({
  type: z.enum(['wood', 'acrylic', 'cardboard', 'mdf'], {
    errorMap: () => ({ message: 'Invalid material type' }),
  }),
  thickness: z.number().min(0.1).max(25).finite(),
  kerfWidth: z.number().min(0).max(1).finite().optional(),
});

// User input schemas
export const userRegistrationSchema = z.object({
  email: emailSchema,
  password: passwordSchema,
  confirmPassword: z.string(),
  firstName: secureString(50),
  lastName: secureString(50),
  termsAccepted: z.boolean().refine((val) => val === true, {
    message: 'Terms and conditions must be accepted',
  }),
}).refine((data) => data.password === data.confirmPassword, {
  message: 'Passwords do not match',
  path: ['confirmPassword'],
});

export const userLoginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, 'Password is required'),
});

export const userProfileUpdateSchema = z.object({
  firstName: secureString(50).optional(),
  lastName: secureString(50).optional(),
  bio: secureString(500).optional(),
});

// Project schemas
export const projectSchema = z.object({
  name: secureString(100),
  description: secureString(1000).optional(),
  isPublic: z.boolean().default(false),
  tags: z.array(secureString(30)).max(10, 'Maximum 10 tags allowed'),
});

// Comment and feedback schemas
export const commentSchema = z.object({
  content: secureString(2000),
  parentId: z.string().uuid().optional(),
});

export const feedbackSchema = z.object({
  type: z.enum(['bug', 'feature', 'general']),
  subject: secureString(200),
  message: secureString(2000),
  email: emailSchema.optional(),
});

// Search and filter schemas
export const searchSchema = z.object({
  query: secureString(200),
  filters: z.object({
    material: z.array(z.string()).optional(),
    size: z.array(z.string()).optional(),
    tags: z.array(z.string()).optional(),
  }).optional(),
  sortBy: z.enum(['name', 'created', 'updated', 'popularity']).optional(),
  sortOrder: z.enum(['asc', 'desc']).optional(),
});

// API parameter schemas
export const paginationSchema = z.object({
  page: z.number().int().min(1).max(1000).default(1),
  limit: z.number().int().min(1).max(100).default(20),
});

export const idParamSchema = z.object({
  id: z.string().uuid('Invalid ID format'),
});

// Utility functions for validation
export function validateInput<T>(schema: z.ZodSchema<T>, input: unknown): ValidationResult {
  try {
    const result = schema.parse(input);
    return {
      isValid: true,
      errors: [],
      sanitizedValue: result,
    };
  } catch (error) {
    if (error instanceof z.ZodError) {
      return {
        isValid: false,
        errors: error.errors.map((err) => `${err.path.join('.')}: ${err.message}`),
      };
    }
    return {
      isValid: false,
      errors: ['Validation failed with unknown error'],
    };
  }
}

// String sanitization
function sanitizeString(input: string): string {
  if (!SECURITY_CONFIG.validation.stripHtml) {
    return input.trim();
  }

  // Remove HTML tags
  let sanitized = input.replace(/<[^>]*>/g, '');

  // Decode HTML entities
  sanitized = sanitized
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#x27;/g, "'")
    .replace(/&#x2F;/g, '/');

  // Remove null bytes and control characters (except newlines and tabs)
  sanitized = sanitized.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '');

  return sanitized.trim();
}

// File name sanitization
function sanitizeFileName(fileName: string): string {
  // Remove path traversal attempts
  let sanitized = fileName.replace(/\.\./g, '');

  // Remove dangerous characters
  sanitized = sanitized.replace(/[<>:"/\\|?*\x00-\x1f]/g, '');

  // Limit to reasonable length
  if (sanitized.length > 255) {
    const extension = sanitized.substring(sanitized.lastIndexOf('.'));
    const nameWithoutExt = sanitized.substring(0, sanitized.lastIndexOf('.'));
    sanitized = nameWithoutExt.substring(0, 255 - extension.length) + extension;
  }

  return sanitized.trim();
}

// Suspicious pattern detection
function containsSuspiciousPatterns(input: string): boolean {
  const suspiciousPatterns = [
    // SQL injection patterns
    /(\b(SELECT|INSERT|UPDATE|DELETE|DROP|CREATE|ALTER|EXEC|UNION)\b)/i,
    /(\b(OR|AND)\s+\d+\s*=\s*\d+)/i,
    /(;\s*--)/,
    /('|\";?\s*(OR|AND)\s*'?)/i,

    // XSS patterns
    /<script[^>]*>.*?<\/script>/i,
    /javascript\s*:/i,
    /on\w+\s*=/i,
    /<iframe[^>]*>/i,
    /expression\s*\(/i,

    // Path traversal
    /\.\.\//,
    /\.\.\\/,

    // Command injection
    /[;&|`$]/,
    /\$\(.*\)/,
    /`.*`/,

    // Protocol injection
    /(data|javascript|vbscript):/i,

    // Template injection
    /\{\{.*\}\}/,
    /\$\{.*\}/,
  ];

  return suspiciousPatterns.some((pattern) => pattern.test(input));
}

// Dangerous file name detection
function containsDangerousFileName(fileName: string): boolean {
  const dangerous = [
    // Reserved Windows names
    /^(CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])(\.|$)/i,
    // Hidden files that could be dangerous
    /^\./,
    // Files with multiple extensions
    /\.[^.]+\.[^.]+$/,
    // Executable extensions
    /\.(exe|bat|cmd|com|pif|scr|vbs|js|jar)$/i,
  ];

  return dangerous.some((pattern) => pattern.test(fileName));
}