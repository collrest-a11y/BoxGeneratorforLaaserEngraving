/**
 * Comprehensive tests for security validation
 */

import { describe, it, expect, beforeEach } from '@jest/globals';
import {
  validateInput,
  emailSchema,
  passwordSchema,
  urlSchema,
  fileNameSchema,
  boxDimensionsSchema,
  userRegistrationSchema,
  projectSchema,
  searchSchema,
} from '../validation';

describe('Security Validation', () => {
  describe('Email Schema', () => {
    it('should validate correct email addresses', () => {
      const validEmails = [
        'user@example.com',
        'test.user+tag@domain.co.uk',
        'user123@test-domain.com',
      ];

      validEmails.forEach(email => {
        const result = validateInput(emailSchema, email);
        expect(result.isValid).toBe(true);
        expect(result.errors).toHaveLength(0);
        expect(result.sanitizedValue).toBe(email.toLowerCase().trim());
      });
    });

    it('should reject invalid email addresses', () => {
      const invalidEmails = [
        'invalid-email',
        '@domain.com',
        'user@',
        'user space@domain.com',
        'user@domain',
        'a'.repeat(250) + '@domain.com', // Too long
      ];

      invalidEmails.forEach(email => {
        const result = validateInput(emailSchema, email);
        expect(result.isValid).toBe(false);
        expect(result.errors.length).toBeGreaterThan(0);
      });
    });

    it('should sanitize email input', () => {
      const result = validateInput(emailSchema, '  USER@EXAMPLE.COM  ');
      expect(result.isValid).toBe(true);
      expect(result.sanitizedValue).toBe('user@example.com');
    });

    it('should detect suspicious patterns in emails', () => {
      const suspiciousEmails = [
        'user+<script>alert(1)</script>@domain.com',
        'user+javascript:void(0)@domain.com',
        'user+SELECT*FROM@domain.com',
      ];

      suspiciousEmails.forEach(email => {
        const result = validateInput(emailSchema, email);
        expect(result.isValid).toBe(false);
        expect(result.errors.some(err => err.includes('dangerous content'))).toBe(true);
      });
    });
  });

  describe('Password Schema', () => {
    it('should validate strong passwords', () => {
      const strongPasswords = [
        'StrongPass123!',
        'MySecure$Password1',
        'Complex#Pass99',
      ];

      strongPasswords.forEach(password => {
        const result = validateInput(passwordSchema, password);
        expect(result.isValid).toBe(true);
        expect(result.errors).toHaveLength(0);
      });
    });

    it('should reject weak passwords', () => {
      const weakPasswords = [
        'weak', // Too short
        'password', // No uppercase, no number, no special char
        'PASSWORD', // No lowercase, no number, no special char
        '12345678', // No letters, no special char
        '!@#$%^&*', // No letters, no numbers
        'WeakPass', // No numbers, no special char
      ];

      weakPasswords.forEach(password => {
        const result = validateInput(passwordSchema, password);
        expect(result.isValid).toBe(false);
        expect(result.errors.length).toBeGreaterThan(0);
      });
    });

    it('should reject overly long passwords', () => {
      const longPassword = 'a'.repeat(200) + 'A1!';
      const result = validateInput(passwordSchema, longPassword);
      expect(result.isValid).toBe(false);
      expect(result.errors.some(err => err.includes('128 characters'))).toBe(true);
    });
  });

  describe('URL Schema', () => {
    it('should validate safe URLs', () => {
      const safeUrls = [
        'https://example.com',
        'https://subdomain.example.com/path',
        'http://localhost:3000', // Allowed in development
        'ftp://files.example.com',
        'ftps://secure.files.com',
      ];

      safeUrls.forEach(url => {
        const result = validateInput(urlSchema, url);
        expect(result.isValid).toBe(true);
        expect(result.errors).toHaveLength(0);
      });
    });

    it('should reject dangerous URLs', () => {
      const dangerousUrls = [
        'javascript:alert("xss")',
        'data:text/html,<script>alert(1)</script>',
        'vbscript:msgbox("test")',
        'file:///etc/passwd',
      ];

      dangerousUrls.forEach(url => {
        const result = validateInput(urlSchema, url);
        expect(result.isValid).toBe(false);
        expect(result.errors.some(err => err.includes('not allowed'))).toBe(true);
      });
    });

    it('should handle malformed URLs', () => {
      const malformedUrls = [
        'not-a-url',
        'http://',
        'https://',
        'ftp:///',
      ];

      malformedUrls.forEach(url => {
        const result = validateInput(urlSchema, url);
        expect(result.isValid).toBe(false);
        expect(result.errors.some(err => err.includes('Invalid URL'))).toBe(true);
      });
    });
  });

  describe('File Name Schema', () => {
    it('should validate safe file names', () => {
      const safeNames = [
        'document.pdf',
        'image-file.jpg',
        'my_file_v2.txt',
        'presentation (1).pptx',
      ];

      safeNames.forEach(name => {
        const result = validateInput(fileNameSchema, name);
        expect(result.isValid).toBe(true);
        expect(result.errors).toHaveLength(0);
      });
    });

    it('should reject dangerous file names', () => {
      const dangerousNames = [
        'script.exe',
        'malware.bat',
        'virus.com',
        '../../../etc/passwd',
        'file<script>.txt',
        'CON.txt', // Reserved Windows name
        'file|pipe.txt',
      ];

      dangerousNames.forEach(name => {
        const result = validateInput(fileNameSchema, name);
        expect(result.isValid).toBe(false);
        expect(result.errors.length).toBeGreaterThan(0);
      });
    });

    it('should sanitize file names', () => {
      const result = validateInput(fileNameSchema, '  ../bad<file>name.txt  ');
      expect(result.isValid).toBe(true);
      expect(result.sanitizedValue).not.toContain('../');
      expect(result.sanitizedValue).not.toContain('<');
      expect(result.sanitizedValue).not.toContain('>');
    });
  });

  describe('Box Dimensions Schema', () => {
    it('should validate reasonable dimensions', () => {
      const validDimensions = {
        width: 10.5,
        height: 8.0,
        depth: 6.25,
        thickness: 3.2,
      };

      const result = validateInput(boxDimensionsSchema, validDimensions);
      expect(result.isValid).toBe(true);
      expect(result.errors).toHaveLength(0);
    });

    it('should reject unreasonable dimensions', () => {
      const invalidDimensions = [
        { width: -1, height: 5, depth: 5, thickness: 1 }, // Negative
        { width: 0, height: 5, depth: 5, thickness: 1 }, // Zero
        { width: 2000, height: 5, depth: 5, thickness: 1 }, // Too large
        { width: 5, height: 5, depth: 5, thickness: 0 }, // Zero thickness
        { width: 5, height: 5, depth: 5, thickness: 15 }, // Thickness too large
        { width: Infinity, height: 5, depth: 5, thickness: 1 }, // Infinite
      ];

      invalidDimensions.forEach(dimensions => {
        const result = validateInput(boxDimensionsSchema, dimensions);
        expect(result.isValid).toBe(false);
        expect(result.errors.length).toBeGreaterThan(0);
      });
    });
  });

  describe('User Registration Schema', () => {
    it('should validate complete registration data', () => {
      const validData = {
        email: 'user@example.com',
        password: 'SecurePass123!',
        confirmPassword: 'SecurePass123!',
        firstName: 'John',
        lastName: 'Doe',
        termsAccepted: true,
      };

      const result = validateInput(userRegistrationSchema, validData);
      expect(result.isValid).toBe(true);
      expect(result.errors).toHaveLength(0);
    });

    it('should reject mismatched passwords', () => {
      const invalidData = {
        email: 'user@example.com',
        password: 'SecurePass123!',
        confirmPassword: 'DifferentPass456!',
        firstName: 'John',
        lastName: 'Doe',
        termsAccepted: true,
      };

      const result = validateInput(userRegistrationSchema, invalidData);
      expect(result.isValid).toBe(false);
      expect(result.errors.some(err => err.includes('do not match'))).toBe(true);
    });

    it('should require terms acceptance', () => {
      const invalidData = {
        email: 'user@example.com',
        password: 'SecurePass123!',
        confirmPassword: 'SecurePass123!',
        firstName: 'John',
        lastName: 'Doe',
        termsAccepted: false,
      };

      const result = validateInput(userRegistrationSchema, invalidData);
      expect(result.isValid).toBe(false);
      expect(result.errors.some(err => err.includes('must be accepted'))).toBe(true);
    });

    it('should sanitize name fields', () => {
      const dataWithXSS = {
        email: 'user@example.com',
        password: 'SecurePass123!',
        confirmPassword: 'SecurePass123!',
        firstName: '<script>alert("xss")</script>John',
        lastName: 'Doe<img onerror="alert(1)">',
        termsAccepted: true,
      };

      const result = validateInput(userRegistrationSchema, dataWithXSS);
      expect(result.isValid).toBe(false); // Should fail due to suspicious patterns
      expect(result.errors.some(err => err.includes('dangerous content'))).toBe(true);
    });
  });

  describe('Project Schema', () => {
    it('should validate project data', () => {
      const validProject = {
        name: 'My Laser Project',
        description: 'A simple box design for laser cutting',
        isPublic: false,
        tags: ['box', 'laser', 'design'],
      };

      const result = validateInput(projectSchema, validProject);
      expect(result.isValid).toBe(true);
      expect(result.errors).toHaveLength(0);
    });

    it('should enforce tag limits', () => {
      const projectWithManyTags = {
        name: 'My Project',
        tags: Array.from({ length: 15 }, (_, i) => `tag${i}`),
      };

      const result = validateInput(projectSchema, projectWithManyTags);
      expect(result.isValid).toBe(false);
      expect(result.errors.some(err => err.includes('Maximum 10 tags'))).toBe(true);
    });

    it('should sanitize project content', () => {
      const projectWithXSS = {
        name: 'Project<script>alert("xss")</script>',
        description: 'Description with <img src=x onerror=alert(1)>',
        tags: ['normal', '<script>'],
      };

      const result = validateInput(projectSchema, projectWithXSS);
      expect(result.isValid).toBe(false);
      expect(result.errors.some(err => err.includes('dangerous content'))).toBe(true);
    });
  });

  describe('Search Schema', () => {
    it('should validate search queries', () => {
      const validSearch = {
        query: 'laser cutting box',
        filters: {
          material: ['wood', 'acrylic'],
          size: ['small', 'medium'],
        },
        sortBy: 'popularity' as const,
        sortOrder: 'desc' as const,
      };

      const result = validateInput(searchSchema, validSearch);
      expect(result.isValid).toBe(true);
      expect(result.errors).toHaveLength(0);
    });

    it('should reject malicious search queries', () => {
      const maliciousQueries = [
        'SELECT * FROM users',
        '"; DROP TABLE projects; --',
        '<script>alert("xss")</script>',
        'query UNION SELECT password',
      ];

      maliciousQueries.forEach(query => {
        const result = validateInput(searchSchema, { query });
        expect(result.isValid).toBe(false);
        expect(result.errors.some(err => err.includes('dangerous content'))).toBe(true);
      });
    });

    it('should limit search query length', () => {
      const longQuery = 'a'.repeat(250);
      const result = validateInput(searchSchema, { query: longQuery });
      expect(result.isValid).toBe(false);
      expect(result.errors.some(err => err.includes('200 characters'))).toBe(true);
    });
  });

  describe('Input Sanitization', () => {
    it('should remove HTML tags', () => {
      const htmlInput = '<p>Hello <b>World</b></p>';
      const result = validateInput(fileNameSchema, htmlInput);
      expect(result.sanitizedValue).not.toContain('<');
      expect(result.sanitizedValue).not.toContain('>');
    });

    it('should decode HTML entities', () => {
      const entityInput = '&lt;script&gt;alert(&quot;test&quot;)&lt;/script&gt;';
      const result = validateInput(fileNameSchema, entityInput);
      expect(result.sanitizedValue).not.toContain('&lt;');
      expect(result.sanitizedValue).not.toContain('&gt;');
    });

    it('should remove null bytes and control characters', () => {
      const maliciousInput = 'test\x00\x01\x02\x03file.txt';
      const result = validateInput(fileNameSchema, maliciousInput);
      expect(result.sanitizedValue).not.toContain('\x00');
      expect(result.sanitizedValue).not.toContain('\x01');
    });

    it('should trim whitespace', () => {
      const result = validateInput(emailSchema, '  user@example.com  ');
      expect(result.sanitizedValue).toBe('user@example.com');
    });
  });

  describe('Suspicious Pattern Detection', () => {
    const suspiciousPatterns = [
      // SQL Injection
      'SELECT * FROM users',
      'DROP TABLE',
      "'; DELETE FROM",
      'UNION SELECT',

      // XSS
      '<script>alert(1)</script>',
      'javascript:void(0)',
      'on click="alert(1)"',
      '<iframe src="evil.com">',

      // Path Traversal
      '../../../etc/passwd',
      '..\\..\\windows\\system32',

      // Command Injection
      '; rm -rf /',
      '$(malicious command)',
      '`dangerous`',

      // Protocol Injection
      'data:text/html,<script>',
      'vbscript:msgbox',

      // Template Injection
      '{{constructor.constructor("alert(1)")()}}',
      '${malicious.code}',
    ];

    suspiciousPatterns.forEach(pattern => {
      it(`should detect suspicious pattern: ${pattern.substring(0, 20)}...`, () => {
        // Test with different schemas that use string validation
        const testData = {
          firstName: pattern,
          lastName: 'Safe',
          email: 'user@example.com',
          password: 'SafePass123!',
          confirmPassword: 'SafePass123!',
          termsAccepted: true,
        };

        const result = validateInput(userRegistrationSchema, testData);
        expect(result.isValid).toBe(false);
        expect(result.errors.some(err => err.includes('dangerous content'))).toBe(true);
      });
    });
  });

  describe('Edge Cases', () => {
    it('should handle null and undefined inputs', () => {
      const result1 = validateInput(emailSchema, null);
      const result2 = validateInput(emailSchema, undefined);

      expect(result1.isValid).toBe(false);
      expect(result2.isValid).toBe(false);
    });

    it('should handle non-string inputs for string schemas', () => {
      const result = validateInput(emailSchema, 123);
      expect(result.isValid).toBe(false);
    });

    it('should handle empty strings appropriately', () => {
      const result1 = validateInput(emailSchema, '');
      const result2 = validateInput(fileNameSchema, '');

      expect(result1.isValid).toBe(false);
      expect(result2.isValid).toBe(false);
    });

    it('should handle very long inputs', () => {
      const longString = 'a'.repeat(50000);
      const result = validateInput(emailSchema, longString + '@example.com');
      expect(result.isValid).toBe(false);
    });

    it('should handle unicode and emoji', () => {
      const unicodeInput = 'user-🚀@example.com';
      const result = validateInput(emailSchema, unicodeInput);
      // This should fail due to invalid email format
      expect(result.isValid).toBe(false);
    });

    it('should handle different encodings', () => {
      const encodedInput = 'user%40example.com'; // URL encoded @
      const result = validateInput(emailSchema, encodedInput);
      expect(result.isValid).toBe(false);
    });
  });
});