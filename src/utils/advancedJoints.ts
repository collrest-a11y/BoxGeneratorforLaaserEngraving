/**
 * Advanced joint system implementations
 * Based on Boxes.py advanced joint algorithms adapted for TypeScript
 */

import type {
  Point2D,
  Vector2D,
  MaterialGeometry,
  GeometryResult,
  PathCommand,
  GeometryPath,
  LivingHingeSettings,
  LivingHingePattern,
  GrooveSettings,
  GroovePreset,
  DovetailSettings,
  TSlotSettings,
  PuzzleJointSettings,
  AdvancedFingerJointSettings,
} from '../types/geometry';
import {
  LivingHingePattern,
  GroovePreset,
} from '../types/geometry';
import { Point, Vector, GeometryRenderer } from './geometry';
import { MaterialCalculations } from './materialCalculations';

/**
 * Living hinge generator with parametric control
 * Implements flex2D algorithm from Boxes.py
 */
export class LivingHingeGenerator {
  /**
   * Generate living hinge pattern
   */
  static generateLivingHinge(
    width: number,
    height: number,
    settings: LivingHingeSettings,
    material: MaterialGeometry
  ): GeometryResult<GeometryPath[]> {
    try {
      const paths: GeometryPath[] = [];

      switch (settings.pattern) {
        case LivingHingePattern.PARALLEL_CUTS:
          paths.push(...this.generateParallelCuts(width, height, settings, material));
          break;
        case LivingHingePattern.GRID_FLEX:
          paths.push(...this.generateGridFlex(width, height, settings, material));
          break;
        case LivingHingePattern.WAVE_PATTERN:
          paths.push(...this.generateWavePattern(width, height, settings, material));
          break;
        case LivingHingePattern.DIAMOND_PATTERN:
          paths.push(...this.generateDiamondPattern(width, height, settings, material));
          break;
        default:
          throw new Error(`Unknown living hinge pattern: ${settings.pattern}`);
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
          code: 'LIVING_HINGE_ERROR',
        },
        warnings: [],
      };
    }
  }

  /**
   * Generate parallel cuts pattern for basic living hinge
   */
  private static generateParallelCuts(
    width: number,
    height: number,
    settings: LivingHingeSettings,
    material: MaterialGeometry
  ): GeometryPath[] {
    const paths: GeometryPath[] = [];
    const { slotWidth, gapSpacing, marginTop, marginBottom, flexibilityFactor } = settings;

    // Calculate cut density based on flexibility factor
    const cutSpacing = gapSpacing * (2 - flexibilityFactor);
    const cutHeight = height - marginTop - marginBottom;

    // Ensure minimum feature size
    const adjustedSlotWidth = Math.max(slotWidth, material.minFeatureSize);

    let currentX = adjustedSlotWidth / 2;

    while (currentX < width - adjustedSlotWidth / 2) {
      const cutCommands: PathCommand[] = [
        { type: 'M', point: { x: currentX - adjustedSlotWidth / 2, y: marginTop } },
        { type: 'L', point: { x: currentX - adjustedSlotWidth / 2, y: marginTop + cutHeight } },
        { type: 'L', point: { x: currentX + adjustedSlotWidth / 2, y: marginTop + cutHeight } },
        { type: 'L', point: { x: currentX + adjustedSlotWidth / 2, y: marginTop } },
        { type: 'Z' },
      ];

      paths.push({
        type: 'cut',
        commands: cutCommands,
        kerfCompensated: true,
      });

      currentX += cutSpacing;
    }

    return paths;
  }

  /**
   * Generate grid flex pattern for 2D flexibility
   */
  private static generateGridFlex(
    width: number,
    height: number,
    settings: LivingHingeSettings,
    material: MaterialGeometry
  ): GeometryPath[] {
    const paths: GeometryPath[] = [];
    const { slotWidth, gapSpacing, marginTop, marginBottom, bridgeWidth = 2 } = settings;

    const adjustedSlotWidth = Math.max(slotWidth, material.minFeatureSize);
    const adjustedBridgeWidth = Math.max(bridgeWidth, material.minFeatureSize);

    // Generate horizontal cuts
    let y = marginTop + adjustedSlotWidth;
    while (y < height - marginBottom - adjustedSlotWidth) {
      let x = adjustedSlotWidth;
      let inBridge = false;

      while (x < width - adjustedSlotWidth) {
        if (!inBridge) {
          // Create cut segment
          const cutLength = gapSpacing - adjustedBridgeWidth;
          if (cutLength > material.minFeatureSize) {
            const cutCommands: PathCommand[] = [
              { type: 'M', point: { x, y } },
              { type: 'L', point: { x: x + cutLength, y } },
              { type: 'L', point: { x: x + cutLength, y: y + adjustedSlotWidth } },
              { type: 'L', point: { x, y: y + adjustedSlotWidth } },
              { type: 'Z' },
            ];

            paths.push({
              type: 'cut',
              commands: cutCommands,
              kerfCompensated: true,
            });
          }
          x += cutLength;
        } else {
          // Skip bridge
          x += adjustedBridgeWidth;
        }
        inBridge = !inBridge;
      }

      y += gapSpacing;
    }

    // Generate vertical cuts (offset pattern)
    let x = marginTop + adjustedSlotWidth + gapSpacing / 2;
    while (x < width - marginBottom - adjustedSlotWidth) {
      let yPos = adjustedSlotWidth;
      let inBridge = false;

      while (yPos < height - adjustedSlotWidth) {
        if (!inBridge) {
          // Create cut segment
          const cutLength = gapSpacing - adjustedBridgeWidth;
          if (cutLength > material.minFeatureSize) {
            const cutCommands: PathCommand[] = [
              { type: 'M', point: { x, y: yPos } },
              { type: 'L', point: { x: x + adjustedSlotWidth, y: yPos } },
              { type: 'L', point: { x: x + adjustedSlotWidth, y: yPos + cutLength } },
              { type: 'L', point: { x, y: yPos + cutLength } },
              { type: 'Z' },
            ];

            paths.push({
              type: 'cut',
              commands: cutCommands,
              kerfCompensated: true,
            });
          }
          yPos += cutLength;
        } else {
          // Skip bridge
          yPos += adjustedBridgeWidth;
        }
        inBridge = !inBridge;
      }

      x += gapSpacing;
    }

    return paths;
  }

  /**
   * Generate wave pattern for aesthetic flexibility
   */
  private static generateWavePattern(
    width: number,
    height: number,
    settings: LivingHingeSettings,
    material: MaterialGeometry
  ): GeometryPath[] {
    const paths: GeometryPath[] = [];
    const { slotWidth, gapSpacing, marginTop, marginBottom, flexibilityFactor } = settings;

    const adjustedSlotWidth = Math.max(slotWidth, material.minFeatureSize);
    const cutHeight = height - marginTop - marginBottom;
    const waveAmplitude = gapSpacing * flexibilityFactor;
    const waveFrequency = Math.PI * 2 / (gapSpacing * 4);

    let currentX = adjustedSlotWidth / 2;

    while (currentX < width - adjustedSlotWidth / 2) {
      // Calculate wave offset
      const waveOffset = Math.sin(currentX * waveFrequency) * waveAmplitude;
      const startY = marginTop + waveOffset;
      const endY = marginTop + cutHeight + waveOffset;

      const cutCommands: PathCommand[] = [
        { type: 'M', point: { x: currentX - adjustedSlotWidth / 2, y: startY } },
        { type: 'L', point: { x: currentX - adjustedSlotWidth / 2, y: endY } },
        { type: 'L', point: { x: currentX + adjustedSlotWidth / 2, y: endY } },
        { type: 'L', point: { x: currentX + adjustedSlotWidth / 2, y: startY } },
        { type: 'Z' },
      ];

      paths.push({
        type: 'cut',
        commands: cutCommands,
        kerfCompensated: true,
      });

      currentX += gapSpacing;
    }

    return paths;
  }

  /**
   * Generate diamond pattern for enhanced flexibility
   */
  private static generateDiamondPattern(
    width: number,
    height: number,
    settings: LivingHingeSettings,
    material: MaterialGeometry
  ): GeometryPath[] {
    const paths: GeometryPath[] = [];
    const { slotWidth, gapSpacing, marginTop, marginBottom } = settings;

    const adjustedSlotWidth = Math.max(slotWidth, material.minFeatureSize);
    const diamondSize = gapSpacing * 0.7;

    let y = marginTop + diamondSize;
    let rowOffset = 0;

    while (y < height - marginBottom - diamondSize) {
      let x = marginTop + diamondSize + rowOffset;

      while (x < width - marginTop - diamondSize) {
        // Create diamond shape
        const cutCommands: PathCommand[] = [
          { type: 'M', point: { x, y: y - diamondSize / 2 } },
          { type: 'L', point: { x: x + diamondSize / 2, y } },
          { type: 'L', point: { x, y: y + diamondSize / 2 } },
          { type: 'L', point: { x: x - diamondSize / 2, y } },
          { type: 'Z' },
        ];

        paths.push({
          type: 'cut',
          commands: cutCommands,
          kerfCompensated: true,
        });

        x += gapSpacing;
      }

      y += gapSpacing * 0.866; // Hex packing factor
      rowOffset = rowOffset === 0 ? gapSpacing / 2 : 0; // Alternate row offset
    }

    return paths;
  }

  /**
   * Get preset living hinge settings
   */
  static getPresets(): Record<string, LivingHingeSettings> {
    return {
      light_flex: {
        pattern: LivingHingePattern.PARALLEL_CUTS,
        slotWidth: 0.5,
        gapSpacing: 3,
        marginTop: 2,
        marginBottom: 2,
        flexibilityFactor: 0.3,
        minFeatureSize: 0.1,
      },
      medium_flex: {
        pattern: LivingHingePattern.PARALLEL_CUTS,
        slotWidth: 0.8,
        gapSpacing: 2.5,
        marginTop: 1.5,
        marginBottom: 1.5,
        flexibilityFactor: 0.6,
        minFeatureSize: 0.1,
      },
      high_flex: {
        pattern: LivingHingePattern.GRID_FLEX,
        slotWidth: 1.0,
        gapSpacing: 2,
        marginTop: 1,
        marginBottom: 1,
        flexibilityFactor: 0.9,
        minFeatureSize: 0.1,
        bridgeWidth: 1.5,
      },
      decorative_wave: {
        pattern: LivingHingePattern.WAVE_PATTERN,
        slotWidth: 0.6,
        gapSpacing: 4,
        marginTop: 3,
        marginBottom: 3,
        flexibilityFactor: 0.5,
        minFeatureSize: 0.1,
      },
    };
  }
}

/**
 * Groove generator for acrylic panel inserts
 */
export class GrooveGenerator {
  /**
   * Generate groove for acrylic panel insert
   */
  static generateGroove(
    edgeLength: number,
    settings: GrooveSettings,
    material: MaterialGeometry
  ): GeometryResult<GeometryPath[]> {
    try {
      const { depth, width, insetFromEdge, cornerRadius } = settings;

      // Validate settings
      if (depth >= material.thickness) {
        throw new Error('Groove depth cannot exceed material thickness');
      }

      if (width < material.minFeatureSize) {
        throw new Error('Groove width too small for material constraints');
      }

      const groovePaths = this.createGrooveProfile(
        edgeLength,
        depth,
        width,
        insetFromEdge,
        cornerRadius,
        material
      );

      return {
        success: true,
        data: groovePaths,
        warnings: [],
      };
    } catch (error) {
      return {
        success: false,
        error: {
          type: 'calculation',
          message: error instanceof Error ? error.message : 'Unknown error',
          code: 'GROOVE_ERROR',
        },
        warnings: [],
      };
    }
  }

  /**
   * Create groove profile with optional corner radius
   */
  private static createGrooveProfile(
    length: number,
    depth: number,
    width: number,
    inset: number,
    cornerRadius: number,
    material: MaterialGeometry
  ): GeometryPath[] {
    const commands: PathCommand[] = [];

    const startX = inset;
    const endX = length - inset;
    const grooveWidth = width;

    if (cornerRadius > 0 && cornerRadius < grooveWidth / 2) {
      // Rounded corners
      commands.push(
        { type: 'M', point: { x: startX, y: cornerRadius } },
        {
          type: 'A',
          rx: cornerRadius,
          ry: cornerRadius,
          rotation: 0,
          largeArc: false,
          sweep: true,
          point: { x: startX + cornerRadius, y: 0 }
        },
        { type: 'L', point: { x: endX - cornerRadius, y: 0 } },
        {
          type: 'A',
          rx: cornerRadius,
          ry: cornerRadius,
          rotation: 0,
          largeArc: false,
          sweep: true,
          point: { x: endX, y: cornerRadius }
        },
        { type: 'L', point: { x: endX, y: grooveWidth - cornerRadius } },
        {
          type: 'A',
          rx: cornerRadius,
          ry: cornerRadius,
          rotation: 0,
          largeArc: false,
          sweep: true,
          point: { x: endX - cornerRadius, y: grooveWidth }
        },
        { type: 'L', point: { x: startX + cornerRadius, y: grooveWidth } },
        {
          type: 'A',
          rx: cornerRadius,
          ry: cornerRadius,
          rotation: 0,
          largeArc: false,
          sweep: true,
          point: { x: startX, y: grooveWidth - cornerRadius }
        },
        { type: 'Z' }
      );
    } else {
      // Square corners
      commands.push(
        { type: 'M', point: { x: startX, y: 0 } },
        { type: 'L', point: { x: endX, y: 0 } },
        { type: 'L', point: { x: endX, y: grooveWidth } },
        { type: 'L', point: { x: startX, y: grooveWidth } },
        { type: 'Z' }
      );
    }

    return [{
      type: 'cut',
      commands,
      kerfCompensated: true,
    }];
  }

  /**
   * Get preset groove settings for common acrylic thicknesses
   */
  static getPresets(): Record<GroovePreset, Omit<GrooveSettings, 'preset'>> {
    return {
      [GroovePreset.ACRYLIC_2MM]: {
        depth: 1.0,
        width: 2.2,
        insetFromEdge: 3,
        cornerRadius: 0.2,
        taperAngle: 2,
      },
      [GroovePreset.ACRYLIC_3MM]: {
        depth: 1.5,
        width: 3.2,
        insetFromEdge: 4,
        cornerRadius: 0.3,
        taperAngle: 2,
      },
      [GroovePreset.ACRYLIC_5MM]: {
        depth: 2.5,
        width: 5.2,
        insetFromEdge: 5,
        cornerRadius: 0.5,
        taperAngle: 2,
      },
      [GroovePreset.CUSTOM]: {
        depth: 1.0,
        width: 3.0,
        insetFromEdge: 3,
        cornerRadius: 0,
      },
    };
  }
}

/**
 * Advanced finger joint variations
 */
export class AdvancedFingerJointGenerator {
  /**
   * Generate finger joint with variations
   */
  static generateAdvancedFingerJoint(
    edgeLength: number,
    settings: AdvancedFingerJointSettings,
    material: MaterialGeometry
  ): GeometryResult<GeometryPath[]> {
    try {
      let paths: GeometryPath[] = [];

      switch (settings.variation) {
        case 'dog_bone':
          paths = this.generateDogBoneFingers(edgeLength, settings, material);
          break;
        case 'decorative':
          paths = this.generateDecorativeFingers(edgeLength, settings, material);
          break;
        case 'offset':
          paths = this.generateOffsetFingers(edgeLength, settings, material);
          break;
        default:
          // Fall back to standard finger joints
          paths = this.generateStandardFingers(edgeLength, settings, material);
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
          code: 'ADVANCED_FINGER_ERROR',
        },
        warnings: [],
      };
    }
  }

  /**
   * Generate dog-bone finger joints for easier assembly
   */
  private static generateDogBoneFingers(
    edgeLength: number,
    settings: AdvancedFingerJointSettings,
    material: MaterialGeometry
  ): GeometryPath[] {
    const { finger, space, dogBoneRadius = 0.5 } = settings;
    const paths: GeometryPath[] = [];

    const fingerCount = Math.floor(edgeLength / (finger + space));
    let currentX = 0;

    for (let i = 0; i < fingerCount; i++) {
      // Create finger with dog-bone relief cuts
      const fingerCommands: PathCommand[] = [
        { type: 'M', point: { x: currentX, y: 0 } },
        { type: 'L', point: { x: currentX, y: settings.height - dogBoneRadius } },
        {
          type: 'A',
          rx: dogBoneRadius,
          ry: dogBoneRadius,
          rotation: 0,
          largeArc: false,
          sweep: false,
          point: { x: currentX + dogBoneRadius, y: settings.height }
        },
        { type: 'L', point: { x: currentX + finger - dogBoneRadius, y: settings.height } },
        {
          type: 'A',
          rx: dogBoneRadius,
          ry: dogBoneRadius,
          rotation: 0,
          largeArc: false,
          sweep: false,
          point: { x: currentX + finger, y: settings.height - dogBoneRadius }
        },
        { type: 'L', point: { x: currentX + finger, y: 0 } },
        { type: 'Z' }
      ];

      paths.push({
        type: 'cut',
        commands: fingerCommands,
        kerfCompensated: true,
      });

      currentX += finger + space;
    }

    return paths;
  }

  /**
   * Generate decorative finger joints
   */
  private static generateDecorativeFingers(
    edgeLength: number,
    settings: AdvancedFingerJointSettings,
    material: MaterialGeometry
  ): GeometryPath[] {
    // Implementation for decorative patterns
    // This would include engravings, chamfers, or aesthetic modifications
    return this.generateStandardFingers(edgeLength, settings, material);
  }

  /**
   * Generate offset finger joints for better locking
   */
  private static generateOffsetFingers(
    edgeLength: number,
    settings: AdvancedFingerJointSettings,
    material: MaterialGeometry
  ): GeometryPath[] {
    // Implementation for offset patterns to improve joint strength
    return this.generateStandardFingers(edgeLength, settings, material);
  }

  /**
   * Generate standard finger joints
   */
  private static generateStandardFingers(
    edgeLength: number,
    settings: AdvancedFingerJointSettings,
    material: MaterialGeometry
  ): GeometryPath[] {
    const { finger, space, height } = settings;
    const paths: GeometryPath[] = [];

    const fingerCount = Math.floor(edgeLength / (finger + space));
    let currentX = 0;

    for (let i = 0; i < fingerCount; i++) {
      const fingerCommands: PathCommand[] = [
        { type: 'M', point: { x: currentX, y: 0 } },
        { type: 'L', point: { x: currentX, y: height } },
        { type: 'L', point: { x: currentX + finger, y: height } },
        { type: 'L', point: { x: currentX + finger, y: 0 } },
        { type: 'Z' }
      ];

      paths.push({
        type: 'cut',
        commands: fingerCommands,
        kerfCompensated: true,
      });

      currentX += finger + space;
    }

    return paths;
  }
}