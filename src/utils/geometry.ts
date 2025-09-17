/**
 * Core geometry utility classes and functions
 * Based on Boxes.py algorithms adapted for TypeScript
 */

import type {
  Point2D,
  Vector2D,
  Polygon,
  Circle,
  Rectangle,
  GeometryContext,
  TransformState,
  MaterialGeometry,
  GeometryResult,
  GeometryError,
} from '@/types/geometry';

/**
 * Point2D utility class with mathematical operations
 */
export class Point {
  constructor(public x: number, public y: number) {}

  static from(point: Point2D): Point {
    return new Point(point.x, point.y);
  }

  static zero(): Point {
    return new Point(0, 0);
  }

  static origin(): Point {
    return Point.zero();
  }

  /**
   * Add a vector to this point
   */
  add(vector: Vector2D): Point {
    return new Point(this.x + vector.x, this.y + vector.y);
  }

  /**
   * Subtract another point to get a vector
   */
  subtract(point: Point2D): Vector {
    return new Vector(this.x - point.x, this.y - point.y);
  }

  /**
   * Calculate distance to another point
   */
  distanceTo(point: Point2D): number {
    const dx = this.x - point.x;
    const dy = this.y - point.y;
    return Math.sqrt(dx * dx + dy * dy);
  }

  /**
   * Rotate point around origin by angle in degrees
   */
  rotate(angleDeg: number): Point {
    const angleRad = (angleDeg * Math.PI) / 180;
    const cos = Math.cos(angleRad);
    const sin = Math.sin(angleRad);

    return new Point(
      this.x * cos - this.y * sin,
      this.x * sin + this.y * cos
    );
  }

  /**
   * Rotate point around another point
   */
  rotateAround(center: Point2D, angleDeg: number): Point {
    const translated = this.subtract(center);
    const rotated = new Point(translated.x, translated.y).rotate(angleDeg);
    return Point.from(center).add(rotated);
  }

  /**
   * Scale point from origin
   */
  scale(factor: number): Point {
    return new Point(this.x * factor, this.y * factor);
  }

  /**
   * Check if points are equal within tolerance
   */
  equals(point: Point2D, tolerance: number = 1e-6): boolean {
    return Math.abs(this.x - point.x) < tolerance && Math.abs(this.y - point.y) < tolerance;
  }

  /**
   * Convert to plain object
   */
  toPoint2D(): Point2D {
    return { x: this.x, y: this.y };
  }

  /**
   * Round coordinates to specified precision
   */
  round(decimals: number = 3): Point {
    const factor = Math.pow(10, decimals);
    return new Point(
      Math.round(this.x * factor) / factor,
      Math.round(this.y * factor) / factor
    );
  }

  toString(): string {
    return `Point(${this.x}, ${this.y})`;
  }
}

/**
 * Vector2D utility class with mathematical operations
 */
export class Vector {
  constructor(public x: number, public y: number) {}

  static from(vector: Vector2D): Vector {
    return new Vector(vector.x, vector.y);
  }

  static zero(): Vector {
    return new Vector(0, 0);
  }

  static fromPoints(from: Point2D, to: Point2D): Vector {
    return new Vector(to.x - from.x, to.y - from.y);
  }

  /**
   * Create unit vector from angle in degrees
   */
  static fromAngle(angleDeg: number): Vector {
    const angleRad = (angleDeg * Math.PI) / 180;
    return new Vector(Math.cos(angleRad), Math.sin(angleRad));
  }

  /**
   * Add vectors
   */
  add(vector: Vector2D): Vector {
    return new Vector(this.x + vector.x, this.y + vector.y);
  }

  /**
   * Subtract vectors
   */
  subtract(vector: Vector2D): Vector {
    return new Vector(this.x - vector.x, this.y - vector.y);
  }

  /**
   * Scale vector
   */
  scale(factor: number): Vector {
    return new Vector(this.x * factor, this.y * factor);
  }

  /**
   * Calculate vector length
   */
  length(): number {
    return Math.sqrt(this.x * this.x + this.y * this.y);
  }

  /**
   * Calculate squared length (faster for comparisons)
   */
  lengthSquared(): number {
    return this.x * this.x + this.y * this.y;
  }

  /**
   * Normalize vector to unit length
   */
  normalize(): Vector {
    const len = this.length();
    if (len === 0) return Vector.zero();
    return new Vector(this.x / len, this.y / len);
  }

  /**
   * Calculate dot product
   */
  dot(vector: Vector2D): number {
    return this.x * vector.x + this.y * vector.y;
  }

  /**
   * Calculate cross product (z component in 2D)
   */
  cross(vector: Vector2D): number {
    return this.x * vector.y - this.y * vector.x;
  }

  /**
   * Get angle of vector in degrees
   */
  angle(): number {
    return (Math.atan2(this.y, this.x) * 180) / Math.PI;
  }

  /**
   * Rotate vector by angle in degrees
   */
  rotate(angleDeg: number): Vector {
    const angleRad = (angleDeg * Math.PI) / 180;
    const cos = Math.cos(angleRad);
    const sin = Math.sin(angleRad);

    return new Vector(
      this.x * cos - this.y * sin,
      this.x * sin + this.y * cos
    );
  }

  /**
   * Get perpendicular vector (90 degrees counter-clockwise)
   */
  perpendicular(): Vector {
    return new Vector(-this.y, this.x);
  }

  /**
   * Convert to plain object
   */
  toVector2D(): Vector2D {
    return { x: this.x, y: this.y };
  }

  toString(): string {
    return `Vector(${this.x}, ${this.y})`;
  }
}

/**
 * Polygon utility class for complex shapes
 */
export class PolygonGeometry {
  constructor(public points: Point[]) {}

  static fromPoints(points: Point2D[]): PolygonGeometry {
    return new PolygonGeometry(points.map(p => Point.from(p)));
  }

  /**
   * Create rectangle polygon
   */
  static rectangle(topLeft: Point2D, width: number, height: number): PolygonGeometry {
    return new PolygonGeometry([
      Point.from(topLeft),
      new Point(topLeft.x + width, topLeft.y),
      new Point(topLeft.x + width, topLeft.y + height),
      new Point(topLeft.x, topLeft.y + height),
    ]);
  }

  /**
   * Create regular polygon
   * Based on Boxes.py regularPolygon method
   */
  static regular(sides: number, radius: number, center: Point2D = { x: 0, y: 0 }): PolygonGeometry {
    const points: Point[] = [];
    const angleStep = 360 / sides;

    for (let i = 0; i < sides; i++) {
      const angle = i * angleStep;
      const point = Vector.fromAngle(angle).scale(radius);
      points.push(Point.from(center).add(point));
    }

    return new PolygonGeometry(points);
  }

  /**
   * Calculate polygon area using shoelace formula
   */
  area(): number {
    if (this.points.length < 3) return 0;

    let area = 0;
    const n = this.points.length;

    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      area += this.points[i].x * this.points[j].y;
      area -= this.points[j].x * this.points[i].y;
    }

    return Math.abs(area) / 2;
  }

  /**
   * Calculate polygon perimeter
   */
  perimeter(): number {
    if (this.points.length < 2) return 0;

    let perimeter = 0;
    const n = this.points.length;

    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      perimeter += this.points[i].distanceTo(this.points[j]);
    }

    return perimeter;
  }

  /**
   * Get bounding rectangle
   */
  getBounds(): Rectangle {
    if (this.points.length === 0) {
      return { topLeft: { x: 0, y: 0 }, width: 0, height: 0 };
    }

    let minX = this.points[0].x;
    let maxX = this.points[0].x;
    let minY = this.points[0].y;
    let maxY = this.points[0].y;

    for (const point of this.points) {
      minX = Math.min(minX, point.x);
      maxX = Math.max(maxX, point.x);
      minY = Math.min(minY, point.y);
      maxY = Math.max(maxY, point.y);
    }

    return {
      topLeft: { x: minX, y: minY },
      width: maxX - minX,
      height: maxY - minY,
    };
  }

  /**
   * Check if point is inside polygon using ray casting
   */
  containsPoint(point: Point2D): boolean {
    if (this.points.length < 3) return false;

    let inside = false;
    const n = this.points.length;

    for (let i = 0, j = n - 1; i < n; j = i++) {
      const pi = this.points[i];
      const pj = this.points[j];

      if (((pi.y > point.y) !== (pj.y > point.y)) &&
          (point.x < (pj.x - pi.x) * (point.y - pi.y) / (pj.y - pi.y) + pi.x)) {
        inside = !inside;
      }
    }

    return inside;
  }

  /**
   * Offset polygon inward/outward by distance
   * Similar to kerf compensation
   */
  offset(distance: number): PolygonGeometry {
    if (this.points.length < 3) return this;

    const offsetPoints: Point[] = [];
    const n = this.points.length;

    for (let i = 0; i < n; i++) {
      const prev = this.points[(i - 1 + n) % n];
      const curr = this.points[i];
      const next = this.points[(i + 1) % n];

      // Calculate edge vectors
      const v1 = Vector.fromPoints(curr, prev).normalize();
      const v2 = Vector.fromPoints(curr, next).normalize();

      // Calculate bisector
      const bisector = v1.add(v2).normalize();

      // Calculate offset distance along bisector
      const angle = Math.acos(v1.dot(v2));
      const offsetDist = distance / Math.sin(angle / 2);

      // Apply offset
      const offsetPoint = Point.from(curr).add(bisector.scale(offsetDist));
      offsetPoints.push(offsetPoint);
    }

    return new PolygonGeometry(offsetPoints);
  }

  /**
   * Convert to plain polygon object
   */
  toPolygon(): Polygon {
    return {
      points: this.points.map(p => p.toPoint2D()),
      closed: true,
    };
  }

  toString(): string {
    return `Polygon(${this.points.length} points)`;
  }
}

/**
 * Geometry context for drawing operations
 * Similar to Boxes.py's turtle graphics approach
 */
export class GeometryRenderer {
  private context: GeometryContext;

  constructor(initialPosition: Point2D = { x: 0, y: 0 }) {
    this.context = {
      position: initialPosition,
      angle: 0,
      scale: 1,
      transformStack: [],
    };
  }

  /**
   * Move to position without drawing
   */
  moveTo(point: Point2D): this {
    this.context.position = point;
    return this;
  }

  /**
   * Move relative to current position
   */
  moveBy(vector: Vector2D): this {
    this.context.position = Point.from(this.context.position).add(vector).toPoint2D();
    return this;
  }

  /**
   * Set angle in degrees
   */
  setAngle(angleDeg: number): this {
    this.context.angle = angleDeg;
    return this;
  }

  /**
   * Rotate by angle in degrees
   */
  rotate(angleDeg: number): this {
    this.context.angle += angleDeg;
    return this;
  }

  /**
   * Save current transform state
   */
  save(): this {
    this.context.transformStack.push({
      position: { ...this.context.position },
      angle: this.context.angle,
      scale: this.context.scale,
    });
    return this;
  }

  /**
   * Restore last saved transform state
   */
  restore(): this {
    const saved = this.context.transformStack.pop();
    if (saved) {
      this.context.position = saved.position;
      this.context.angle = saved.angle;
      this.context.scale = saved.scale;
    }
    return this;
  }

  /**
   * Get current position
   */
  getPosition(): Point2D {
    return { ...this.context.position };
  }

  /**
   * Get current angle
   */
  getAngle(): number {
    return this.context.angle;
  }

  /**
   * Calculate forward direction vector
   */
  getForwardVector(): Vector {
    return Vector.fromAngle(this.context.angle);
  }

  /**
   * Move forward by distance
   */
  forward(distance: number): this {
    const direction = this.getForwardVector();
    const movement = direction.scale(distance);
    return this.moveBy(movement);
  }

  /**
   * Turn corner with specific angle
   * Based on Boxes.py corner method
   */
  corner(angleDeg: number, radius: number = 0): this {
    if (radius === 0) {
      // Sharp corner
      this.rotate(angleDeg);
    } else {
      // Rounded corner - simplified implementation
      // Full implementation would generate arc segments
      const steps = Math.max(4, Math.abs(angleDeg) / 15);
      const stepAngle = angleDeg / steps;
      const stepDistance = (radius * Math.PI * Math.abs(angleDeg)) / (180 * steps);

      for (let i = 0; i < steps; i++) {
        this.forward(stepDistance);
        this.rotate(stepAngle);
      }
    }
    return this;
  }

  /**
   * Get complete context state
   */
  getContext(): GeometryContext {
    return {
      position: { ...this.context.position },
      angle: this.context.angle,
      scale: this.context.scale,
      transformStack: this.context.transformStack.map(state => ({
        position: { ...state.position },
        angle: state.angle,
        scale: state.scale,
      })),
    };
  }
}

/**
 * Material-aware geometry utilities
 */
export class MaterialGeometryUtils {
  /**
   * Apply kerf compensation to polygon
   * Positive offset grows the shape, negative shrinks it
   */
  static applyKerfCompensation(
    polygon: PolygonGeometry,
    material: MaterialGeometry,
    inward: boolean = true
  ): GeometryResult<PolygonGeometry> {
    try {
      const offset = inward ? -material.burn : material.burn;
      const compensated = polygon.offset(offset);

      return {
        success: true,
        data: compensated,
        warnings: [],
      };
    } catch (error) {
      return {
        success: false,
        error: {
          type: 'calculation',
          message: `Failed to apply kerf compensation: ${error}`,
          code: 'KERF_COMPENSATION_FAILED',
        },
        warnings: [],
      };
    }
  }

  /**
   * Validate feature size against material constraints
   */
  static validateFeatureSize(
    featureSize: number,
    material: MaterialGeometry
  ): GeometryResult<boolean> {
    const warnings: string[] = [];

    if (featureSize < material.minFeatureSize) {
      return {
        success: false,
        error: {
          type: 'constraint',
          message: `Feature size ${featureSize}mm is below minimum ${material.minFeatureSize}mm`,
          code: 'FEATURE_TOO_SMALL',
        },
        warnings,
      };
    }

    if (featureSize < material.thickness / 2) {
      warnings.push(`Feature size ${featureSize}mm is less than half material thickness`);
    }

    return {
      success: true,
      data: true,
      warnings,
    };
  }

  /**
   * Calculate optimal kerf compensation based on material
   */
  static calculateKerfCompensation(thickness: number, kerfWidth: number): number {
    // Based on Boxes.py: burn correction is typically half the kerf
    return kerfWidth / 2;
  }
}