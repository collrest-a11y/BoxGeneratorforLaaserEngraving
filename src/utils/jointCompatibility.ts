/**
 * Joint compatibility matrix and advanced joint management system
 * Extends the modular joint architecture with comprehensive compatibility checking
 */

import type {
  JointType,
  MaterialGeometry,
  FingerJointSettings,
  LivingHingeSettings,
  GrooveSettings,
  DovetailSettings,
  TSlotSettings,
  PuzzleJointSettings,
  AdvancedFingerJointSettings,
} from '@/types/geometry';

/**
 * Joint application context for compatibility decisions
 */
export interface JointApplicationContext {
  edgeLength: number;
  material: MaterialGeometry;
  structuralRequirement: 'light' | 'medium' | 'heavy';
  assemblyFrequency: 'permanent' | 'occasional' | 'frequent';
  aestheticRequirement: 'functional' | 'decorative' | 'artistic';
  environmentalFactors: {
    humidity: boolean;
    temperature: boolean;
    stress: boolean;
  };
}

/**
 * Joint compatibility rating
 */
export interface CompatibilityRating {
  compatible: boolean;
  score: number; // 0-100, higher is better
  warnings: string[];
  recommendations: string[];
}

/**
 * Joint pairing configuration
 */
export interface JointPairing {
  joint1: JointType;
  joint2: JointType;
  relationship: 'mating' | 'adjacent' | 'opposing';
  compatibility: CompatibilityRating;
}

/**
 * Enhanced joint compatibility matrix with contextual analysis
 */
export class EnhancedJointCompatibility {
  /**
   * Comprehensive compatibility matrix
   */
  private static readonly COMPATIBILITY_MATRIX: Record<JointType, Record<JointType, number>> = {
    [JointType.FINGER]: {
      [JointType.FINGER]: 100,        // Perfect match
      [JointType.TAB]: 30,            // Poor combination
      [JointType.GROOVE]: 10,         // Very poor
      [JointType.LIVING_HINGE]: 5,    // Not recommended
      [JointType.DOVETAIL]: 20,       // Poor
      [JointType.T_SLOT]: 15,         // Poor
      [JointType.PUZZLE]: 25,         // Fair for decorative
      [JointType.NONE]: 80,           // Good for assembly
    },
    [JointType.TAB]: {
      [JointType.FINGER]: 30,
      [JointType.TAB]: 40,            // Can work with offsets
      [JointType.GROOVE]: 95,         // Excellent match
      [JointType.LIVING_HINGE]: 10,
      [JointType.DOVETAIL]: 15,
      [JointType.T_SLOT]: 60,         // Good for modular
      [JointType.PUZZLE]: 20,
      [JointType.NONE]: 90,
    },
    [JointType.GROOVE]: {
      [JointType.FINGER]: 10,
      [JointType.TAB]: 95,            // Perfect for acrylic inserts
      [JointType.GROOVE]: 20,         // Not typically used
      [JointType.LIVING_HINGE]: 5,
      [JointType.DOVETAIL]: 10,
      [JointType.T_SLOT]: 40,
      [JointType.PUZZLE]: 15,
      [JointType.NONE]: 85,
    },
    [JointType.LIVING_HINGE]: {
      [JointType.FINGER]: 5,
      [JointType.TAB]: 10,
      [JointType.GROOVE]: 5,
      [JointType.LIVING_HINGE]: 30,   // Multiple hinges possible
      [JointType.DOVETAIL]: 5,
      [JointType.T_SLOT]: 5,
      [JointType.PUZZLE]: 5,
      [JointType.NONE]: 100,          // Perfect for flexible connections
    },
    [JointType.DOVETAIL]: {
      [JointType.FINGER]: 20,
      [JointType.TAB]: 15,
      [JointType.GROOVE]: 10,
      [JointType.LIVING_HINGE]: 5,
      [JointType.DOVETAIL]: 100,      // Perfect match
      [JointType.T_SLOT]: 25,
      [JointType.PUZZLE]: 30,
      [JointType.NONE]: 70,
    },
    [JointType.T_SLOT]: {
      [JointType.FINGER]: 15,
      [JointType.TAB]: 60,            // Good for modular systems
      [JointType.GROOVE]: 40,
      [JointType.LIVING_HINGE]: 5,
      [JointType.DOVETAIL]: 25,
      [JointType.T_SLOT]: 90,         // Excellent for systems
      [JointType.PUZZLE]: 20,
      [JointType.NONE]: 85,
    },
    [JointType.PUZZLE]: {
      [JointType.FINGER]: 25,
      [JointType.TAB]: 20,
      [JointType.GROOVE]: 15,
      [JointType.LIVING_HINGE]: 5,
      [JointType.DOVETAIL]: 30,
      [JointType.T_SLOT]: 20,
      [JointType.PUZZLE]: 100,        // Perfect match
      [JointType.NONE]: 60,
    },
    [JointType.NONE]: {
      [JointType.FINGER]: 80,
      [JointType.TAB]: 90,
      [JointType.GROOVE]: 85,
      [JointType.LIVING_HINGE]: 100,
      [JointType.DOVETAIL]: 70,
      [JointType.T_SLOT]: 85,
      [JointType.PUZZLE]: 60,
      [JointType.NONE]: 50,           // Plain edges
    },
  };

  /**
   * Check compatibility between two joint types with context
   */
  static checkCompatibility(
    joint1: JointType,
    joint2: JointType,
    context: JointApplicationContext
  ): CompatibilityRating {
    const baseScore = this.COMPATIBILITY_MATRIX[joint1]?.[joint2] ?? 0;

    let adjustedScore = baseScore;
    const warnings: string[] = [];
    const recommendations: string[] = [];

    // Apply contextual adjustments
    adjustedScore = this.applyStructuralAdjustment(adjustedScore, joint1, joint2, context, warnings, recommendations);
    adjustedScore = this.applyMaterialAdjustment(adjustedScore, joint1, joint2, context, warnings, recommendations);
    adjustedScore = this.applyAssemblyAdjustment(adjustedScore, joint1, joint2, context, warnings, recommendations);
    adjustedScore = this.applyAestheticAdjustment(adjustedScore, joint1, joint2, context, warnings, recommendations);
    adjustedScore = this.applyEnvironmentalAdjustment(adjustedScore, joint1, joint2, context, warnings, recommendations);

    // Clamp score to valid range
    adjustedScore = Math.max(0, Math.min(100, adjustedScore));

    return {
      compatible: adjustedScore >= 50,
      score: adjustedScore,
      warnings,
      recommendations,
    };
  }

  /**
   * Apply structural requirement adjustments
   */
  private static applyStructuralAdjustment(
    score: number,
    joint1: JointType,
    joint2: JointType,
    context: JointApplicationContext,
    warnings: string[],
    recommendations: string[]
  ): number {
    const { structuralRequirement } = context;

    // Strong joints for heavy structural requirements
    if (structuralRequirement === 'heavy') {
      if (joint1 === JointType.FINGER || joint2 === JointType.FINGER) {
        score += 15; // Finger joints are structurally strong
      }
      if (joint1 === JointType.DOVETAIL || joint2 === JointType.DOVETAIL) {
        score += 20; // Dovetails are excellent for heavy loads
      }
      if (joint1 === JointType.LIVING_HINGE || joint2 === JointType.LIVING_HINGE) {
        score -= 20; // Hinges are weak under heavy loads
        warnings.push('Living hinges not recommended for heavy structural loads');
      }
    }

    // Light joints for decorative applications
    if (structuralRequirement === 'light') {
      if (joint1 === JointType.PUZZLE || joint2 === JointType.PUZZLE) {
        score += 10; // Puzzle joints good for light loads
      }
      if (joint1 === JointType.TAB || joint2 === JointType.TAB) {
        score += 5; // Tabs adequate for light loads
      }
    }

    return score;
  }

  /**
   * Apply material-specific adjustments
   */
  private static applyMaterialAdjustment(
    score: number,
    joint1: JointType,
    joint2: JointType,
    context: JointApplicationContext,
    warnings: string[],
    recommendations: string[]
  ): number {
    const { material } = context;

    // Thin material considerations
    if (material.thickness < 3) {
      if (joint1 === JointType.DOVETAIL || joint2 === JointType.DOVETAIL) {
        score -= 25;
        warnings.push('Dovetail joints may be too fragile in thin materials');
      }
      if (joint1 === JointType.T_SLOT || joint2 === JointType.T_SLOT) {
        score -= 30;
        warnings.push('T-slots require sufficient material thickness');
      }
    }

    // Large kerf considerations
    if (material.kerf > 0.3) {
      if (joint1 === JointType.PUZZLE || joint2 === JointType.PUZZLE) {
        score -= 20;
        warnings.push('Large kerf may compromise puzzle joint detail');
      }
      if (joint1 === JointType.FINGER || joint2 === JointType.FINGER) {
        score -= 10;
        recommendations.push('Consider adjusting finger joint tolerances for large kerf');
      }
    }

    return score;
  }

  /**
   * Apply assembly frequency adjustments
   */
  private static applyAssemblyAdjustment(
    score: number,
    joint1: JointType,
    joint2: JointType,
    context: JointApplicationContext,
    warnings: string[],
    recommendations: string[]
  ): number {
    const { assemblyFrequency } = context;

    if (assemblyFrequency === 'frequent') {
      if (joint1 === JointType.T_SLOT || joint2 === JointType.T_SLOT) {
        score += 20; // T-slots excellent for frequent assembly
      }
      if (joint1 === JointType.TAB || joint2 === JointType.TAB) {
        score += 15; // Tabs good for frequent assembly
      }
      if (joint1 === JointType.DOVETAIL || joint2 === JointType.DOVETAIL) {
        score -= 25; // Dovetails wear with frequent assembly
        warnings.push('Dovetail joints may wear with frequent assembly/disassembly');
      }
    }

    if (assemblyFrequency === 'permanent') {
      if (joint1 === JointType.DOVETAIL || joint2 === JointType.DOVETAIL) {
        score += 15; // Perfect for permanent assembly
      }
      if (joint1 === JointType.FINGER || joint2 === JointType.FINGER) {
        score += 10; // Good for permanent assembly
      }
    }

    return score;
  }

  /**
   * Apply aesthetic requirement adjustments
   */
  private static applyAestheticAdjustment(
    score: number,
    joint1: JointType,
    joint2: JointType,
    context: JointApplicationContext,
    warnings: string[],
    recommendations: string[]
  ): number {
    const { aestheticRequirement } = context;

    if (aestheticRequirement === 'artistic' || aestheticRequirement === 'decorative') {
      if (joint1 === JointType.PUZZLE || joint2 === JointType.PUZZLE) {
        score += 25; // Puzzle joints are highly decorative
      }
      if (joint1 === JointType.DOVETAIL || joint2 === JointType.DOVETAIL) {
        score += 15; // Dovetails are visually appealing
      }
      if (joint1 === JointType.LIVING_HINGE || joint2 === JointType.LIVING_HINGE) {
        score += 10; // Hinges can be decorative
      }
    }

    if (aestheticRequirement === 'functional') {
      if (joint1 === JointType.FINGER || joint2 === JointType.FINGER) {
        score += 10; // Clean, functional appearance
      }
      if (joint1 === JointType.TAB || joint2 === JointType.TAB) {
        score += 5; // Simple and functional
      }
    }

    return score;
  }

  /**
   * Apply environmental factor adjustments
   */
  private static applyEnvironmentalAdjustment(
    score: number,
    joint1: JointType,
    joint2: JointType,
    context: JointApplicationContext,
    warnings: string[],
    recommendations: string[]
  ): number {
    const { environmentalFactors } = context;

    if (environmentalFactors.humidity) {
      if (joint1 === JointType.LIVING_HINGE || joint2 === JointType.LIVING_HINGE) {
        score -= 15;
        warnings.push('Living hinges may be affected by humidity-induced material expansion');
      }
      recommendations.push('Consider material selection for humid environments');
    }

    if (environmentalFactors.stress) {
      if (joint1 === JointType.FINGER || joint2 === JointType.FINGER) {
        score += 10; // Finger joints distribute stress well
      }
      if (joint1 === JointType.DOVETAIL || joint2 === JointType.DOVETAIL) {
        score += 15; // Excellent stress distribution
      }
    }

    if (environmentalFactors.temperature) {
      warnings.push('Consider thermal expansion in joint tolerances');
    }

    return score;
  }

  /**
   * Get recommended joint type for specific application
   */
  static getRecommendedJoint(context: JointApplicationContext): {
    primary: JointType;
    alternatives: JointType[];
    reasoning: string;
  } {
    const { structuralRequirement, assemblyFrequency, aestheticRequirement, material } = context;

    // Heavy structural requirements
    if (structuralRequirement === 'heavy') {
      if (material.thickness >= 5) {
        return {
          primary: JointType.DOVETAIL,
          alternatives: [JointType.FINGER, JointType.T_SLOT],
          reasoning: 'Dovetail joints provide maximum strength for heavy loads in thick materials',
        };
      } else {
        return {
          primary: JointType.FINGER,
          alternatives: [JointType.TAB, JointType.DOVETAIL],
          reasoning: 'Finger joints offer good strength while being suitable for thinner materials',
        };
      }
    }

    // Frequent assembly requirements
    if (assemblyFrequency === 'frequent') {
      return {
        primary: JointType.T_SLOT,
        alternatives: [JointType.TAB, JointType.NONE],
        reasoning: 'T-slot joints designed for repeated assembly and disassembly',
      };
    }

    // Decorative requirements
    if (aestheticRequirement === 'artistic') {
      return {
        primary: JointType.PUZZLE,
        alternatives: [JointType.DOVETAIL, JointType.LIVING_HINGE],
        reasoning: 'Puzzle joints provide unique aesthetic appeal and can be customized',
      };
    }

    // Flexible connections
    if (aestheticRequirement === 'decorative' && structuralRequirement === 'light') {
      return {
        primary: JointType.LIVING_HINGE,
        alternatives: [JointType.NONE, JointType.PUZZLE],
        reasoning: 'Living hinges enable flexible, curved forms with decorative appeal',
      };
    }

    // Default recommendation
    return {
      primary: JointType.FINGER,
      alternatives: [JointType.TAB, JointType.NONE],
      reasoning: 'Finger joints provide a good balance of strength, aesthetics, and ease of manufacturing',
    };
  }

  /**
   * Generate compatibility report for a set of joints
   */
  static generateCompatibilityReport(
    joints: JointType[],
    context: JointApplicationContext
  ): {
    overallCompatibility: number;
    pairings: JointPairing[];
    warnings: string[];
    recommendations: string[];
  } {
    const pairings: JointPairing[] = [];
    const allWarnings: string[] = [];
    const allRecommendations: string[] = [];
    let totalScore = 0;
    let pairCount = 0;

    // Check all joint pairings
    for (let i = 0; i < joints.length; i++) {
      for (let j = i + 1; j < joints.length; j++) {
        const compatibility = this.checkCompatibility(joints[i], joints[j], context);

        pairings.push({
          joint1: joints[i],
          joint2: joints[j],
          relationship: 'mating', // Simplified for now
          compatibility,
        });

        totalScore += compatibility.score;
        pairCount++;
        allWarnings.push(...compatibility.warnings);
        allRecommendations.push(...compatibility.recommendations);
      }
    }

    // Remove duplicates
    const uniqueWarnings = [...new Set(allWarnings)];
    const uniqueRecommendations = [...new Set(allRecommendations)];

    return {
      overallCompatibility: pairCount > 0 ? totalScore / pairCount : 0,
      pairings,
      warnings: uniqueWarnings,
      recommendations: uniqueRecommendations,
    };
  }

  /**
   * Get complementary joint type
   */
  static getComplementaryJoint(jointType: JointType): JointType[] {
    const complementaryMap: Record<JointType, JointType[]> = {
      [JointType.FINGER]: [JointType.FINGER], // Finger joints mate with themselves (offset)
      [JointType.TAB]: [JointType.GROOVE, JointType.NONE],
      [JointType.GROOVE]: [JointType.TAB],
      [JointType.LIVING_HINGE]: [JointType.NONE],
      [JointType.DOVETAIL]: [JointType.DOVETAIL], // Pins mate with tails
      [JointType.T_SLOT]: [JointType.T_SLOT, JointType.NONE], // T-tab mates with T-slot
      [JointType.PUZZLE]: [JointType.PUZZLE], // Positive mates with negative
      [JointType.NONE]: [JointType.TAB, JointType.LIVING_HINGE, JointType.T_SLOT, JointType.NONE],
    };

    return complementaryMap[jointType] || [JointType.NONE];
  }
}