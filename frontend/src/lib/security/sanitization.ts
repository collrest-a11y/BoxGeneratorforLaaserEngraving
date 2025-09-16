/**
 * Content Sanitization and XSS Prevention
 *
 * Provides comprehensive sanitization for user content including:
 * - HTML sanitization and stripping
 * - XSS prevention
 * - Content filtering
 * - Safe rendering utilities
 */

import { SECURITY_CONFIG } from './config';

/**
 * Sanitization options
 */
export interface SanitizationOptions {
  stripHtml?: boolean;
  allowedTags?: string[];
  allowedAttributes?: Record<string, string[]>;
  maxLength?: number;
  preserveLineBreaks?: boolean;
}

/**
 * Default sanitization options
 */
const DEFAULT_OPTIONS: Required<SanitizationOptions> = {
  stripHtml: true,
  allowedTags: [],
  allowedAttributes: {},
  maxLength: SECURITY_CONFIG.validation.maxStringLength,
  preserveLineBreaks: false,
};

/**
 * Comprehensive HTML sanitization
 */
export function sanitizeHtml(input: string, options: SanitizationOptions = {}): string {
  const opts = { ...DEFAULT_OPTIONS, ...options };

  if (!input || typeof input !== 'string') {
    return '';
  }

  let sanitized = input;

  // Remove potentially dangerous HTML elements and attributes
  sanitized = removeDangerousElements(sanitized);
  sanitized = removeDangerousAttributes(sanitized);
  sanitized = removeDangerousProtocols(sanitized);

  // Strip HTML if required
  if (opts.stripHtml) {
    sanitized = stripHtmlTags(sanitized, opts.allowedTags);
  }

  // Clean up HTML entities
  sanitized = sanitizeHtmlEntities(sanitized);

  // Remove control characters and null bytes
  sanitized = removeControlCharacters(sanitized);

  // Preserve line breaks if requested
  if (opts.preserveLineBreaks) {
    sanitized = preserveLineBreaks(sanitized);
  }

  // Enforce length limits
  if (sanitized.length > opts.maxLength) {
    sanitized = sanitized.substring(0, opts.maxLength);
  }

  return sanitized.trim();
}

/**
 * Safe text sanitization for user input
 */
export function sanitizeText(input: string, maxLength?: number): string {
  return sanitizeHtml(input, {
    stripHtml: true,
    maxLength: maxLength || SECURITY_CONFIG.validation.maxStringLength,
    preserveLineBreaks: true,
  });
}

/**
 * Safe URL sanitization
 */
export function sanitizeUrl(input: string): string {
  if (!input || typeof input !== 'string') {
    return '';
  }

  try {
    const url = new URL(input);

    // Block dangerous protocols
    const allowedProtocols = ['http:', 'https:', 'ftp:', 'ftps:'];
    if (!allowedProtocols.includes(url.protocol.toLowerCase())) {
      return '';
    }

    // Block localhost and private IPs in production
    if (process.env.NODE_ENV === 'production') {
      const hostname = url.hostname.toLowerCase();
      if (hostname === 'localhost' ||
          hostname === '127.0.0.1' ||
          hostname.startsWith('192.168.') ||
          hostname.startsWith('10.') ||
          hostname.startsWith('172.')) {
        return '';
      }
    }

    return url.toString();
  } catch {
    return '';
  }
}

/**
 * Sanitize user-generated content for safe display
 */
export function sanitizeUserContent(content: string, allowBasicFormatting = false): string {
  const options: SanitizationOptions = {
    stripHtml: !allowBasicFormatting,
    allowedTags: allowBasicFormatting ? ['p', 'br', 'strong', 'em', 'u'] : [],
    allowedAttributes: {},
    preserveLineBreaks: true,
  };

  return sanitizeHtml(content, options);
}

/**
 * Sanitize search queries
 */
export function sanitizeSearchQuery(query: string): string {
  if (!query || typeof query !== 'string') {
    return '';
  }

  let sanitized = query;

  // Remove SQL injection patterns
  sanitized = removeSqlInjectionPatterns(sanitized);

  // Remove XSS patterns
  sanitized = removeXssPatterns(sanitized);

  // Remove special characters that could cause issues
  sanitized = sanitized.replace(/[<>'";&|`$]/g, '');

  // Normalize whitespace
  sanitized = sanitized.replace(/\s+/g, ' ');

  return sanitized.trim().substring(0, 200); // Reasonable search query limit
}

/**
 * Sanitize file names for safe storage
 */
export function sanitizeFileName(fileName: string): string {
  if (!fileName || typeof fileName !== 'string') {
    return '';
  }

  let sanitized = fileName;

  // Remove path traversal sequences
  sanitized = sanitized.replace(/\.\./g, '');
  sanitized = sanitized.replace(/[/\\]/g, '');

  // Remove dangerous characters
  sanitized = sanitized.replace(/[<>:"|?*\x00-\x1f]/g, '_');

  // Remove leading dots and spaces
  sanitized = sanitized.replace(/^[\.\s]+/, '');

  // Ensure reasonable length
  if (sanitized.length > 255) {
    const ext = sanitized.substring(sanitized.lastIndexOf('.'));
    const name = sanitized.substring(0, sanitized.lastIndexOf('.'));
    sanitized = name.substring(0, 255 - ext.length) + ext;
  }

  return sanitized || 'unnamed_file';
}

/**
 * Internal sanitization functions
 */

function removeDangerousElements(html: string): string {
  const dangerousElements = [
    'script', 'iframe', 'object', 'embed', 'applet', 'form', 'input', 'button',
    'select', 'textarea', 'option', 'meta', 'link', 'style', 'base',
  ];

  const pattern = new RegExp(`</?(?:${dangerousElements.join('|')})[^>]*>`, 'gi');
  return html.replace(pattern, '');
}

function removeDangerousAttributes(html: string): string {
  const dangerousAttributes = [
    'on\\w+', 'javascript:', 'vbscript:', 'data:', 'style', 'class', 'id',
  ];

  const pattern = new RegExp(`\\s(?:${dangerousAttributes.join('|')})\\s*=\\s*['"'][^'"]*['"]`, 'gi');
  return html.replace(pattern, '');
}

function removeDangerousProtocols(html: string): string {
  const dangerousProtocols = ['javascript:', 'vbscript:', 'data:', 'file:'];

  dangerousProtocols.forEach(protocol => {
    const pattern = new RegExp(protocol, 'gi');
    html = html.replace(pattern, '');
  });

  return html;
}

function stripHtmlTags(html: string, allowedTags: string[] = []): string {
  if (allowedTags.length === 0) {
    // Remove all HTML tags
    return html.replace(/<[^>]*>/g, '');
  }

  // Remove only disallowed tags
  const allowedPattern = allowedTags.map(tag => tag.toLowerCase()).join('|');
  const pattern = new RegExp(`</?(?!(?:${allowedPattern})\\s*/?)[^>]+>`, 'gi');
  return html.replace(pattern, '');
}

function sanitizeHtmlEntities(text: string): string {
  const entityMap: Record<string, string> = {
    '&amp;': '&',
    '&lt;': '<',
    '&gt;': '>',
    '&quot;': '"',
    '&#x27;': "'",
    '&#x2F;': '/',
    '&#39;': "'",
    '&#x60;': '`',
  };

  return text.replace(/&[#\w]+;/g, (entity) => {
    return entityMap[entity] || entity;
  });
}

function removeControlCharacters(text: string): string {
  // Remove null bytes and most control characters, but preserve newlines and tabs
  return text.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '');
}

function preserveLineBreaks(text: string): string {
  return text.replace(/\n/g, '<br>');
}

function removeSqlInjectionPatterns(input: string): string {
  const sqlPatterns = [
    /(\b(SELECT|INSERT|UPDATE|DELETE|DROP|CREATE|ALTER|EXEC|UNION)\b)/gi,
    /(\b(OR|AND)\s+\d+\s*=\s*\d+)/gi,
    /(;\s*--)/g,
    /('|\";?\s*(OR|AND)\s*'?)/gi,
    /(\bunion\b.*\bselect\b)/gi,
  ];

  sqlPatterns.forEach(pattern => {
    input = input.replace(pattern, '');
  });

  return input;
}

function removeXssPatterns(input: string): string {
  const xssPatterns = [
    /<script[^>]*>.*?<\/script>/gi,
    /javascript\s*:/gi,
    /on\w+\s*=/gi,
    /<iframe[^>]*>/gi,
    /expression\s*\(/gi,
    /<img[^>]*src\s*=\s*['"]*javascript:/gi,
  ];

  xssPatterns.forEach(pattern => {
    input = input.replace(pattern, '');
  });

  return input;
}

/**
 * React component sanitization utilities
 */

/**
 * Safe component for rendering user content
 */
export interface SafeContentProps {
  content: string;
  allowBasicFormatting?: boolean;
  maxLength?: number;
  className?: string;
}

export function SafeContent({ content, allowBasicFormatting = false, maxLength, className }: SafeContentProps) {
  const sanitizedContent = sanitizeUserContent(
    maxLength ? content.substring(0, maxLength) : content,
    allowBasicFormatting
  );

  if (allowBasicFormatting) {
    return (
      <div
        className={className}
        dangerouslySetInnerHTML={{ __html: sanitizedContent }}
      />
    );
  }

  return (
    <div className={className}>
      {sanitizedContent}
    </div>
  );
}

/**
 * Safe link component
 */
export interface SafeLinkProps {
  href: string;
  children: React.ReactNode;
  className?: string;
  target?: '_blank' | '_self';
}

export function SafeLink({ href, children, className, target = '_blank' }: SafeLinkProps) {
  const sanitizedHref = sanitizeUrl(href);

  if (!sanitizedHref) {
    return <span className={className}>{children}</span>;
  }

  return (
    <a
      href={sanitizedHref}
      className={className}
      target={target}
      rel={target === '_blank' ? 'noopener noreferrer' : undefined}
    >
      {children}
    </a>
  );
}

/**
 * CSP nonce utilities
 */
export function getNonce(): string | undefined {
  if (typeof window !== 'undefined' && window.cspNonce) {
    return window.cspNonce;
  }
  return undefined;
}

export function withNonce(script: string): string {
  const nonce = getNonce();
  if (nonce) {
    return script.replace('<script', `<script nonce="${nonce}"`);
  }
  return script;
}

// Global type extensions
declare global {
  interface Window {
    cspNonce?: string;
  }
}

// React import declaration
declare const React: typeof import('react');