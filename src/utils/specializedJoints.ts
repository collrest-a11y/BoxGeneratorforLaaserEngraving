/**
 * Specialized joint implementations: Dovetails, T-slots, and Puzzle joints
 * Advanced joint systems for specific applications
 */

import type {
  Point2D,
  Vector2D,
  MaterialGeometry,
  GeometryResult,
  PathCommand,
  GeometryPath,
  DovetailSettings,
  TSlotSettings,
  PuzzleJointSettings,
} from '@/types/geometry';
import { Point, Vector } from './geometry';

/**
 * Dovetail joint generator for strong, permanent connections
 */
export class DovetailGenerator {
  /**
   * Generate dovetail joint pattern
   */
  static generateDovetail(
    edgeLength: number,
    settings: DovetailSettings,
    material: MaterialGeometry,
    isTail: boolean = true // true for tail, false for pin
  ): GeometryResult<GeometryPath[]> {
    try {
      const { angle, tailWidth, pinWidth, depth, count, tapering } = settings;

      // Validate settings
      if (angle < 5 || angle > 20) {
        throw new Error('Dovetail angle must be between 5 and 20 degrees');
      }

      if (depth > material.thickness * 0.9) {
        throw new Error('Dovetail depth too large for material thickness');
      }

      const paths = isTail
        ? this.generateDovetailTails(edgeLength, settings, material)
        : this.generateDovetailPins(edgeLength, settings, material);

      return {
        success: true,
        data: paths,
        warnings: [],
      };
    } catch (error) {
      return {
        success: false,
        error: {
          type: 'calculation',
          message: error instanceof Error ? error.message : 'Unknown error',
          code: 'DOVETAIL_ERROR',
        },
        warnings: [],
      };
    }
  }

  /**
   * Generate dovetail tails (the protruding parts)
   */
  private static generateDovetailTails(
    edgeLength: number,
    settings: DovetailSettings,
    material: MaterialGeometry
  ): GeometryPath[] {
    const { angle, tailWidth, pinWidth, depth, count, tapering } = settings;
    const paths: GeometryPath[] = [];

    const totalWidth = count * tailWidth + (count - 1) * pinWidth;
    if (totalWidth > edgeLength) {
      throw new Error('Dovetail pattern too wide for edge length');
    }

    const startOffset = (edgeLength - totalWidth) / 2;
    const angleRad = (angle * Math.PI) / 180;
    const taperAmount = tapering ? depth * Math.tan(angleRad) : 0;

    let currentX = startOffset;

    for (let i = 0; i < count; i++) {
      // Calculate tail dimensions
      const baseWidth = tailWidth;
      const topWidth = tailWidth + 2 * taperAmount;

      const tailCommands: PathCommand[] = [
        { type: 'M', point: { x: currentX, y: 0 } },
        { type: 'L', point: { x: currentX + baseWidth, y: 0 } },
        { type: 'L', point: { x: currentX + baseWidth + taperAmount, y: depth } },
        { type: 'L', point: { x: currentX - taperAmount, y: depth } },
        { type: 'Z' }
      ];

      paths.push({
        type: 'cut',
        commands: tailCommands,
        kerfCompensated: true,
      });

      currentX += tailWidth + pinWidth;
    }

    return paths;
  }

  /**
   * Generate dovetail pins (the receiving slots)
   */
  private static generateDovetailPins(
    edgeLength: number,
    settings: DovetailSettings,
    material: MaterialGeometry
  ): GeometryPath[] {
    const { angle, tailWidth, pinWidth, depth, count, tapering } = settings;
    const paths: GeometryPath[] = [];

    const totalWidth = count * tailWidth + (count - 1) * pinWidth;
    const startOffset = (edgeLength - totalWidth) / 2;
    const angleRad = (angle * Math.PI) / 180;
    const taperAmount = tapering ? depth * Math.tan(angleRad) : 0;

    let currentX = startOffset;

    for (let i = 0; i < count; i++) {
      // Create pin slot (negative space for tail)
      const baseWidth = tailWidth;
      const tolerance = material.kerf; // Assembly clearance

      const pinCommands: PathCommand[] = [
        { type: 'M', point: { x: currentX - tolerance, y: 0 } },
        { type: 'L', point: { x: currentX - taperAmount - tolerance, y: depth } },
        { type: 'L', point: { x: currentX + baseWidth + taperAmount + tolerance, y: depth } },
        { type: 'L', point: { x: currentX + baseWidth + tolerance, y: 0 } },
        { type: 'Z' }
      ];

      paths.push({
        type: 'cut',
        commands: pinCommands,
        kerfCompensated: false, // Already includes tolerance
      });

      currentX += tailWidth + pinWidth;
    }

    return paths;
  }

  /**
   * Get preset dovetail configurations
   */
  static getPresets(): Record<string, DovetailSettings> {
    return {
      standard: {
        angle: 14,
        tailWidth: 10,
        pinWidth: 8,
        depth: 5,
        count: 3,
        tapering: true,
      },
      fine: {
        angle: 12,
        tailWidth: 6,
        pinWidth: 4,
        depth: 3,
        count: 5,
        tapering: true,
      },
      robust: {
        angle: 16,
        tailWidth: 15,
        pinWidth: 12,
        depth: 8,
        count: 2,
        tapering: true,
      },
    };
  }
}

/**
 * T-slot joint generator for modular assembly systems
 */
export class TSlotGenerator {
  /**
   * Generate T-slot joint
   */
  static generateTSlot(
    edgeLength: number,
    settings: TSlotSettings,
    material: MaterialGeometry,
    isSlot: boolean = true // true for slot, false for T-tab
  ): GeometryResult<GeometryPath[]> {
    try {
      const { slotWidth, slotDepth, headWidth, neckWidth, tolerance } = settings;

      // Validate settings
      if (headWidth <= neckWidth) {
        throw new Error('T-slot head width must be greater than neck width');
      }

      if (slotDepth > material.thickness * 0.8) {
        throw new Error('T-slot depth too large for material thickness');
      }

      const paths = isSlot
        ? this.generateTSlotProfile(edgeLength, settings, material)
        : this.generateTTabProfile(edgeLength, settings, material);

      return {
        success: true,
        data: paths,
        warnings: [],
      };
    } catch (error) {
      return {
        success: false,
        error: {
          type: 'calculation',
          message: error instanceof Error ? error.message : 'Unknown error',
          code: 'TSLOT_ERROR',
        },
        warnings: [],
      };
    }
  }

  /**
   * Generate T-slot profile (the slot)
   */
  private static generateTSlotProfile(
    edgeLength: number,
    settings: TSlotSettings,
    material: MaterialGeometry
  ): GeometryPath[] {
    const { slotWidth, slotDepth, headWidth, neckWidth, tolerance } = settings;

    const centerX = edgeLength / 2;
    const neckStart = centerX - (neckWidth + tolerance) / 2;
    const neckEnd = centerX + (neckWidth + tolerance) / 2;
    const headStart = centerX - (headWidth + tolerance) / 2;
    const headEnd = centerX + (headWidth + tolerance) / 2;

    const slotCommands: PathCommand[] = [
      // Start at neck opening
      { type: 'M', point: { x: neckStart, y: 0 } },
      // Go down to head level
      { type: 'L', point: { x: neckStart, y: slotDepth - slotWidth } },
      // Expand to head width (left side)
      { type: 'L', point: { x: headStart, y: slotDepth - slotWidth } },
      // Go to bottom of slot
      { type: 'L', point: { x: headStart, y: slotDepth } },
      // Across bottom
      { type: 'L', point: { x: headEnd, y: slotDepth } },
      // Up right side of head
      { type: 'L', point: { x: headEnd, y: slotDepth - slotWidth } },
      // Contract to neck width (right side)
      { type: 'L', point: { x: neckEnd, y: slotDepth - slotWidth } },
      // Up to surface
      { type: 'L', point: { x: neckEnd, y: 0 } },
      { type: 'Z' }
    ];

    return [{
      type: 'cut',
      commands: slotCommands,
      kerfCompensated: false, // Tolerance already included
    }];
  }

  /**
   * Generate T-tab profile (the mating tab)
   */
  private static generateTTabProfile(
    edgeLength: number,
    settings: TSlotSettings,
    material: MaterialGeometry
  ): GeometryPath[] {
    const { slotWidth, slotDepth, headWidth, neckWidth } = settings;

    const centerX = edgeLength / 2;
    const neckStart = centerX - neckWidth / 2;
    const neckEnd = centerX + neckWidth / 2;
    const headStart = centerX - headWidth / 2;
    const headEnd = centerX + headWidth / 2;

    const tabCommands: PathCommand[] = [
      // Start at base
      { type: 'M', point: { x: headStart, y: 0 } },
      // Up to neck level
      { type: 'L', point: { x: headStart, y: slotWidth } },
      // Contract to neck width (left side)
      { type: 'L', point: { x: neckStart, y: slotWidth } },
      // Up to top of tab
      { type: 'L', point: { x: neckStart, y: slotDepth } },
      // Across top
      { type: 'L', point: { x: neckEnd, y: slotDepth } },
      // Down right side of neck
      { type: 'L', point: { x: neckEnd, y: slotWidth } },
      // Expand to head width (right side)
      { type: 'L', point: { x: headEnd, y: slotWidth } },
      // Down to base
      { type: 'L', point: { x: headEnd, y: 0 } },
      { type: 'Z' }
    ];

    return [{
      type: 'cut',
      commands: tabCommands,
      kerfCompensated: true,
    }];
  }

  /**
   * Get preset T-slot configurations
   */
  static getPresets(): Record<string, TSlotSettings> {
    return {
      standard: {
        slotWidth: 2,
        slotDepth: 6,
        headWidth: 8,
        neckWidth: 4,
        tolerance: 0.1,
      },
      miniature: {
        slotWidth: 1,
        slotDepth: 3,
        headWidth: 4,
        neckWidth: 2,
        tolerance: 0.05,
      },
      heavy_duty: {
        slotWidth: 3,
        slotDepth: 10,
        headWidth: 12,
        neckWidth: 6,
        tolerance: 0.15,
      },
    };
  }
}

/**
 * Puzzle joint generator for decorative and secure connections
 */
export class PuzzleJointGenerator {
  /**
   * Generate puzzle joint pattern
   */
  static generatePuzzleJoint(
    edgeLength: number,
    settings: PuzzleJointSettings,
    material: MaterialGeometry,
    isPositive: boolean = true // true for protruding, false for receiving
  ): GeometryResult<GeometryPath[]> {
    try {
      const { puzzleType, complexity, lockingFeatures } = settings;

      let paths: GeometryPath[] = [];

      switch (puzzleType) {
        case 'jigsaw':
          paths = this.generateJigsawPattern(edgeLength, settings, material, isPositive);
          break;
        case 'interlocking':
          paths = this.generateInterlockingPattern(edgeLength, settings, material, isPositive);
          break;
        case 'custom':
          paths = this.generateCustomPattern(edgeLength, settings, material, isPositive);
          break;
        default:
          throw new Error(`Unknown puzzle type: ${puzzleType}`);
      }

      return {
        success: true,
        data: paths,
        warnings: [],
      };
    } catch (error) {
      return {
        success: false,
        error: {
          type: 'calculation',
          message: error instanceof Error ? error.message : 'Unknown error',
          code: 'PUZZLE_ERROR',
        },
        warnings: [],
      };
    }
  }

  /**
   * Generate jigsaw puzzle pattern
   */
  private static generateJigsawPattern(
    edgeLength: number,
    settings: PuzzleJointSettings,
    material: MaterialGeometry,
    isPositive: boolean
  ): GeometryPath[] {
    const { complexity } = settings;
    const knobCount = Math.floor(complexity / 2) + 1;
    const knobSpacing = edgeLength / (knobCount + 1);
    const knobRadius = Math.min(knobSpacing * 0.3, material.thickness * 0.4);

    const commands: PathCommand[] = [];
    let currentX = 0;

    // Start path
    commands.push({ type: 'M', point: { x: 0, y: 0 } });

    for (let i = 0; i < knobCount; i++) {
      const knobCenterX = (i + 1) * knobSpacing;
      const knobDirection = isPositive ? (i % 2 === 0 ? 1 : -1) : (i % 2 === 0 ? -1 : 1);

      // Line to knob start
      commands.push({ type: 'L', point: { x: knobCenterX - knobRadius, y: 0 } });

      // Create knob (semicircle)
      commands.push({
        type: 'A',
        rx: knobRadius,
        ry: knobRadius,
        rotation: 0,
        largeArc: false,
        sweep: knobDirection > 0,
        point: { x: knobCenterX + knobRadius, y: 0 }
      });
    }

    // Finish line
    commands.push({ type: 'L', point: { x: edgeLength, y: 0 } });

    return [{
      type: 'cut',
      commands,
      kerfCompensated: true,
    }];
  }

  /**
   * Generate interlocking pattern
   */
  private static generateInterlockingPattern(
    edgeLength: number,
    settings: PuzzleJointSettings,
    material: MaterialGeometry,
    isPositive: boolean
  ): GeometryPath[] {
    const { complexity, lockingFeatures } = settings;
    const segmentWidth = edgeLength / complexity;
    const lockDepth = material.thickness * 0.3;

    const commands: PathCommand[] = [];
    let currentX = 0;

    commands.push({ type: 'M', point: { x: 0, y: 0 } });

    for (let i = 0; i < complexity; i++) {
      const segmentEnd = currentX + segmentWidth;
      const isLockSegment = lockingFeatures && i % 2 === 0;
      const direction = isPositive ? 1 : -1;

      if (isLockSegment) {
        // Create locking feature
        const lockStart = currentX + segmentWidth * 0.3;
        const lockEnd = currentX + segmentWidth * 0.7;

        commands.push(
          { type: 'L', point: { x: lockStart, y: 0 } },
          { type: 'L', point: { x: lockStart, y: lockDepth * direction } },
          { type: 'L', point: { x: lockEnd, y: lockDepth * direction } },
          { type: 'L', point: { x: lockEnd, y: 0 } }
        );
      }

      commands.push({ type: 'L', point: { x: segmentEnd, y: 0 } });
      currentX = segmentEnd;
    }

    return [{
      type: 'cut',
      commands,
      kerfCompensated: true,
    }];
  }

  /**
   * Generate custom pattern (placeholder for user-defined patterns)
   */
  private static generateCustomPattern(
    edgeLength: number,
    settings: PuzzleJointSettings,
    material: MaterialGeometry,
    isPositive: boolean
  ): GeometryPath[] {
    // Fallback to jigsaw pattern for now
    return this.generateJigsawPattern(edgeLength, settings, material, isPositive);
  }

  /**
   * Get preset puzzle joint configurations
   */
  static getPresets(): Record<string, PuzzleJointSettings> {
    return {
      simple_jigsaw: {
        puzzleType: 'jigsaw',
        complexity: 2,
        lockingFeatures: false,
      },
      complex_jigsaw: {
        puzzleType: 'jigsaw',
        complexity: 4,
        lockingFeatures: true,
      },
      interlocking_simple: {
        puzzleType: 'interlocking',
        complexity: 3,
        lockingFeatures: true,
      },
      interlocking_complex: {
        puzzleType: 'interlocking',
        complexity: 6,
        lockingFeatures: true,
      },
    };
  }
}

/**
 * Utility functions for specialized joints
 */
export class SpecializedJointUtils {
  /**
   * Calculate clearance for assembly
   */
  static calculateAssemblyClearance(
    material: MaterialGeometry,
    jointType: 'dovetail' | 't_slot' | 'puzzle'
  ): number {
    const baseKerf = material.kerf;

    switch (jointType) {
      case 'dovetail':
        return baseKerf * 1.5; // Tighter tolerance for strength
      case 't_slot':
        return baseKerf * 2; // Looser for frequent assembly
      case 'puzzle':
        return baseKerf; // Standard tolerance
      default:
        return baseKerf;
    }
  }

  /**
   * Validate joint compatibility with material
   */
  static validateJointMaterial(
    jointType: 'dovetail' | 't_slot' | 'puzzle',
    material: MaterialGeometry
  ): { valid: boolean; warnings: string[] } {
    const warnings: string[] = [];
    let valid = true;

    if (material.thickness < 2) {
      warnings.push(`${jointType} joints may be too weak for material thickness < 2mm`);
    }

    if (material.minFeatureSize > 0.5) {
      warnings.push(`Large minimum feature size may limit ${jointType} joint detail`);
      if (jointType === 'puzzle') {
        valid = false;
      }
    }

    return { valid, warnings };
  }
}