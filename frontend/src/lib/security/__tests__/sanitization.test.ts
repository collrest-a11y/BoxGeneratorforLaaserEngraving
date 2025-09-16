/**
 * Comprehensive tests for content sanitization
 */

import { describe, it, expect } from '@jest/globals';
import {
  sanitizeHtml,
  sanitizeText,
  sanitizeUrl,
  sanitizeUserContent,
  sanitizeSearchQuery,
  sanitizeFileName,
} from '../sanitization';

describe('Content Sanitization', () => {
  describe('HTML Sanitization', () => {
    it('should strip all HTML tags by default', () => {
      const html = '<p>Hello <b>World</b></p>';
      const result = sanitizeHtml(html);
      expect(result).toBe('Hello World');
    });

    it('should remove dangerous HTML elements', () => {
      const dangerousHtml = [
        '<script>alert("xss")</script>',
        '<iframe src="evil.com"></iframe>',
        '<object data="malicious.swf"></object>',
        '<embed src="evil.swf">',
        '<form><input type="text"></form>',
        '<meta http-equiv="refresh" content="0;url=evil.com">',
        '<link rel="stylesheet" href="evil.css">',
        '<style>body { background: url("evil.com"); }</style>',
      ];

      dangerousHtml.forEach(html => {
        const result = sanitizeHtml(html);
        expect(result).not.toContain('<script');
        expect(result).not.toContain('<iframe');
        expect(result).not.toContain('<object');
        expect(result).not.toContain('<embed');
        expect(result).not.toContain('<form');
        expect(result).not.toContain('<meta');
        expect(result).not.toContain('<link');
        expect(result).not.toContain('<style');
      });
    });

    it('should remove dangerous attributes', () => {
      const dangerousAttributes = [
        '<div onclick="alert(1)">text</div>',
        '<img onerror="evil()" src="x">',
        '<a href="javascript:alert(1)">link</a>',
        '<div style="background: url(evil.com)">text</div>',
        '<span class="malicious">text</span>',
      ];

      dangerousAttributes.forEach(html => {
        const result = sanitizeHtml(html);
        expect(result).not.toContain('onclick');
        expect(result).not.toContain('onerror');
        expect(result).not.toContain('javascript:');
        expect(result).not.toContain('style=');
        expect(result).not.toContain('class=');
      });
    });

    it('should preserve allowed tags when specified', () => {
      const html = '<p>Hello <b>World</b> <script>alert(1)</script></p>';
      const result = sanitizeHtml(html, {
        stripHtml: false,
        allowedTags: ['p', 'b']
      });

      expect(result).toContain('<p>');
      expect(result).toContain('<b>');
      expect(result).not.toContain('<script>');
    });

    it('should decode HTML entities safely', () => {
      const entityHtml = '&lt;script&gt;alert(&quot;test&quot;)&lt;/script&gt;';
      const result = sanitizeHtml(entityHtml);
      expect(result).toBe('<script>alert("test")</script>');
    });

    it('should remove control characters and null bytes', () => {
      const maliciousText = 'Hello\x00\x01\x02World\x7F';
      const result = sanitizeHtml(maliciousText);
      expect(result).toBe('HelloWorld');
      expect(result).not.toContain('\x00');
      expect(result).not.toContain('\x01');
      expect(result).not.toContain('\x7F');
    });

    it('should preserve line breaks when requested', () => {
      const text = 'Line 1\nLine 2\nLine 3';
      const result = sanitizeHtml(text, { preserveLineBreaks: true });
      expect(result).toBe('Line 1<br>Line 2<br>Line 3');
    });

    it('should enforce length limits', () => {
      const longText = 'a'.repeat(1000);
      const result = sanitizeHtml(longText, { maxLength: 100 });
      expect(result.length).toBeLessThanOrEqual(100);
    });

    it('should handle empty and null inputs', () => {
      expect(sanitizeHtml('')).toBe('');
      expect(sanitizeHtml(null as any)).toBe('');
      expect(sanitizeHtml(undefined as any)).toBe('');
    });

    it('should handle non-string inputs', () => {
      expect(sanitizeHtml(123 as any)).toBe('');
      expect(sanitizeHtml({} as any)).toBe('');
      expect(sanitizeHtml([] as any)).toBe('');
    });
  });

  describe('Text Sanitization', () => {
    it('should sanitize plain text safely', () => {
      const text = 'Hello <script>alert("xss")</script> World';
      const result = sanitizeText(text);
      expect(result).toBe('Hello  World');
      expect(result).not.toContain('<script>');
    });

    it('should preserve line breaks in text', () => {
      const text = 'Line 1\nLine 2\nLine 3';
      const result = sanitizeText(text);
      expect(result).toContain('<br>');
    });

    it('should respect custom length limits', () => {
      const longText = 'a'.repeat(1000);
      const result = sanitizeText(longText, 50);
      expect(result.length).toBeLessThanOrEqual(50);
    });
  });

  describe('URL Sanitization', () => {
    it('should allow safe URLs', () => {
      const safeUrls = [
        'https://example.com',
        'http://localhost:3000',
        'ftp://files.example.com',
        'ftps://secure.files.com',
      ];

      safeUrls.forEach(url => {
        const result = sanitizeUrl(url);
        expect(result).toBe(url);
      });
    });

    it('should reject dangerous protocols', () => {
      const dangerousUrls = [
        'javascript:alert("xss")',
        'vbscript:msgbox("test")',
        'data:text/html,<script>alert(1)</script>',
        'file:///etc/passwd',
      ];

      dangerousUrls.forEach(url => {
        const result = sanitizeUrl(url);
        expect(result).toBe('');
      });
    });

    it('should block private IPs in production', () => {
      const originalEnv = process.env.NODE_ENV;
      process.env.NODE_ENV = 'production';

      const privateUrls = [
        'http://localhost:3000',
        'http://127.0.0.1:8080',
        'http://192.168.1.1',
        'http://10.0.0.1',
        'http://172.16.0.1',
      ];

      privateUrls.forEach(url => {
        const result = sanitizeUrl(url);
        expect(result).toBe('');
      });

      process.env.NODE_ENV = originalEnv;
    });

    it('should handle malformed URLs', () => {
      const malformedUrls = [
        'not-a-url',
        'http://',
        'https://',
        '://example.com',
        '',
        null,
        undefined,
      ];

      malformedUrls.forEach(url => {
        const result = sanitizeUrl(url as any);
        expect(result).toBe('');
      });
    });
  });

  describe('User Content Sanitization', () => {
    it('should sanitize user content with basic formatting', () => {
      const content = '<p>Hello <b>World</b></p><script>alert("xss")</script>';
      const result = sanitizeUserContent(content, true);

      expect(result).toContain('<p>');
      expect(result).toContain('<b>');
      expect(result).not.toContain('<script>');
    });

    it('should strip all HTML when basic formatting is disabled', () => {
      const content = '<p>Hello <b>World</b></p>';
      const result = sanitizeUserContent(content, false);

      expect(result).toBe('Hello World');
      expect(result).not.toContain('<p>');
      expect(result).not.toContain('<b>');
    });

    it('should preserve line breaks in user content', () => {
      const content = 'Line 1\nLine 2\nLine 3';
      const result = sanitizeUserContent(content);
      expect(result).toContain('<br>');
    });
  });

  describe('Search Query Sanitization', () => {
    it('should sanitize safe search queries', () => {
      const safeQueries = [
        'laser cutting box',
        'wooden project design',
        'acrylic laser engraving',
      ];

      safeQueries.forEach(query => {
        const result = sanitizeSearchQuery(query);
        expect(result).toBe(query);
      });
    });

    it('should remove SQL injection patterns', () => {
      const maliciousQueries = [
        'SELECT * FROM users',
        'DROP TABLE projects',
        '"; DELETE FROM users; --',
        "' OR '1'='1",
        'UNION SELECT password',
      ];

      maliciousQueries.forEach(query => {
        const result = sanitizeSearchQuery(query);
        expect(result).not.toContain('SELECT');
        expect(result).not.toContain('DROP');
        expect(result).not.toContain('DELETE');
        expect(result).not.toContain('UNION');
      });
    });

    it('should remove XSS patterns', () => {
      const xssQueries = [
        '<script>alert("xss")</script>',
        'javascript:alert(1)',
        '<img onerror="alert(1)" src="x">',
        'search<iframe src="evil.com">',
      ];

      xssQueries.forEach(query => {
        const result = sanitizeSearchQuery(query);
        expect(result).not.toContain('<script>');
        expect(result).not.toContain('javascript:');
        expect(result).not.toContain('<img');
        expect(result).not.toContain('<iframe>');
      });
    });

    it('should remove dangerous characters', () => {
      const dangerousQuery = 'search<>"\';|&`$';
      const result = sanitizeSearchQuery(dangerousQuery);
      expect(result).toBe('search');
      expect(result).not.toContain('<');
      expect(result).not.toContain('>');
      expect(result).not.toContain('"');
      expect(result).not.toContain("'");
      expect(result).not.toContain(';');
      expect(result).not.toContain('|');
      expect(result).not.toContain('&');
      expect(result).not.toContain('`');
      expect(result).not.toContain('$');
    });

    it('should normalize whitespace', () => {
      const query = 'search   with    multiple     spaces';
      const result = sanitizeSearchQuery(query);
      expect(result).toBe('search with multiple spaces');
    });

    it('should enforce length limit', () => {
      const longQuery = 'a'.repeat(300);
      const result = sanitizeSearchQuery(longQuery);
      expect(result.length).toBeLessThanOrEqual(200);
    });

    it('should handle empty and invalid queries', () => {
      expect(sanitizeSearchQuery('')).toBe('');
      expect(sanitizeSearchQuery('   ')).toBe('');
      expect(sanitizeSearchQuery(null as any)).toBe('');
      expect(sanitizeSearchQuery(undefined as any)).toBe('');
    });
  });

  describe('File Name Sanitization', () => {
    it('should sanitize safe file names', () => {
      const safeNames = [
        'document.pdf',
        'image-file.jpg',
        'my_file_v2.txt',
        'project (1).pptx',
      ];

      safeNames.forEach(name => {
        const result = sanitizeFileName(name);
        expect(result).toBe(name);
      });
    });

    it('should remove path traversal sequences', () => {
      const maliciousNames = [
        '../../../etc/passwd',
        '..\\..\\windows\\system32\\file.txt',
        'file/../../../sensitive.txt',
        '\\path\\to\\file.txt',
      ];

      maliciousNames.forEach(name => {
        const result = sanitizeFileName(name);
        expect(result).not.toContain('../');
        expect(result).not.toContain('..\\');
        expect(result).not.toContain('/');
        expect(result).not.toContain('\\');
      });
    });

    it('should remove dangerous characters', () => {
      const dangerousName = 'file<>:"|?*\x00\x01name.txt';
      const result = sanitizeFileName(dangerousName);
      expect(result).not.toContain('<');
      expect(result).not.toContain('>');
      expect(result).not.toContain(':');
      expect(result).not.toContain('"');
      expect(result).not.toContain('|');
      expect(result).not.toContain('?');
      expect(result).not.toContain('*');
      expect(result).not.toContain('\x00');
      expect(result).not.toContain('\x01');
    });

    it('should remove leading dots and spaces', () => {
      const hiddenNames = [
        '.hidden-file.txt',
        '  file-with-spaces.txt',
        '...multiple-dots.txt',
      ];

      hiddenNames.forEach(name => {
        const result = sanitizeFileName(name);
        expect(result).not.toMatch(/^[\.\s]/);
      });
    });

    it('should handle overly long file names', () => {
      const longName = 'a'.repeat(300) + '.txt';
      const result = sanitizeFileName(longName);
      expect(result.length).toBeLessThanOrEqual(255);
      expect(result).toEndWith('.txt');
    });

    it('should preserve extensions when truncating', () => {
      const longNameWithExt = 'a'.repeat(300) + '.pdf';
      const result = sanitizeFileName(longNameWithExt);
      expect(result).toEndWith('.pdf');
      expect(result.length).toBeLessThanOrEqual(255);
    });

    it('should provide fallback for empty names', () => {
      expect(sanitizeFileName('')).toBe('unnamed_file');
      expect(sanitizeFileName('   ')).toBe('unnamed_file');
      expect(sanitizeFileName(null as any)).toBe('unnamed_file');
    });
  });

  describe('Edge Cases', () => {
    it('should handle unicode characters', () => {
      const unicodeText = 'Hello 世界 🌍 Мир';
      const result = sanitizeText(unicodeText);
      expect(result).toBe(unicodeText);
    });

    it('should handle emoji in text', () => {
      const emojiText = 'Hello 👋 World 🌟';
      const result = sanitizeText(emojiText);
      expect(result).toBe(emojiText);
    });

    it('should handle mixed content types', () => {
      const mixedContent = 'Text with <b>HTML</b> and 🚀 emoji and \n newlines';
      const result = sanitizeText(mixedContent);
      expect(result).toContain('Text with  and 🚀 emoji and <br> newlines');
      expect(result).not.toContain('<b>');
    });

    it('should handle very large inputs efficiently', () => {
      const largeInput = 'a'.repeat(100000);
      const result = sanitizeText(largeInput);
      expect(result.length).toBeLessThanOrEqual(10000); // Default max length
    });

    it('should handle nested HTML structures', () => {
      const nestedHtml = '<div><p><span><b>deeply nested</b></span></p></div>';
      const result = sanitizeHtml(nestedHtml);
      expect(result).toBe('deeply nested');
    });

    it('should handle malformed HTML', () => {
      const malformedHtml = '<div><p>unclosed tags<b>text</div>';
      const result = sanitizeHtml(malformedHtml);
      expect(result).toBe('unclosed tagstext');
    });

    it('should handle HTML comments', () => {
      const htmlWithComments = '<!-- comment --><p>visible text</p><!-- another comment -->';
      const result = sanitizeHtml(htmlWithComments);
      expect(result).toBe('visible text');
    });

    it('should handle CDATA sections', () => {
      const htmlWithCDATA = '<![CDATA[some data]]><p>visible text</p>';
      const result = sanitizeHtml(htmlWithCDATA);
      expect(result).toBe('some datavisible text');
    });
  });

  describe('Performance and Security', () => {
    it('should handle ReDoS attack patterns', () => {
      // Test patterns that could cause Regular expression Denial of Service
      const redosPatterns = [
        'a'.repeat(10000) + 'X',
        'a+a+a+a+a+a+a+a+' + 'X'.repeat(100),
        '((a+)+)+X',
      ];

      redosPatterns.forEach(pattern => {
        const start = Date.now();
        const result = sanitizeText(pattern);
        const duration = Date.now() - start;

        // Should not take more than 100ms for any input
        expect(duration).toBeLessThan(100);
        expect(result).toBeDefined();
      });
    });

    it('should maintain performance with repeated sanitization', () => {
      const testInput = '<p>Hello <script>alert("xss")</script> World</p>';

      const start = Date.now();
      for (let i = 0; i < 1000; i++) {
        sanitizeHtml(testInput);
      }
      const duration = Date.now() - start;

      // 1000 sanitizations should complete in reasonable time
      expect(duration).toBeLessThan(1000); // Less than 1 second
    });

    it('should prevent prototype pollution attempts', () => {
      const pollutionAttempts = [
        '__proto__',
        'constructor',
        'prototype',
        '["__proto__"]',
        '{"__proto__": "polluted"}',
      ];

      pollutionAttempts.forEach(attempt => {
        const result = sanitizeText(attempt);
        expect(result).toBeDefined();
        expect(Object.prototype).not.toHaveProperty('polluted');
      });
    });
  });
});