/**
 * Comprehensive tests for geometry utility classes
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { Point, Vector, PolygonGeometry, GeometryRenderer, MaterialGeometryUtils } from '../geometry';
import type { MaterialGeometry } from '@/types/geometry';

describe('Point class', () => {
  it('should create point from coordinates', () => {
    const point = new Point(10, 20);
    expect(point.x).toBe(10);
    expect(point.y).toBe(20);
  });

  it('should create point from Point2D object', () => {
    const point = Point.from({ x: 5, y: 15 });
    expect(point.x).toBe(5);
    expect(point.y).toBe(15);
  });

  it('should create zero point', () => {
    const point = Point.zero();
    expect(point.x).toBe(0);
    expect(point.y).toBe(0);
  });

  it('should add vector to point', () => {
    const point = new Point(10, 20);
    const vector = { x: 5, y: -3 };
    const result = point.add(vector);

    expect(result.x).toBe(15);
    expect(result.y).toBe(17);
  });

  it('should subtract points to get vector', () => {
    const point1 = new Point(10, 20);
    const point2 = new Point(3, 15);
    const result = point1.subtract(point2);

    expect(result.x).toBe(7);
    expect(result.y).toBe(5);
  });

  it('should calculate distance between points', () => {
    const point1 = new Point(0, 0);
    const point2 = new Point(3, 4);
    const distance = point1.distanceTo(point2);

    expect(distance).toBe(5); // 3-4-5 triangle
  });

  it('should rotate point around origin', () => {
    const point = new Point(1, 0);
    const rotated = point.rotate(90);

    expect(rotated.x).toBeCloseTo(0, 6);
    expect(rotated.y).toBeCloseTo(1, 6);
  });

  it('should rotate point around another point', () => {
    const point = new Point(2, 1);
    const center = new Point(1, 1);
    const rotated = point.rotateAround(center, 90);

    expect(rotated.x).toBeCloseTo(1, 6);
    expect(rotated.y).toBeCloseTo(2, 6);
  });

  it('should scale point from origin', () => {
    const point = new Point(3, 4);
    const scaled = point.scale(2);

    expect(scaled.x).toBe(6);
    expect(scaled.y).toBe(8);
  });

  it('should check equality with tolerance', () => {
    const point1 = new Point(1.0000001, 2.0000001);
    const point2 = new Point(1, 2);

    expect(point1.equals(point2, 0.001)).toBe(true);
    expect(point1.equals(point2, 0.0000001)).toBe(false);
  });

  it('should round coordinates to specified precision', () => {
    const point = new Point(1.23456789, 2.87654321);
    const rounded = point.round(3);

    expect(rounded.x).toBe(1.235);
    expect(rounded.y).toBe(2.877);
  });
});

describe('Vector class', () => {
  it('should create vector from coordinates', () => {
    const vector = new Vector(3, 4);
    expect(vector.x).toBe(3);
    expect(vector.y).toBe(4);
  });

  it('should create vector from two points', () => {
    const from = { x: 1, y: 2 };
    const to = { x: 4, y: 6 };
    const vector = Vector.fromPoints(from, to);

    expect(vector.x).toBe(3);
    expect(vector.y).toBe(4);
  });

  it('should create unit vector from angle', () => {
    const vector = Vector.fromAngle(90);

    expect(vector.x).toBeCloseTo(0, 6);
    expect(vector.y).toBeCloseTo(1, 6);
  });

  it('should calculate vector length', () => {
    const vector = new Vector(3, 4);
    expect(vector.length()).toBe(5);
  });

  it('should normalize vector', () => {
    const vector = new Vector(3, 4);
    const normalized = vector.normalize();

    expect(normalized.length()).toBeCloseTo(1, 6);
    expect(normalized.x).toBeCloseTo(0.6, 6);
    expect(normalized.y).toBeCloseTo(0.8, 6);
  });

  it('should calculate dot product', () => {
    const vector1 = new Vector(2, 3);
    const vector2 = new Vector(4, 5);
    const dot = vector1.dot(vector2);

    expect(dot).toBe(23); // 2*4 + 3*5
  });

  it('should calculate cross product', () => {
    const vector1 = new Vector(2, 3);
    const vector2 = new Vector(4, 5);
    const cross = vector1.cross(vector2);

    expect(cross).toBe(-2); // 2*5 - 3*4
  });

  it('should get vector angle', () => {
    const vector = new Vector(1, 1);
    const angle = vector.angle();

    expect(angle).toBeCloseTo(45, 6);
  });

  it('should get perpendicular vector', () => {
    const vector = new Vector(3, 4);
    const perp = vector.perpendicular();

    expect(perp.x).toBe(-4);
    expect(perp.y).toBe(3);
    expect(vector.dot(perp)).toBe(0); // Should be perpendicular
  });
});

describe('PolygonGeometry class', () => {
  it('should create polygon from points', () => {
    const points = [
      new Point(0, 0),
      new Point(10, 0),
      new Point(10, 10),
      new Point(0, 10),
    ];
    const polygon = new PolygonGeometry(points);

    expect(polygon.points.length).toBe(4);
  });

  it('should create rectangle polygon', () => {
    const polygon = PolygonGeometry.rectangle({ x: 0, y: 0 }, 10, 20);

    expect(polygon.points.length).toBe(4);
    expect(polygon.area()).toBe(200);
  });

  it('should create regular polygon', () => {
    const polygon = PolygonGeometry.regular(6, 10); // Hexagon

    expect(polygon.points.length).toBe(6);
    // Hexagon area = 3√3/2 * r² ≈ 2.598 * r²
    expect(polygon.area()).toBeCloseTo(259.8, 1);
  });

  it('should calculate polygon area using shoelace formula', () => {
    const polygon = PolygonGeometry.rectangle({ x: 0, y: 0 }, 10, 5);
    expect(polygon.area()).toBe(50);
  });

  it('should calculate polygon perimeter', () => {
    const polygon = PolygonGeometry.rectangle({ x: 0, y: 0 }, 10, 5);
    expect(polygon.perimeter()).toBe(30); // 2*(10+5)
  });

  it('should get bounding rectangle', () => {
    const polygon = PolygonGeometry.rectangle({ x: 5, y: 3 }, 10, 8);
    const bounds = polygon.getBounds();

    expect(bounds.topLeft.x).toBe(5);
    expect(bounds.topLeft.y).toBe(3);
    expect(bounds.width).toBe(10);
    expect(bounds.height).toBe(8);
  });

  it('should check if point is inside polygon', () => {
    const polygon = PolygonGeometry.rectangle({ x: 0, y: 0 }, 10, 10);

    expect(polygon.containsPoint({ x: 5, y: 5 })).toBe(true);
    expect(polygon.containsPoint({ x: 15, y: 5 })).toBe(false);
    expect(polygon.containsPoint({ x: 0, y: 0 })).toBe(true); // Edge case
  });

  it('should offset polygon for kerf compensation', () => {
    const polygon = PolygonGeometry.rectangle({ x: 0, y: 0 }, 10, 10);
    const offset = polygon.offset(-1); // Inward offset

    // Should create smaller rectangle
    const offsetArea = offset.area();
    expect(offsetArea).toBeLessThan(polygon.area());
    expect(offsetArea).toBeCloseTo(64, 1); // (10-2)*(10-2) = 64
  });
});

describe('GeometryRenderer class', () => {
  let renderer: GeometryRenderer;

  beforeEach(() => {
    renderer = new GeometryRenderer();
  });

  it('should initialize at origin', () => {
    const position = renderer.getPosition();
    expect(position.x).toBe(0);
    expect(position.y).toBe(0);
    expect(renderer.getAngle()).toBe(0);
  });

  it('should move to absolute position', () => {
    renderer.moveTo({ x: 10, y: 20 });
    const position = renderer.getPosition();

    expect(position.x).toBe(10);
    expect(position.y).toBe(20);
  });

  it('should move by relative vector', () => {
    renderer.moveTo({ x: 5, y: 5 });
    renderer.moveBy({ x: 3, y: -2 });
    const position = renderer.getPosition();

    expect(position.x).toBe(8);
    expect(position.y).toBe(3);
  });

  it('should set and get angle', () => {
    renderer.setAngle(45);
    expect(renderer.getAngle()).toBe(45);

    renderer.rotate(30);
    expect(renderer.getAngle()).toBe(75);
  });

  it('should move forward in current direction', () => {
    renderer.setAngle(90); // Point up
    renderer.forward(10);
    const position = renderer.getPosition();

    expect(position.x).toBeCloseTo(0, 6);
    expect(position.y).toBeCloseTo(10, 6);
  });

  it('should save and restore transform state', () => {
    renderer.moveTo({ x: 10, y: 20 });
    renderer.setAngle(45);

    renderer.save();
    renderer.moveTo({ x: 100, y: 200 });
    renderer.setAngle(180);

    renderer.restore();

    const position = renderer.getPosition();
    expect(position.x).toBe(10);
    expect(position.y).toBe(20);
    expect(renderer.getAngle()).toBe(45);
  });

  it('should handle sharp corners', () => {
    const initialPosition = renderer.getPosition();
    const initialAngle = renderer.getAngle();

    renderer.corner(90); // 90-degree turn

    expect(renderer.getAngle()).toBe(initialAngle + 90);
    // Position should not change for sharp corner with 0 radius
    const newPosition = renderer.getPosition();
    expect(newPosition.x).toBeCloseTo(initialPosition.x, 6);
    expect(newPosition.y).toBeCloseTo(initialPosition.y, 6);
  });
});

describe('MaterialGeometryUtils', () => {
  const testMaterial: MaterialGeometry = {
    thickness: 3,
    kerf: 0.2,
    burn: 0.1,
    minFeatureSize: 1.0,
  };

  it('should apply kerf compensation to polygon', () => {
    const polygon = PolygonGeometry.rectangle({ x: 0, y: 0 }, 10, 10);
    const result = MaterialGeometryUtils.applyKerfCompensation(polygon, testMaterial, true);

    expect(result.success).toBe(true);
    expect(result.data).toBeDefined();

    // Inward compensation should make polygon smaller
    const originalArea = polygon.area();
    const compensatedArea = result.data!.area();
    expect(compensatedArea).toBeLessThan(originalArea);
  });

  it('should validate feature size against material constraints', () => {
    const validResult = MaterialGeometryUtils.validateFeatureSize(2.0, testMaterial);
    expect(validResult.success).toBe(true);

    const invalidResult = MaterialGeometryUtils.validateFeatureSize(0.5, testMaterial);
    expect(invalidResult.success).toBe(false);
    expect(invalidResult.error?.code).toBe('FEATURE_TOO_SMALL');
  });

  it('should calculate kerf compensation correctly', () => {
    const compensation = MaterialGeometryUtils.calculateKerfCompensation(3, 0.2);
    expect(compensation).toBe(0.1); // Half of kerf width
  });

  it('should validate feature size with warnings', () => {
    const result = MaterialGeometryUtils.validateFeatureSize(1.2, testMaterial);
    expect(result.success).toBe(true);
    expect(result.warnings.length).toBeGreaterThan(0); // Should warn about size relative to thickness
  });
});

describe('Edge cases and error handling', () => {
  it('should handle zero-length vectors', () => {
    const vector = new Vector(0, 0);
    const normalized = vector.normalize();

    expect(normalized.x).toBe(0);
    expect(normalized.y).toBe(0);
  });

  it('should handle empty polygon', () => {
    const polygon = new PolygonGeometry([]);
    expect(polygon.area()).toBe(0);
    expect(polygon.perimeter()).toBe(0);
  });

  it('should handle polygon with insufficient points', () => {
    const polygon = new PolygonGeometry([new Point(0, 0), new Point(1, 1)]);
    expect(polygon.area()).toBe(0);
    expect(polygon.containsPoint({ x: 0.5, y: 0.5 })).toBe(false);
  });

  it('should handle extreme offset values', () => {
    const polygon = PolygonGeometry.rectangle({ x: 0, y: 0 }, 2, 2);
    const result = polygon.offset(-5); // Offset larger than polygon

    // Should handle gracefully, though result may be degenerate
    expect(result).toBeDefined();
  });

  const testMaterial: MaterialGeometry = {
    thickness: 3,
    kerf: 0.2,
    burn: 0.1,
    minFeatureSize: 1.0,
  };

  it('should handle kerf compensation on invalid polygons', () => {
    const invalidPolygon = PolygonGeometry.fromPoints([
      { x: 0, y: 0 },
      { x: 1, y: 0 }, // Only 2 points
    ]);

    const result = MaterialGeometryUtils.applyKerfCompensation(invalidPolygon, testMaterial);
    expect(result.success).toBe(false);
    expect(result.error?.code).toBe('INSUFFICIENT_POINTS');
  });
});