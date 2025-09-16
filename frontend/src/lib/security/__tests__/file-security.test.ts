/**
 * Comprehensive tests for file security
 */

import { describe, it, expect, beforeEach, jest } from '@jest/globals';
import { validateFile, extractFileMetadata, SecureFileUploader } from '../file-security';

// Mock File constructor for testing
class MockFile {
  name: string;
  size: number;
  type: string;
  lastModified: number;

  constructor(name: string, size: number, type: string) {
    this.name = name;
    this.size = size;
    this.type = type;
    this.lastModified = Date.now();
  }

  text(): Promise<string> {
    return Promise.resolve('mock file content');
  }
}

// Set up global File for tests
global.File = MockFile as any;
global.URL = {
  createObjectURL: jest.fn(() => 'mock-url'),
  revokeObjectURL: jest.fn(),
} as any;

describe('File Security', () => {
  describe('File Validation', () => {
    it('should validate safe image files', async () => {
      const safeFiles = [
        new MockFile('image.jpg', 1024 * 1024, 'image/jpeg'),
        new MockFile('photo.png', 2 * 1024 * 1024, 'image/png'),
        new MockFile('graphic.webp', 500 * 1024, 'image/webp'),
        new MockFile('icon.gif', 100 * 1024, 'image/gif'),
      ];

      for (const file of safeFiles) {
        const result = await validateFile(file as any);
        expect(result.isValid).toBe(true);
        expect(result.errors).toHaveLength(0);
        expect(result.file).toBe(file);
        expect(result.metadata).toBeDefined();
        expect(result.metadata?.isImage).toBe(true);
        expect(result.metadata?.isDangerous).toBe(false);
      }
    });

    it('should validate safe document files', async () => {
      const safeFiles = [
        new MockFile('document.pdf', 5 * 1024 * 1024, 'application/pdf'),
        new MockFile('readme.txt', 10 * 1024, 'text/plain'),
        new MockFile('config.json', 5 * 1024, 'application/json'),
      ];

      for (const file of safeFiles) {
        const result = await validateFile(file as any);
        expect(result.isValid).toBe(true);
        expect(result.errors).toHaveLength(0);
        expect(result.metadata?.isImage).toBe(false);
      }
    });

    it('should reject files with dangerous extensions', async () => {
      const dangerousFiles = [
        new MockFile('malware.exe', 1024, 'application/x-executable'),
        new MockFile('script.bat', 512, 'application/x-msdos-program'),
        new MockFile('virus.com', 256, 'application/x-executable'),
        new MockFile('trojan.scr', 2048, 'application/x-executable'),
        new MockFile('backdoor.vbs', 1024, 'text/vbscript'),
      ];

      for (const file of dangerousFiles) {
        const result = await validateFile(file as any);
        expect(result.isValid).toBe(false);
        expect(result.errors.length).toBeGreaterThan(0);
        expect(result.errors.some(err => err.includes('dangerous'))).toBe(true);
      }
    });

    it('should reject files with dangerous MIME types', async () => {
      const dangerousFiles = [
        new MockFile('script.txt', 1024, 'application/javascript'),
        new MockFile('file.pdf', 1024, 'application/x-shockwave-flash'),
        new MockFile('document.doc', 1024, 'application/x-msdownload'),
      ];

      for (const file of dangerousFiles) {
        const result = await validateFile(file as any);
        expect(result.isValid).toBe(false);
        expect(result.errors.some(err => err.includes('dangerous'))).toBe(true);
      }
    });

    it('should reject oversized files', async () => {
      const oversizedFiles = [
        new MockFile('huge.jpg', 20 * 1024 * 1024, 'image/jpeg'), // 20MB > 5MB limit
        new MockFile('big.png', 10 * 1024 * 1024, 'image/png'), // 10MB > 5MB limit
        new MockFile('massive.pdf', 50 * 1024 * 1024, 'application/pdf'), // 50MB > 10MB limit
      ];

      for (const file of oversizedFiles) {
        const result = await validateFile(file as any);
        expect(result.isValid).toBe(false);
        expect(result.errors.some(err => err.includes('exceeds'))).toBe(true);
      }
    });

    it('should reject empty files', async () => {
      const emptyFile = new MockFile('empty.txt', 0, 'text/plain');
      const result = await validateFile(emptyFile as any);
      expect(result.isValid).toBe(false);
      expect(result.errors.some(err => err.includes('empty'))).toBe(true);
    });

    it('should reject files with disallowed types', async () => {
      const disallowedFiles = [
        new MockFile('video.mp4', 10 * 1024 * 1024, 'video/mp4'),
        new MockFile('audio.mp3', 5 * 1024 * 1024, 'audio/mpeg'),
        new MockFile('archive.zip', 1 * 1024 * 1024, 'application/zip'),
      ];

      for (const file of disallowedFiles) {
        const result = await validateFile(file as any);
        expect(result.isValid).toBe(false);
        expect(result.errors.some(err => err.includes('not allowed'))).toBe(true);
      }
    });

    it('should detect MIME type and extension mismatches', async () => {
      const mismatchedFiles = [
        new MockFile('fake.jpg', 1024, 'application/pdf'), // PDF with JPG extension
        new MockFile('fake.txt', 1024, 'image/png'), // PNG with TXT extension
        new MockFile('fake.json', 1024, 'text/plain'), // Text with JSON extension
      ];

      for (const file of mismatchedFiles) {
        const result = await validateFile(file as any);
        expect(result.isValid).toBe(false);
        expect(result.errors.some(err => err.includes('does not match'))).toBe(true);
      }
    });
  });

  describe('File Name Validation', () => {
    it('should sanitize dangerous file names', async () => {
      const dangerousFiles = [
        new MockFile('../../../etc/passwd', 1024, 'text/plain'),
        new MockFile('file<script>.txt', 1024, 'text/plain'),
        new MockFile('file|pipe.txt', 1024, 'text/plain'),
        new MockFile('file"quote.txt', 1024, 'text/plain'),
        new MockFile('CON.txt', 1024, 'text/plain'), // Reserved Windows name
      ];

      for (const file of dangerousFiles) {
        const result = await validateFile(file as any);
        if (result.metadata) {
          expect(result.metadata.sanitizedName).not.toBe(result.metadata.originalName);
          expect(result.metadata.sanitizedName).not.toContain('../');
          expect(result.metadata.sanitizedName).not.toContain('<');
          expect(result.metadata.sanitizedName).not.toContain('|');
        }
      }
    });

    it('should reject files with multiple extensions', async () => {
      const multiExtFiles = [
        new MockFile('file.txt.exe', 1024, 'text/plain'),
        new MockFile('document.pdf.bat', 1024, 'application/pdf'),
        new MockFile('image.jpg.scr', 1024, 'image/jpeg'),
      ];

      for (const file of multiExtFiles) {
        const result = await validateFile(file as any);
        expect(result.isValid).toBe(false);
        expect(result.errors.some(err => err.includes('multiple extensions'))).toBe(true);
      }
    });

    it('should reject files with suspicious patterns in names', async () => {
      const suspiciousFiles = [
        new MockFile('${malicious}.txt', 1024, 'text/plain'),
        new MockFile('file%20encoded.txt', 1024, 'text/plain'),
        new MockFile('file&#x3C;entity&#x3E;.txt', 1024, 'text/plain'),
        new MockFile('file\\u003cscript\\u003e.txt', 1024, 'text/plain'),
      ];

      for (const file of suspiciousFiles) {
        const result = await validateFile(file as any);
        expect(result.isValid).toBe(false);
        expect(result.errors.some(err => err.includes('suspicious'))).toBe(true);
      }
    });
  });

  describe('SVG Security', () => {
    // Mock SVG file with text() method
    class MockSVGFile extends MockFile {
      private content: string;

      constructor(name: string, content: string) {
        super(name, content.length, 'image/svg+xml');
        this.content = content;
      }

      text(): Promise<string> {
        return Promise.resolve(this.content);
      }
    }

    it('should reject SVG files with script elements', async () => {
      const maliciousSVG = new MockSVGFile(
        'malicious.svg',
        '<svg><script>alert("xss")</script></svg>'
      );

      const result = await validateFile(maliciousSVG as any);
      expect(result.isValid).toBe(false);
      expect(result.errors.some(err => err.includes('script elements'))).toBe(true);
    });

    it('should reject SVG files with event handlers', async () => {
      const maliciousSVG = new MockSVGFile(
        'malicious.svg',
        '<svg><rect onclick="alert(1)" /></svg>'
      );

      const result = await validateFile(maliciousSVG as any);
      expect(result.isValid).toBe(false);
      expect(result.errors.some(err => err.includes('event handlers'))).toBe(true);
    });

    it('should reject SVG files with JavaScript URLs', async () => {
      const maliciousSVG = new MockSVGFile(
        'malicious.svg',
        '<svg><a href="javascript:alert(1)">link</a></svg>'
      );

      const result = await validateFile(maliciousSVG as any);
      expect(result.isValid).toBe(false);
      expect(result.errors.some(err => err.includes('JavaScript'))).toBe(true);
    });

    it('should reject SVG files with external references', async () => {
      const maliciousSVG = new MockSVGFile(
        'malicious.svg',
        '<svg><image href="http://evil.com/image.png" /></svg>'
      );

      const result = await validateFile(maliciousSVG as any);
      expect(result.isValid).toBe(false);
      expect(result.errors.some(err => err.includes('external references'))).toBe(true);
    });

    it('should accept clean SVG files', async () => {
      const cleanSVG = new MockSVGFile(
        'clean.svg',
        '<svg viewBox="0 0 100 100"><rect width="50" height="50" fill="blue" /></svg>'
      );

      const result = await validateFile(cleanSVG as any);
      expect(result.isValid).toBe(true);
      expect(result.errors).toHaveLength(0);
    });
  });

  describe('File Metadata Extraction', () => {
    it('should extract correct metadata', async () => {
      const file = new MockFile('test-image.jpg', 2048, 'image/jpeg');
      const metadata = await extractFileMetadata(file as any);

      expect(metadata.originalName).toBe('test-image.jpg');
      expect(metadata.sanitizedName).toBe('test-image.jpg');
      expect(metadata.size).toBe(2048);
      expect(metadata.type).toBe('image/jpeg');
      expect(metadata.extension).toBe('.jpg');
      expect(metadata.isImage).toBe(true);
      expect(metadata.isDangerous).toBe(false);
    });

    it('should identify dangerous files', async () => {
      const dangerousFile = new MockFile('malware.exe', 1024, 'application/x-executable');
      const metadata = await extractFileMetadata(dangerousFile as any);

      expect(metadata.isDangerous).toBe(true);
    });

    it('should handle files without extensions', async () => {
      const file = new MockFile('README', 1024, 'text/plain');
      const metadata = await extractFileMetadata(file as any);

      expect(metadata.extension).toBe('');
      expect(metadata.isImage).toBe(false);
    });
  });

  describe('SecureFileUploader', () => {
    let uploader: SecureFileUploader;
    let mockXHR: any;

    beforeEach(() => {
      uploader = new SecureFileUploader();

      // Mock XMLHttpRequest
      mockXHR = {
        open: jest.fn(),
        send: jest.fn(),
        setRequestHeader: jest.fn(),
        addEventListener: jest.fn(),
        upload: {
          addEventListener: jest.fn(),
        },
        abort: jest.fn(),
        status: 200,
        statusText: 'OK',
        responseText: '{"success": true}',
        getAllResponseHeaders: jest.fn(() => ''),
      };

      global.XMLHttpRequest = jest.fn(() => mockXHR);
      global.FormData = jest.fn(() => ({
        append: jest.fn(),
      }));
    });

    it('should validate file before upload', async () => {
      const dangerousFile = new MockFile('malware.exe', 1024, 'application/x-executable');

      await expect(
        uploader.uploadFile(dangerousFile as any, '/upload', undefined, 'csrf-token')
      ).rejects.toThrow('File validation failed');
    });

    it('should include CSRF token in upload', async () => {
      const validFile = new MockFile('image.jpg', 1024, 'image/jpeg');

      // Simulate successful upload
      setTimeout(() => {
        const loadHandler = mockXHR.addEventListener.mock.calls.find(
          ([event]) => event === 'load'
        )?.[1];
        if (loadHandler) loadHandler();
      }, 0);

      await uploader.uploadFile(validFile as any, '/upload', undefined, 'csrf-token');

      expect(mockXHR.setRequestHeader).toHaveBeenCalledWith('X-CSRF-Token', 'csrf-token');
    });

    it('should handle upload progress', async () => {
      const validFile = new MockFile('image.jpg', 1024, 'image/jpeg');
      const progressCallback = jest.fn();

      // Simulate progress and completion
      setTimeout(() => {
        const progressHandler = mockXHR.upload.addEventListener.mock.calls.find(
          ([event]) => event === 'progress'
        )?.[1];
        if (progressHandler) {
          progressHandler({
            lengthComputable: true,
            loaded: 512,
            total: 1024,
          });
        }

        const loadHandler = mockXHR.addEventListener.mock.calls.find(
          ([event]) => event === 'load'
        )?.[1];
        if (loadHandler) loadHandler();
      }, 0);

      await uploader.uploadFile(validFile as any, '/upload', progressCallback);

      expect(progressCallback).toHaveBeenCalledWith(
        expect.objectContaining({
          loaded: 512,
          total: 1024,
          percentage: 50,
        })
      );
    });

    it('should handle upload errors', async () => {
      const validFile = new MockFile('image.jpg', 1024, 'image/jpeg');
      mockXHR.status = 500;
      mockXHR.statusText = 'Internal Server Error';

      // Simulate error
      setTimeout(() => {
        const loadHandler = mockXHR.addEventListener.mock.calls.find(
          ([event]) => event === 'load'
        )?.[1];
        if (loadHandler) loadHandler();
      }, 0);

      await expect(
        uploader.uploadFile(validFile as any, '/upload')
      ).rejects.toThrow('Upload failed with status 500');
    });

    it('should handle network errors', async () => {
      const validFile = new MockFile('image.jpg', 1024, 'image/jpeg');

      // Simulate network error
      setTimeout(() => {
        const errorHandler = mockXHR.addEventListener.mock.calls.find(
          ([event]) => event === 'error'
        )?.[1];
        if (errorHandler) errorHandler();
      }, 0);

      await expect(
        uploader.uploadFile(validFile as any, '/upload')
      ).rejects.toThrow('Upload failed due to network error');
    });

    it('should support upload abortion', async () => {
      const validFile = new MockFile('image.jpg', 1024, 'image/jpeg');

      // Start upload
      const uploadPromise = uploader.uploadFile(validFile as any, '/upload');

      // Abort immediately
      uploader.abort();

      // Simulate abort event
      setTimeout(() => {
        const abortHandler = mockXHR.addEventListener.mock.calls.find(
          ([event]) => event === 'abort'
        )?.[1];
        if (abortHandler) abortHandler();
      }, 0);

      await expect(uploadPromise).rejects.toThrow('Upload was aborted');
      expect(mockXHR.abort).toHaveBeenCalled();
    });
  });

  describe('Edge Cases and Error Handling', () => {
    it('should handle file reading errors gracefully', async () => {
      const file = {
        name: 'error.txt',
        size: 1024,
        type: 'text/plain',
        text: () => Promise.reject(new Error('Read error')),
      };

      const result = await validateFile(file as any);
      expect(result.isValid).toBe(false);
      expect(result.errors.some(err => err.includes('validation failed'))).toBe(true);
    });

    it('should handle malformed file objects', async () => {
      const malformedFile = {
        name: null,
        size: 'invalid',
        type: undefined,
      };

      const result = await validateFile(malformedFile as any);
      expect(result.isValid).toBe(false);
    });

    it('should handle extremely long file names', async () => {
      const longName = 'a'.repeat(1000) + '.txt';
      const file = new MockFile(longName, 1024, 'text/plain');

      const metadata = await extractFileMetadata(file as any);
      expect(metadata.sanitizedName.length).toBeLessThanOrEqual(255);
    });

    it('should preserve file extensions when truncating names', async () => {
      const longName = 'a'.repeat(300) + '.pdf';
      const file = new MockFile(longName, 1024, 'application/pdf');

      const metadata = await extractFileMetadata(file as any);
      expect(metadata.sanitizedName).toEndWith('.pdf');
      expect(metadata.sanitizedName.length).toBeLessThanOrEqual(255);
    });
  });
});