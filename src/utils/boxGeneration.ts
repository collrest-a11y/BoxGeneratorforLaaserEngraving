/**
 * Parametric box generation algorithms
 * Based on Boxes.py box generation algorithms adapted for TypeScript
 */

import type {
  Point2D,
  Dimensions3D,
  BoxGeometry,
  BoxFace,
  BoxFaceJoint,
  MaterialGeometry,
  FingerJointSettings,
  FingerJointCalculation,
  GeometryResult,
  GeometryGenerationOptions,
  Rectangle,
  Hole,
  GeometryEngraving,
  JointType,
  EdgeType,
} from '@/types/geometry';
import type { BoxParams, LidConfiguration } from '@/types/boxParams';
import { Point, Vector, PolygonGeometry } from './geometry';
import { MaterialCalculations } from './materialCalculations';
import { FingerJointCalculator, FingerJointPresets } from './fingerJoints';

/**
 * Box generation engine for parametric laser cutting designs
 */
export class BoxGenerator {
  /**
   * Generate complete box geometry from parameters
   */
  static generateBox(
    params: BoxParams,
    options: GeometryGenerationOptions
  ): GeometryResult<BoxGeometry> {
    try {
      const { dimensions, material, joints, lid } = params;
      const { width, height, depth } = dimensions;

      // Convert dimensions to mm if needed
      const convertedDims = this.convertDimensions(dimensions);

      // Calculate adjusted dimensions for material thickness
      const adjustedDims = this.calculateAdjustedDimensions(convertedDims, material, joints);

      // Generate individual faces
      const faces: BoxFace[] = [];

      // Generate bottom face (always present)
      const bottomFace = this.generateBottomFace(adjustedDims, material, options);
      if (!bottomFace.success) return bottomFace as GeometryResult<BoxGeometry>;
      faces.push(bottomFace.data!);

      // Generate side faces
      const frontFace = this.generateFrontFace(adjustedDims, material, options);
      if (!frontFace.success) return frontFace as GeometryResult<BoxGeometry>;
      faces.push(frontFace.data!);

      const backFace = this.generateBackFace(adjustedDims, material, options);
      if (!backFace.success) return backFace as GeometryResult<BoxGeometry>;
      faces.push(backFace.data!);

      const leftFace = this.generateLeftFace(adjustedDims, material, options);
      if (!leftFace.success) return leftFace as GeometryResult<BoxGeometry>;
      faces.push(leftFace.data!);

      const rightFace = this.generateRightFace(adjustedDims, material, options);
      if (!rightFace.success) return rightFace as GeometryResult<BoxGeometry>;
      faces.push(rightFace.data!);

      // Generate top/lid if specified
      if (lid.type !== 'none') {
        const topFace = this.generateTopFace(adjustedDims, material, lid, options);
        if (!topFace.success) return topFace as GeometryResult<BoxGeometry>;
        faces.push(topFace.data!);
      }

      // Calculate joint patterns for all faces
      const jointCalculations = this.calculateAllJoints(faces, options);

      // Calculate bounding box and metrics
      const boundingBox = this.calculateBoundingBox(faces);
      const totalArea = this.calculateTotalArea(faces);
      const estimatedCutTime = this.estimateCuttingTime(faces, options.material);

      const boxGeometry: BoxGeometry = {
        id: params.id,
        dimensions: convertedDims,
        material: options.material,
        faces,
        joints: jointCalculations,
        boundingBox,
        totalArea,
        estimatedCutTime,
      };

      return {
        success: true,
        data: boxGeometry,
        warnings: [],
      };
    } catch (error) {
      return {
        success: false,
        error: {
          type: 'calculation',
          message: `Failed to generate box: ${error}`,
          code: 'BOX_GENERATION_FAILED',
        },
        warnings: [],
      };
    }
  }

  /**
   * Convert dimensions to standard units (mm)
   */
  private static convertDimensions(dimensions: Dimensions3D): Dimensions3D {
    // Assuming input is already in mm for now
    // TODO: Add unit conversion if needed
    return { ...dimensions };
  }

  /**
   * Calculate adjusted dimensions based on material thickness and joint type
   */
  private static calculateAdjustedDimensions(
    dimensions: Dimensions3D,
    material: MaterialGeometry,
    jointType: string
  ): Dimensions3D {
    // For finger joints, interior dimensions are reduced by material thickness
    const adjustment = material.thickness;

    return {
      width: dimensions.width - adjustment,
      height: dimensions.height - adjustment,
      depth: dimensions.depth - adjustment,
    };
  }

  /**
   * Generate bottom face of the box
   */
  private static generateBottomFace(
    dimensions: Dimensions3D,
    material: MaterialGeometry,
    options: GeometryGenerationOptions
  ): GeometryResult<BoxFace> {
    try {
      const { width, depth } = dimensions;

      // Calculate finger joint settings for each edge
      const frontEdgeSettings = FingerJointPresets.getOptimizedSettings(
        dimensions,
        material,
        width
      );
      const rightEdgeSettings = FingerJointPresets.getOptimizedSettings(
        dimensions,
        material,
        depth
      );

      const joints: BoxFaceJoint[] = [
        {
          edge: 'top', // Front edge
          type: 'finger',
          settings: frontEdgeSettings,
          compensation: material,
        },
        {
          edge: 'right', // Right edge
          type: 'finger',
          settings: rightEdgeSettings,
          compensation: material,
        },
        {
          edge: 'bottom', // Back edge
          type: 'finger',
          settings: frontEdgeSettings,
          compensation: material,
        },
        {
          edge: 'left', // Left edge
          type: 'finger',
          settings: rightEdgeSettings,
          compensation: material,
        },
      ];

      const face: BoxFace = {
        id: 'bottom',
        type: 'bottom',
        width,
        height: depth,
        thickness: material.thickness,
        joints,
        holes: [],
        engravings: [],
      };

      return {
        success: true,
        data: face,
        warnings: [],
      };
    } catch (error) {
      return {
        success: false,
        error: {
          type: 'calculation',
          message: `Failed to generate bottom face: ${error}`,
          code: 'BOTTOM_FACE_FAILED',
        },
        warnings: [],
      };
    }
  }

  /**
   * Generate front face of the box
   */
  private static generateFrontFace(
    dimensions: Dimensions3D,
    material: MaterialGeometry,
    options: GeometryGenerationOptions
  ): GeometryResult<BoxFace> {
    try {
      const { width, height } = dimensions;

      const horizontalSettings = FingerJointPresets.getOptimizedSettings(
        dimensions,
        material,
        width
      );
      const verticalSettings = FingerJointPresets.getOptimizedSettings(
        dimensions,
        material,
        height
      );

      const joints: BoxFaceJoint[] = [
        {
          edge: 'top',
          type: 'finger',
          settings: horizontalSettings,
          compensation: material,
        },
        {
          edge: 'right',
          type: 'finger',
          settings: verticalSettings,
          compensation: material,
        },
        {
          edge: 'bottom',
          type: 'finger',
          settings: horizontalSettings,
          compensation: material,
        },
        {
          edge: 'left',
          type: 'finger',
          settings: verticalSettings,
          compensation: material,
        },
      ];

      const face: BoxFace = {
        id: 'front',
        type: 'front',
        width,
        height,
        thickness: material.thickness,
        joints,
        holes: [],
        engravings: [],
      };

      return {
        success: true,
        data: face,
        warnings: [],
      };
    } catch (error) {
      return {
        success: false,
        error: {
          type: 'calculation',
          message: `Failed to generate front face: ${error}`,
          code: 'FRONT_FACE_FAILED',
        },
        warnings: [],
      };
    }
  }

  /**
   * Generate back face of the box
   */
  private static generateBackFace(
    dimensions: Dimensions3D,
    material: MaterialGeometry,
    options: GeometryGenerationOptions
  ): GeometryResult<BoxFace> {
    // Back face is identical to front face
    const frontResult = this.generateFrontFace(dimensions, material, options);
    if (!frontResult.success) return frontResult;

    const face = frontResult.data!;
    face.id = 'back';
    face.type = 'back';

    return {
      success: true,
      data: face,
      warnings: frontResult.warnings,
    };
  }

  /**
   * Generate left side face of the box
   */
  private static generateLeftFace(
    dimensions: Dimensions3D,
    material: MaterialGeometry,
    options: GeometryGenerationOptions
  ): GeometryResult<BoxFace> {
    try {
      const { depth, height } = dimensions;

      const horizontalSettings = FingerJointPresets.getOptimizedSettings(
        dimensions,
        material,
        depth
      );
      const verticalSettings = FingerJointPresets.getOptimizedSettings(
        dimensions,
        material,
        height
      );

      const joints: BoxFaceJoint[] = [
        {
          edge: 'top',
          type: 'finger',
          settings: horizontalSettings,
          compensation: material,
        },
        {
          edge: 'right',
          type: 'finger',
          settings: verticalSettings,
          compensation: material,
        },
        {
          edge: 'bottom',
          type: 'finger',
          settings: horizontalSettings,
          compensation: material,
        },
        {
          edge: 'left',
          type: 'finger',
          settings: verticalSettings,
          compensation: material,
        },
      ];

      const face: BoxFace = {
        id: 'left',
        type: 'left',
        width: depth,
        height,
        thickness: material.thickness,
        joints,
        holes: [],
        engravings: [],
      };

      return {
        success: true,
        data: face,
        warnings: [],
      };
    } catch (error) {
      return {
        success: false,
        error: {
          type: 'calculation',
          message: `Failed to generate left face: ${error}`,
          code: 'LEFT_FACE_FAILED',
        },
        warnings: [],
      };
    }
  }

  /**
   * Generate right side face of the box
   */
  private static generateRightFace(
    dimensions: Dimensions3D,
    material: MaterialGeometry,
    options: GeometryGenerationOptions
  ): GeometryResult<BoxFace> {
    // Right face is identical to left face
    const leftResult = this.generateLeftFace(dimensions, material, options);
    if (!leftResult.success) return leftResult;

    const face = leftResult.data!;
    face.id = 'right';
    face.type = 'right';

    return {
      success: true,
      data: face,
      warnings: leftResult.warnings,
    };
  }

  /**
   * Generate top face/lid of the box
   */
  private static generateTopFace(
    dimensions: Dimensions3D,
    material: MaterialGeometry,
    lidConfig: LidConfiguration,
    options: GeometryGenerationOptions
  ): GeometryResult<BoxFace> {
    try {
      const { width, depth } = dimensions;

      let joints: BoxFaceJoint[] = [];

      switch (lidConfig.type) {
        case 'removable':
          // Removable lid sits on top with no joints
          break;
        case 'hinged':
          // Hinged lid has living hinge on one edge
          const hingeSettings = FingerJointPresets.getOptimizedSettings(
            dimensions,
            material,
            width
          );
          joints.push({
            edge: 'bottom', // Hinge edge
            type: 'finger',
            settings: hingeSettings,
            compensation: material,
          });
          break;
        case 'sliding':
          // Sliding lid has groove joints
          // TODO: Implement sliding lid geometry
          break;
      }

      const face: BoxFace = {
        id: 'top',
        type: 'top',
        width,
        height: depth,
        thickness: lidConfig.thickness || material.thickness,
        joints,
        holes: [],
        engravings: [],
      };

      return {
        success: true,
        data: face,
        warnings: [],
      };
    } catch (error) {
      return {
        success: false,
        error: {
          type: 'calculation',
          message: `Failed to generate top face: ${error}`,
          code: 'TOP_FACE_FAILED',
        },
        warnings: [],
      };
    }
  }

  /**
   * Calculate joint patterns for all box faces
   */
  private static calculateAllJoints(
    faces: BoxFace[],
    options: GeometryGenerationOptions
  ): FingerJointCalculation[] {
    const calculations: FingerJointCalculation[] = [];

    for (const face of faces) {
      for (const joint of face.joints) {
        if (joint.type === 'finger') {
          const edgeLength = joint.edge === 'top' || joint.edge === 'bottom'
            ? face.width
            : face.height;

          const calculation = FingerJointCalculator.calculateFingers(
            edgeLength,
            joint.settings,
            options.material
          );

          if (calculation.success) {
            calculations.push(calculation.data!);
          }
        }
      }
    }

    return calculations;
  }

  /**
   * Calculate bounding box for all faces laid out
   */
  private static calculateBoundingBox(faces: BoxFace[]): Rectangle {
    // Simple layout: arrange faces in a row
    let totalWidth = 0;
    let maxHeight = 0;

    for (const face of faces) {
      totalWidth += face.width + 10; // 10mm spacing between faces
      maxHeight = Math.max(maxHeight, face.height);
    }

    return {
      topLeft: { x: 0, y: 0 },
      width: totalWidth,
      height: maxHeight,
    };
  }

  /**
   * Calculate total cutting area
   */
  private static calculateTotalArea(faces: BoxFace[]): number {
    return faces.reduce((total, face) => total + (face.width * face.height), 0);
  }

  /**
   * Estimate cutting time based on face geometry
   */
  private static estimateCuttingTime(faces: BoxFace[], material: MaterialGeometry): number {
    let totalPerimeter = 0;
    let totalArea = 0;

    for (const face of faces) {
      // Basic perimeter calculation
      totalPerimeter += 2 * (face.width + face.height);
      totalArea += face.width * face.height;

      // Add perimeter for holes
      for (const hole of face.holes) {
        if (hole.circle) {
          totalPerimeter += 2 * Math.PI * hole.circle.radius;
        } else if (hole.rectangle) {
          totalPerimeter += 2 * (hole.rectangle.width + hole.rectangle.height);
        }
      }
    }

    // Estimate cutting speed based on material (mm/min)
    const cuttingSpeed = material.thickness <= 3 ? 1000 :
                        material.thickness <= 6 ? 500 : 250;

    // Pierce time (2 seconds per hole/start)
    const pierceCount = faces.length + faces.reduce((count, face) => count + face.holes.length, 0);
    const pierceTime = (pierceCount * 2) / 60; // Convert to minutes

    const cuttingTime = totalPerimeter / cuttingSpeed;

    return cuttingTime + pierceTime;
  }
}

/**
 * Specialized box generators for different box types
 */
export class SpecializedBoxGenerators {
  /**
   * Generate a simple rectangular box
   */
  static generateRectangularBox(
    width: number,
    height: number,
    depth: number,
    material: MaterialGeometry,
    options?: Partial<GeometryGenerationOptions>
  ): GeometryResult<BoxGeometry> {
    const boxParams: BoxParams = {
      id: 'rectangular-box',
      name: 'Rectangular Box',
      dimensions: { width, height, depth, unit: 'mm' },
      material: {
        thickness: material.thickness,
        type: 'custom',
        kerf: material.kerf,
      },
      joints: { type: 'finger' },
      lid: { type: 'removable' },
      engravings: [],
      exportFormat: 'svg',
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    const generationOptions: GeometryGenerationOptions = {
      material,
      jointSettings: FingerJointPresets.getPreset('custom', material.thickness),
      kerfCompensation: true,
      optimizeLayout: true,
      includeGuides: false,
      precision: 3,
      ...options,
    };

    return BoxGenerator.generateBox(boxParams, generationOptions);
  }

  /**
   * Generate a box with custom joint settings
   */
  static generateCustomJointBox(
    dimensions: Dimensions3D,
    material: MaterialGeometry,
    jointSettings: FingerJointSettings,
    lidType: 'none' | 'removable' | 'hinged' = 'removable'
  ): GeometryResult<BoxGeometry> {
    const boxParams: BoxParams = {
      id: 'custom-joint-box',
      name: 'Custom Joint Box',
      dimensions: { ...dimensions, unit: 'mm' },
      material: {
        thickness: material.thickness,
        type: 'custom',
        kerf: material.kerf,
      },
      joints: { type: 'finger' },
      lid: { type: lidType },
      engravings: [],
      exportFormat: 'svg',
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    const generationOptions: GeometryGenerationOptions = {
      material,
      jointSettings,
      kerfCompensation: true,
      optimizeLayout: true,
      includeGuides: false,
      precision: 3,
    };

    return BoxGenerator.generateBox(boxParams, generationOptions);
  }

  /**
   * Generate a tray (box without top)
   */
  static generateTray(
    width: number,
    depth: number,
    height: number,
    material: MaterialGeometry
  ): GeometryResult<BoxGeometry> {
    const boxParams: BoxParams = {
      id: 'tray-box',
      name: 'Tray Box',
      dimensions: { width, height, depth, unit: 'mm' },
      material: {
        thickness: material.thickness,
        type: 'custom',
        kerf: material.kerf,
      },
      joints: { type: 'finger' },
      lid: { type: 'none' }, // Tray has no lid
      engravings: [],
      exportFormat: 'svg',
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    const generationOptions: GeometryGenerationOptions = {
      material,
      jointSettings: FingerJointPresets.getPreset('custom', material.thickness),
      kerfCompensation: true,
      optimizeLayout: true,
      includeGuides: false,
      precision: 3,
    };

    return BoxGenerator.generateBox(boxParams, generationOptions);
  }

  /**
   * Generate a box with dividers
   */
  static generateDividerBox(
    dimensions: Dimensions3D,
    material: MaterialGeometry,
    dividers: {
      vertical: number;
      horizontal: number;
    }
  ): GeometryResult<BoxGeometry> {
    // TODO: Implement divider generation
    // This would require additional face generation for internal dividers
    return this.generateRectangularBox(
      dimensions.width,
      dimensions.height,
      dimensions.depth,
      material
    );
  }
}

/**
 * Box validation utilities
 */
export class BoxValidation {
  /**
   * Validate box parameters before generation
   */
  static validateBoxParameters(
    dimensions: Dimensions3D,
    material: MaterialGeometry
  ): GeometryResult<boolean> {
    const warnings: string[] = [];

    // Check minimum dimensions
    if (dimensions.width < material.thickness * 3) {
      return {
        success: false,
        error: {
          type: 'constraint',
          message: `Box width ${dimensions.width}mm is too small for material thickness ${material.thickness}mm`,
          code: 'WIDTH_TOO_SMALL',
        },
        warnings,
      };
    }

    if (dimensions.height < material.thickness * 2) {
      return {
        success: false,
        error: {
          type: 'constraint',
          message: `Box height ${dimensions.height}mm is too small for material thickness ${material.thickness}mm`,
          code: 'HEIGHT_TOO_SMALL',
        },
        warnings,
      };
    }

    if (dimensions.depth < material.thickness * 3) {
      return {
        success: false,
        error: {
          type: 'constraint',
          message: `Box depth ${dimensions.depth}mm is too small for material thickness ${material.thickness}mm`,
          code: 'DEPTH_TOO_SMALL',
        },
        warnings,
      };
    }

    // Check aspect ratios
    const maxDimension = Math.max(dimensions.width, dimensions.height, dimensions.depth);
    const minDimension = Math.min(dimensions.width, dimensions.height, dimensions.depth);

    if (maxDimension / minDimension > 20) {
      warnings.push('Extreme aspect ratio may cause structural issues');
    }

    // Check material utilization
    const volume = dimensions.width * dimensions.height * dimensions.depth;
    const surfaceArea = 2 * (dimensions.width * dimensions.height +
                            dimensions.width * dimensions.depth +
                            dimensions.height * dimensions.depth);

    if (volume < 1000) {
      warnings.push('Very small box may be difficult to assemble');
    }

    return {
      success: true,
      data: true,
      warnings,
    };
  }

  /**
   * Validate material properties for box generation
   */
  static validateMaterial(material: MaterialGeometry): GeometryResult<boolean> {
    const warnings: string[] = [];

    if (material.thickness <= 0) {
      return {
        success: false,
        error: {
          type: 'validation',
          message: 'Material thickness must be positive',
          code: 'INVALID_THICKNESS',
        },
        warnings,
      };
    }

    if (material.kerf < 0) {
      return {
        success: false,
        error: {
          type: 'validation',
          message: 'Kerf width cannot be negative',
          code: 'INVALID_KERF',
        },
        warnings,
      };
    }

    if (material.kerf > material.thickness) {
      warnings.push('Kerf width larger than material thickness is unusual');
    }

    if (material.minFeatureSize < material.thickness * 0.1) {
      warnings.push('Very small minimum feature size may cause cutting issues');
    }

    return {
      success: true,
      data: true,
      warnings,
    };
  }
}