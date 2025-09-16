/**
 * Content Security Policy (CSP) Implementation
 *
 * Provides CSP utilities including:
 * - CSP header generation
 * - Nonce management
 * - CSP violation reporting
 * - Dynamic CSP updates
 */

import { CSP_DIRECTIVES } from './config';

/**
 * CSP directive types
 */
export type CSPDirective = keyof typeof CSP_DIRECTIVES.production;

/**
 * CSP policy configuration
 */
export interface CSPPolicy {
  [key: string]: string[];
}

/**
 * CSP violation report
 */
export interface CSPViolationReport {
  'blocked-uri': string;
  'document-uri': string;
  'effective-directive': string;
  'original-policy': string;
  'referrer': string;
  'script-sample': string;
  'status-code': number;
  'violated-directive': string;
}

/**
 * CSP manager class
 */
class CSPManager {
  private currentNonce: string | null = null;
  private policy: CSPPolicy = {};
  private violations: CSPViolationReport[] = [];

  constructor() {
    // Initialize with default policy
    const environment = process.env.NODE_ENV === 'production' ? 'production' : 'development';
    this.policy = { ...CSP_DIRECTIVES[environment] };

    // Generate initial nonce
    this.generateNonce();

    // Set up violation reporting
    this.setupViolationReporting();
  }

  /**
   * Generate a new CSP nonce
   */
  generateNonce(): string {
    this.currentNonce = this.generateRandomString(16);
    return this.currentNonce;
  }

  /**
   * Get the current CSP nonce
   */
  getNonce(): string | null {
    return this.currentNonce;
  }

  /**
   * Add a source to a CSP directive
   */
  addSource(directive: CSPDirective, source: string): void {
    if (!this.policy[directive]) {
      this.policy[directive] = [];
    }

    if (!this.policy[directive].includes(source)) {
      this.policy[directive].push(source);
    }
  }

  /**
   * Remove a source from a CSP directive
   */
  removeSource(directive: CSPDirective, source: string): void {
    if (this.policy[directive]) {
      this.policy[directive] = this.policy[directive].filter(s => s !== source);
    }
  }

  /**
   * Set the entire source list for a directive
   */
  setDirective(directive: CSPDirective, sources: string[]): void {
    this.policy[directive] = [...sources];
  }

  /**
   * Generate CSP header value
   */
  generateHeader(): string {
    const directives: string[] = [];

    Object.entries(this.policy).forEach(([directive, sources]) => {
      if (sources.length > 0) {
        // Add nonce to script-src and style-src if needed
        let directiveSources = [...sources];
        if ((directive === 'script-src' || directive === 'style-src') && this.currentNonce) {
          directiveSources.push(`'nonce-${this.currentNonce}'`);
        }

        directives.push(`${directive} ${directiveSources.join(' ')}`);
      } else {
        // Handle directives with no sources (like upgrade-insecure-requests)
        directives.push(directive);
      }
    });

    return directives.join('; ');
  }

  /**
   * Get current policy
   */
  getPolicy(): Readonly<CSPPolicy> {
    return { ...this.policy };
  }

  /**
   * Reset policy to defaults
   */
  resetPolicy(): void {
    const environment = process.env.NODE_ENV === 'production' ? 'production' : 'development';
    this.policy = { ...CSP_DIRECTIVES[environment] };
  }

  /**
   * Handle CSP violations
   */
  handleViolation(report: CSPViolationReport): void {
    this.violations.push({
      ...report,
      // Add timestamp
      timestamp: Date.now(),
    } as any);

    // Keep only last 100 violations
    if (this.violations.length > 100) {
      this.violations = this.violations.slice(-100);
    }

    // Log violation in development
    if (process.env.NODE_ENV === 'development') {
      console.warn('CSP Violation:', report);
    }

    // Report to monitoring service in production
    if (process.env.NODE_ENV === 'production') {
      this.reportViolation(report);
    }
  }

  /**
   * Get recent violations
   */
  getViolations(limit = 10): CSPViolationReport[] {
    return this.violations.slice(-limit);
  }

  /**
   * Clear violation history
   */
  clearViolations(): void {
    this.violations = [];
  }

  private generateRandomString(length: number): string {
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
    let result = '';

    for (let i = 0; i < length; i++) {
      result += chars.charAt(Math.floor(Math.random() * chars.length));
    }

    return result;
  }

  private setupViolationReporting(): void {
    if (typeof document !== 'undefined') {
      // Set up CSP violation event listener
      document.addEventListener('securitypolicyviolation', (event) => {
        const report: CSPViolationReport = {
          'blocked-uri': event.blockedURI || '',
          'document-uri': event.documentURI || '',
          'effective-directive': event.effectiveDirective || '',
          'original-policy': event.originalPolicy || '',
          'referrer': event.referrer || '',
          'script-sample': event.sample || '',
          'status-code': event.statusCode || 0,
          'violated-directive': event.violatedDirective || '',
        };

        this.handleViolation(report);
      });
    }
  }

  private async reportViolation(report: CSPViolationReport): Promise<void> {
    try {
      await fetch('/api/security/csp-violation', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(report),
      });
    } catch (error) {
      console.error('Failed to report CSP violation:', error);
    }
  }
}

// Singleton instance
const cspManager = new CSPManager();

/**
 * Public API for CSP management
 */
export const csp = {
  /**
   * Generate a new nonce
   */
  generateNonce: () => cspManager.generateNonce(),

  /**
   * Get the current nonce
   */
  getNonce: () => cspManager.getNonce(),

  /**
   * Add a source to a directive
   */
  addSource: (directive: CSPDirective, source: string) => cspManager.addSource(directive, source),

  /**
   * Remove a source from a directive
   */
  removeSource: (directive: CSPDirective, source: string) => cspManager.removeSource(directive, source),

  /**
   * Set entire directive
   */
  setDirective: (directive: CSPDirective, sources: string[]) => cspManager.setDirective(directive, sources),

  /**
   * Generate CSP header
   */
  generateHeader: () => cspManager.generateHeader(),

  /**
   * Get current policy
   */
  getPolicy: () => cspManager.getPolicy(),

  /**
   * Reset to defaults
   */
  resetPolicy: () => cspManager.resetPolicy(),

  /**
   * Handle violation
   */
  handleViolation: (report: CSPViolationReport) => cspManager.handleViolation(report),

  /**
   * Get violations
   */
  getViolations: (limit?: number) => cspManager.getViolations(limit),

  /**
   * Clear violations
   */
  clearViolations: () => cspManager.clearViolations(),
};

/**
 * React hook for CSP management
 */
export function useCSP() {
  const [nonce, setNonce] = React.useState<string | null>(csp.getNonce());
  const [violations, setViolations] = React.useState<CSPViolationReport[]>([]);

  const refreshNonce = React.useCallback(() => {
    const newNonce = csp.generateNonce();
    setNonce(newNonce);
    return newNonce;
  }, []);

  const addSource = React.useCallback((directive: CSPDirective, source: string) => {
    csp.addSource(directive, source);
  }, []);

  const removeSource = React.useCallback((directive: CSPDirective, source: string) => {
    csp.removeSource(directive, source);
  }, []);

  const getRecentViolations = React.useCallback(() => {
    const recentViolations = csp.getViolations();
    setViolations(recentViolations);
    return recentViolations;
  }, []);

  return {
    nonce,
    violations,
    refreshNonce,
    addSource,
    removeSource,
    getRecentViolations,
    generateHeader: csp.generateHeader,
    getPolicy: csp.getPolicy,
  };
}

/**
 * CSP Meta component for Next.js
 */
export interface CSPMetaProps {
  reportOnly?: boolean;
  reportUri?: string;
}

export function CSPMeta({ reportOnly = false, reportUri }: CSPMetaProps) {
  const policy = csp.generateHeader();

  const metaProps = reportOnly
    ? { name: 'Content-Security-Policy-Report-Only', content: policy }
    : { name: 'Content-Security-Policy', content: policy };

  // Add report-uri if provided
  const fullPolicy = reportUri
    ? `${policy}; report-uri ${reportUri}`
    : policy;

  return (
    <meta
      {...metaProps}
      content={fullPolicy}
    />
  );
}

/**
 * Script component with CSP nonce
 */
export interface SecureScriptProps {
  children?: string;
  src?: string;
  async?: boolean;
  defer?: boolean;
  type?: string;
  id?: string;
  className?: string;
}

export function SecureScript({
  children,
  src,
  async,
  defer,
  type = 'text/javascript',
  id,
  className,
}: SecureScriptProps) {
  const nonce = csp.getNonce();

  const scriptProps: React.ScriptHTMLAttributes<HTMLScriptElement> = {
    type,
    nonce: nonce || undefined,
    async,
    defer,
    src,
    id,
    className,
  };

  return (
    <script {...scriptProps}>
      {children}
    </script>
  );
}

/**
 * Style component with CSP nonce
 */
export interface SecureStyleProps {
  children: string;
  id?: string;
  className?: string;
}

export function SecureStyle({ children, id, className }: SecureStyleProps) {
  const nonce = csp.getNonce();

  return (
    <style
      nonce={nonce || undefined}
      id={id}
      className={className}
    >
      {children}
    </style>
  );
}

/**
 * Inline event handler sanitizer
 */
export function sanitizeInlineHandler(handler: string): string {
  // Remove potentially dangerous patterns from inline event handlers
  const dangerous = [
    /javascript:/gi,
    /vbscript:/gi,
    /data:/gi,
    /eval\s*\(/gi,
    /setTimeout\s*\(/gi,
    /setInterval\s*\(/gi,
    /Function\s*\(/gi,
    /document\.write/gi,
    /innerHTML/gi,
    /outerHTML/gi,
  ];

  let sanitized = handler;
  dangerous.forEach(pattern => {
    sanitized = sanitized.replace(pattern, '');
  });

  return sanitized;
}

/**
 * CSP-compliant dynamic style injection
 */
export function injectSecureStyle(css: string, id?: string): void {
  if (typeof document === 'undefined') return;

  const nonce = csp.getNonce();
  const styleElement = document.createElement('style');

  if (id) styleElement.id = id;
  if (nonce) styleElement.nonce = nonce;

  styleElement.textContent = css;
  document.head.appendChild(styleElement);
}

/**
 * CSP-compliant dynamic script injection
 */
export function injectSecureScript(
  script: string,
  id?: string,
  callback?: () => void
): void {
  if (typeof document === 'undefined') return;

  const nonce = csp.getNonce();
  const scriptElement = document.createElement('script');

  if (id) scriptElement.id = id;
  if (nonce) scriptElement.nonce = nonce;
  if (callback) scriptElement.onload = callback;

  scriptElement.textContent = script;
  document.head.appendChild(scriptElement);
}

/**
 * Validate inline content against CSP
 */
export function validateInlineContent(
  content: string,
  type: 'script' | 'style'
): { isValid: boolean; errors: string[] } {
  const errors: string[] = [];

  // Check for dangerous patterns
  const dangerousPatterns = [
    { pattern: /javascript:/gi, message: 'Contains javascript: protocol' },
    { pattern: /vbscript:/gi, message: 'Contains vbscript: protocol' },
    { pattern: /data:/gi, message: 'Contains data: protocol' },
    { pattern: /eval\s*\(/gi, message: 'Contains eval() call' },
    { pattern: /<script/gi, message: 'Contains script tag' },
    { pattern: /on\w+\s*=/gi, message: 'Contains inline event handlers' },
  ];

  if (type === 'script') {
    dangerousPatterns.push(
      { pattern: /document\.write/gi, message: 'Contains document.write' },
      { pattern: /innerHTML/gi, message: 'Contains innerHTML' },
      { pattern: /outerHTML/gi, message: 'Contains outerHTML' }
    );
  }

  dangerousPatterns.forEach(({ pattern, message }) => {
    if (pattern.test(content)) {
      errors.push(message);
    }
  });

  return {
    isValid: errors.length === 0,
    errors,
  };
}

// Make nonce available globally for CSP
if (typeof window !== 'undefined') {
  (window as any).cspNonce = csp.getNonce();
}

// React import declaration
declare const React: typeof import('react');