/**
 * Comprehensive tests for Content Security Policy (CSP)
 */

import { describe, it, expect, beforeEach, jest } from '@jest/globals';
import {
  csp,
  validateInlineContent,
  sanitizeInlineHandler,
  injectSecureStyle,
  injectSecureScript,
} from '../csp';

// Mock DOM for testing
const mockDocument = {
  createElement: jest.fn(),
  head: {
    appendChild: jest.fn(),
  },
  addEventListener: jest.fn(),
};

const mockWindow = {
  cspNonce: undefined as string | undefined,
};

// Set up global mocks
global.document = mockDocument as any;
global.window = mockWindow as any;

describe('Content Security Policy', () => {
  beforeEach(() => {
    // Reset mocks
    jest.clearAllMocks();
    mockWindow.cspNonce = undefined;

    // Reset CSP state
    csp.resetPolicy();
    csp.generateNonce();
  });

  describe('Nonce Management', () => {
    it('should generate random nonces', () => {
      const nonce1 = csp.generateNonce();
      const nonce2 = csp.generateNonce();

      expect(nonce1).toHaveLength(16);
      expect(nonce2).toHaveLength(16);
      expect(nonce1).not.toBe(nonce2);
      expect(nonce1).toMatch(/^[A-Za-z0-9]+$/);
    });

    it('should return current nonce', () => {
      const nonce = csp.generateNonce();
      expect(csp.getNonce()).toBe(nonce);
    });

    it('should make nonce available globally', () => {
      const nonce = csp.generateNonce();
      expect(mockWindow.cspNonce).toBe(nonce);
    });
  });

  describe('Policy Management', () => {
    it('should initialize with default policy', () => {
      const policy = csp.getPolicy();
      expect(policy).toBeDefined();
      expect(policy['default-src']).toContain("'self'");
    });

    it('should add sources to directives', () => {
      csp.addSource('script-src', 'https://trusted.com');
      const policy = csp.getPolicy();
      expect(policy['script-src']).toContain('https://trusted.com');
    });

    it('should not add duplicate sources', () => {
      csp.addSource('script-src', 'https://trusted.com');
      csp.addSource('script-src', 'https://trusted.com');
      const policy = csp.getPolicy();
      const count = policy['script-src']?.filter(src => src === 'https://trusted.com').length;
      expect(count).toBe(1);
    });

    it('should remove sources from directives', () => {
      csp.addSource('script-src', 'https://trusted.com');
      csp.removeSource('script-src', 'https://trusted.com');
      const policy = csp.getPolicy();
      expect(policy['script-src']).not.toContain('https://trusted.com');
    });

    it('should set entire directive sources', () => {
      csp.setDirective('img-src', ["'self'", 'https://images.com']);
      const policy = csp.getPolicy();
      expect(policy['img-src']).toEqual(["'self'", 'https://images.com']);
    });

    it('should reset to default policy', () => {
      csp.addSource('script-src', 'https://custom.com');
      csp.resetPolicy();
      const policy = csp.getPolicy();
      expect(policy['script-src']).not.toContain('https://custom.com');
    });
  });

  describe('Header Generation', () => {
    it('should generate valid CSP header', () => {
      const header = csp.generateHeader();
      expect(header).toContain("default-src 'self'");
      expect(header).toContain('; ');
    });

    it('should include nonce in script-src and style-src', () => {
      const nonce = csp.generateNonce();
      const header = csp.generateHeader();
      expect(header).toContain(`'nonce-${nonce}'`);
    });

    it('should handle directives with no sources', () => {
      csp.setDirective('upgrade-insecure-requests', []);
      const header = csp.generateHeader();
      expect(header).toContain('upgrade-insecure-requests');
    });

    it('should format multiple sources correctly', () => {
      csp.setDirective('img-src', ["'self'", 'https://images.com', 'data:']);
      const header = csp.generateHeader();
      expect(header).toContain("img-src 'self' https://images.com data:");
    });
  });

  describe('Violation Handling', () => {
    it('should record CSP violations', () => {
      const violation = {
        'blocked-uri': 'https://evil.com/script.js',
        'document-uri': 'https://mysite.com/page',
        'effective-directive': 'script-src',
        'original-policy': "default-src 'self'",
        'referrer': '',
        'script-sample': 'alert("xss")',
        'status-code': 200,
        'violated-directive': 'script-src',
      };

      csp.handleViolation(violation);
      const violations = csp.getViolations();
      expect(violations).toHaveLength(1);
      expect(violations[0]).toMatchObject(violation);
    });

    it('should limit violation history', () => {
      // Add more than 100 violations
      for (let i = 0; i < 150; i++) {
        csp.handleViolation({
          'blocked-uri': `https://evil.com/script${i}.js`,
          'document-uri': 'https://mysite.com/page',
          'effective-directive': 'script-src',
          'original-policy': "default-src 'self'",
          'referrer': '',
          'script-sample': '',
          'status-code': 200,
          'violated-directive': 'script-src',
        });
      }

      const violations = csp.getViolations(200);
      expect(violations.length).toBeLessThanOrEqual(100);
    });

    it('should clear violation history', () => {
      csp.handleViolation({
        'blocked-uri': 'https://evil.com/script.js',
        'document-uri': 'https://mysite.com/page',
        'effective-directive': 'script-src',
        'original-policy': "default-src 'self'",
        'referrer': '',
        'script-sample': '',
        'status-code': 200,
        'violated-directive': 'script-src',
      });

      csp.clearViolations();
      const violations = csp.getViolations();
      expect(violations).toHaveLength(0);
    });

    it('should limit returned violations', () => {
      // Add 20 violations
      for (let i = 0; i < 20; i++) {
        csp.handleViolation({
          'blocked-uri': `https://evil.com/script${i}.js`,
          'document-uri': 'https://mysite.com/page',
          'effective-directive': 'script-src',
          'original-policy': "default-src 'self'",
          'referrer': '',
          'script-sample': '',
          'status-code': 200,
          'violated-directive': 'script-src',
        });
      }

      const violations = csp.getViolations(5);
      expect(violations).toHaveLength(5);
    });
  });

  describe('Inline Content Validation', () => {
    it('should validate safe inline scripts', () => {
      const safeScripts = [
        'console.log("hello");',
        'const x = 1; const y = 2;',
        'function myFunction() { return true; }',
      ];

      safeScripts.forEach(script => {
        const result = validateInlineContent(script, 'script');
        expect(result.isValid).toBe(true);
        expect(result.errors).toHaveLength(0);
      });
    });

    it('should reject dangerous inline scripts', () => {
      const dangerousScripts = [
        'javascript:alert("xss")',
        'eval("malicious code")',
        'document.write("<script>evil()</script>")',
        'element.innerHTML = userInput',
        '<script>alert("nested")</script>',
        'onclick="alert(1)"',
      ];

      dangerousScripts.forEach(script => {
        const result = validateInlineContent(script, 'script');
        expect(result.isValid).toBe(false);
        expect(result.errors.length).toBeGreaterThan(0);
      });
    });

    it('should validate safe inline styles', () => {
      const safeStyles = [
        'color: red;',
        '.class { background: #fff; }',
        '@media (max-width: 600px) { .responsive { display: none; } }',
      ];

      safeStyles.forEach(style => {
        const result = validateInlineContent(style, 'style');
        expect(result.isValid).toBe(true);
        expect(result.errors).toHaveLength(0);
      });
    });

    it('should reject dangerous inline styles', () => {
      const dangerousStyles = [
        'background: url("javascript:alert(1)")',
        'expression(alert("ie6 exploit"))',
        '<script>alert("xss in css")</script>',
        'onload="alert(1)"',
      ];

      dangerousStyles.forEach(style => {
        const result = validateInlineContent(style, 'style');
        expect(result.isValid).toBe(false);
        expect(result.errors.length).toBeGreaterThan(0);
      });
    });
  });

  describe('Inline Handler Sanitization', () => {
    it('should sanitize dangerous inline handlers', () => {
      const dangerousHandlers = [
        'javascript:alert("xss")',
        'eval("code")',
        'setTimeout("malicious", 100)',
        'document.write("evil")',
        'element.innerHTML = data',
      ];

      dangerousHandlers.forEach(handler => {
        const result = sanitizeInlineHandler(handler);
        expect(result).not.toContain('javascript:');
        expect(result).not.toContain('eval(');
        expect(result).not.toContain('setTimeout(');
        expect(result).not.toContain('document.write');
        expect(result).not.toContain('innerHTML');
      });
    });

    it('should preserve safe handler code', () => {
      const safeHandlers = [
        'myFunction()',
        'this.value = ""',
        'return false',
        'event.preventDefault()',
      ];

      safeHandlers.forEach(handler => {
        const result = sanitizeInlineHandler(handler);
        expect(result).toBe(handler);
      });
    });
  });

  describe('Secure Dynamic Injection', () => {
    beforeEach(() => {
      // Mock createElement to return element with nonce property
      mockDocument.createElement.mockImplementation((tag: string) => ({
        id: '',
        nonce: '',
        textContent: '',
        onload: null,
      }));
    });

    it('should inject styles with CSP nonce', () => {
      const css = '.test { color: red; }';
      injectSecureStyle(css, 'test-style');

      expect(mockDocument.createElement).toHaveBeenCalledWith('style');
      expect(mockDocument.head.appendChild).toHaveBeenCalled();
    });

    it('should inject scripts with CSP nonce', () => {
      const script = 'console.log("test");';
      injectSecureScript(script, 'test-script');

      expect(mockDocument.createElement).toHaveBeenCalledWith('script');
      expect(mockDocument.head.appendChild).toHaveBeenCalled();
    });

    it('should handle callback for script injection', () => {
      const callback = jest.fn();
      const script = 'console.log("test");';

      injectSecureScript(script, 'test-script', callback);

      // Simulate script load
      const mockElement = mockDocument.createElement.mock.results[0].value;
      if (mockElement.onload) {
        mockElement.onload();
      }

      expect(callback).toHaveBeenCalled();
    });

    it('should not inject when document is unavailable', () => {
      const originalDocument = global.document;
      global.document = undefined as any;

      injectSecureStyle('.test { color: red; }');
      injectSecureScript('console.log("test");');

      expect(mockDocument.createElement).not.toHaveBeenCalled();

      global.document = originalDocument;
    });
  });

  describe('Environment-specific Policies', () => {
    it('should use development policy in development', () => {
      const originalEnv = process.env.NODE_ENV;
      process.env.NODE_ENV = 'development';

      csp.resetPolicy();
      const policy = csp.getPolicy();

      expect(policy['script-src']).toContain("'unsafe-eval'");
      expect(policy['script-src']).toContain("'unsafe-inline'");
      expect(policy['connect-src']).toContain('localhost:*');

      process.env.NODE_ENV = originalEnv;
    });

    it('should use production policy in production', () => {
      const originalEnv = process.env.NODE_ENV;
      process.env.NODE_ENV = 'production';

      csp.resetPolicy();
      const policy = csp.getPolicy();

      expect(policy['script-src']).not.toContain("'unsafe-eval'");
      expect(policy['script-src']).not.toContain("'unsafe-inline'");
      expect(policy).toHaveProperty('upgrade-insecure-requests');
      expect(policy).toHaveProperty('block-all-mixed-content');

      process.env.NODE_ENV = originalEnv;
    });
  });

  describe('Header Format and Compliance', () => {
    it('should generate CSP header compliant with specification', () => {
      const header = csp.generateHeader();

      // Should not have trailing semicolon
      expect(header).not.toMatch(/;$/);

      // Should separate directives with '; '
      expect(header).toMatch(/; /);

      // Should properly quote special keywords
      expect(header).toMatch(/'self'/);
      expect(header).toMatch(/'none'/);
    });

    it('should handle special directive formats', () => {
      csp.setDirective('report-uri', ['/csp-report']);
      const header = csp.generateHeader();
      expect(header).toContain('report-uri /csp-report');
    });

    it('should properly escape source values', () => {
      csp.addSource('script-src', 'https://cdn.example.com');
      const header = csp.generateHeader();
      expect(header).toContain('https://cdn.example.com');
    });
  });

  describe('Edge Cases and Error Handling', () => {
    it('should handle empty policy gracefully', () => {
      // Clear all directives
      const emptyPolicy = {};
      Object.keys(csp.getPolicy()).forEach(directive => {
        csp.setDirective(directive as any, []);
      });

      const header = csp.generateHeader();
      expect(header).toBeDefined();
      expect(typeof header).toBe('string');
    });

    it('should handle invalid directive names', () => {
      // This should not throw
      expect(() => {
        csp.addSource('invalid-directive' as any, 'https://example.com');
      }).not.toThrow();
    });

    it('should handle malformed source URLs', () => {
      const malformedSources = [
        'not-a-url',
        'javascript:void(0)',
        'data:text/html,<script>',
        '',
        null,
        undefined,
      ];

      malformedSources.forEach(source => {
        expect(() => {
          csp.addSource('script-src', source as any);
        }).not.toThrow();
      });
    });

    it('should handle concurrent nonce generation', () => {
      const nonces = [];
      for (let i = 0; i < 100; i++) {
        nonces.push(csp.generateNonce());
      }

      // All nonces should be unique
      const uniqueNonces = new Set(nonces);
      expect(uniqueNonces.size).toBe(nonces.length);
    });

    it('should maintain policy immutability', () => {
      const policy1 = csp.getPolicy();
      const policy2 = csp.getPolicy();

      // Should be different objects (immutable)
      expect(policy1).not.toBe(policy2);
      expect(policy1).toEqual(policy2);

      // Modifying returned policy should not affect internal state
      policy1['script-src'] = ['modified'];
      const policy3 = csp.getPolicy();
      expect(policy3['script-src']).not.toEqual(['modified']);
    });
  });

  describe('Security Best Practices', () => {
    it('should not allow unsafe-inline in production', () => {
      const originalEnv = process.env.NODE_ENV;
      process.env.NODE_ENV = 'production';

      csp.resetPolicy();
      const header = csp.generateHeader();

      expect(header).not.toContain("'unsafe-inline'");

      process.env.NODE_ENV = originalEnv;
    });

    it('should not allow unsafe-eval in production', () => {
      const originalEnv = process.env.NODE_ENV;
      process.env.NODE_ENV = 'production';

      csp.resetPolicy();
      const header = csp.generateHeader();

      expect(header).not.toContain("'unsafe-eval'");

      process.env.NODE_ENV = originalEnv;
    });

    it('should block object and embed by default', () => {
      const policy = csp.getPolicy();
      expect(policy['object-src']).toContain("'none'");
    });

    it('should block frames by default', () => {
      const policy = csp.getPolicy();
      expect(policy['frame-src']).toContain("'none'");
    });

    it('should restrict base-uri to self', () => {
      const policy = csp.getPolicy();
      expect(policy['base-uri']).toContain("'self'");
    });

    it('should restrict form-action to self', () => {
      const policy = csp.getPolicy();
      expect(policy['form-action']).toContain("'self'");
    });
  });
});