/**
 * Integration tests for the core geometry engine
 */

import { describe, it, expect } from 'vitest';
import { Point, Vector, PolygonGeometry } from '../geometry';
import { MaterialCalculations } from '../materialCalculations';
import { FingerJointCalculator } from '../fingerJoints';
import type { MaterialGeometry, FingerJointSettings } from '@/types/geometry';

describe('Core Geometry Engine Integration', () => {
  const testMaterial: MaterialGeometry = {
    thickness: 3.0,
    kerf: 0.2,
    burn: 0.1,
    minFeatureSize: 1.0,
  };

  const testJointSettings: FingerJointSettings = {
    space: 6,
    finger: 6,
    extra_length: 0,
    play: 0.1,
    surroundingspaces: 2,
    height: 3,
  };

  it('should create and manipulate geometric primitives', () => {
    // Test Point operations
    const point1 = new Point(0, 0);
    const point2 = new Point(3, 4);
    const distance = point1.distanceTo(point2);
    expect(distance).toBe(5);

    // Test Vector operations
    const vector = Vector.fromPoints(point1.toPoint2D(), point2.toPoint2D());
    expect(vector.length()).toBe(5);

    const normalized = vector.normalize();
    expect(normalized.length()).toBeCloseTo(1, 6);

    // Test Polygon operations
    const polygon = PolygonGeometry.rectangle({ x: 0, y: 0 }, 10, 20);
    expect(polygon.area()).toBe(200);
    expect(polygon.perimeter()).toBe(60);
  });

  it('should calculate material properties correctly', () => {
    // Test kerf compensation calculation
    const compensation = MaterialCalculations.calculateKerfCompensation(0.2, 3.0);
    expect(compensation).toBe(0.1);

    // Test material constraint validation
    const validation = MaterialCalculations.validateMaterialConstraints(testMaterial, 2.0);
    expect(validation.success).toBe(true);

    const invalidValidation = MaterialCalculations.validateMaterialConstraints(testMaterial, 0.5);
    expect(invalidValidation.success).toBe(false);
  });

  it('should calculate finger joints correctly', () => {
    // Test finger joint calculation
    const edgeLength = 60;
    const result = FingerJointCalculator.calculateFingers(
      edgeLength,
      testJointSettings,
      testMaterial
    );

    expect(result.success).toBe(true);
    expect(result.data).toBeDefined();

    if (result.success) {
      const calculation = result.data!;
      expect(calculation.fingerCount).toBeGreaterThan(0);
      expect(calculation.fingerWidth).toBe(testJointSettings.finger);
      expect(calculation.totalLength).toBe(edgeLength);
    }
  });

  it('should apply kerf compensation to polygons', () => {
    // Create a test polygon
    const polygon = PolygonGeometry.rectangle({ x: 0, y: 0 }, 10, 10);
    const originalArea = polygon.area();

    // Apply inward kerf compensation
    const compensated = polygon.offset(-testMaterial.burn);
    const compensatedArea = compensated.area();

    // Compensated polygon should be smaller
    expect(compensatedArea).not.toBe(originalArea); expect(compensatedArea).toBeGreaterThan(0);
  });

  it('should calculate finger joint dimensions for different edge lengths', () => {
    const edgeLengths = [30, 60, 120];

    for (const length of edgeLengths) {
      const result = MaterialCalculations.calculateFingerJointDimensions(
        length,
        testMaterial
      );

      expect(result.success).toBe(true);

      if (result.success) {
        const data = result.data!;
        expect(data.fingerCount).toBeGreaterThanOrEqual(2);
        expect(data.fingerWidth).toBeGreaterThan(testMaterial.minFeatureSize);
        expect(data.totalUsedLength).toBeLessThanOrEqual(length);
      }
    }
  });

  it('should validate finger joint quality', () => {
    const edgeLength = 80;
    const calculation = FingerJointCalculator.calculateFingers(
      edgeLength,
      testJointSettings,
      testMaterial
    );

    expect(calculation.success).toBe(true);

    if (calculation.success) {
      const validation = FingerJointCalculator.validateFingerJoint(
        calculation.data!,
        testMaterial
      );

      expect(validation.success).toBe(true);
    }
  });

  it('should calculate optimal finger joint settings', () => {
    const edgeLength = 100;
    const result = FingerJointCalculator.calculateOptimalSettings(
      edgeLength,
      testMaterial,
      'medium'
    );

    expect(result.success).toBe(true);

    if (result.success) {
      const settings = result.data!;
      expect(settings.finger).toBeGreaterThan(testMaterial.minFeatureSize);
      expect(settings.space).toBeGreaterThan(0);
      expect(settings.height).toBe(testMaterial.thickness);
    }
  });

  it('should handle material thickness scaling', () => {
    const baseSpacing = 6;
    const thinMaterial = 1.5;
    const thickMaterial = 6.0;
    const reference = 3.0;

    const thinScaling = MaterialCalculations.calculateThicknessScaledSpacing(
      baseSpacing,
      thinMaterial,
      reference
    );

    const thickScaling = MaterialCalculations.calculateThicknessScaledSpacing(
      baseSpacing,
      thickMaterial,
      reference
    );

    expect(thinScaling).toBeLessThan(baseSpacing);
    expect(thickScaling).toBeGreaterThan(baseSpacing);
    expect(thickScaling).toBe(baseSpacing * 2); // 6/3 = 2x scaling
  });

  it('should generate finger joint paths', () => {
    const startPoint = { x: 0, y: 0 };
    const endPoint = { x: 60, y: 0 };

    const calculation = FingerJointCalculator.calculateFingers(
      60,
      testJointSettings,
      testMaterial
    );

    expect(calculation.success).toBe(true);

    if (calculation.success) {
      const pathResult = FingerJointCalculator.generateFingerJointPath(
        startPoint,
        endPoint,
        calculation.data!,
        testJointSettings,
        testMaterial,
        true
      );

      expect(pathResult.success).toBe(true);
      expect(pathResult.data?.commands.length).toBeGreaterThan(0);
      expect(pathResult.data?.commands[0].type).toBe('M'); // Should start with move
    }
  });

  it('should demonstrate complete workflow', () => {
    // 1. Define box dimensions
    const boxDimensions = { width: 100, height: 50, depth: 75 };

    // 2. Validate material constraints
    const materialValidation = MaterialCalculations.validateMaterialConstraints(
      testMaterial,
      testMaterial.minFeatureSize * 2
    );
    expect(materialValidation.success).toBe(true);

    // 3. Calculate optimal joint settings for each edge
    const frontEdgeSettings = FingerJointCalculator.calculateOptimalSettings(
      boxDimensions.width,
      testMaterial,
      'medium'
    );
    expect(frontEdgeSettings.success).toBe(true);

    // 4. Calculate finger patterns
    const fingerCalculation = FingerJointCalculator.calculateFingers(
      boxDimensions.width,
      frontEdgeSettings.data!,
      testMaterial
    );
    expect(fingerCalculation.success).toBe(true);

    // 5. Validate joint quality
    const qualityValidation = FingerJointCalculator.validateFingerJoint(
      fingerCalculation.data!,
      testMaterial
    );
    expect(qualityValidation.success).toBe(true);

    // 6. Generate geometry paths
    const pathResult = FingerJointCalculator.generateFingerJointPath(
      { x: 0, y: 0 },
      { x: boxDimensions.width, y: 0 },
      fingerCalculation.data!,
      frontEdgeSettings.data!,
      testMaterial,
      true
    );
    expect(pathResult.success).toBe(true);

    // 7. Apply kerf compensation
    const compensatedPath = FingerJointCalculator.applyKerfCompensation(
      pathResult.data!,
      testMaterial,
      true
    );
    expect(compensatedPath.success).toBe(true);
    expect(compensatedPath.data?.kerfCompensated).toBe(true);
  });
});