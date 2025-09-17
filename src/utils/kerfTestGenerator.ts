/**
 * Kerf test generator for material calibration
 * Generates test patterns to measure actual kerf width and optimize compensation
 */

import type {
  Point2D,
  BoxFace,
  BoxGeometry,
  MaterialGeometry,
  GeometryResult,
} from '@/types/geometry';
import type { ExportOptions, ExportLayer } from './exportEngine';
import { MaterialCalculations } from './materialCalculations';
import { MaterialPresetManager, type MaterialPreset } from './materialPresets';

/**
 * Test pattern configuration
 */
export interface TestPatternConfig {
  type: 'slot' | 'circle' | 'rectangle' | 'tab' | 'corner' | 'finger-joint';
  nominal: number; // Nominal dimension in mm
  testRange: { min: number; max: number; step: number }; // Test range for kerf compensation
  quantity: number; // Number of test pieces
  spacing: number; // Spacing between test pieces in mm
}

/**
 * Kerf test configuration
 */
export interface KerfTestConfig {
  materialPreset: MaterialPreset;
  laserSetupId?: string;
  patterns: TestPatternConfig[];

  // Test sheet layout
  sheetSize: { width: number; height: number };
  margins: { top: number; right: number; bottom: number; left: number };

  // Additional test features
  includeRuler: boolean;
  includeLabels: boolean;
  includeInstructions: boolean;
  testPurpose: 'calibration' | 'verification' | 'material-testing';
}

/**
 * Test result data structure
 */
export interface KerfTestResult {
  testId: string;
  materialId: string;
  laserSetupId?: string;
  testDate: Date;

  measurements: Array<{
    patternType: string;
    nominal: number;
    kerfCompensation: number;
    actualMeasurement: number;
    deviation: number;
  }>;

  optimizedKerf: number;
  confidenceLevel: number; // 0-1
  recommendations: string[];
}

/**
 * Kerf test generator class
 */
export class KerfTestGenerator {
  private materialManager: MaterialPresetManager;

  constructor() {
    this.materialManager = new MaterialPresetManager();
  }

  /**
   * Generate comprehensive kerf test geometry
   */
  generateKerfTest(config: KerfTestConfig): GeometryResult<BoxGeometry> {
    try {
      const faces: BoxFace[] = [];
      let currentX = config.margins.left;
      let currentY = config.margins.top;
      let rowHeight = 0;

      // Generate test patterns
      for (const pattern of config.patterns) {
        const patternFaces = this.generateTestPattern(pattern, config.materialPreset);

        for (const face of patternFaces) {
          // Check if we need to move to next row
          const requiredWidth = face.width + (currentX === config.margins.left ? 0 : 10); // 10mm spacing
          if (currentX + requiredWidth + config.margins.right > config.sheetSize.width) {
            currentX = config.margins.left;
            currentY += rowHeight + 10; // 10mm spacing between rows
            rowHeight = 0;

            // Check if we exceed sheet height
            if (currentY + face.height + config.margins.bottom > config.sheetSize.height) {
              console.warn(`Face ${face.id} exceeds sheet height, placing anyway`);
            }
          }

          // Position the face
          const positionedFace: BoxFace = {
            ...face,
            label: `${pattern.type}_${face.label || ''}`,
            transform: {
              x: currentX,
              y: currentY,
              rotation: 0,
            },
          };

          faces.push(positionedFace);
          currentX += face.width + 10; // 10mm spacing between parts
          rowHeight = Math.max(rowHeight, face.height);
        }
      }

      // Add ruler if requested
      if (config.includeRuler) {
        const rulerFaces = this.generateRuler(config.sheetSize, config.margins);
        faces.push(...rulerFaces);
      }

      // Add instruction text if requested
      if (config.includeInstructions) {
        const instructionFaces = this.generateInstructions(config);
        faces.push(...instructionFaces);
      }

      // Create material geometry
      const materialGeometry: MaterialGeometry = {
        thickness: config.materialPreset.thickness,
        kerf: config.materialPreset.kerf,
        burn: config.materialPreset.kerf / 2,
        minFeatureSize: config.materialPreset.minFeatureSize,
      };

      return {
        success: true,
        data: {
          id: `kerf-test-${Date.now()}`,
          width: config.sheetSize.width,
          height: config.sheetSize.height,
          depth: config.materialPreset.thickness,
          material: materialGeometry,
          faces,
          joints: [],
          foldLines: [],
          estimatedCutTime: this.estimateTestCutTime(faces, config.materialPreset),
        },
        warnings: [],
      };

    } catch (error) {
      return {
        success: false,
        error: {
          type: 'calculation',
          message: `Failed to generate kerf test: ${error}`,
          code: 'KERF_TEST_GENERATION_FAILED',
        },
        warnings: [],
      };
    }
  }

  /**
   * Generate specific test pattern
   */
  private generateTestPattern(config: TestPatternConfig, material: MaterialPreset): BoxFace[] {
    const faces: BoxFace[] = [];
    const baseKerf = material.kerf / 2;

    switch (config.type) {
      case 'slot':
        faces.push(...this.generateSlotTest(config, material, baseKerf));
        break;
      case 'circle':
        faces.push(...this.generateCircleTest(config, material, baseKerf));
        break;
      case 'rectangle':
        faces.push(...this.generateRectangleTest(config, material, baseKerf));
        break;
      case 'tab':
        faces.push(...this.generateTabTest(config, material, baseKerf));
        break;
      case 'corner':
        faces.push(...this.generateCornerTest(config, material, baseKerf));
        break;
      case 'finger-joint':
        faces.push(...this.generateFingerJointTest(config, material, baseKerf));
        break;
    }

    return faces;
  }

  /**
   * Generate slot test pattern for measuring kerf width
   */
  private generateSlotTest(config: TestPatternConfig, material: MaterialPreset, baseKerf: number): BoxFace[] {
    const faces: BoxFace[] = [];
    const testCount = Math.ceil((config.testRange.max - config.testRange.min) / config.testRange.step) + 1;

    // Base plate with slots
    const plateWidth = testCount * (config.nominal + 10) + 20;
    const plateHeight = 40;

    const basePlate: BoxFace = {
      id: `slot-test-base`,
      label: 'Slot Test Base',
      width: plateWidth,
      height: plateHeight,
      holes: [],
      cutLines: [],
      scoreLines: [],
      engraveLines: [],
    };

    // Generate test slots with varying compensation
    let slotX = 10;
    for (let i = 0; i < testCount; i++) {
      const kerfCompensation = config.testRange.min + (i * config.testRange.step);
      const adjustedWidth = config.nominal + (kerfCompensation * 2);

      basePlate.holes.push({
        id: `slot-${i}`,
        x: slotX + adjustedWidth / 2,
        y: plateHeight / 2,
        rectangle: {
          width: adjustedWidth,
          height: material.thickness + 1, // Slightly longer than material thickness
        },
      });

      // Add label
      basePlate.engraveLines.push({
        id: `slot-label-${i}`,
        text: `${kerfCompensation.toFixed(2)}`,
        x: slotX + adjustedWidth / 2,
        y: plateHeight - 5,
        fontSize: 2,
        alignment: 'center',
      });

      slotX += adjustedWidth + 10;
    }

    faces.push(basePlate);

    // Generate test tabs to fit in slots
    for (let i = 0; i < testCount; i++) {
      const kerfCompensation = config.testRange.min + (i * config.testRange.step);

      const testTab: BoxFace = {
        id: `slot-tab-${i}`,
        label: `Tab ${kerfCompensation.toFixed(2)}`,
        width: config.nominal,
        height: material.thickness + 2,
        holes: [],
        cutLines: [],
        scoreLines: [],
        engraveLines: [{
          id: `tab-label-${i}`,
          text: `${kerfCompensation.toFixed(2)}`,
          x: config.nominal / 2,
          y: 1,
          fontSize: 1.5,
          alignment: 'center',
        }],
      };

      faces.push(testTab);
    }

    return faces;
  }

  /**
   * Generate circle test pattern for measuring kerf on curves
   */
  private generateCircleTest(config: TestPatternConfig, material: MaterialPreset, baseKerf: number): BoxFace[] {
    const faces: BoxFace[] = [];
    const testCount = Math.ceil((config.testRange.max - config.testRange.min) / config.testRange.step) + 1;

    const plateWidth = testCount * (config.nominal * 2 + 10) + 20;
    const plateHeight = config.nominal * 2 + 20;

    const basePlate: BoxFace = {
      id: `circle-test-base`,
      label: 'Circle Test Base',
      width: plateWidth,
      height: plateHeight,
      holes: [],
      cutLines: [],
      scoreLines: [],
      engraveLines: [],
    };

    let circleX = 10 + config.nominal;
    for (let i = 0; i < testCount; i++) {
      const kerfCompensation = config.testRange.min + (i * config.testRange.step);
      const adjustedRadius = config.nominal / 2 + kerfCompensation;

      basePlate.holes.push({
        id: `circle-${i}`,
        x: circleX,
        y: plateHeight / 2,
        circle: {
          radius: adjustedRadius,
        },
      });

      // Add label
      basePlate.engraveLines.push({
        id: `circle-label-${i}`,
        text: `R${adjustedRadius.toFixed(2)}`,
        x: circleX,
        y: plateHeight - 5,
        fontSize: 1.5,
        alignment: 'center',
      });

      circleX += config.nominal + 10;
    }

    faces.push(basePlate);

    // Generate test plugs
    for (let i = 0; i < testCount; i++) {
      const kerfCompensation = config.testRange.min + (i * config.testRange.step);

      const testPlug: BoxFace = {
        id: `circle-plug-${i}`,
        label: `Plug ${kerfCompensation.toFixed(2)}`,
        width: config.nominal,
        height: config.nominal,
        holes: [],
        cutLines: [{
          id: `plug-outline-${i}`,
          points: this.generateCirclePoints(config.nominal / 2, { x: config.nominal / 2, y: config.nominal / 2 }),
        }],
        scoreLines: [],
        engraveLines: [{
          id: `plug-label-${i}`,
          text: `${kerfCompensation.toFixed(2)}`,
          x: config.nominal / 2,
          y: config.nominal / 2,
          fontSize: 1.2,
          alignment: 'center',
        }],
      };

      faces.push(testPlug);
    }

    return faces;
  }

  /**
   * Generate rectangle test pattern
   */
  private generateRectangleTest(config: TestPatternConfig, material: MaterialPreset, baseKerf: number): BoxFace[] {
    const faces: BoxFace[] = [];
    const testCount = Math.ceil((config.testRange.max - config.testRange.min) / config.testRange.step) + 1;

    const plateWidth = testCount * (config.nominal + 10) + 20;
    const plateHeight = config.nominal + 20;

    const basePlate: BoxFace = {
      id: `rectangle-test-base`,
      label: 'Rectangle Test Base',
      width: plateWidth,
      height: plateHeight,
      holes: [],
      cutLines: [],
      scoreLines: [],
      engraveLines: [],
    };

    let rectX = 10;
    for (let i = 0; i < testCount; i++) {
      const kerfCompensation = config.testRange.min + (i * config.testRange.step);
      const adjustedWidth = config.nominal + (kerfCompensation * 2);
      const adjustedHeight = config.nominal + (kerfCompensation * 2);

      basePlate.holes.push({
        id: `rectangle-${i}`,
        x: rectX + adjustedWidth / 2,
        y: plateHeight / 2,
        rectangle: {
          width: adjustedWidth,
          height: adjustedHeight,
        },
      });

      // Add label
      basePlate.engraveLines.push({
        id: `rectangle-label-${i}`,
        text: `${kerfCompensation.toFixed(2)}`,
        x: rectX + adjustedWidth / 2,
        y: plateHeight - 5,
        fontSize: 1.5,
        alignment: 'center',
      });

      rectX += adjustedWidth + 10;
    }

    faces.push(basePlate);
    return faces;
  }

  /**
   * Generate tab test pattern for joint testing
   */
  private generateTabTest(config: TestPatternConfig, material: MaterialPreset, baseKerf: number): BoxFace[] {
    const faces: BoxFace[] = [];
    const tabWidth = config.nominal;
    const tabHeight = material.thickness;
    const testCount = Math.ceil((config.testRange.max - config.testRange.min) / config.testRange.step) + 1;

    // Create base plate with slots
    const baseWidth = testCount * (tabWidth + 10) + 20;
    const baseHeight = 40;

    const basePlate: BoxFace = {
      id: `tab-test-base`,
      label: 'Tab Test Base',
      width: baseWidth,
      height: baseHeight,
      holes: [],
      cutLines: [],
      scoreLines: [],
      engraveLines: [],
    };

    // Create tabs with varying compensation
    let tabX = 10;
    for (let i = 0; i < testCount; i++) {
      const kerfCompensation = config.testRange.min + (i * config.testRange.step);

      // Tab face
      const tab: BoxFace = {
        id: `tab-piece-${i}`,
        label: `Tab ${kerfCompensation.toFixed(2)}`,
        width: tabWidth - (kerfCompensation * 2), // Reduce tab size by compensation
        height: tabHeight,
        holes: [],
        cutLines: [],
        scoreLines: [],
        engraveLines: [{
          id: `tab-piece-label-${i}`,
          text: `${kerfCompensation.toFixed(2)}`,
          x: (tabWidth - (kerfCompensation * 2)) / 2,
          y: tabHeight / 2,
          fontSize: 1,
          alignment: 'center',
        }],
      };

      faces.push(tab);

      // Add corresponding slot in base plate
      basePlate.holes.push({
        id: `tab-slot-${i}`,
        x: tabX + tabWidth / 2,
        y: baseHeight / 2,
        rectangle: {
          width: tabWidth,
          height: tabHeight,
        },
      });

      basePlate.engraveLines.push({
        id: `tab-slot-label-${i}`,
        text: `${kerfCompensation.toFixed(2)}`,
        x: tabX + tabWidth / 2,
        y: baseHeight - 5,
        fontSize: 1.5,
        alignment: 'center',
      });

      tabX += tabWidth + 10;
    }

    faces.push(basePlate);
    return faces;
  }

  /**
   * Generate corner test pattern for corner compensation
   */
  private generateCornerTest(config: TestPatternConfig, material: MaterialPreset, baseKerf: number): BoxFace[] {
    const faces: BoxFace[] = [];
    const testCount = Math.ceil((config.testRange.max - config.testRange.min) / config.testRange.step) + 1;

    for (let i = 0; i < testCount; i++) {
      const kerfCompensation = config.testRange.min + (i * config.testRange.step);

      const cornerTest: BoxFace = {
        id: `corner-test-${i}`,
        label: `Corner ${kerfCompensation.toFixed(2)}`,
        width: config.nominal,
        height: config.nominal,
        holes: [],
        cutLines: [{
          id: `corner-cut-${i}`,
          points: [
            { x: kerfCompensation, y: kerfCompensation },
            { x: config.nominal - kerfCompensation, y: kerfCompensation },
            { x: config.nominal - kerfCompensation, y: config.nominal - kerfCompensation },
            { x: kerfCompensation, y: config.nominal - kerfCompensation },
            { x: kerfCompensation, y: kerfCompensation },
          ],
        }],
        scoreLines: [],
        engraveLines: [{
          id: `corner-label-${i}`,
          text: `${kerfCompensation.toFixed(2)}`,
          x: config.nominal / 2,
          y: config.nominal / 2,
          fontSize: 1.5,
          alignment: 'center',
        }],
      };

      faces.push(cornerTest);
    }

    return faces;
  }

  /**
   * Generate finger joint test pattern
   */
  private generateFingerJointTest(config: TestPatternConfig, material: MaterialPreset, baseKerf: number): BoxFace[] {
    const faces: BoxFace[] = [];
    const testCount = Math.ceil((config.testRange.max - config.testRange.min) / config.testRange.step) + 1;

    for (let i = 0; i < testCount; i++) {
      const kerfCompensation = config.testRange.min + (i * config.testRange.step);

      // Calculate finger joint dimensions
      const fingerResult = MaterialCalculations.calculateFingerJointDimensions(
        config.nominal,
        {
          thickness: material.thickness,
          kerf: material.kerf,
          burn: kerfCompensation,
          minFeatureSize: material.minFeatureSize,
        }
      );

      if (!fingerResult.success) continue;

      const { fingerWidth, spaceWidth, fingerCount } = fingerResult.data!;

      // Create male joint piece
      const maleJoint = this.generateFingerJointPiece(
        `${i}`,
        config.nominal,
        material.thickness * 2,
        fingerWidth,
        spaceWidth,
        fingerCount,
        'male',
        kerfCompensation
      );

      // Create female joint piece
      const femaleJoint = this.generateFingerJointPiece(
        `${i}`,
        config.nominal,
        material.thickness * 2,
        fingerWidth,
        spaceWidth,
        fingerCount,
        'female',
        kerfCompensation
      );

      faces.push(maleJoint, femaleJoint);
    }

    return faces;
  }

  /**
   * Generate finger joint piece
   */
  private generateFingerJointPiece(
    id: string,
    width: number,
    height: number,
    fingerWidth: number,
    spaceWidth: number,
    fingerCount: number,
    type: 'male' | 'female',
    kerfCompensation: number
  ): BoxFace {
    const points: Point2D[] = [];
    let x = 0;
    let y = 0;

    // Start from bottom left
    points.push({ x, y });

    // Generate finger pattern along bottom edge
    for (let i = 0; i < fingerCount; i++) {
      if (type === 'male') {
        // Male: finger extends down
        points.push({ x, y: y - height / 4 });
        points.push({ x: x + fingerWidth, y: y - height / 4 });
        points.push({ x: x + fingerWidth, y });
      } else {
        // Female: notch goes up
        if (i > 0) {
          points.push({ x, y: y + height / 4 });
          points.push({ x: x + fingerWidth, y: y + height / 4 });
          points.push({ x: x + fingerWidth, y });
        }
      }

      x += fingerWidth;
      if (i < fingerCount - 1) {
        x += spaceWidth;
        points.push({ x, y });
      }
    }

    // Complete the rectangle
    points.push({ x: width, y });
    points.push({ x: width, y: height });
    points.push({ x: 0, y: height });
    points.push({ x: 0, y: 0 });

    return {
      id: `finger-joint-${type}-${id}`,
      label: `${type} ${kerfCompensation.toFixed(2)}`,
      width,
      height,
      holes: [],
      cutLines: [{
        id: `finger-outline-${id}`,
        points,
      }],
      scoreLines: [],
      engraveLines: [{
        id: `finger-label-${id}`,
        text: `${type} ${kerfCompensation.toFixed(2)}`,
        x: width / 2,
        y: height / 2,
        fontSize: 1.5,
        alignment: 'center',
      }],
    };
  }

  /**
   * Generate ruler for measurement reference
   */
  private generateRuler(sheetSize: { width: number; height: number }, margins: any): BoxFace[] {
    const ruler: BoxFace = {
      id: 'ruler',
      label: 'Measurement Ruler',
      width: 100,
      height: 10,
      holes: [],
      cutLines: [{
        id: 'ruler-outline',
        points: [
          { x: 0, y: 0 },
          { x: 100, y: 0 },
          { x: 100, y: 10 },
          { x: 0, y: 10 },
          { x: 0, y: 0 },
        ],
      }],
      scoreLines: [],
      engraveLines: [],
      transform: {
        x: margins.left,
        y: sheetSize.height - margins.bottom - 15,
        rotation: 0,
      },
    };

    // Add mm markings
    for (let i = 0; i <= 100; i += 1) {
      const height = i % 10 === 0 ? 5 : (i % 5 === 0 ? 3 : 1);
      ruler.scoreLines!.push({
        id: `ruler-mark-${i}`,
        points: [
          { x: i, y: 0 },
          { x: i, y: height },
        ],
      });

      if (i % 10 === 0) {
        ruler.engraveLines!.push({
          id: `ruler-label-${i}`,
          text: `${i}`,
          x: i,
          y: 7,
          fontSize: 1.5,
          alignment: 'center',
        });
      }
    }

    return [ruler];
  }

  /**
   * Generate instruction text
   */
  private generateInstructions(config: KerfTestConfig): BoxFace[] {
    const instructions = [
      'KERF CALIBRATION TEST',
      `Material: ${config.materialPreset.name}`,
      `Thickness: ${config.materialPreset.thickness}mm`,
      `Expected Kerf: ${config.materialPreset.kerf}mm`,
      '',
      'INSTRUCTIONS:',
      '1. Cut this test sheet',
      '2. Measure actual dimensions',
      '3. Find best-fitting joints',
      '4. Use corresponding kerf value',
    ];

    const instructionFace: BoxFace = {
      id: 'instructions',
      label: 'Instructions',
      width: 80,
      height: 50,
      holes: [],
      cutLines: [],
      scoreLines: [],
      engraveLines: instructions.map((line, i) => ({
        id: `instruction-${i}`,
        text: line,
        x: 2,
        y: 47 - (i * 4),
        fontSize: line.startsWith('KERF') || line.startsWith('INSTRUCTIONS') ? 2 : 1.5,
        alignment: 'left' as const,
      })),
      transform: {
        x: config.sheetSize.width - 85,
        y: config.margins.top,
        rotation: 0,
      },
    };

    return [instructionFace];
  }

  /**
   * Generate circle points for cutting
   */
  private generateCirclePoints(radius: number, center: Point2D, segments: number = 64): Point2D[] {
    const points: Point2D[] = [];
    for (let i = 0; i <= segments; i++) {
      const angle = (i / segments) * 2 * Math.PI;
      points.push({
        x: center.x + radius * Math.cos(angle),
        y: center.y + radius * Math.sin(angle),
      });
    }
    return points;
  }

  /**
   * Estimate cutting time for test patterns
   */
  private estimateTestCutTime(faces: BoxFace[], material: MaterialPreset): number {
    let totalPerimeter = 0;

    for (const face of faces) {
      // Estimate perimeter from face dimensions and features
      totalPerimeter += 2 * (face.width + face.height);

      // Add hole perimeters
      for (const hole of face.holes) {
        if (hole.circle) {
          totalPerimeter += 2 * Math.PI * hole.circle.radius;
        } else if (hole.rectangle) {
          totalPerimeter += 2 * (hole.rectangle.width + hole.rectangle.height);
        }
      }

      // Add cut line perimeters
      for (const line of face.cutLines) {
        for (let i = 0; i < line.points.length - 1; i++) {
          const dx = line.points[i + 1].x - line.points[i].x;
          const dy = line.points[i + 1].y - line.points[i].y;
          totalPerimeter += Math.sqrt(dx * dx + dy * dy);
        }
      }
    }

    // Estimate time based on material cutting speed
    const estimatedTime = totalPerimeter / material.maxCutSpeed;
    return Math.ceil(estimatedTime * 1.2); // Add 20% buffer
  }

  /**
   * Get default test configuration for material
   */
  getDefaultTestConfig(materialId: string, sheetSize?: { width: number; height: number }): KerfTestConfig {
    const preset = this.materialManager.getPreset(materialId);
    if (!preset) {
      throw new Error(`Material preset not found: ${materialId}`);
    }

    const defaultSheetSize = sheetSize || { width: 200, height: 150 };
    const baseKerf = preset.kerf / 2;

    return {
      materialPreset: preset,
      sheetSize: defaultSheetSize,
      margins: { top: 10, right: 10, bottom: 10, left: 10 },
      patterns: [
        {
          type: 'slot',
          nominal: preset.thickness,
          testRange: { min: baseKerf * 0.5, max: baseKerf * 1.5, step: 0.02 },
          quantity: 5,
          spacing: 10,
        },
        {
          type: 'circle',
          nominal: 10,
          testRange: { min: baseKerf * 0.5, max: baseKerf * 1.5, step: 0.02 },
          quantity: 5,
          spacing: 15,
        },
        {
          type: 'tab',
          nominal: preset.thickness * 2,
          testRange: { min: baseKerf * 0.5, max: baseKerf * 1.5, step: 0.02 },
          quantity: 5,
          spacing: 10,
        },
      ],
      includeRuler: true,
      includeLabels: true,
      includeInstructions: true,
      testPurpose: 'calibration',
    };
  }

  /**
   * Analyze test results and calculate optimal kerf
   */
  analyzeTestResults(measurements: Array<{
    patternType: string;
    nominal: number;
    kerfCompensation: number;
    actualMeasurement: number;
  }>): KerfTestResult {
    // Handle empty measurements
    if (measurements.length === 0) {
      return {
        testId: `test-${Date.now()}`,
        materialId: 'unknown',
        testDate: new Date(),
        measurements: [],
        optimizedKerf: 0,
        confidenceLevel: 0,
        recommendations: ['No measurements provided for analysis.'],
      };
    }

    const deviations = measurements.map(m => ({
      ...m,
      deviation: Math.abs(m.actualMeasurement - m.nominal),
    }));

    // Find the compensation value with minimum average deviation
    const compensationGroups = new Map<number, number[]>();

    deviations.forEach(d => {
      if (!compensationGroups.has(d.kerfCompensation)) {
        compensationGroups.set(d.kerfCompensation, []);
      }
      compensationGroups.get(d.kerfCompensation)!.push(d.deviation);
    });

    let bestCompensation = 0;
    let minAvgDeviation = Infinity;

    compensationGroups.forEach((deviations, compensation) => {
      const avgDeviation = deviations.reduce((sum, d) => sum + d, 0) / deviations.length;
      if (avgDeviation < minAvgDeviation) {
        minAvgDeviation = avgDeviation;
        bestCompensation = compensation;
      }
    });

    // Calculate confidence level based on consistency
    const bestDeviations = compensationGroups.get(bestCompensation) || [];
    const stdDev = bestDeviations.length > 0 ? this.calculateStandardDeviation(bestDeviations) : 0;
    const confidenceLevel = bestDeviations.length > 0 ? Math.max(0, 1 - (stdDev / 0.1)) : 0; // Good if std dev < 0.1mm

    // Generate recommendations
    const recommendations: string[] = [];

    if (confidenceLevel > 0.8) {
      recommendations.push('Test results show good consistency. Recommended kerf compensation can be used with confidence.');
    } else if (confidenceLevel > 0.5) {
      recommendations.push('Test results show moderate consistency. Consider retesting for better accuracy.');
    } else {
      recommendations.push('Test results show poor consistency. Check laser settings and material preparation.');
    }

    if (minAvgDeviation < 0.05) {
      recommendations.push('Excellent accuracy achieved. This kerf compensation should work well for production.');
    } else if (minAvgDeviation < 0.1) {
      recommendations.push('Good accuracy achieved. Minor adjustments may improve fit.');
    } else {
      recommendations.push('Poor accuracy. Consider adjusting laser settings or material handling.');
    }

    return {
      testId: `test-${Date.now()}`,
      materialId: 'unknown',
      testDate: new Date(),
      measurements: deviations,
      optimizedKerf: bestCompensation * 2, // Convert back to full kerf width
      confidenceLevel,
      recommendations,
    };
  }

  /**
   * Calculate standard deviation
   */
  private calculateStandardDeviation(values: number[]): number {
    const mean = values.reduce((sum, v) => sum + v, 0) / values.length;
    const squaredDiffs = values.map(v => Math.pow(v - mean, 2));
    const variance = squaredDiffs.reduce((sum, v) => sum + v, 0) / values.length;
    return Math.sqrt(variance);
  }
}