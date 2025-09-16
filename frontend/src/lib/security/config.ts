/**
 * Security Configuration
 */

import { SecurityConfig } from './types';

export const SECURITY_CONFIG: SecurityConfig = {
  csrf: {
    headerName: 'X-CSRF-Token',
    cookieName: 'csrf_token',
    tokenLength: 32,
  },
  fileUpload: {
    maxSize: 10 * 1024 * 1024, // 10MB
    allowedTypes: [
      'image/jpeg',
      'image/png',
      'image/gif',
      'image/webp',
      'image/svg+xml',
      'application/pdf',
      'text/plain',
      'application/json',
    ],
    allowedExtensions: [
      '.jpg',
      '.jpeg',
      '.png',
      '.gif',
      '.webp',
      '.svg',
      '.pdf',
      '.txt',
      '.json',
    ],
    scanForMalware: true,
  },
  validation: {
    stripHtml: true,
    maxStringLength: 10000,
    allowUnicodeEmoji: true,
  },
  rateLimit: {
    showWarningAt: 80, // Show warning at 80% of limit
    showErrorAt: 95, // Show error at 95% of limit
  },
};

// Dangerous file extensions that should always be rejected
export const DANGEROUS_EXTENSIONS = [
  '.exe',
  '.bat',
  '.cmd',
  '.com',
  '.pif',
  '.scr',
  '.vbs',
  '.js',
  '.jar',
  '.dll',
  '.scf',
  '.lnk',
  '.inf',
  '.reg',
  '.ps1',
  '.sh',
  '.php',
  '.asp',
  '.aspx',
  '.jsp',
  '.py',
  '.rb',
  '.pl',
];

// Content types that should be treated as potentially dangerous
export const DANGEROUS_CONTENT_TYPES = [
  'application/javascript',
  'application/x-javascript',
  'text/javascript',
  'application/x-executable',
  'application/x-msdownload',
  'application/x-msdos-program',
  'application/x-shockwave-flash',
];

// Maximum file sizes by type
export const FILE_SIZE_LIMITS = {
  'image/jpeg': 5 * 1024 * 1024, // 5MB
  'image/png': 5 * 1024 * 1024, // 5MB
  'image/gif': 2 * 1024 * 1024, // 2MB
  'image/webp': 3 * 1024 * 1024, // 3MB
  'image/svg+xml': 1 * 1024 * 1024, // 1MB
  'application/pdf': 10 * 1024 * 1024, // 10MB
  'text/plain': 1 * 1024 * 1024, // 1MB
  'application/json': 1 * 1024 * 1024, // 1MB
};

// CSP (Content Security Policy) directives for different environments
export const CSP_DIRECTIVES = {
  development: {
    'default-src': ["'self'"],
    'script-src': ["'self'", "'unsafe-eval'", "'unsafe-inline'", 'localhost:*'],
    'style-src': ["'self'", "'unsafe-inline'"],
    'img-src': ["'self'", 'data:', 'blob:', 'https:'],
    'font-src': ["'self'", 'data:'],
    'connect-src': ["'self'", 'localhost:*', 'ws:', 'wss:'],
    'frame-src': ["'none'"],
    'object-src': ["'none'"],
    'base-uri': ["'self'"],
    'form-action': ["'self'"],
    'upgrade-insecure-requests': [],
  },
  production: {
    'default-src': ["'self'"],
    'script-src': ["'self'"],
    'style-src': ["'self'", "'unsafe-inline'"], // Allow inline styles for CSS-in-JS
    'img-src': ["'self'", 'data:', 'blob:', 'https:'],
    'font-src': ["'self'", 'data:'],
    'connect-src': ["'self'"],
    'frame-src': ["'none'"],
    'object-src': ["'none'"],
    'base-uri': ["'self'"],
    'form-action': ["'self'"],
    'upgrade-insecure-requests': [],
    'block-all-mixed-content': [],
  },
};