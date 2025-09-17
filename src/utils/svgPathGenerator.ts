/**
 * SVG path generation utilities for laser cutting preview
 * Converts geometry objects to SVG path strings with proper line types
 */

import type {
  Point2D,
  GeometryPath,
  PathCommand,
  BoxGeometry,
  BoxFace,
  FingerJointCalculation,
  MaterialGeometry,
  PolygonGeometry,
} from '@/types/geometry';
import { Point, Vector, PolygonGeometry as PolygonGeometryClass } from './geometry';

/**
 * Line type definitions for laser cutting visualization
 */
export interface LineType {
  type: 'cut' | 'score' | 'engrave';
  color: string;
  strokeWidth: number;
  strokeDasharray?: string;
  opacity?: number;
}

/**
 * Predefined line types for laser cutting
 */
export const LINE_TYPES: Record<string, LineType> = {
  cut: {
    type: 'cut',
    color: '#ff0000', // Red for cutting lines
    strokeWidth: 0.1,
    opacity: 1,
  },
  score: {
    type: 'score',
    color: '#00ff00', // Green for scoring lines
    strokeWidth: 0.05,
    strokeDasharray: '2,1',
    opacity: 0.8,
  },
  engrave: {
    type: 'engrave',
    color: '#0000ff', // Blue for engraving lines
    strokeWidth: 0.02,
    opacity: 0.6,
  },
  guide: {
    type: 'cut',
    color: '#888888', // Gray for guide lines
    strokeWidth: 0.02,
    strokeDasharray: '1,1',
    opacity: 0.4,
  },
  kerf: {
    type: 'cut',
    color: '#ff8800', // Orange for kerf compensation preview
    strokeWidth: 0.05,
    strokeDasharray: '0.5,0.5',
    opacity: 0.5,
  },
};

/**
 * SVG path generator for laser cutting geometry
 */
export class SVGPathGenerator {
  private precision: number;

  constructor(precision: number = 3) {
    this.precision = precision;
  }

  /**
   * Convert path commands to SVG path string
   */
  commandsToPath(commands: PathCommand[]): string {
    const pathParts: string[] = [];

    for (const cmd of commands) {
      switch (cmd.type) {
        case 'M':
          pathParts.push(`M ${this.formatPoint(cmd.point)}`);
          break;
        case 'L':
          pathParts.push(`L ${this.formatPoint(cmd.point)}`);
          break;
        case 'C':
          pathParts.push(
            `C ${this.formatPoint(cmd.cp1)} ${this.formatPoint(cmd.cp2)} ${this.formatPoint(cmd.point)}`
          );
          break;
        case 'Q':
          pathParts.push(`Q ${this.formatPoint(cmd.cp)} ${this.formatPoint(cmd.point)}`);
          break;
        case 'A':
          pathParts.push(
            `A ${cmd.rx} ${cmd.ry} ${cmd.rotation} ${cmd.largeArc ? 1 : 0} ${cmd.sweep ? 1 : 0} ${this.formatPoint(cmd.point)}`
          );
          break;
        case 'Z':
          pathParts.push('Z');
          break;
      }
    }

    return pathParts.join(' ');
  }

  /**
   * Generate rectangle path
   */
  generateRectanglePath(
    topLeft: Point2D,
    width: number,
    height: number,
    lineType: string = 'cut'
  ): { path: string; lineType: LineType } {
    const commands: PathCommand[] = [
      { type: 'M', point: topLeft },
      { type: 'L', point: { x: topLeft.x + width, y: topLeft.y } },
      { type: 'L', point: { x: topLeft.x + width, y: topLeft.y + height } },
      { type: 'L', point: { x: topLeft.x, y: topLeft.y + height } },
      { type: 'Z' },
    ];

    return {
      path: this.commandsToPath(commands),
      lineType: LINE_TYPES[lineType] || LINE_TYPES.cut,
    };
  }

  /**
   * Generate finger joint path for a single edge
   */
  generateFingerJointPath(
    startPoint: Point2D,
    edgeLength: number,
    direction: 'horizontal' | 'vertical',
    joint: FingerJointCalculation,
    material: MaterialGeometry,
    isOutward: boolean = true
  ): { path: string; lineType: LineType } {
    const commands: PathCommand[] = [];
    const thickness = material.thickness;

    // Direction vectors
    const alongEdge = direction === 'horizontal' ? new Vector(1, 0) : new Vector(0, 1);
    const perpendicular = alongEdge.perpendicular().scale(isOutward ? -thickness : thickness);

    let currentPos = Point.from(startPoint);
    commands.push({ type: 'M', point: currentPos.toPoint2D() });

    // Generate finger pattern
    for (let i = 0; i < joint.fingerPositions.length; i++) {
      const fingerStart = joint.fingerPositions[i];
      const fingerEnd = fingerStart + joint.fingerWidth;

      // Move to finger start
      currentPos = Point.from(startPoint).add(alongEdge.scale(fingerStart));
      commands.push({ type: 'L', point: currentPos.toPoint2D() });

      // Go out for finger depth
      currentPos = currentPos.add(perpendicular);
      commands.push({ type: 'L', point: currentPos.toPoint2D() });

      // Move across finger width
      currentPos = currentPos.add(alongEdge.scale(joint.fingerWidth));
      commands.push({ type: 'L', point: currentPos.toPoint2D() });

      // Come back to edge
      currentPos = currentPos.subtract(perpendicular);
      commands.push({ type: 'L', point: currentPos.toPoint2D() });
    }

    // Complete the edge if needed
    const endPoint = Point.from(startPoint).add(alongEdge.scale(edgeLength));
    if (!currentPos.equals(endPoint.toPoint2D(), 0.001)) {
      commands.push({ type: 'L', point: endPoint.toPoint2D() });
    }

    return {
      path: this.commandsToPath(commands),
      lineType: LINE_TYPES.cut,
    };
  }

  /**
   * Generate complete box face path with joints
   */
  generateBoxFacePath(
    face: BoxFace,
    position: Point2D,
    material: MaterialGeometry,
    showKerf: boolean = false
  ): Array<{ path: string; lineType: LineType; id: string }> {
    const paths: Array<{ path: string; lineType: LineType; id: string }> = [];

    // Generate main face outline
    const outlinePath = this.generateRectanglePath(
      position,
      face.width,
      face.height,
      'cut'
    );
    paths.push({
      ...outlinePath,
      id: `${face.id}-outline`,
    });

    // Generate kerf compensation preview if enabled
    if (showKerf && material.kerf > 0) {
      const kerfOffset = material.kerf / 2;
      const kerfPath = this.generateRectanglePath(
        { x: position.x - kerfOffset, y: position.y - kerfOffset },
        face.width + kerfOffset * 2,
        face.height + kerfOffset * 2,
        'kerf'
      );
      paths.push({
        ...kerfPath,
        id: `${face.id}-kerf`,
      });
    }

    // Generate holes
    for (const hole of face.holes) {
      const holePos = {
        x: position.x + hole.position.x,
        y: position.y + hole.position.y,
      };

      if (hole.shape === 'circle' && hole.circle) {
        const circlePath = this.generateCirclePath(holePos, hole.circle.radius);
        paths.push({
          ...circlePath,
          id: `${face.id}-hole-${hole.id}`,
        });
      } else if (hole.shape === 'rectangle' && hole.rectangle) {
        const rectPath = this.generateRectanglePath(
          holePos,
          hole.rectangle.width,
          hole.rectangle.height,
          'cut'
        );
        paths.push({
          ...rectPath,
          id: `${face.id}-hole-${hole.id}`,
        });
      }
    }

    // Generate engravings
    for (const engraving of face.engravings) {
      for (const path of engraving.paths) {
        const engravingPath = this.commandsToPath(path.commands);
        paths.push({
          path: engravingPath,
          lineType: LINE_TYPES.engrave,
          id: `${face.id}-engraving-${engraving.id}`,
        });
      }
    }

    return paths;
  }

  /**
   * Generate circle path using arc commands
   */
  generateCirclePath(center: Point2D, radius: number): { path: string; lineType: LineType } {
    const commands: PathCommand[] = [
      { type: 'M', point: { x: center.x + radius, y: center.y } },
      {
        type: 'A',
        rx: radius,
        ry: radius,
        rotation: 0,
        largeArc: false,
        sweep: true,
        point: { x: center.x - radius, y: center.y },
      },
      {
        type: 'A',
        rx: radius,
        ry: radius,
        rotation: 0,
        largeArc: false,
        sweep: true,
        point: { x: center.x + radius, y: center.y },
      },
      { type: 'Z' },
    ];

    return {
      path: this.commandsToPath(commands),
      lineType: LINE_TYPES.cut,
    };
  }

  /**
   * Generate complete box layout for 2D preview
   */
  generateBoxLayout(
    geometry: BoxGeometry,
    options: {
      spacing: number;
      showKerf: boolean;
      showGuides: boolean;
    } = { spacing: 10, showKerf: false, showGuides: false }
  ): Array<{ path: string; lineType: LineType; id: string; face: BoxFace }> {
    const allPaths: Array<{ path: string; lineType: LineType; id: string; face: BoxFace }> = [];
    let currentX = 0;

    // Layout faces horizontally with spacing
    for (const face of geometry.faces) {
      const facePosition = { x: currentX, y: 0 };
      const facePaths = this.generateBoxFacePath(
        face,
        facePosition,
        geometry.material,
        options.showKerf
      );

      for (const facePath of facePaths) {
        allPaths.push({
          ...facePath,
          face,
        });
      }

      // Add spacing guides if enabled
      if (options.showGuides && currentX > 0) {
        const guidePath = this.generateRectanglePath(
          { x: currentX - options.spacing / 2, y: -5 },
          options.spacing,
          10,
          'guide'
        );
        allPaths.push({
          ...guidePath,
          id: `guide-${face.id}`,
          face,
        });
      }

      currentX += face.width + options.spacing;
    }

    return allPaths;
  }

  /**
   * Calculate bounding box for layout
   */
  calculateLayoutBounds(
    geometry: BoxGeometry,
    spacing: number = 10
  ): { width: number; height: number; minX: number; minY: number; maxX: number; maxY: number } {
    let totalWidth = 0;
    let maxHeight = 0;
    let minX = 0;
    let minY = 0;

    for (const face of geometry.faces) {
      totalWidth += face.width + spacing;
      maxHeight = Math.max(maxHeight, face.height);
    }

    // Remove trailing spacing
    if (totalWidth > 0) {
      totalWidth -= spacing;
    }

    return {
      width: totalWidth,
      height: maxHeight,
      minX,
      minY,
      maxX: totalWidth,
      maxY: maxHeight,
    };
  }

  /**
   * Format point coordinates to specified precision
   */
  private formatPoint(point: Point2D): string {
    return `${point.x.toFixed(this.precision)},${point.y.toFixed(this.precision)}`;
  }

  /**
   * Convert number to fixed precision string
   */
  private formatNumber(num: number): string {
    return num.toFixed(this.precision);
  }
}

/**
 * SVG export utilities
 */
export class SVGExporter {
  private pathGenerator: SVGPathGenerator;

  constructor(precision: number = 3) {
    this.pathGenerator = new SVGPathGenerator(precision);
  }

  /**
   * Export box geometry to complete SVG string
   */
  exportToSVG(
    geometry: BoxGeometry,
    options: {
      spacing?: number;
      showKerf?: boolean;
      showGuides?: boolean;
      includeLabels?: boolean;
      units?: string;
    } = {}
  ): string {
    const {
      spacing = 10,
      showKerf = false,
      showGuides = false,
      includeLabels = true,
      units = 'mm',
    } = options;

    const layoutPaths = this.pathGenerator.generateBoxLayout(geometry, {
      spacing,
      showKerf,
      showGuides,
    });

    const bounds = this.pathGenerator.calculateLayoutBounds(geometry, spacing);
    const viewBox = `${bounds.minX - 5} ${bounds.minY - 5} ${bounds.width + 10} ${bounds.height + 10}`;

    let svgContent = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg"
     width="${bounds.width}${units}"
     height="${bounds.height}${units}"
     viewBox="${viewBox}">
  <defs>
    <style>
      .cut-line { fill: none; stroke: ${LINE_TYPES.cut.color}; stroke-width: ${LINE_TYPES.cut.strokeWidth}; }
      .score-line { fill: none; stroke: ${LINE_TYPES.score.color}; stroke-width: ${LINE_TYPES.score.strokeWidth}; stroke-dasharray: ${LINE_TYPES.score.strokeDasharray || 'none'}; }
      .engrave-line { fill: none; stroke: ${LINE_TYPES.engrave.color}; stroke-width: ${LINE_TYPES.engrave.strokeWidth}; }
      .guide-line { fill: none; stroke: ${LINE_TYPES.guide.color}; stroke-width: ${LINE_TYPES.guide.strokeWidth}; stroke-dasharray: ${LINE_TYPES.guide.strokeDasharray || 'none'}; }
      .kerf-line { fill: none; stroke: ${LINE_TYPES.kerf.color}; stroke-width: ${LINE_TYPES.kerf.strokeWidth}; stroke-dasharray: ${LINE_TYPES.kerf.strokeDasharray || 'none'}; }
      .face-label { font-family: Arial, sans-serif; font-size: 3px; fill: #333; }
    </style>
  </defs>
`;

    // Add paths grouped by face
    const faceGroups = new Map<string, typeof layoutPaths>();
    for (const pathData of layoutPaths) {
      if (!faceGroups.has(pathData.face.id)) {
        faceGroups.set(pathData.face.id, []);
      }
      faceGroups.get(pathData.face.id)!.push(pathData);
    }

    for (const [faceId, facePaths] of faceGroups) {
      svgContent += `  <g id="${faceId}" class="face-group">\n`;

      for (const pathData of facePaths) {
        const className = `${pathData.lineType.type}-line`;
        svgContent += `    <path id="${pathData.id}" d="${pathData.path}" class="${className}" />\n`;
      }

      // Add face label if enabled
      if (includeLabels) {
        const face = facePaths[0].face;
        const labelX = facePaths[0].path.match(/M\s*([0-9.-]+)/)?.[1] || '0';
        const labelY = facePaths[0].path.match(/M\s*[0-9.-]+,([0-9.-]+)/)?.[1] || '0';
        svgContent += `    <text x="${labelX}" y="${parseFloat(labelY) - 2}" class="face-label">${face.type.toUpperCase()}</text>\n`;
      }

      svgContent += `  </g>\n`;
    }

    svgContent += `</svg>`;

    return svgContent;
  }
}