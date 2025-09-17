/**
 * Advanced joint architecture extension
 * Integrates advanced joint systems with existing modular architecture
 */

import type {
  JointType,
  MaterialGeometry,
  GeometryResult,
  GeometryPath,
  JointApplicationContext,
} from '@/types/geometry';
import { BaseJointCalculator, JointFactory, JointCompatibility } from './jointArchitecture';

/**
 * Advanced joint factory extension
 * Integrates advanced joint systems with existing architecture
 */
export class AdvancedJointFactory extends JointFactory {
  /**
   * Create advanced joint calculator for specified type
   */
  static createAdvancedCalculator(
    jointType: JointType,
    material: MaterialGeometry
  ): BaseJointCalculator {
    switch (jointType) {
      case 'living_hinge':
        return new LivingHingeCalculator(material);
      case 'groove':
        return new GrooveCalculator(material);
      case 'dovetail':
        return new DovetailCalculator(material);
      case 't_slot':
        return new TSlotCalculator(material);
      case 'puzzle':
        return new PuzzleCalculator(material);
      default:
        return super.createCalculator(jointType, material);
    }
  }

  /**
   * Get all available advanced joint types
   */
  static getAllAvailableJointTypes(): JointType[] {
    return ['finger', 'tab', 'living_hinge', 'groove', 'dovetail', 't_slot', 'puzzle', 'none'];
  }

  /**
   * Get joint types suitable for application context
   */
  static getSuitableJointTypes(context: {
    structuralRequirement: 'light' | 'medium' | 'heavy';
    assemblyFrequency: 'permanent' | 'occasional' | 'frequent';
    aestheticRequirement: 'functional' | 'decorative' | 'artistic';
    material: MaterialGeometry;
  }): JointType[] {
    const suitable: JointType[] = [];

    // Always include basic joints
    suitable.push('finger', 'tab', 'none');

    // Add specialized joints based on context
    if (context.structuralRequirement === 'heavy' && context.material.thickness >= 4) {
      suitable.push('dovetail');
    }

    if (context.assemblyFrequency === 'frequent') {
      suitable.push('t_slot');
    }

    if (context.aestheticRequirement === 'decorative' || context.aestheticRequirement === 'artistic') {
      suitable.push('puzzle', 'living_hinge');
    }

    if (context.material.thickness >= 3) {
      suitable.push('groove'); // For acrylic inserts
    }

    return suitable;
  }

  /**
   * Get recommended joint configuration for box design
   */
  static getRecommendedBoxConfiguration(
    context: JointApplicationContext
  ): {
    corners: JointType[];
    edges: JointType[];
    lid: JointType[];
    reasoning: string[];
  } {
    const { EnhancedJointCompatibility } = require('./jointCompatibility');
    const recommendation = EnhancedJointCompatibility.getRecommendedJoint(context);

    const config = {
      corners: [recommendation.primary],
      edges: recommendation.alternatives.slice(0, 2),
      lid: ['living_hinge', 'tab', 'none'],
      reasoning: [recommendation.reasoning],
    };

    // Adjust based on specific requirements
    if (context.structuralRequirement === 'heavy') {
      config.corners = ['dovetail', 'finger'];
      config.edges = ['finger', 'tab'];
      config.reasoning.push('Heavy structural loads require strong corner joints');
    }

    if (context.assemblyFrequency === 'frequent') {
      config.corners = ['t_slot', 'tab'];
      config.edges = ['t_slot', 'none'];
      config.lid = ['tab', 'none'];
      config.reasoning.push('Frequent assembly requires easy-to-use joints');
    }

    if (context.aestheticRequirement === 'artistic') {
      config.edges.unshift('puzzle');
      config.lid = ['living_hinge', 'puzzle'];
      config.reasoning.push('Artistic applications benefit from decorative joints');
    }

    return config;
  }
}

/**
 * Advanced joint calculators for specialized joint types
 */
export class LivingHingeCalculator extends BaseJointCalculator {
  calculateJoint(edgeLength: number, settings: any): GeometryResult<GeometryPath[]> {
    const { LivingHingeGenerator } = require('./advancedJoints');
    return LivingHingeGenerator.generateLivingHinge(
      edgeLength,
      this.material.thickness,
      settings,
      this.material
    );
  }

  validateSettings(settings: any): GeometryResult<boolean> {
    if (!settings.pattern || !settings.slotWidth || !settings.gapSpacing) {
      return {
        success: false,
        error: {
          type: 'validation',
          message: 'Living hinge settings must include pattern, slotWidth, and gapSpacing',
          code: 'INVALID_LIVING_HINGE_SETTINGS',
        },
        warnings: [],
      };
    }

    if (settings.slotWidth < this.material.minFeatureSize) {
      return {
        success: false,
        error: {
          type: 'validation',
          message: 'Slot width too small for material constraints',
          code: 'INVALID_SLOT_WIDTH',
        },
        warnings: [],
      };
    }

    return { success: true, data: true, warnings: [] };
  }

  calculateCuttingInstructions(edgeLength: number, settings: any): string[] {
    return [
      'Set laser to appropriate power for flex cuts',
      'Ensure consistent cut depth for flexibility',
      'Test flex pattern on scrap material first',
      'Consider grain direction for wood materials',
    ];
  }
}

export class GrooveCalculator extends BaseJointCalculator {
  calculateJoint(edgeLength: number, settings: any): GeometryResult<GeometryPath[]> {
    const { GrooveGenerator } = require('./advancedJoints');
    return GrooveGenerator.generateGroove(edgeLength, settings, this.material);
  }

  validateSettings(settings: any): GeometryResult<boolean> {
    if (!settings.depth || !settings.width) {
      return {
        success: false,
        error: {
          type: 'validation',
          message: 'Groove settings must include depth and width',
          code: 'INVALID_GROOVE_SETTINGS',
        },
        warnings: [],
      };
    }

    if (settings.depth >= this.material.thickness) {
      return {
        success: false,
        error: {
          type: 'validation',
          message: 'Groove depth cannot exceed material thickness',
          code: 'INVALID_GROOVE_DEPTH',
        },
        warnings: [],
      };
    }

    return { success: true, data: true, warnings: [] };
  }

  calculateCuttingInstructions(edgeLength: number, settings: any): string[] {
    return [
      'Use appropriate power setting for groove depth',
      'Ensure consistent groove width for panel fit',
      'Test fit with actual panel material',
      'Consider adding chamfer for easier insertion',
    ];
  }
}

export class DovetailCalculator extends BaseJointCalculator {
  calculateJoint(edgeLength: number, settings: any, isTail: boolean = true): GeometryResult<GeometryPath[]> {
    const { DovetailGenerator } = require('./specializedJoints');
    return DovetailGenerator.generateDovetail(edgeLength, settings, this.material, isTail);
  }

  validateSettings(settings: any): GeometryResult<boolean> {
    if (!settings.angle || !settings.tailWidth || !settings.pinWidth) {
      return {
        success: false,
        error: {
          type: 'validation',
          message: 'Dovetail settings must include angle, tailWidth, and pinWidth',
          code: 'INVALID_DOVETAIL_SETTINGS',
        },
        warnings: [],
      };
    }

    if (settings.angle < 5 || settings.angle > 20) {
      return {
        success: false,
        error: {
          type: 'validation',
          message: 'Dovetail angle must be between 5 and 20 degrees',
          code: 'INVALID_DOVETAIL_ANGLE',
        },
        warnings: [],
      };
    }

    if (settings.depth > this.material.thickness * 0.9) {
      return {
        success: false,
        error: {
          type: 'validation',
          message: 'Dovetail depth too large for material thickness',
          code: 'INVALID_DOVETAIL_DEPTH',
        },
        warnings: [],
      };
    }

    return { success: true, data: true, warnings: [] };
  }

  calculateCuttingInstructions(edgeLength: number, settings: any): string[] {
    return [
      'Ensure precise angle cutting for proper fit',
      'Test joint fit before final assembly',
      'Sand joint surfaces for smooth assembly',
      'Consider using jig for consistent angles',
    ];
  }
}

export class TSlotCalculator extends BaseJointCalculator {
  calculateJoint(edgeLength: number, settings: any, isSlot: boolean = true): GeometryResult<GeometryPath[]> {
    const { TSlotGenerator } = require('./specializedJoints');
    return TSlotGenerator.generateTSlot(edgeLength, settings, this.material, isSlot);
  }

  validateSettings(settings: any): GeometryResult<boolean> {
    if (!settings.slotWidth || !settings.headWidth || !settings.neckWidth) {
      return {
        success: false,
        error: {
          type: 'validation',
          message: 'T-slot settings must include slotWidth, headWidth, and neckWidth',
          code: 'INVALID_TSLOT_SETTINGS',
        },
        warnings: [],
      };
    }

    if (settings.headWidth <= settings.neckWidth) {
      return {
        success: false,
        error: {
          type: 'validation',
          message: 'T-slot head width must be greater than neck width',
          code: 'INVALID_TSLOT_DIMENSIONS',
        },
        warnings: [],
      };
    }

    if (settings.slotDepth > this.material.thickness * 0.8) {
      return {
        success: false,
        error: {
          type: 'validation',
          message: 'T-slot depth too large for material thickness',
          code: 'INVALID_TSLOT_DEPTH',
        },
        warnings: [],
      };
    }

    return { success: true, data: true, warnings: [] };
  }

  calculateCuttingInstructions(edgeLength: number, settings: any): string[] {
    return [
      'Ensure clean cuts for smooth sliding action',
      'Test T-tab fit in T-slot before assembly',
      'Consider adding lubricant for easier assembly',
      'Maintain consistent tolerances across all pieces',
    ];
  }
}

export class PuzzleCalculator extends BaseJointCalculator {
  calculateJoint(edgeLength: number, settings: any, isPositive: boolean = true): GeometryResult<GeometryPath[]> {
    const { PuzzleJointGenerator } = require('./specializedJoints');
    return PuzzleJointGenerator.generatePuzzleJoint(edgeLength, settings, this.material, isPositive);
  }

  validateSettings(settings: any): GeometryResult<boolean> {
    if (!settings.puzzleType || !settings.complexity) {
      return {
        success: false,
        error: {
          type: 'validation',
          message: 'Puzzle settings must include puzzleType and complexity',
          code: 'INVALID_PUZZLE_SETTINGS',
        },
        warnings: [],
      };
    }

    if (settings.complexity < 1 || settings.complexity > 10) {
      return {
        success: false,
        error: {
          type: 'validation',
          message: 'Puzzle complexity must be between 1 and 10',
          code: 'INVALID_PUZZLE_COMPLEXITY',
        },
        warnings: [],
      };
    }

    if (this.material.minFeatureSize > 0.5 && settings.complexity > 3) {
      return {
        success: false,
        error: {
          type: 'validation',
          message: 'High complexity puzzle joints require smaller minimum feature size',
          code: 'INVALID_PUZZLE_DETAIL',
        },
        warnings: [],
      };
    }

    return { success: true, data: true, warnings: [] };
  }

  calculateCuttingInstructions(edgeLength: number, settings: any): string[] {
    return [
      'Use high precision settings for detailed features',
      'Test joint fit incrementally during cutting',
      'Consider material grain direction for strength',
      'Sand lightly if joints are too tight',
    ];
  }
}

/**
 * Enhanced joint compatibility using advanced compatibility matrix
 */
export class EnhancedJointCompatibilityChecker extends JointCompatibility {
  /**
   * Check compatibility with context awareness
   */
  static checkAdvancedCompatibility(
    jointType1: JointType,
    jointType2: JointType,
    context?: JointApplicationContext
  ): { compatible: boolean; score: number; warnings: string[]; recommendations: string[] } {
    if (context) {
      const { EnhancedJointCompatibility } = require('./jointCompatibility');
      return EnhancedJointCompatibility.checkCompatibility(jointType1, jointType2, context);
    }

    // Fall back to basic compatibility
    const compatible = super.areCompatible(jointType1, jointType2);
    return {
      compatible,
      score: compatible ? 75 : 25,
      warnings: [],
      recommendations: [],
    };
  }

  /**
   * Get enhanced complementary joints
   */
  static getEnhancedComplementaryJoints(jointType: JointType): JointType[] {
    const { EnhancedJointCompatibility } = require('./jointCompatibility');
    return EnhancedJointCompatibility.getComplementaryJoint(jointType);
  }

  /**
   * Updated compatibility matrix for all joint types
   */
  static getFullCompatibilityMatrix(): Record<JointType, JointType[]> {
    return {
      finger: ['finger'],
      tab: ['groove', 'none'],
      groove: ['tab'],
      living_hinge: ['none'],
      dovetail: ['dovetail'],
      t_slot: ['t_slot', 'none'],
      puzzle: ['puzzle'],
      none: ['tab', 'living_hinge', 't_slot', 'none'],
    };
  }

  /**
   * Get joint strength rating for structural analysis
   */
  static getJointStrength(jointType: JointType, material: MaterialGeometry): number {
    const strengthMap: Record<JointType, number> = {
      dovetail: 100, // Strongest mechanical connection
      finger: 90,    // Very strong, good for most applications
      t_slot: 70,    // Strong but designed for disassembly
      tab: 60,       // Moderate strength, easy assembly
      puzzle: 50,    // Decorative, moderate strength
      groove: 40,    // Primarily for panels, not structural
      living_hinge: 20, // Flexible, not structurally strong
      none: 10,      // No mechanical connection
    };

    let baseStrength = strengthMap[jointType] || 50;

    // Adjust for material properties
    if (material.thickness < 2) {
      baseStrength *= 0.7; // Thin materials reduce strength
    } else if (material.thickness > 6) {
      baseStrength *= 1.2; // Thick materials increase strength
    }

    if (material.kerf > 0.2) {
      baseStrength *= 0.8; // Large kerf reduces precision and strength
    }

    return Math.min(100, Math.max(0, baseStrength));
  }

  /**
   * Get assembly difficulty rating
   */
  static getAssemblyDifficulty(jointType: JointType): number {
    const difficultyMap: Record<JointType, number> = {
      none: 10,         // No assembly required
      tab: 20,          // Very easy
      t_slot: 30,       // Easy, designed for assembly
      finger: 50,       // Moderate precision required
      groove: 60,       // Requires panel insertion
      puzzle: 70,       // Complex shapes require care
      living_hinge: 80, // Requires material flexibility testing
      dovetail: 90,     // High precision required
    };

    return difficultyMap[jointType] || 50;
  }
}

/**
 * Advanced joint selection and optimization utilities
 */
export class JointOptimizer {
  /**
   * Optimize joint selection for entire box design
   */
  static optimizeBoxJoints(
    context: JointApplicationContext,
    constraints?: {
      maxDifficulty?: number;
      minStrength?: number;
      preferredTypes?: JointType[];
      avoidTypes?: JointType[];
    }
  ): {
    corner: JointType;
    edge: JointType;
    lid: JointType;
    optimizationScore: number;
    reasoning: string[];
  } {
    const available = AdvancedJointFactory.getSuitableJointTypes(context);
    const constraints_ = constraints || {};

    // Filter by constraints
    let candidates = available.filter(joint => {
      if (constraints_.avoidTypes?.includes(joint)) return false;
      if (constraints_.preferredTypes && !constraints_.preferredTypes.includes(joint)) return false;

      const difficulty = EnhancedJointCompatibilityChecker.getAssemblyDifficulty(joint);
      if (constraints_.maxDifficulty && difficulty > constraints_.maxDifficulty) return false;

      const strength = EnhancedJointCompatibilityChecker.getJointStrength(joint, context.material);
      if (constraints_.minStrength && strength < constraints_.minStrength) return false;

      return true;
    });

    if (candidates.length === 0) {
      candidates = ['finger', 'tab', 'none']; // Fallback
    }

    // Score each joint type
    const scoreJoint = (joint: JointType): number => {
      const strength = EnhancedJointCompatibilityChecker.getJointStrength(joint, context.material);
      const difficulty = EnhancedJointCompatibilityChecker.getAssemblyDifficulty(joint);
      const compatibility = this.getContextCompatibility(joint, context);

      // Weight factors based on context
      const strengthWeight = context.structuralRequirement === 'heavy' ? 0.5 : 0.3;
      const difficultyWeight = context.assemblyFrequency === 'frequent' ? 0.3 : 0.1;
      const compatibilityWeight = 0.4;

      return (strength * strengthWeight) +
             ((100 - difficulty) * difficultyWeight) +
             (compatibility * compatibilityWeight);
    };

    // Find best joints
    const scored = candidates.map(joint => ({
      joint,
      score: scoreJoint(joint),
    })).sort((a, b) => b.score - a.score);

    const corner = scored[0].joint;
    const edge = scored.find(s => s.joint !== corner)?.joint || scored[0].joint;
    const lid = this.selectLidJoint(context, [corner, edge]);

    return {
      corner,
      edge,
      lid,
      optimizationScore: (scored[0].score + (scored[1]?.score || scored[0].score)) / 2,
      reasoning: this.generateOptimizationReasoning(corner, edge, lid, context),
    };
  }

  private static getContextCompatibility(joint: JointType, context: JointApplicationContext): number {
    const { EnhancedJointCompatibility } = require('./jointCompatibility');
    const recommendation = EnhancedJointCompatibility.getRecommendedJoint(context);

    if (joint === recommendation.primary) return 100;
    if (recommendation.alternatives.includes(joint)) return 80;
    return 50;
  }

  private static selectLidJoint(context: JointApplicationContext, usedJoints: JointType[]): JointType {
    // Prefer living hinges for lids unless inappropriate
    if (context.aestheticRequirement !== 'functional' &&
        context.structuralRequirement === 'light' &&
        context.material.thickness >= 2) {
      return 'living_hinge';
    }

    // Use simple joints for functional designs
    if (!usedJoints.includes('tab')) return 'tab';
    if (!usedJoints.includes('none')) return 'none';

    return 'tab'; // Default fallback
  }

  private static generateOptimizationReasoning(
    corner: JointType,
    edge: JointType,
    lid: JointType,
    context: JointApplicationContext
  ): string[] {
    const reasoning: string[] = [];

    reasoning.push(`Corner joints: ${corner} selected for ${context.structuralRequirement} structural requirements`);
    reasoning.push(`Edge joints: ${edge} chosen to complement corner design`);
    reasoning.push(`Lid joint: ${lid} appropriate for ${context.aestheticRequirement} aesthetic`);

    if (context.assemblyFrequency === 'frequent') {
      reasoning.push('Joint selection optimized for frequent assembly/disassembly');
    }

    if (context.material.thickness < 3) {
      reasoning.push('Joint selection adapted for thin material constraints');
    }

    return reasoning;
  }
}