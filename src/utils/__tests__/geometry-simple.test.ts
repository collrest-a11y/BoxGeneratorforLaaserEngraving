/**
 * Simple tests for geometry utility classes
 */

import { describe, it, expect } from 'vitest';
import { Point, Vector, PolygonGeometry } from '../geometry';

describe('Point class', () => {
  it('should create point from coordinates', () => {
    const point = new Point(10, 20);
    expect(point.x).toBe(10);
    expect(point.y).toBe(20);
  });

  it('should calculate distance between points', () => {
    const point1 = new Point(0, 0);
    const point2 = new Point(3, 4);
    const distance = point1.distanceTo(point2);
    expect(distance).toBe(5); // 3-4-5 triangle
  });

  it('should add vector to point', () => {
    const point = new Point(10, 20);
    const vector = { x: 5, y: -3 };
    const result = point.add(vector);
    expect(result.x).toBe(15);
    expect(result.y).toBe(17);
  });
});

describe('Vector class', () => {
  it('should create vector from coordinates', () => {
    const vector = new Vector(3, 4);
    expect(vector.x).toBe(3);
    expect(vector.y).toBe(4);
  });

  it('should calculate vector length', () => {
    const vector = new Vector(3, 4);
    expect(vector.length()).toBe(5);
  });

  it('should normalize vector', () => {
    const vector = new Vector(3, 4);
    const normalized = vector.normalize();
    expect(normalized.length()).toBeCloseTo(1, 6);
  });
});

describe('PolygonGeometry class', () => {
  it('should create rectangle polygon', () => {
    const polygon = PolygonGeometry.rectangle({ x: 0, y: 0 }, 10, 20);
    expect(polygon.points.length).toBe(4);
    expect(polygon.area()).toBe(200);
  });

  it('should calculate polygon perimeter', () => {
    const polygon = PolygonGeometry.rectangle({ x: 0, y: 0 }, 10, 5);
    expect(polygon.perimeter()).toBe(30); // 2*(10+5)
  });
});