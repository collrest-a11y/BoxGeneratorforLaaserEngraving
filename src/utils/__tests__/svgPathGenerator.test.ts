/**
 * Tests for SVG path generation utilities
 * Ensures accurate laser cutting paths and proper SVG export
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { SVGPathGenerator, SVGExporter, LINE_TYPES } from '../svgPathGenerator';
import type {
  BoxGeometry,
  BoxFace,
  MaterialGeometry,
  FingerJointCalculation,
  PathCommand
} from '@/types/geometry';

describe('SVGPathGenerator', () => {
  let pathGenerator: SVGPathGenerator;
  let testMaterial: MaterialGeometry;
  let testBoxFace: BoxFace;
  let testJointCalculation: FingerJointCalculation;

  beforeEach(() => {
    pathGenerator = new SVGPathGenerator(3);

    testMaterial = {
      thickness: 3,
      kerf: 0.2,
      burn: 0.1,
      minFeatureSize: 1,
    };

    testJointCalculation = {
      fingerCount: 3,
      fingerWidth: 10,
      spaceWidth: 10,
      totalLength: 60,
      leftoverSpace: 0,
      fingerPositions: [0, 20, 40],
      spacePositions: [10, 30, 50],
    };

    testBoxFace = {
      id: 'test-face',
      type: 'front',
      width: 60,
      height: 40,
      thickness: 3,
      joints: [{
        edge: 'top',
        type: 'finger',
        settings: {
          space: 10,
          finger: 10,
          extra_length: 0,
          play: 0.1,
          surroundingspaces: 1,
          height: 3,
        },
        compensation: testMaterial,
      }],
      holes: [],
      engravings: [],
    };
  });

  describe('commandsToPath', () => {
    it('should convert basic move and line commands to SVG path', () => {
      const commands: PathCommand[] = [
        { type: 'M', point: { x: 0, y: 0 } },
        { type: 'L', point: { x: 10, y: 0 } },
        { type: 'L', point: { x: 10, y: 10 } },
        { type: 'Z' },
      ];

      const result = pathGenerator.commandsToPath(commands);
      expect(result).toBe('M 0.000,0.000 L 10.000,0.000 L 10.000,10.000 Z');
    });

    it('should handle cubic and quadratic curves', () => {
      const commands: PathCommand[] = [
        { type: 'M', point: { x: 0, y: 0 } },
        {
          type: 'C',
          cp1: { x: 5, y: 0 },
          cp2: { x: 5, y: 10 },
          point: { x: 10, y: 10 }
        },
        {
          type: 'Q',
          cp: { x: 15, y: 10 },
          point: { x: 20, y: 0 }
        },
      ];

      const result = pathGenerator.commandsToPath(commands);
      expect(result).toContain('C 5.000,0.000 5.000,10.000 10.000,10.000');
      expect(result).toContain('Q 15.000,10.000 20.000,0.000');
    });

    it('should handle arc commands with all parameters', () => {
      const commands: PathCommand[] = [
        { type: 'M', point: { x: 0, y: 0 } },
        {
          type: 'A',
          rx: 5,
          ry: 5,
          rotation: 0,
          largeArc: false,
          sweep: true,
          point: { x: 10, y: 0 }
        },
      ];

      const result = pathGenerator.commandsToPath(commands);
      expect(result).toContain('A 5 5 0 0 1 10.000,0.000');
    });
  });

  describe('generateRectanglePath', () => {
    it('should generate a closed rectangle path', () => {
      const result = pathGenerator.generateRectanglePath(
        { x: 0, y: 0 },
        10,
        20,
        'cut'
      );

      expect(result.path).toBe('M 0.000,0.000 L 10.000,0.000 L 10.000,20.000 L 0.000,20.000 Z');
      expect(result.lineType).toEqual(LINE_TYPES.cut);
    });

    it('should use different line types correctly', () => {
      const cutResult = pathGenerator.generateRectanglePath({ x: 0, y: 0 }, 10, 10, 'cut');
      const scoreResult = pathGenerator.generateRectanglePath({ x: 0, y: 0 }, 10, 10, 'score');
      const engraveResult = pathGenerator.generateRectanglePath({ x: 0, y: 0 }, 10, 10, 'engrave');

      expect(cutResult.lineType.color).toBe('#ff0000');
      expect(scoreResult.lineType.color).toBe('#00ff00');
      expect(engraveResult.lineType.color).toBe('#0000ff');
    });
  });

  describe('generateFingerJointPath', () => {
    it('should generate finger joint pattern for horizontal edge', () => {
      const result = pathGenerator.generateFingerJointPath(
        { x: 0, y: 0 },
        60,
        'horizontal',
        testJointCalculation,
        testMaterial,
        true
      );

      expect(result.path).toContain('M 0.000,0.000');
      expect(result.lineType).toEqual(LINE_TYPES.cut);

      // Should contain moves for each finger
      const pathString = result.path;
      const fingerMoves = pathString.split('L').length - 1;
      expect(fingerMoves).toBeGreaterThan(6); // At least 2 moves per finger
    });

    it('should generate finger joint pattern for vertical edge', () => {
      const result = pathGenerator.generateFingerJointPath(
        { x: 0, y: 0 },
        40,
        'vertical',
        testJointCalculation,
        testMaterial,
        true
      );

      expect(result.path).toContain('M 0.000,0.000');
      expect(result.lineType).toEqual(LINE_TYPES.cut);
    });

    it('should handle inward vs outward finger directions', () => {
      const outwardResult = pathGenerator.generateFingerJointPath(
        { x: 0, y: 0 },
        60,
        'horizontal',
        testJointCalculation,
        testMaterial,
        true
      );

      const inwardResult = pathGenerator.generateFingerJointPath(
        { x: 0, y: 0 },
        60,
        'horizontal',
        testJointCalculation,
        testMaterial,
        false
      );

      expect(outwardResult.path).not.toBe(inwardResult.path);
    });
  });

  describe('generateBoxFacePath', () => {
    it('should generate complete face path with outline', () => {
      const result = pathGenerator.generateBoxFacePath(
        testBoxFace,
        { x: 0, y: 0 },
        testMaterial,
        false
      );

      expect(result).toHaveLength(1); // Just outline without kerf
      expect(result[0].id).toBe('test-face-outline');
      expect(result[0].lineType).toEqual(LINE_TYPES.cut);
    });

    it('should include kerf compensation when enabled', () => {
      const result = pathGenerator.generateBoxFacePath(
        testBoxFace,
        { x: 0, y: 0 },
        testMaterial,
        true
      );

      expect(result).toHaveLength(2); // Outline + kerf
      expect(result.some(path => path.id === 'test-face-kerf')).toBe(true);
      expect(result.some(path => path.lineType.color === LINE_TYPES.kerf.color)).toBe(true);
    });

    it('should generate paths for holes', () => {
      const faceWithHole: BoxFace = {
        ...testBoxFace,
        holes: [{
          id: 'test-hole',
          position: { x: 10, y: 10 },
          shape: 'circle',
          circle: { center: { x: 10, y: 10 }, radius: 5 },
          kerfCompensated: false,
        }],
      };

      const result = pathGenerator.generateBoxFacePath(
        faceWithHole,
        { x: 0, y: 0 },
        testMaterial,
        false
      );

      expect(result).toHaveLength(2); // Outline + hole
      expect(result.some(path => path.id === 'test-face-hole-test-hole')).toBe(true);
    });

    it('should generate paths for engravings', () => {
      const faceWithEngraving: BoxFace = {
        ...testBoxFace,
        engravings: [{
          id: 'test-engraving',
          position: { x: 5, y: 5 },
          size: { width: 10, height: 5 },
          paths: [{
            type: 'engrave',
            commands: [
              { type: 'M', point: { x: 5, y: 5 } },
              { type: 'L', point: { x: 15, y: 5 } },
            ],
            kerfCompensated: false,
          }],
          depth: 0.5,
        }],
      };

      const result = pathGenerator.generateBoxFacePath(
        faceWithEngraving,
        { x: 0, y: 0 },
        testMaterial,
        false
      );

      expect(result).toHaveLength(2); // Outline + engraving
      expect(result.some(path => path.id === 'test-face-engraving-test-engraving')).toBe(true);
      expect(result.some(path => path.lineType === LINE_TYPES.engrave)).toBe(true);
    });
  });

  describe('generateCirclePath', () => {
    it('should generate circle path using arc commands', () => {
      const result = pathGenerator.generateCirclePath({ x: 10, y: 10 }, 5);

      expect(result.path).toContain('M 15.000,10.000');
      expect(result.path).toContain('A 5 5 0');
      expect(result.path).toContain('Z');
      expect(result.lineType).toEqual(LINE_TYPES.cut);
    });

    it('should handle circles at different positions and sizes', () => {
      const result1 = pathGenerator.generateCirclePath({ x: 0, y: 0 }, 10);
      const result2 = pathGenerator.generateCirclePath({ x: 20, y: 30 }, 3);

      expect(result1.path).toContain('M 10.000,0.000');
      expect(result2.path).toContain('M 23.000,30.000');
    });
  });

  describe('calculateLayoutBounds', () => {
    it('should calculate bounds for single face', () => {
      const geometry: BoxGeometry = {
        id: 'test-geometry',
        dimensions: { width: 60, height: 40, depth: 30 },
        material: testMaterial,
        faces: [testBoxFace],
        joints: [],
        boundingBox: { topLeft: { x: 0, y: 0 }, width: 60, height: 40 },
        totalArea: 2400,
        estimatedCutTime: 5,
      };

      const bounds = pathGenerator.calculateLayoutBounds(geometry, 10);

      expect(bounds.width).toBe(60);
      expect(bounds.height).toBe(40);
      expect(bounds.minX).toBe(0);
      expect(bounds.minY).toBe(0);
    });

    it('should calculate bounds for multiple faces with spacing', () => {
      const secondFace: BoxFace = {
        ...testBoxFace,
        id: 'second-face',
        width: 30,
        height: 30,
      };

      const geometry: BoxGeometry = {
        id: 'test-geometry',
        dimensions: { width: 60, height: 40, depth: 30 },
        material: testMaterial,
        faces: [testBoxFace, secondFace],
        joints: [],
        boundingBox: { topLeft: { x: 0, y: 0 }, width: 100, height: 40 },
        totalArea: 2400,
        estimatedCutTime: 5,
      };

      const bounds = pathGenerator.calculateLayoutBounds(geometry, 10);

      expect(bounds.width).toBe(100); // 60 + 10 + 30
      expect(bounds.height).toBe(40); // max(40, 30)
    });
  });
});

describe('SVGExporter', () => {
  let svgExporter: SVGExporter;
  let testGeometry: BoxGeometry;

  beforeEach(() => {
    svgExporter = new SVGExporter(3);

    const testMaterial: MaterialGeometry = {
      thickness: 3,
      kerf: 0.2,
      burn: 0.1,
      minFeatureSize: 1,
    };

    const testBoxFace: BoxFace = {
      id: 'test-face',
      type: 'front',
      width: 60,
      height: 40,
      thickness: 3,
      joints: [],
      holes: [],
      engravings: [],
    };

    testGeometry = {
      id: 'test-geometry',
      dimensions: { width: 60, height: 40, depth: 30 },
      material: testMaterial,
      faces: [testBoxFace],
      joints: [],
      boundingBox: { topLeft: { x: 0, y: 0 }, width: 60, height: 40 },
      totalArea: 2400,
      estimatedCutTime: 5,
    };
  });

  describe('exportToSVG', () => {
    it('should generate valid SVG structure', () => {
      const svgString = svgExporter.exportToSVG(testGeometry);

      expect(svgString).toContain('<?xml version="1.0" encoding="UTF-8"?>');
      expect(svgString).toContain('<svg xmlns="http://www.w3.org/2000/svg"');
      expect(svgString).toContain('</svg>');
      expect(svgString).toContain('<defs>');
      expect(svgString).toContain('<style>');
    });

    it('should include CSS classes for different line types', () => {
      const svgString = svgExporter.exportToSVG(testGeometry);

      expect(svgString).toContain('.cut-line');
      expect(svgString).toContain('.score-line');
      expect(svgString).toContain('.engrave-line');
      expect(svgString).toContain('#ff0000'); // Cut color
      expect(svgString).toContain('#00ff00'); // Score color
      expect(svgString).toContain('#0000ff'); // Engrave color
    });

    it('should set proper viewBox dimensions', () => {
      const svgString = svgExporter.exportToSVG(testGeometry);

      expect(svgString).toContain('viewBox="-5 -5 70 50"'); // 60+10 width, 40+10 height
    });

    it('should include face labels when enabled', () => {
      const svgString = svgExporter.exportToSVG(testGeometry, {
        includeLabels: true,
      });

      expect(svgString).toContain('<text');
      expect(svgString).toContain('FRONT');
      expect(svgString).toContain('class="face-label"');
    });

    it('should exclude face labels when disabled', () => {
      const svgString = svgExporter.exportToSVG(testGeometry, {
        includeLabels: false,
      });

      expect(svgString).not.toContain('<text');
      expect(svgString).not.toContain('FRONT');
    });

    it('should include kerf lines when enabled', () => {
      const svgString = svgExporter.exportToSVG(testGeometry, {
        showKerf: true,
      });

      expect(svgString).toContain('.kerf-line');
      expect(svgString).toContain('#ff8800'); // Kerf color
    });

    it('should group paths by face', () => {
      const svgString = svgExporter.exportToSVG(testGeometry);

      expect(svgString).toContain('<g id="test-face"');
      expect(svgString).toContain('class="face-group"');
      expect(svgString).toContain('</g>');
    });

    it('should handle different units correctly', () => {
      const svgStringMM = svgExporter.exportToSVG(testGeometry, { units: 'mm' });
      const svgStringIN = svgExporter.exportToSVG(testGeometry, { units: 'in' });

      expect(svgStringMM).toContain('width="60mm"');
      expect(svgStringIN).toContain('width="60in"');
    });
  });
});

describe('LINE_TYPES', () => {
  it('should have correct color definitions', () => {
    expect(LINE_TYPES.cut.color).toBe('#ff0000');
    expect(LINE_TYPES.score.color).toBe('#00ff00');
    expect(LINE_TYPES.engrave.color).toBe('#0000ff');
    expect(LINE_TYPES.guide.color).toBe('#888888');
    expect(LINE_TYPES.kerf.color).toBe('#ff8800');
  });

  it('should have appropriate stroke widths', () => {
    expect(LINE_TYPES.cut.strokeWidth).toBe(0.1);
    expect(LINE_TYPES.score.strokeWidth).toBe(0.05);
    expect(LINE_TYPES.engrave.strokeWidth).toBe(0.02);
    expect(LINE_TYPES.guide.strokeWidth).toBe(0.02);
    expect(LINE_TYPES.kerf.strokeWidth).toBe(0.05);
  });

  it('should have proper opacity settings', () => {
    expect(LINE_TYPES.cut.opacity).toBe(1);
    expect(LINE_TYPES.score.opacity).toBe(0.8);
    expect(LINE_TYPES.engrave.opacity).toBe(0.6);
    expect(LINE_TYPES.guide.opacity).toBe(0.4);
    expect(LINE_TYPES.kerf.opacity).toBe(0.5);
  });

  it('should have correct dash patterns', () => {
    expect(LINE_TYPES.score.strokeDasharray).toBe('2,1');
    expect(LINE_TYPES.guide.strokeDasharray).toBe('1,1');
    expect(LINE_TYPES.kerf.strokeDasharray).toBe('0.5,0.5');
    expect(LINE_TYPES.cut.strokeDasharray).toBeUndefined();
  });
});