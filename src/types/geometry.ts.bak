/**
 * Core geometry types for laser cutting box generation
 * Based on Boxes.py algorithms and adapted for TypeScript
 */

export interface Point2D {
  x: number;
  y: number;
}

export interface Vector2D {
  x: number;
  y: number;
}

export interface Dimensions3D {
  width: number;
  height: number;
  depth: number;
}

export interface Polygon {
  points: Point2D[];
  closed: boolean;
}

export interface Circle {
  center: Point2D;
  radius: number;
}

export interface Rectangle {
  topLeft: Point2D;
  width: number;
  height: number;
}

/**
 * Geometry transformation context for drawing operations
 * Similar to Boxes.py's turtle graphics approach
 */
export interface GeometryContext {
  position: Point2D;
  angle: number;
  scale: number;
  transformStack: TransformState[];
}

export interface TransformState {
  position: Point2D;
  angle: number;
  scale: number;
}

/**
 * Material properties affecting geometry calculations
 */
export interface MaterialGeometry {
  thickness: number;
  kerf: number; // Laser kerf width
  burn: number; // Burn correction (half of kerf typically)
  minFeatureSize: number; // Minimum feature size for cutting
}

/**
 * Finger joint calculation parameters
 * Based on Boxes.py FingerJointSettings
 */
export interface FingerJointSettings {
  space: number; // Space between fingers
  finger: number; // Width of each finger
  extra_length: number; // Additional length for fingers
  play: number; // Gap for easier assembly
  surroundingspaces: number; // Number of spaces around fingers
  height: number; // Height of fingers (usually material thickness)
}

/**
 * Joint calculation results
 */
export interface FingerJointCalculation {
  fingerCount: number;
  fingerWidth: number;
  spaceWidth: number;
  totalLength: number;
  leftoverSpace: number;
  fingerPositions: number[];
  spacePositions: number[];
}

/**
 * Box face definition for geometry generation
 */
export interface BoxFace {
  id: string;
  type: 'top' | 'bottom' | 'front' | 'back' | 'left' | 'right';
  width: number;
  height: number;
  thickness: number;
  joints: BoxFaceJoint[];
  holes: Hole[];
  engravings: GeometryEngraving[];
}

/**
 * Joint configuration for box faces
 */
export interface BoxFaceJoint {
  edge: 'top' | 'bottom' | 'left' | 'right';
  type: 'finger' | 'tab' | 'groove' | 'none';
  settings: FingerJointSettings;
  compensation: MaterialGeometry;
}

/**
 * Hole definitions for box faces
 */
export interface Hole {
  id: string;
  position: Point2D;
  shape: 'circle' | 'rectangle' | 'polygon';
  circle?: Circle;
  rectangle?: Rectangle;
  polygon?: Polygon;
  kerfCompensated: boolean;
}

/**
 * Engraving geometry definition
 */
export interface GeometryEngraving {
  id: string;
  position: Point2D;
  size: { width: number; height: number };
  paths: GeometryPath[];
  depth: number;
}

/**
 * Path definition for cutting/engraving
 */
export interface GeometryPath {
  type: 'cut' | 'engrave' | 'etch';
  commands: PathCommand[];
  kerfCompensated: boolean;
}

/**
 * SVG-like path commands for laser cutting
 */
export type PathCommand =
  | { type: 'M'; point: Point2D } // Move to
  | { type: 'L'; point: Point2D } // Line to
  | { type: 'C'; cp1: Point2D; cp2: Point2D; point: Point2D } // Cubic curve
  | { type: 'Q'; cp: Point2D; point: Point2D } // Quadratic curve
  | { type: 'A'; rx: number; ry: number; rotation: number; largeArc: boolean; sweep: boolean; point: Point2D } // Arc
  | { type: 'Z' }; // Close path

/**
 * Complete box geometry definition
 */
export interface BoxGeometry {
  id: string;
  dimensions: Dimensions3D;
  material: MaterialGeometry;
  faces: BoxFace[];
  joints: FingerJointCalculation[];
  boundingBox: Rectangle;
  totalArea: number;
  estimatedCutTime: number;
}

/**
 * Geometry generation options
 */
export interface GeometryGenerationOptions {
  material: MaterialGeometry;
  jointSettings: FingerJointSettings;
  kerfCompensation: boolean;
  optimizeLayout: boolean;
  includeGuides: boolean;
  precision: number; // Decimal places for coordinates
}

/**
 * Error types for geometry calculations
 */
export interface GeometryError {
  type: 'calculation' | 'validation' | 'constraint';
  message: string;
  code: string;
  context?: Record<string, any>;
}

/**
 * Calculation result wrapper
 */
export interface GeometryResult<T> {
  success: boolean;
  data?: T;
  error?: GeometryError;
  warnings: string[];
}

/**
 * Angle utilities enum
 */
export enum Angle {
  RIGHT = 90,
  STRAIGHT = 180,
  FULL = 360,
}

/**
 * Joint type enum for extensibility
 */
export enum JointType {
  FINGER = 'finger',
  TAB = 'tab',
  GROOVE = 'groove',
  LIVING_HINGE = 'living_hinge',
  NONE = 'none',
}

/**
 * Edge type enum
 */
export enum EdgeType {
  STRAIGHT = 'straight',
  FINGER = 'finger',
  FLEX = 'flex',
  SLOTS = 'slots',
  ROUNDED = 'rounded',
}