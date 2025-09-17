/**
 * Modular joint architecture for extensibility
 * Provides a framework for different joint types in laser cutting
 */

import type {
  Point2D,
  Vector2D,
  MaterialGeometry,
  FingerJointSettings,
  GeometryResult,
  GeometryPath,
  PathCommand,
  JointType,
  EdgeType,
} from '@/types/geometry';
import { Point, Vector } from './geometry';
import { MaterialCalculations } from './materialCalculations';
import { FingerJointCalculator } from './fingerJoints';

/**
 * Base interface for all joint types
 */
export interface BaseJointSettings {
  type: JointType;
  strength: 'light' | 'medium' | 'heavy';
  play: number; // Assembly tolerance gap
  kerfCompensated: boolean;
}

/**
 * Extended finger joint settings
 */
export interface ExtendedFingerJointSettings extends BaseJointSettings, FingerJointSettings {
  type: 'finger';
  cornerRadius?: number;
  chamferSize?: number;
}

/**
 * Tab joint settings
 */
export interface TabJointSettings extends BaseJointSettings {
  type: 'tab';
  tabWidth: number;
  tabHeight: number;
  tabSpacing: number;
  tabCount: number;
  notchDepth: number;
}

/**
 * Living hinge settings
 */
export interface LivingHingeSettings extends BaseJointSettings {
  type: 'living_hinge';
  kerf: number;
  spacing: number;
  length: number;
  hingeLine: 'parallel' | 'perpendicular';
  flexibility: 'low' | 'medium' | 'high';
}

/**
 * Groove joint settings
 */
export interface GrooveJointSettings extends BaseJointSettings {
  type: 'groove';
  grooveWidth: number;
  grooveDepth: number;
  tongueWidth: number;
  tongueHeight: number;
}

/**
 * Union type for all joint settings
 */
export type JointSettings =
  | ExtendedFingerJointSettings
  | TabJointSettings
  | LivingHingeSettings
  | GrooveJointSettings;

/**
 * Joint calculation result interface
 */
export interface JointCalculationResult {
  jointType: JointType;
  edgeLength: number;
  paths: GeometryPath[];
  metadata: Record<string, any>;
  structuralRating: 'poor' | 'adequate' | 'good' | 'excellent';
  assemblyInstructions: string[];
}

/**
 * Abstract base class for joint calculators
 */
export abstract class BaseJointCalculator {
  protected material: MaterialGeometry;

  constructor(material: MaterialGeometry) {
    this.material = material;
  }

  /**
   * Calculate joint geometry for an edge
   */
  abstract calculateJoint(
    startPoint: Point2D,
    endPoint: Point2D,
    settings: JointSettings,
    isOutward: boolean
  ): GeometryResult<JointCalculationResult>;

  /**
   * Validate joint settings
   */
  abstract validateSettings(settings: JointSettings): GeometryResult<boolean>;

  /**
   * Get recommended settings for edge length
   */
  abstract getRecommendedSettings(
    edgeLength: number,
    structuralRequirement: 'light' | 'medium' | 'heavy'
  ): JointSettings;

  /**
   * Calculate joint strength rating
   */
  abstract calculateStrengthRating(
    settings: JointSettings,
    edgeLength: number
  ): 'poor' | 'adequate' | 'good' | 'excellent';

  /**
   * Apply kerf compensation to paths if needed
   */
  protected applyKerfCompensation(
    paths: GeometryPath[],
    isExterior: boolean = true
  ): GeometryResult<GeometryPath[]> {
    const compensatedPaths: GeometryPath[] = [];

    for (const path of paths) {
      if (path.kerfCompensated) {
        compensatedPaths.push(path);
        continue;
      }

      // Extract points from path
      const points: Point2D[] = [];
      for (const command of path.commands) {
        if (command.type === 'M' || command.type === 'L') {
          points.push(command.point);
        }
      }

      // Apply compensation
      const compensationResult = MaterialCalculations.applyKerfToPoints(
        points,
        this.material,
        !isExterior
      );

      if (!compensationResult.success) {
        return compensationResult as GeometryResult<GeometryPath[]>;
      }

      // Reconstruct path
      const compensatedCommands: PathCommand[] = [];
      const compensatedPoints = compensationResult.data!;

      if (compensatedPoints.length > 0) {
        compensatedCommands.push({ type: 'M', point: compensatedPoints[0] });
        for (let i = 1; i < compensatedPoints.length; i++) {
          compensatedCommands.push({ type: 'L', point: compensatedPoints[i] });
        }
      }

      compensatedPaths.push({
        type: path.type,
        commands: compensatedCommands,
        kerfCompensated: true,
      });
    }

    return {
      success: true,
      data: compensatedPaths,
      warnings: [],
    };
  }
}

/**
 * Finger joint calculator implementation
 */
export class ModularFingerJointCalculator extends BaseJointCalculator {
  calculateJoint(
    startPoint: Point2D,
    endPoint: Point2D,
    settings: JointSettings,
    isOutward: boolean = true
  ): GeometryResult<JointCalculationResult> {
    if (settings.type !== 'finger') {
      return {
        success: false,
        error: {
          type: 'validation',
          message: 'Invalid joint type for finger joint calculator',
          code: 'INVALID_JOINT_TYPE',
        },
        warnings: [],
      };
    }

    const fingerSettings = settings as ExtendedFingerJointSettings;
    const edgeLength = Point.from(startPoint).distanceTo(endPoint);

    // Calculate basic finger pattern
    const fingerCalculation = FingerJointCalculator.calculateFingers(
      edgeLength,
      fingerSettings,
      this.material
    );

    if (!fingerCalculation.success) {
      return fingerCalculation as GeometryResult<JointCalculationResult>;
    }

    // Generate path
    const pathResult = FingerJointCalculator.generateFingerJointPath(
      startPoint,
      endPoint,
      fingerCalculation.data!,
      fingerSettings,
      this.material,
      isOutward
    );

    if (!pathResult.success) {
      return pathResult as GeometryResult<JointCalculationResult>;
    }

    let paths = [pathResult.data!];

    // Apply kerf compensation if enabled
    if (fingerSettings.kerfCompensated) {
      const compensatedResult = this.applyKerfCompensation(paths, isOutward);
      if (!compensatedResult.success) {
        return compensatedResult as GeometryResult<JointCalculationResult>;
      }
      paths = compensatedResult.data!;
    }

    // Add corner features if specified
    if (fingerSettings.cornerRadius && fingerSettings.cornerRadius > 0) {
      paths = this.addCornerRadius(paths, fingerSettings.cornerRadius);
    }

    if (fingerSettings.chamferSize && fingerSettings.chamferSize > 0) {
      paths = this.addChamfers(paths, fingerSettings.chamferSize);
    }

    const strengthRating = this.calculateStrengthRating(fingerSettings, edgeLength);

    return {
      success: true,
      data: {
        jointType: 'finger',
        edgeLength,
        paths,
        metadata: {
          fingerCount: fingerCalculation.data!.fingerCount,
          fingerWidth: fingerCalculation.data!.fingerWidth,
          spaceWidth: fingerCalculation.data!.spaceWidth,
        },
        structuralRating: strengthRating,
        assemblyInstructions: this.generateAssemblyInstructions(fingerSettings),
      },
      warnings: fingerCalculation.warnings,
    };
  }

  validateSettings(settings: JointSettings): GeometryResult<boolean> {
    if (settings.type !== 'finger') {
      return {
        success: false,
        error: {
          type: 'validation',
          message: 'Invalid joint type',
          code: 'INVALID_TYPE',
        },
        warnings: [],
      };
    }

    const fingerSettings = settings as ExtendedFingerJointSettings;
    const warnings: string[] = [];

    // Validate finger dimensions
    if (fingerSettings.finger < this.material.minFeatureSize) {
      return {
        success: false,
        error: {
          type: 'constraint',
          message: `Finger width ${fingerSettings.finger}mm is below minimum feature size`,
          code: 'FINGER_TOO_SMALL',
        },
        warnings,
      };
    }

    if (fingerSettings.space < this.material.burn * 2) {
      warnings.push('Space width may be too small for reliable kerf compensation');
    }

    return {
      success: true,
      data: true,
      warnings,
    };
  }

  getRecommendedSettings(
    edgeLength: number,
    structuralRequirement: 'light' | 'medium' | 'heavy'
  ): ExtendedFingerJointSettings {
    let fingerMultiplier = 2.0;

    switch (structuralRequirement) {
      case 'light':
        fingerMultiplier = 1.5;
        break;
      case 'heavy':
        fingerMultiplier = 2.5;
        break;
    }

    const fingerWidth = this.material.thickness * fingerMultiplier;
    const spaceWidth = fingerWidth * 0.9;

    return {
      type: 'finger',
      finger: fingerWidth,
      space: spaceWidth,
      extra_length: 0.0,
      play: this.material.burn,
      surroundingspaces: 2,
      height: this.material.thickness,
      strength: structuralRequirement,
      kerfCompensated: true,
    };
  }

  calculateStrengthRating(
    settings: JointSettings,
    edgeLength: number
  ): 'poor' | 'adequate' | 'good' | 'excellent' {
    const fingerSettings = settings as ExtendedFingerJointSettings;
    let score = 100;

    // Check finger density
    const fingerCount = Math.floor(edgeLength / (fingerSettings.finger + fingerSettings.space));
    const density = fingerCount / (edgeLength / 10); // fingers per cm

    if (density < 0.5) score -= 30;
    else if (density < 1.0) score -= 15;
    else if (density > 3.0) score -= 10;

    // Check finger to space ratio
    const ratio = fingerSettings.finger / fingerSettings.space;
    if (ratio < 0.7 || ratio > 1.5) score -= 20;

    // Check play tolerance
    if (fingerSettings.play > this.material.thickness * 0.1) score -= 15;

    if (score >= 85) return 'excellent';
    if (score >= 70) return 'good';
    if (score >= 50) return 'adequate';
    return 'poor';
  }

  private addCornerRadius(paths: GeometryPath[], radius: number): GeometryPath[] {
    // TODO: Implement corner rounding
    // This would modify the path commands to add arcs at corners
    return paths;
  }

  private addChamfers(paths: GeometryPath[], chamferSize: number): GeometryPath[] {
    // TODO: Implement corner chamfering
    // This would modify the path commands to add chamfer cuts
    return paths;
  }

  private generateAssemblyInstructions(settings: ExtendedFingerJointSettings): string[] {
    const instructions: string[] = [];

    instructions.push('Ensure all finger joints are completely cut through material');

    if (settings.play > 0.1) {
      instructions.push('Joints have assembly tolerance - may require light sanding for tight fit');
    } else {
      instructions.push('Joints are designed for press-fit assembly');
    }

    if (settings.strength === 'heavy') {
      instructions.push('Consider applying wood glue to finger joints for maximum strength');
    }

    return instructions;
  }
}

/**
 * Tab joint calculator implementation
 */
export class TabJointCalculator extends BaseJointCalculator {
  calculateJoint(
    startPoint: Point2D,
    endPoint: Point2D,
    settings: JointSettings,
    isOutward: boolean = true
  ): GeometryResult<JointCalculationResult> {
    if (settings.type !== 'tab') {
      return {
        success: false,
        error: {
          type: 'validation',
          message: 'Invalid joint type for tab joint calculator',
          code: 'INVALID_JOINT_TYPE',
        },
        warnings: [],
      };
    }

    const tabSettings = settings as TabJointSettings;
    const edgeLength = Point.from(startPoint).distanceTo(endPoint);

    // Calculate tab positions
    const tabPositions = this.calculateTabPositions(edgeLength, tabSettings);

    // Generate tab geometry
    const pathResult = this.generateTabPath(
      startPoint,
      endPoint,
      tabPositions,
      tabSettings,
      isOutward
    );

    if (!pathResult.success) {
      return pathResult;
    }

    let paths = [pathResult.data!];

    // Apply kerf compensation if enabled
    if (tabSettings.kerfCompensated) {
      const compensatedResult = this.applyKerfCompensation(paths, isOutward);
      if (!compensatedResult.success) {
        return compensatedResult as GeometryResult<JointCalculationResult>;
      }
      paths = compensatedResult.data!;
    }

    const strengthRating = this.calculateStrengthRating(tabSettings, edgeLength);

    return {
      success: true,
      data: {
        jointType: 'tab',
        edgeLength,
        paths,
        metadata: {
          tabCount: tabSettings.tabCount,
          tabWidth: tabSettings.tabWidth,
          tabPositions,
        },
        structuralRating: strengthRating,
        assemblyInstructions: this.generateTabAssemblyInstructions(tabSettings),
      },
      warnings: [],
    };
  }

  validateSettings(settings: JointSettings): GeometryResult<boolean> {
    if (settings.type !== 'tab') {
      return {
        success: false,
        error: {
          type: 'validation',
          message: 'Invalid joint type',
          code: 'INVALID_TYPE',
        },
        warnings: [],
      };
    }

    const tabSettings = settings as TabJointSettings;
    const warnings: string[] = [];

    if (tabSettings.tabWidth < this.material.minFeatureSize) {
      return {
        success: false,
        error: {
          type: 'constraint',
          message: `Tab width ${tabSettings.tabWidth}mm is below minimum feature size`,
          code: 'TAB_TOO_SMALL',
        },
        warnings,
      };
    }

    if (tabSettings.notchDepth > this.material.thickness) {
      warnings.push('Notch depth exceeds material thickness');
    }

    return {
      success: true,
      data: true,
      warnings,
    };
  }

  getRecommendedSettings(
    edgeLength: number,
    structuralRequirement: 'light' | 'medium' | 'heavy'
  ): TabJointSettings {
    let tabCount = Math.max(2, Math.floor(edgeLength / 30));
    let tabWidth = this.material.thickness * 3;

    if (structuralRequirement === 'heavy') {
      tabCount = Math.floor(tabCount * 1.5);
      tabWidth *= 1.2;
    } else if (structuralRequirement === 'light') {
      tabCount = Math.max(1, Math.floor(tabCount * 0.7));
      tabWidth *= 0.8;
    }

    return {
      type: 'tab',
      tabWidth,
      tabHeight: this.material.thickness,
      tabSpacing: edgeLength / (tabCount + 1),
      tabCount,
      notchDepth: this.material.thickness * 0.8,
      strength: structuralRequirement,
      play: this.material.burn,
      kerfCompensated: true,
    };
  }

  calculateStrengthRating(
    settings: JointSettings,
    edgeLength: number
  ): 'poor' | 'adequate' | 'good' | 'excellent' {
    const tabSettings = settings as TabJointSettings;
    let score = 100;

    // Check tab density
    const density = tabSettings.tabCount / (edgeLength / 10);
    if (density < 0.2) score -= 40;
    else if (density < 0.5) score -= 20;
    else if (density > 2.0) score -= 15;

    // Check tab size
    if (tabSettings.tabWidth < this.material.thickness * 2) score -= 20;
    if (tabSettings.notchDepth < this.material.thickness * 0.5) score -= 15;

    if (score >= 85) return 'excellent';
    if (score >= 70) return 'good';
    if (score >= 50) return 'adequate';
    return 'poor';
  }

  private calculateTabPositions(edgeLength: number, settings: TabJointSettings): number[] {
    const positions: number[] = [];
    const spacing = settings.tabSpacing;

    for (let i = 0; i < settings.tabCount; i++) {
      positions.push(spacing * (i + 1));
    }

    return positions;
  }

  private generateTabPath(
    startPoint: Point2D,
    endPoint: Point2D,
    tabPositions: number[],
    settings: TabJointSettings,
    isOutward: boolean
  ): GeometryResult<GeometryPath> {
    try {
      const commands: PathCommand[] = [];
      const edge = Vector.fromPoints(startPoint, endPoint);
      const edgeDirection = edge.normalize();
      const perpendicular = edgeDirection.perpendicular();

      const tabDirection = perpendicular.scale(
        isOutward ? settings.tabHeight : -settings.tabHeight
      );

      commands.push({ type: 'M', point: startPoint });

      let currentPos = 0;

      for (const tabPos of tabPositions) {
        // Move to tab start
        const tabStart = tabPos - settings.tabWidth / 2;
        if (tabStart > currentPos) {
          const movePoint = Point.from(startPoint).add(edgeDirection.scale(tabStart));
          commands.push({ type: 'L', point: movePoint.toPoint2D() });
        }

        // Draw tab
        const tabStartPoint = Point.from(startPoint).add(edgeDirection.scale(tabStart));
        const tabEndPoint = Point.from(startPoint).add(edgeDirection.scale(tabPos + settings.tabWidth / 2));
        const tabTop1 = tabStartPoint.add(tabDirection);
        const tabTop2 = tabEndPoint.add(tabDirection);

        commands.push({ type: 'L', point: tabTop1.toPoint2D() });
        commands.push({ type: 'L', point: tabTop2.toPoint2D() });
        commands.push({ type: 'L', point: tabEndPoint.toPoint2D() });

        currentPos = tabPos + settings.tabWidth / 2;
      }

      // Complete path to end
      if (currentPos < edge.length()) {
        commands.push({ type: 'L', point: endPoint });
      }

      return {
        success: true,
        data: {
          type: 'cut',
          commands,
          kerfCompensated: false,
        },
        warnings: [],
      };
    } catch (error) {
      return {
        success: false,
        error: {
          type: 'calculation',
          message: `Failed to generate tab path: ${error}`,
          code: 'TAB_PATH_FAILED',
        },
        warnings: [],
      };
    }
  }

  private generateTabAssemblyInstructions(settings: TabJointSettings): string[] {
    const instructions: string[] = [];

    instructions.push('Align tabs with corresponding notches on mating piece');
    instructions.push('Insert tabs into notches with gentle pressure');

    if (settings.play > 0.05) {
      instructions.push('Tabs may require light filing for perfect fit');
    }

    if (settings.strength === 'heavy') {
      instructions.push('Consider using small screws through tabs for permanent assembly');
    }

    return instructions;
  }
}

/**
 * Joint factory for creating appropriate calculators
 */
export class JointFactory {
  /**
   * Create joint calculator for specified type
   */
  static createCalculator(
    jointType: JointType,
    material: MaterialGeometry
  ): BaseJointCalculator {
    switch (jointType) {
      case 'finger':
        return new ModularFingerJointCalculator(material);
      case 'tab':
        return new TabJointCalculator(material);
      case 'living_hinge':
        // TODO: Implement living hinge calculator
        throw new Error('Living hinge calculator not yet implemented');
      case 'groove':
        // TODO: Implement groove calculator
        throw new Error('Groove calculator not yet implemented');
      default:
        throw new Error(`Unknown joint type: ${jointType}`);
    }
  }

  /**
   * Get recommended joint type for application
   */
  static getRecommendedJointType(
    edgeLength: number,
    material: MaterialGeometry,
    structuralRequirement: 'light' | 'medium' | 'heavy',
    assemblyFrequency: 'permanent' | 'occasional' | 'frequent'
  ): JointType {
    // Decision logic for joint type selection
    if (assemblyFrequency === 'frequent') {
      return 'tab'; // Easy to assemble/disassemble
    }

    if (structuralRequirement === 'heavy' && edgeLength > 50) {
      return 'finger'; // Best strength for large edges
    }

    if (material.thickness < 2) {
      return 'tab'; // Easier to cut in thin materials
    }

    // Default to finger joints for most cases
    return 'finger';
  }

  /**
   * Get all available joint types
   */
  static getAvailableJointTypes(): JointType[] {
    return ['finger', 'tab', 'living_hinge', 'groove', 'none'];
  }
}

/**
 * Joint compatibility checker
 */
export class JointCompatibility {
  /**
   * Check if two joint types are compatible for mating edges
   */
  static areCompatible(jointType1: JointType, jointType2: JointType): boolean {
    const compatibilityMatrix: Record<JointType, JointType[]> = {
      finger: ['finger'],
      tab: ['groove', 'none'],
      groove: ['tab'],
      living_hinge: ['none'],
      none: ['tab', 'living_hinge', 'none'],
    };

    return compatibilityMatrix[jointType1]?.includes(jointType2) || false;
  }

  /**
   * Get complementary joint type
   */
  static getComplementaryJoint(jointType: JointType): JointType | null {
    const complementMap: Record<JointType, JointType | null> = {
      finger: 'finger', // Finger joints mate with themselves (offset)
      tab: 'groove',
      groove: 'tab',
      living_hinge: null,
      none: null,
    };

    return complementMap[jointType] || null;
  }
}