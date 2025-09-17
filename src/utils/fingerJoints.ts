/**
 * Finger joint calculation system foundation
 * Based on Boxes.py finger joint algorithms adapted for TypeScript
 */

import type {
  Point2D,
  Vector2D,
  FingerJointSettings,
  FingerJointCalculation,
  MaterialGeometry,
  GeometryResult,
  PathCommand,
  GeometryPath,
} from '@/types/geometry';
import { Point, Vector, GeometryRenderer } from './geometry';
import { MaterialCalculations } from './materialCalculations';

/**
 * Finger joint calculation engine
 * Implements Boxes.py finger joint algorithms
 */
export class FingerJointCalculator {
  /**
   * Calculate finger joint pattern for an edge
   * Based on Boxes.py calcFingers method
   */
  static calculateFingers(
    edgeLength: number,
    settings: FingerJointSettings,
    material: MaterialGeometry,
    bedBolts?: number
  ): GeometryResult<FingerJointCalculation> {
    try {
      const { space, finger, surroundingspaces } = settings;

      // Calculate basic finger count
      // Formula from Boxes.py: (length - (surroundingspaces - 1) * space) / (space + finger)
      let fingerCount = Math.floor(
        (edgeLength - (surroundingspaces - 1) * space) / (space + finger)
      );

      // Ensure at least one finger if length allows
      if (fingerCount === 0 && edgeLength > finger + 1.0 * material.thickness) {
        fingerCount = 1;
      }

      // Adjust for bed bolts if specified
      if (bedBolts && bedBolts > 0) {
        fingerCount = Math.min(fingerCount, bedBolts);
      }

      // Ensure minimum finger count for structural integrity
      fingerCount = Math.max(fingerCount, 1);

      // Calculate actual dimensions
      const totalFingerWidth = fingerCount * finger;
      const totalSpaceWidth = (fingerCount - 1) * space;
      const usedLength = totalFingerWidth + totalSpaceWidth;
      const leftoverSpace = edgeLength - usedLength;

      // Distribute leftover space
      const adjustedSpaceWidth = fingerCount > 1 ? space + leftoverSpace / (fingerCount - 1) : space;

      // Calculate finger and space positions
      const fingerPositions: number[] = [];
      const spacePositions: number[] = [];

      let currentPos = 0;
      for (let i = 0; i < fingerCount; i++) {
        fingerPositions.push(currentPos);
        currentPos += finger;

        if (i < fingerCount - 1) {
          spacePositions.push(currentPos);
          currentPos += adjustedSpaceWidth;
        }
      }

      // Validate results
      const validation = this.validateFingerJoint(
        { fingerCount, fingerWidth: finger, spaceWidth: adjustedSpaceWidth } as any,
        material
      );

      return {
        success: validation.success,
        data: {
          fingerCount,
          fingerWidth: finger,
          spaceWidth: adjustedSpaceWidth,
          totalLength: edgeLength,
          leftoverSpace,
          fingerPositions,
          spacePositions,
        },
        error: validation.error,
        warnings: validation.warnings,
      };
    } catch (error) {
      return {
        success: false,
        error: {
          type: 'calculation',
          message: `Failed to calculate finger joint: ${error}`,
          code: 'FINGER_CALCULATION_FAILED',
        },
        warnings: [],
      };
    }
  }

  /**
   * Calculate finger length based on corner angle
   * Based on Boxes.py fingerLength method
   */
  static calculateFingerLength(
    angle: number,
    settings: FingerJointSettings,
    material: MaterialGeometry
  ): GeometryResult<{ fingerLength: number; spaceRecess: number }> {
    try {
      // Sharp corners (90 degrees or more)
      if (angle >= 90 || angle <= -90) {
        return {
          success: true,
          data: {
            fingerLength: material.thickness + settings.extra_length,
            spaceRecess: 0.0,
          },
          warnings: [],
        };
      }

      // Inner blunt corners (negative angles)
      if (angle < 0) {
        const fingerLength = Math.sin((Math.abs(angle) * Math.PI) / 180) * material.thickness + settings.extra_length;
        return {
          success: true,
          data: {
            fingerLength,
            spaceRecess: 0,
          },
          warnings: [],
        };
      }

      // Blunt corners (0 to 90 degrees)
      const a = 90 - (180 - angle) / 2.0;
      const fingerLength = material.thickness * Math.tan((a * Math.PI) / 180);
      const b = 90 - 2 * a;
      const spaceRecess = -Math.sin((b * Math.PI) / 180) * fingerLength;

      return {
        success: true,
        data: {
          fingerLength: fingerLength + settings.extra_length,
          spaceRecess,
        },
        warnings: [],
      };
    } catch (error) {
      return {
        success: false,
        error: {
          type: 'calculation',
          message: `Failed to calculate finger length: ${error}`,
          code: 'FINGER_LENGTH_CALCULATION_FAILED',
        },
        warnings: [],
      };
    }
  }

  /**
   * Generate finger joint geometry path
   */
  static generateFingerJointPath(
    startPoint: Point2D,
    endPoint: Point2D,
    calculation: FingerJointCalculation,
    settings: FingerJointSettings,
    material: MaterialGeometry,
    isOutward: boolean = true
  ): GeometryResult<GeometryPath> {
    try {
      const commands: PathCommand[] = [];
      const edge = Vector.fromPoints(startPoint, endPoint);
      const edgeLength = edge.length();
      const edgeDirection = edge.normalize();
      const perpendicular = edgeDirection.perpendicular();

      // Determine finger direction (outward or inward)
      const fingerDirection = perpendicular.scale(
        isOutward ? material.thickness : -material.thickness
      );

      // Start at the beginning of the edge
      commands.push({ type: 'M', point: startPoint });

      let currentPos = 0;
      let fingerIndex = 0;
      let spaceIndex = 0;

      while (currentPos < edgeLength && fingerIndex < calculation.fingerCount) {
        // Move to finger start
        if (calculation.fingerPositions[fingerIndex] > currentPos) {
          const moveDistance = calculation.fingerPositions[fingerIndex] - currentPos;
          const movePoint = Point.from(startPoint).add(edgeDirection.scale(calculation.fingerPositions[fingerIndex]));
          commands.push({ type: 'L', point: movePoint.toPoint2D() });
          currentPos = calculation.fingerPositions[fingerIndex];
        }

        // Draw finger
        const fingerStart = Point.from(startPoint).add(edgeDirection.scale(currentPos));
        const fingerEnd = fingerStart.add(edgeDirection.scale(calculation.fingerWidth));
        const fingerTop1 = fingerStart.add(fingerDirection);
        const fingerTop2 = fingerEnd.add(fingerDirection);

        // Finger geometry
        commands.push({ type: 'L', point: fingerTop1.toPoint2D() });
        commands.push({ type: 'L', point: fingerTop2.toPoint2D() });
        commands.push({ type: 'L', point: fingerEnd.toPoint2D() });

        currentPos += calculation.fingerWidth;
        fingerIndex++;

        // Handle space after finger (if not the last finger)
        if (spaceIndex < calculation.spacePositions.length && fingerIndex < calculation.fingerCount) {
          const spaceEnd = currentPos + calculation.spaceWidth;
          const spaceEndPoint = Point.from(startPoint).add(edgeDirection.scale(spaceEnd));
          commands.push({ type: 'L', point: spaceEndPoint.toPoint2D() });
          currentPos = spaceEnd;
          spaceIndex++;
        }
      }

      // Complete the path to the end
      if (currentPos < edgeLength) {
        commands.push({ type: 'L', point: endPoint });
      }

      return {
        success: true,
        data: {
          type: 'cut',
          commands,
          kerfCompensated: false, // Will be compensated separately
        },
        warnings: [],
      };
    } catch (error) {
      return {
        success: false,
        error: {
          type: 'calculation',
          message: `Failed to generate finger joint path: ${error}`,
          code: 'PATH_GENERATION_FAILED',
        },
        warnings: [],
      };
    }
  }

  /**
   * Validate finger joint dimensions and constraints
   */
  static validateFingerJoint(
    calculation: FingerJointCalculation,
    material: MaterialGeometry
  ): GeometryResult<boolean> {
    const warnings: string[] = [];

    // Check finger width constraints
    const fingerValidation = MaterialCalculations.validateMaterialConstraints(
      material,
      calculation.fingerWidth
    );
    if (!fingerValidation.success) {
      return fingerValidation as GeometryResult<boolean>;
    }
    warnings.push(...fingerValidation.warnings);

    // Check space width constraints
    if (calculation.spaceWidth < material.burn * 2) {
      warnings.push(
        `Space width ${calculation.spaceWidth}mm may be too small for kerf compensation (${material.burn * 2}mm)`
      );
    }

    // Check structural integrity
    if (calculation.fingerCount < 2 && calculation.totalLength > material.thickness * 10) {
      warnings.push('Long edge with few fingers may lack structural integrity');
    }

    // Check finger ratio
    const fingerRatio = calculation.fingerWidth / calculation.spaceWidth;
    if (fingerRatio < 0.5 || fingerRatio > 3.0) {
      warnings.push(`Finger to space ratio ${fingerRatio.toFixed(2)} may cause assembly issues`);
    }

    return {
      success: true,
      data: true,
      warnings,
    };
  }

  /**
   * Calculate optimal finger joint settings for given edge length
   */
  static calculateOptimalSettings(
    edgeLength: number,
    material: MaterialGeometry,
    structuralRequirement: 'light' | 'medium' | 'heavy' = 'medium'
  ): GeometryResult<FingerJointSettings> {
    try {
      // Base finger width on material thickness
      let baseFingerWidth = material.thickness * 2;

      // Adjust for structural requirements
      switch (structuralRequirement) {
        case 'light':
          baseFingerWidth *= 0.8;
          break;
        case 'heavy':
          baseFingerWidth *= 1.3;
          break;
        default:
          // Medium - no adjustment
          break;
      }

      // Calculate space width (typically 80-120% of finger width)
      const spaceWidth = baseFingerWidth * 1.0;

      // Calculate finger count
      const idealFingerCount = Math.floor(edgeLength / (baseFingerWidth + spaceWidth));
      const actualFingerCount = Math.max(2, Math.min(idealFingerCount, Math.floor(edgeLength / (material.thickness * 2))));

      // Adjust finger width to fit exactly
      const adjustedFingerWidth = (edgeLength - (actualFingerCount - 1) * spaceWidth) / actualFingerCount;

      // Validate adjusted width
      if (adjustedFingerWidth < material.minFeatureSize) {
        return {
          success: false,
          error: {
            type: 'constraint',
            message: `Cannot fit fingers with minimum feature size on edge length ${edgeLength}mm`,
            code: 'EDGE_TOO_SHORT',
          },
          warnings: [],
        };
      }

      const settings: FingerJointSettings = {
        space: spaceWidth,
        finger: adjustedFingerWidth,
        extra_length: 0.0,
        play: material.burn, // Play equals burn compensation
        surroundingspaces: 2,
        height: material.thickness,
      };

      return {
        success: true,
        data: settings,
        warnings: [],
      };
    } catch (error) {
      return {
        success: false,
        error: {
          type: 'calculation',
          message: `Failed to calculate optimal settings: ${error}`,
          code: 'OPTIMAL_SETTINGS_FAILED',
        },
        warnings: [],
      };
    }
  }

  /**
   * Generate matching finger joint for opposite edge
   */
  static generateMatchingJoint(
    originalCalculation: FingerJointCalculation,
    settings: FingerJointSettings,
    material: MaterialGeometry
  ): GeometryResult<FingerJointCalculation> {
    try {
      // Matching joint has spaces where original has fingers
      const matchingCalculation: FingerJointCalculation = {
        fingerCount: originalCalculation.fingerCount - 1, // One less finger
        fingerWidth: originalCalculation.spaceWidth, // Spaces become fingers
        spaceWidth: originalCalculation.fingerWidth, // Fingers become spaces
        totalLength: originalCalculation.totalLength,
        leftoverSpace: originalCalculation.leftoverSpace,
        fingerPositions: [...originalCalculation.spacePositions], // Swap positions
        spacePositions: [...originalCalculation.fingerPositions],
      };

      // Validate matching joint
      const validation = this.validateFingerJoint(matchingCalculation, material);

      return {
        success: validation.success,
        data: matchingCalculation,
        error: validation.error,
        warnings: validation.warnings,
      };
    } catch (error) {
      return {
        success: false,
        error: {
          type: 'calculation',
          message: `Failed to generate matching joint: ${error}`,
          code: 'MATCHING_JOINT_FAILED',
        },
        warnings: [],
      };
    }
  }

  /**
   * Apply kerf compensation to finger joint path
   */
  static applyKerfCompensation(
    path: GeometryPath,
    material: MaterialGeometry,
    isExterior: boolean = true
  ): GeometryResult<GeometryPath> {
    try {
      if (path.kerfCompensated) {
        return {
          success: true,
          data: path,
          warnings: ['Path already kerf compensated'],
        };
      }

      // Extract points from path commands
      const points: Point2D[] = [];
      for (const command of path.commands) {
        if (command.type === 'M' || command.type === 'L') {
          points.push(command.point);
        }
        // TODO: Handle curves when needed
      }

      // Apply kerf compensation to points
      const compensationResult = MaterialCalculations.applyKerfToPoints(
        points,
        material,
        !isExterior // Inward for exterior cuts, outward for interior cuts
      );

      if (!compensationResult.success) {
        return compensationResult as GeometryResult<GeometryPath>;
      }

      // Reconstruct path with compensated points
      const compensatedCommands: PathCommand[] = [];
      const compensatedPoints = compensationResult.data!;

      if (compensatedPoints.length > 0) {
        compensatedCommands.push({ type: 'M', point: compensatedPoints[0] });
        for (let i = 1; i < compensatedPoints.length; i++) {
          compensatedCommands.push({ type: 'L', point: compensatedPoints[i] });
        }
      }

      return {
        success: true,
        data: {
          type: path.type,
          commands: compensatedCommands,
          kerfCompensated: true,
        },
        warnings: compensationResult.warnings,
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
}

/**
 * Finger joint settings presets for common use cases
 */
export class FingerJointPresets {
  /**
   * Get preset settings for material type and thickness
   */
  static getPreset(
    materialType: 'plywood' | 'acrylic' | 'mdf' | 'cardboard' | 'custom',
    thickness: number,
    strength: 'light' | 'medium' | 'heavy' = 'medium'
  ): FingerJointSettings {
    const baseSettings = {
      plywood: {
        fingerMultiplier: 2.0,
        spaceMultiplier: 2.0,
        extraLength: 0.0,
        playMultiplier: 0.1,
      },
      acrylic: {
        fingerMultiplier: 1.8,
        spaceMultiplier: 1.8,
        extraLength: 0.1,
        playMultiplier: 0.15,
      },
      mdf: {
        fingerMultiplier: 2.2,
        spaceMultiplier: 2.2,
        extraLength: 0.0,
        playMultiplier: 0.1,
      },
      cardboard: {
        fingerMultiplier: 3.0,
        spaceMultiplier: 3.0,
        extraLength: 0.0,
        playMultiplier: 0.05,
      },
      custom: {
        fingerMultiplier: 2.0,
        spaceMultiplier: 2.0,
        extraLength: 0.0,
        playMultiplier: 0.1,
      },
    };

    const preset = baseSettings[materialType];
    let strengthMultiplier = 1.0;

    switch (strength) {
      case 'light':
        strengthMultiplier = 0.8;
        break;
      case 'heavy':
        strengthMultiplier = 1.3;
        break;
    }

    return {
      space: thickness * preset.spaceMultiplier * strengthMultiplier,
      finger: thickness * preset.fingerMultiplier * strengthMultiplier,
      extra_length: preset.extraLength,
      play: thickness * preset.playMultiplier,
      surroundingspaces: 2,
      height: thickness,
    };
  }

  /**
   * Get settings optimized for specific box dimensions
   */
  static getOptimizedSettings(
    boxDimensions: { width: number; height: number; depth: number },
    material: MaterialGeometry,
    edgeLength: number
  ): FingerJointSettings {
    // Calculate scale factor based on box size
    const avgDimension = (boxDimensions.width + boxDimensions.height + boxDimensions.depth) / 3;
    const scaleFactor = Math.max(0.5, Math.min(2.0, avgDimension / 100));

    // Base finger size on edge length and material thickness
    const baseFingerSize = Math.max(material.thickness * 1.5, edgeLength / 20);
    const scaledFingerSize = baseFingerSize * scaleFactor;

    return {
      space: scaledFingerSize,
      finger: scaledFingerSize,
      extra_length: 0.0,
      play: material.burn,
      surroundingspaces: 2,
      height: material.thickness,
    };
  }
}

/**
 * Finger joint quality assessment utilities
 */
export class FingerJointQuality {
  /**
   * Assess finger joint quality and provide recommendations
   */
  static assessQuality(
    calculation: FingerJointCalculation,
    settings: FingerJointSettings,
    material: MaterialGeometry,
    edgeLength: number
  ): {
    qualityScore: number; // 0-100
    issues: string[];
    recommendations: string[];
    structuralRating: 'poor' | 'adequate' | 'good' | 'excellent';
  } {
    const issues: string[] = [];
    const recommendations: string[] = [];
    let qualityScore = 100;

    // Check finger count
    const fingerDensity = calculation.fingerCount / (edgeLength / 10); // fingers per cm
    if (fingerDensity < 0.3) {
      issues.push('Too few fingers for edge length');
      recommendations.push('Increase finger count or reduce finger size');
      qualityScore -= 20;
    } else if (fingerDensity > 2.0) {
      issues.push('Too many small fingers');
      recommendations.push('Reduce finger count or increase finger size');
      qualityScore -= 10;
    }

    // Check finger to space ratio
    const ratio = calculation.fingerWidth / calculation.spaceWidth;
    if (ratio < 0.7 || ratio > 1.5) {
      issues.push('Poor finger to space ratio');
      recommendations.push('Adjust finger and space widths to be more balanced');
      qualityScore -= 15;
    }

    // Check material constraints
    if (calculation.fingerWidth < material.minFeatureSize) {
      issues.push('Finger width below minimum feature size');
      recommendations.push(`Increase finger width to at least ${material.minFeatureSize}mm`);
      qualityScore -= 30;
    }

    // Check kerf compensation compatibility
    if (calculation.spaceWidth < material.burn * 3) {
      issues.push('Space width may be too small for reliable kerf compensation');
      recommendations.push('Increase space width or reduce kerf compensation');
      qualityScore -= 15;
    }

    // Determine structural rating
    let structuralRating: 'poor' | 'adequate' | 'good' | 'excellent' = 'excellent';
    if (qualityScore < 60) structuralRating = 'poor';
    else if (qualityScore < 75) structuralRating = 'adequate';
    else if (qualityScore < 90) structuralRating = 'good';

    return {
      qualityScore: Math.max(0, qualityScore),
      issues,
      recommendations,
      structuralRating,
    };
  }
}