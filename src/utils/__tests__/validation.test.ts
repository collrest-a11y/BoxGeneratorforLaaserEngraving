import { validateBoxParams, hasValidationErrors, getFieldErrors } from '../validation';
import type { BoxParams } from '@/types/boxParams';

// Helper function to create a valid BoxParams object
const createValidBoxParams = (): BoxParams => ({
  id: 'test-id',
  name: 'Test Box',
  dimensions: {
    width: 100,
    height: 100,
    depth: 100,
    unit: 'mm',
  },
  material: {
    thickness: 3,
    type: 'plywood',
    kerf: 0.1,
  },
  joints: {
    type: 'finger',
    fingerWidth: 10,
  },
  lid: {
    type: 'removable',
  },
  engravings: [],
  exportFormat: 'svg',
  createdAt: new Date(),
  updatedAt: new Date(),
});

describe('Box Parameters Validation', () => {
  describe('validateBoxParams', () => {
    test('validates correct parameters', () => {
      const params = createValidBoxParams();
      const result = validateBoxParams(params);

      expect(result.isValid).toBe(true);
      expect(result.errors).toHaveLength(0);
    });

    test('detects dimension errors', () => {
      const params = createValidBoxParams();
      params.dimensions.width = 0; // Too small
      params.dimensions.height = 20000; // Too large

      const result = validateBoxParams(params);

      expect(result.isValid).toBe(false);
      expect(result.errors).toHaveLength(2);
      expect(result.errors[0].field).toBe('dimensions.width');
      expect(result.errors[0].code).toBe('DIMENSION_TOO_SMALL');
      expect(result.errors[1].field).toBe('dimensions.height');
      expect(result.errors[1].code).toBe('DIMENSION_TOO_LARGE');
    });

    test('detects material thickness errors', () => {
      const params = createValidBoxParams();
      params.material.thickness = 0; // Too thin

      const result = validateBoxParams(params);

      expect(result.isValid).toBe(false);
      expect(result.errors.some(e => e.code === 'THICKNESS_TOO_SMALL')).toBe(true);
    });

    test('detects kerf errors', () => {
      const params = createValidBoxParams();
      params.material.kerf = -1; // Negative kerf

      const result = validateBoxParams(params);

      expect(result.isValid).toBe(false);
      expect(result.errors.some(e => e.code === 'KERF_TOO_SMALL')).toBe(true);
    });

    test('detects finger joint errors', () => {
      const params = createValidBoxParams();
      params.joints.type = 'finger';
      params.joints.fingerWidth = 0; // Too small

      const result = validateBoxParams(params);

      expect(result.isValid).toBe(false);
      expect(result.errors.some(e => e.code === 'FINGER_WIDTH_TOO_SMALL')).toBe(true);
    });

    test('detects tab joint errors', () => {
      const params = createValidBoxParams();
      params.joints.type = 'tab';
      params.joints.tabWidth = 0; // Too small
      params.joints.tabHeight = 0; // Too small

      const result = validateBoxParams(params);

      expect(result.isValid).toBe(false);
      expect(result.errors.some(e => e.code === 'TAB_WIDTH_TOO_SMALL')).toBe(true);
      expect(result.errors.some(e => e.code === 'TAB_HEIGHT_TOO_SMALL')).toBe(true);
    });

    test('detects engraving depth errors', () => {
      const params = createValidBoxParams();
      params.engravings = [{
        id: 'engraving-1',
        position: { x: 10, y: 10 },
        size: { width: 20, height: 20 },
        face: 'top',
        depth: 0, // Too shallow
      }];

      const result = validateBoxParams(params);

      expect(result.isValid).toBe(false);
      expect(result.errors.some(e => e.code === 'ENGRAVING_TOO_SHALLOW')).toBe(true);
    });

    test('generates warnings for unusual aspect ratios', () => {
      const params = createValidBoxParams();
      params.dimensions.width = 1000; // Very wide compared to height
      params.dimensions.height = 10;

      const result = validateBoxParams(params);

      expect(result.warnings.length).toBeGreaterThan(0);
      expect(result.warnings.some(w => w.includes('aspect ratio'))).toBe(true);
    });

    test('generates warnings for material-specific issues', () => {
      const params = createValidBoxParams();
      params.material.type = 'acrylic';
      params.material.thickness = 1; // Thin acrylic

      const result = validateBoxParams(params);

      expect(result.warnings.some(w => w.includes('acrylic'))).toBe(true);
    });

    test('generates warnings for living hinges with acrylic', () => {
      const params = createValidBoxParams();
      params.lid.type = 'hinged';
      params.lid.hingeType = 'living';
      params.material.type = 'acrylic';

      const result = validateBoxParams(params);

      expect(result.warnings.some(w => w.includes('Living hinges in acrylic'))).toBe(true);
    });

    test('handles different units correctly', () => {
      const params = createValidBoxParams();
      params.dimensions.unit = 'in';
      params.dimensions.width = 0.001; // Very small in inches

      const result = validateBoxParams(params);

      expect(result.isValid).toBe(false);
      expect(result.errors.some(e => e.code === 'DIMENSION_TOO_SMALL')).toBe(true);
    });
  });

  describe('hasValidationErrors', () => {
    test('returns true for invalid parameters', () => {
      const params = createValidBoxParams();
      params.dimensions.width = 0; // Invalid

      expect(hasValidationErrors(params)).toBe(true);
    });

    test('returns false for valid parameters', () => {
      const params = createValidBoxParams();

      expect(hasValidationErrors(params)).toBe(false);
    });
  });

  describe('getFieldErrors', () => {
    test('returns errors for specific field', () => {
      const params = createValidBoxParams();
      params.dimensions.width = 0; // Invalid
      params.dimensions.height = 0; // Invalid

      const widthErrors = getFieldErrors(params, 'dimensions.width');
      const heightErrors = getFieldErrors(params, 'dimensions.height');

      expect(widthErrors).toHaveLength(1);
      expect(heightErrors).toHaveLength(1);
      expect(widthErrors[0].field).toBe('dimensions.width');
      expect(heightErrors[0].field).toBe('dimensions.height');
    });

    test('returns empty array for valid field', () => {
      const params = createValidBoxParams();

      const errors = getFieldErrors(params, 'dimensions.width');

      expect(errors).toHaveLength(0);
    });
  });

  describe('Cross-validation', () => {
    test('warns when finger joints are too large for box dimensions', () => {
      const params = createValidBoxParams();
      params.dimensions.width = 20; // Small box
      params.joints.type = 'finger';
      params.joints.fingerWidth = 15; // Large fingers

      const result = validateBoxParams(params);

      expect(result.warnings.some(w => w.includes('too large for the smallest box dimension'))).toBe(true);
    });

    test('warns when material thickness is large relative to dimensions', () => {
      const params = createValidBoxParams();
      params.dimensions.width = 10; // Small box
      params.material.thickness = 5; // Thick material

      const result = validateBoxParams(params);

      expect(result.warnings.some(w => w.includes('large relative to box dimensions'))).toBe(true);
    });

    test('warns when kerf is large relative to material thickness', () => {
      const params = createValidBoxParams();
      params.material.thickness = 2;
      params.material.kerf = 1.5; // Large kerf

      const result = validateBoxParams(params);

      expect(result.warnings.some(w => w.includes('very large relative to material thickness'))).toBe(true);
    });

    test('warns when engraving is deep relative to material', () => {
      const params = createValidBoxParams();
      params.material.thickness = 3;
      params.engravings = [{
        id: 'engraving-1',
        position: { x: 10, y: 10 },
        size: { width: 20, height: 20 },
        face: 'top',
        depth: 2.5, // Very deep
      }];

      const result = validateBoxParams(params);

      expect(result.warnings.some(w => w.includes('very deep relative to material thickness'))).toBe(true);
    });
  });
});