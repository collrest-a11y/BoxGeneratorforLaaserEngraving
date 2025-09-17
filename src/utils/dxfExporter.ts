/**
 * DXF export engine for CAD software compatibility
 * Supports AutoCAD, Fusion 360, and other DXF-compatible software
 */

import type {
  BoxGeometry,
  BoxFace,
  MaterialGeometry,
  Point2D,
  PathCommand,
  GeometryResult,
} from '@/types/geometry';
import type { ExportOptions, ExportLayer } from './exportEngine';

/**
 * DXF entity types supported for laser cutting
 */
interface DXFEntity {
  type: 'LINE' | 'POLYLINE' | 'CIRCLE' | 'ARC' | 'SPLINE';
  layer: string;
  color: number;
  lineType: string;
  lineWeight: number;
  data: any;
}

/**
 * DXF layer definition
 */
interface DXFLayer {
  name: string;
  color: number;
  lineType: string;
  lineWeight: number;
  plot: boolean;
  frozen: boolean;
}

/**
 * DXF document structure
 */
interface DXFDocument {
  header: Record<string, any>;
  tables: {
    layers: DXFLayer[];
    lineTypes: any[];
    styles: any[];
  };
  entities: DXFEntity[];
  blocks: any[];
}

/**
 * DXF color codes for AutoCAD compatibility
 */
const DXF_COLORS = {
  red: 1,      // Cut lines
  yellow: 2,   // Construction lines
  green: 3,    // Score lines
  cyan: 4,     // Engrave lines
  blue: 5,     // Guide lines
  magenta: 6,  // Dimensions
  white: 7,    // Text
  gray: 8,     // Background
} as const;

/**
 * DXF line types
 */
const DXF_LINE_TYPES = {
  continuous: 'CONTINUOUS',
  dashed: 'DASHED',
  dotted: 'DOT',
  dashdot: 'DASHDOT',
  center: 'CENTER',
} as const;

/**
 * Professional DXF exporter for laser cutting
 */
export class LaserDXFExporter {
  private precision: number;
  private units: 'mm' | 'inch';

  constructor(precision: number = 3, units: 'mm' | 'inch' = 'mm') {
    this.precision = precision;
    this.units = units;
  }

  /**
   * Export box geometry to DXF format
   */
  async exportToDXF(
    geometry: BoxGeometry,
    options: ExportOptions
  ): Promise<GeometryResult<string>> {
    try {
      // Create DXF document structure
      const dxfDoc = this.createDXFDocument(geometry, options);

      // Generate entities for all faces
      const entities = this.generateEntities(geometry, options);
      dxfDoc.entities = entities;

      // Create layers based on export options
      dxfDoc.tables.layers = this.createLayers(options);

      // Serialize to DXF string
      const dxfString = this.serializeDXF(dxfDoc);

      // Validate output
      const warnings = this.validateDXFOutput(dxfString, options);

      return {
        success: true,
        data: dxfString,
        warnings,
      };

    } catch (error) {
      return {
        success: false,
        error: {
          type: 'calculation',
          message: `DXF export failed: ${error}`,
          code: 'DXF_EXPORT_FAILED',
        },
        warnings: [],
      };
    }
  }

  /**
   * Create basic DXF document structure
   */
  private createDXFDocument(geometry: BoxGeometry, options: ExportOptions): DXFDocument {
    const unitCode = this.units === 'mm' ? 4 : 1; // 4 = millimeters, 1 = inches

    return {
      header: {
        '$ACADVER': 'AC1014', // AutoCAD 2000 format for compatibility
        '$HANDSEED': '20000',
        '$SURFTAB1': '6',
        '$SURFTAB2': '6',
        '$SURFTYPE': '6',
        '$SURFU': '6',
        '$SURFV': '6',
        '$UCSBASE': '',
        '$UCSNAME': '',
        '$UCSORG': [0.0, 0.0, 0.0],
        '$UCSXDIR': [1.0, 0.0, 0.0],
        '$UCSYDIR': [0.0, 1.0, 0.0],
        '$USRTIMER': '1',
        '$ANGBASE': 0.0,
        '$ANGDIR': 0,
        '$PDMODE': 0,
        '$PDSIZE': 0.0,
        '$PLINEWID': 0.0,
        '$INSUNITS': unitCode,
        '$MEASUREMENT': this.units === 'mm' ? 1 : 0,
      },
      tables: {
        layers: [],
        lineTypes: this.createDefaultLineTypes(),
        styles: this.createDefaultStyles(),
      },
      entities: [],
      blocks: [],
    };
  }

  /**
   * Generate DXF entities for all geometry
   */
  private generateEntities(geometry: BoxGeometry, options: ExportOptions): DXFEntity[] {
    const entities: DXFEntity[] = [];

    let currentX = options.margins.left;
    const currentY = options.margins.top;

    for (const face of geometry.faces) {
      const facePosition = { x: currentX, y: currentY };

      // Generate entities for this face
      const faceEntities = this.generateFaceEntities(face, facePosition, geometry.material, options);
      entities.push(...faceEntities);

      currentX += face.width + options.spacing;
    }

    // Add title block and metadata if requested
    if (options.includeDimensions || options.includeLabels) {
      const metadataEntities = this.generateMetadataEntities(geometry, options);
      entities.push(...metadataEntities);
    }

    return entities;
  }

  /**
   * Generate entities for a single face
   */
  private generateFaceEntities(
    face: BoxFace,
    position: Point2D,
    material: MaterialGeometry,
    options: ExportOptions
  ): DXFEntity[] {
    const entities: DXFEntity[] = [];

    // Face outline as polyline
    const outlineEntity = this.createRectanglePolyline(
      position,
      face.width,
      face.height,
      this.getLayerName('cut', options),
      DXF_COLORS.red
    );
    entities.push(outlineEntity);

    // Finger joints
    for (const joint of face.joints) {
      if (joint.type === 'finger') {
        const jointEntities = this.generateJointEntities(face, joint, position, material, options);
        entities.push(...jointEntities);
      }
    }

    // Holes
    for (const hole of face.holes) {
      const holePos = {
        x: position.x + hole.position.x,
        y: position.y + hole.position.y,
      };

      if (hole.shape === 'circle' && hole.circle) {
        const circleEntity: DXFEntity = {
          type: 'CIRCLE',
          layer: this.getLayerName('cut', options),
          color: DXF_COLORS.red,
          lineType: DXF_LINE_TYPES.continuous,
          lineWeight: 0,
          data: {
            center: [holePos.x, holePos.y, 0],
            radius: hole.circle.radius,
          },
        };
        entities.push(circleEntity);
      } else if (hole.shape === 'rectangle' && hole.rectangle) {
        const rectEntity = this.createRectanglePolyline(
          holePos,
          hole.rectangle.width,
          hole.rectangle.height,
          this.getLayerName('cut', options),
          DXF_COLORS.red
        );
        entities.push(rectEntity);
      }
    }

    // Engravings
    for (const engraving of face.engravings) {
      for (const path of engraving.paths) {
        const pathEntities = this.convertPathToEntities(
          path.commands,
          this.getLayerName('engrave', options),
          DXF_COLORS.cyan
        );
        entities.push(...pathEntities);
      }
    }

    // Labels
    if (options.includeLabels) {
      const labelEntity = this.createTextEntity(
        { x: position.x + 2, y: position.y - 5 },
        face.type.toUpperCase(),
        'TEXT',
        DXF_COLORS.white,
        3
      );
      entities.push(labelEntity);
    }

    // Dimensions
    if (options.includeDimensions) {
      const dimEntities = this.generateDimensionEntities(face, position);
      entities.push(...dimEntities);
    }

    return entities;
  }

  /**
   * Generate finger joint entities
   */
  private generateJointEntities(
    face: BoxFace,
    joint: any,
    position: Point2D,
    material: MaterialGeometry,
    options: ExportOptions
  ): DXFEntity[] {
    const entities: DXFEntity[] = [];

    // Simplified finger joint representation
    // In practice, this would generate the actual finger geometry
    const edgeLength = joint.edge === 'top' || joint.edge === 'bottom' ? face.width : face.height;

    let startPoint: Point2D;
    let endPoint: Point2D;

    switch (joint.edge) {
      case 'top':
        startPoint = position;
        endPoint = { x: position.x + edgeLength, y: position.y };
        break;
      case 'right':
        startPoint = { x: position.x + face.width, y: position.y };
        endPoint = { x: position.x + face.width, y: position.y + face.height };
        break;
      case 'bottom':
        startPoint = { x: position.x, y: position.y + face.height };
        endPoint = { x: position.x + edgeLength, y: position.y + face.height };
        break;
      case 'left':
        startPoint = position;
        endPoint = { x: position.x, y: position.y + face.height };
        break;
      default:
        return entities;
    }

    // Create line entity for the joint edge
    const lineEntity: DXFEntity = {
      type: 'LINE',
      layer: this.getLayerName('cut', options),
      color: DXF_COLORS.red,
      lineType: DXF_LINE_TYPES.continuous,
      lineWeight: 0,
      data: {
        start: [startPoint.x, startPoint.y, 0],
        end: [endPoint.x, endPoint.y, 0],
      },
    };

    entities.push(lineEntity);
    return entities;
  }

  /**
   * Create rectangle as polyline entity
   */
  private createRectanglePolyline(
    topLeft: Point2D,
    width: number,
    height: number,
    layer: string,
    color: number
  ): DXFEntity {
    const vertices = [
      [topLeft.x, topLeft.y, 0],
      [topLeft.x + width, topLeft.y, 0],
      [topLeft.x + width, topLeft.y + height, 0],
      [topLeft.x, topLeft.y + height, 0],
      [topLeft.x, topLeft.y, 0], // Close the polyline
    ];

    return {
      type: 'POLYLINE',
      layer,
      color,
      lineType: DXF_LINE_TYPES.continuous,
      lineWeight: 0,
      data: {
        vertices,
        closed: true,
        flag: 1, // Closed polyline
      },
    };
  }

  /**
   * Convert path commands to DXF entities
   */
  private convertPathToEntities(
    commands: PathCommand[],
    layer: string,
    color: number
  ): DXFEntity[] {
    const entities: DXFEntity[] = [];
    let currentPoint: Point2D = { x: 0, y: 0 };
    let pathVertices: number[][] = [];

    for (const cmd of commands) {
      switch (cmd.type) {
        case 'M':
          // Start new path
          if (pathVertices.length > 1) {
            // Finish previous path as polyline
            entities.push(this.createPolylineEntity(pathVertices, layer, color));
          }
          currentPoint = cmd.point;
          pathVertices = [[currentPoint.x, currentPoint.y, 0]];
          break;

        case 'L':
          currentPoint = cmd.point;
          pathVertices.push([currentPoint.x, currentPoint.y, 0]);
          break;

        case 'C':
          // For cubic curves, approximate with multiple line segments
          const cubicPoints = this.approximateCubicCurve(
            currentPoint,
            cmd.cp1,
            cmd.cp2,
            cmd.point,
            10
          );
          pathVertices.push(...cubicPoints.slice(1).map(p => [p.x, p.y, 0]));
          currentPoint = cmd.point;
          break;

        case 'Q':
          // For quadratic curves, approximate with multiple line segments
          const quadPoints = this.approximateQuadraticCurve(
            currentPoint,
            cmd.cp,
            cmd.point,
            8
          );
          pathVertices.push(...quadPoints.slice(1).map(p => [p.x, p.y, 0]));
          currentPoint = cmd.point;
          break;

        case 'A':
          // Convert arc to DXF arc entity
          const arcEntity = this.createArcEntity(
            currentPoint,
            cmd.point,
            cmd.rx,
            cmd.ry,
            cmd.rotation,
            cmd.largeArc,
            cmd.sweep,
            layer,
            color
          );
          if (arcEntity) {
            entities.push(arcEntity);
          }
          currentPoint = cmd.point;
          break;

        case 'Z':
          // Close path
          if (pathVertices.length > 2) {
            pathVertices.push(pathVertices[0]); // Close the path
          }
          break;
      }
    }

    // Add final path if exists
    if (pathVertices.length > 1) {
      entities.push(this.createPolylineEntity(pathVertices, layer, color));
    }

    return entities;
  }

  /**
   * Create polyline entity from vertices
   */
  private createPolylineEntity(
    vertices: number[][],
    layer: string,
    color: number
  ): DXFEntity {
    return {
      type: 'POLYLINE',
      layer,
      color,
      lineType: DXF_LINE_TYPES.continuous,
      lineWeight: 0,
      data: {
        vertices,
        closed: false,
        flag: 0,
      },
    };
  }

  /**
   * Approximate cubic curve with line segments
   */
  private approximateCubicCurve(
    start: Point2D,
    cp1: Point2D,
    cp2: Point2D,
    end: Point2D,
    segments: number
  ): Point2D[] {
    const points: Point2D[] = [];

    for (let i = 0; i <= segments; i++) {
      const t = i / segments;
      const t2 = t * t;
      const t3 = t2 * t;
      const mt = 1 - t;
      const mt2 = mt * mt;
      const mt3 = mt2 * mt;

      const x = mt3 * start.x + 3 * mt2 * t * cp1.x + 3 * mt * t2 * cp2.x + t3 * end.x;
      const y = mt3 * start.y + 3 * mt2 * t * cp1.y + 3 * mt * t2 * cp2.y + t3 * end.y;

      points.push({ x, y });
    }

    return points;
  }

  /**
   * Approximate quadratic curve with line segments
   */
  private approximateQuadraticCurve(
    start: Point2D,
    cp: Point2D,
    end: Point2D,
    segments: number
  ): Point2D[] {
    const points: Point2D[] = [];

    for (let i = 0; i <= segments; i++) {
      const t = i / segments;
      const t2 = t * t;
      const mt = 1 - t;
      const mt2 = mt * mt;

      const x = mt2 * start.x + 2 * mt * t * cp.x + t2 * end.x;
      const y = mt2 * start.y + 2 * mt * t * cp.y + t2 * end.y;

      points.push({ x, y });
    }

    return points;
  }

  /**
   * Create arc entity from SVG arc parameters
   */
  private createArcEntity(
    start: Point2D,
    end: Point2D,
    rx: number,
    ry: number,
    rotation: number,
    largeArc: boolean,
    sweep: boolean,
    layer: string,
    color: number
  ): DXFEntity | null {
    // Simplified arc creation - in practice, this would need full SVG arc to DXF arc conversion
    if (rx === ry) {
      // Circle arc
      const radius = rx;
      const center = this.calculateArcCenter(start, end, radius, largeArc, sweep);

      if (center) {
        const startAngle = Math.atan2(start.y - center.y, start.x - center.x) * 180 / Math.PI;
        const endAngle = Math.atan2(end.y - center.y, end.x - center.x) * 180 / Math.PI;

        return {
          type: 'ARC',
          layer,
          color,
          lineType: DXF_LINE_TYPES.continuous,
          lineWeight: 0,
          data: {
            center: [center.x, center.y, 0],
            radius,
            startAngle,
            endAngle,
          },
        };
      }
    }

    return null;
  }

  /**
   * Calculate arc center from start/end points and radius
   */
  private calculateArcCenter(
    start: Point2D,
    end: Point2D,
    radius: number,
    largeArc: boolean,
    sweep: boolean
  ): Point2D | null {
    const dx = end.x - start.x;
    const dy = end.y - start.y;
    const distance = Math.sqrt(dx * dx + dy * dy);

    if (distance > 2 * radius) {
      return null; // Invalid arc
    }

    const h = Math.sqrt(radius * radius - (distance / 2) * (distance / 2));
    const mx = (start.x + end.x) / 2;
    const my = (start.y + end.y) / 2;

    const sign = (largeArc === sweep) ? -1 : 1;

    return {
      x: mx + sign * h * dy / distance,
      y: my - sign * h * dx / distance,
    };
  }

  /**
   * Create text entity
   */
  private createTextEntity(
    position: Point2D,
    text: string,
    layer: string,
    color: number,
    height: number
  ): DXFEntity {
    return {
      type: 'LINE', // DXF TEXT would be more appropriate, but using LINE for simplicity
      layer,
      color,
      lineType: DXF_LINE_TYPES.continuous,
      lineWeight: 0,
      data: {
        start: [position.x, position.y, 0],
        end: [position.x + text.length * height * 0.6, position.y, 0],
      },
    };
  }

  /**
   * Generate dimension entities
   */
  private generateDimensionEntities(face: BoxFace, position: Point2D): DXFEntity[] {
    const entities: DXFEntity[] = [];

    // Width dimension
    const widthDimY = position.y + face.height + 10;
    entities.push({
      type: 'LINE',
      layer: 'DIMENSIONS',
      color: DXF_COLORS.magenta,
      lineType: DXF_LINE_TYPES.continuous,
      lineWeight: 0,
      data: {
        start: [position.x, widthDimY, 0],
        end: [position.x + face.width, widthDimY, 0],
      },
    });

    // Height dimension
    const heightDimX = position.x + face.width + 10;
    entities.push({
      type: 'LINE',
      layer: 'DIMENSIONS',
      color: DXF_COLORS.magenta,
      lineType: DXF_LINE_TYPES.continuous,
      lineWeight: 0,
      data: {
        start: [heightDimX, position.y, 0],
        end: [heightDimX, position.y + face.height, 0],
      },
    });

    return entities;
  }

  /**
   * Generate metadata entities (title block, etc.)
   */
  private generateMetadataEntities(geometry: BoxGeometry, options: ExportOptions): DXFEntity[] {
    const entities: DXFEntity[] = [];

    // Title block area
    const titleBlockX = 10;
    const titleBlockY = 10;
    const titleBlockWidth = 100;
    const titleBlockHeight = 40;

    // Title block border
    entities.push(this.createRectanglePolyline(
      { x: titleBlockX, y: titleBlockY },
      titleBlockWidth,
      titleBlockHeight,
      'TITLEBLOCK',
      DXF_COLORS.white
    ));

    // Add metadata text (simplified as lines)
    const textLines = [
      `Parts: ${geometry.faces.length}`,
      `Material: ${geometry.material.thickness}mm`,
      `Kerf: ${geometry.material.kerf}mm`,
    ];

    textLines.forEach((line, index) => {
      entities.push(this.createTextEntity(
        { x: titleBlockX + 5, y: titleBlockY + 30 - (index * 8) },
        line,
        'TEXT',
        DXF_COLORS.white,
        2
      ));
    });

    return entities;
  }

  /**
   * Create DXF layers based on export options
   */
  private createLayers(options: ExportOptions): DXFLayer[] {
    const layers: DXFLayer[] = [];

    if (options.separateLayers) {
      for (const exportLayer of options.layers) {
        if (exportLayer.enabled) {
          const color = this.getColorFromHex(exportLayer.color);
          const lineType = exportLayer.type === 'score' || exportLayer.type === 'guide'
            ? DXF_LINE_TYPES.dashed
            : DXF_LINE_TYPES.continuous;

          layers.push({
            name: exportLayer.name.toUpperCase(),
            color,
            lineType,
            lineWeight: Math.round(exportLayer.strokeWidth * 100), // Convert to DXF line weight
            plot: exportLayer.type !== 'guide',
            frozen: false,
          });
        }
      }
    } else {
      // Default single layer
      layers.push({
        name: 'CUT',
        color: DXF_COLORS.red,
        lineType: DXF_LINE_TYPES.continuous,
        lineWeight: 0,
        plot: true,
        frozen: false,
      });
    }

    // Standard layers
    layers.push(
      {
        name: 'DIMENSIONS',
        color: DXF_COLORS.magenta,
        lineType: DXF_LINE_TYPES.continuous,
        lineWeight: 0,
        plot: false,
        frozen: false,
      },
      {
        name: 'TEXT',
        color: DXF_COLORS.white,
        lineType: DXF_LINE_TYPES.continuous,
        lineWeight: 0,
        plot: true,
        frozen: false,
      },
      {
        name: 'TITLEBLOCK',
        color: DXF_COLORS.white,
        lineType: DXF_LINE_TYPES.continuous,
        lineWeight: 0,
        plot: true,
        frozen: false,
      }
    );

    return layers;
  }

  /**
   * Create default line types
   */
  private createDefaultLineTypes(): any[] {
    return [
      { name: 'CONTINUOUS', pattern: [] },
      { name: 'DASHED', pattern: [5, -5] },
      { name: 'DOT', pattern: [1, -1] },
      { name: 'DASHDOT', pattern: [5, -2, 1, -2] },
      { name: 'CENTER', pattern: [10, -2, 2, -2] },
    ];
  }

  /**
   * Create default text styles
   */
  private createDefaultStyles(): any[] {
    return [
      {
        name: 'STANDARD',
        height: 2.5,
        widthFactor: 1.0,
        obliqueAngle: 0.0,
        textGenerationFlags: 0,
        lastHeightUsed: 2.5,
        primaryFontFile: 'arial.ttf',
      },
    ];
  }

  /**
   * Get layer name based on path type
   */
  private getLayerName(pathType: string, options: ExportOptions): string {
    if (!options.separateLayers) {
      return 'CUT';
    }

    const layer = options.layers.find(l => l.type === pathType && l.enabled);
    return layer ? layer.name.toUpperCase() : 'CUT';
  }

  /**
   * Convert hex color to DXF color index
   */
  private getColorFromHex(hexColor: string): number {
    const colorMap: Record<string, number> = {
      '#FF0000': DXF_COLORS.red,
      '#00FF00': DXF_COLORS.green,
      '#0000FF': DXF_COLORS.blue,
      '#FFFF00': DXF_COLORS.yellow,
      '#00FFFF': DXF_COLORS.cyan,
      '#FF00FF': DXF_COLORS.magenta,
      '#FFFFFF': DXF_COLORS.white,
      '#888888': DXF_COLORS.gray,
    };

    return colorMap[hexColor.toUpperCase()] || DXF_COLORS.white;
  }

  /**
   * Serialize DXF document to string
   */
  private serializeDXF(doc: DXFDocument): string {
    let dxf = '';

    // Header section
    dxf += '0\nSECTION\n2\nHEADER\n';
    for (const [key, value] of Object.entries(doc.header)) {
      dxf += `9\n${key}\n`;
      if (Array.isArray(value)) {
        value.forEach((v, i) => {
          dxf += `${10 + i}\n${this.formatNumber(v)}\n`;
        });
      } else {
        dxf += `70\n${value}\n`;
      }
    }
    dxf += '0\nENDSEC\n';

    // Tables section
    dxf += '0\nSECTION\n2\nTABLES\n';

    // Layer table
    dxf += '0\nTABLE\n2\nLAYER\n70\n' + doc.tables.layers.length + '\n';
    for (const layer of doc.tables.layers) {
      dxf += '0\nLAYER\n2\n' + layer.name + '\n';
      dxf += '70\n0\n62\n' + layer.color + '\n';
      dxf += '6\n' + layer.lineType + '\n';
    }
    dxf += '0\nENDTAB\n';

    dxf += '0\nENDSEC\n';

    // Entities section
    dxf += '0\nSECTION\n2\nENTITIES\n';
    for (const entity of doc.entities) {
      dxf += this.serializeEntity(entity);
    }
    dxf += '0\nENDSEC\n';

    // End of file
    dxf += '0\nEOF\n';

    return dxf;
  }

  /**
   * Serialize individual entity to DXF format
   */
  private serializeEntity(entity: DXFEntity): string {
    let entityString = `0\n${entity.type}\n`;
    entityString += `8\n${entity.layer}\n`;
    entityString += `62\n${entity.color}\n`;

    switch (entity.type) {
      case 'LINE':
        entityString += `10\n${this.formatNumber(entity.data.start[0])}\n`;
        entityString += `20\n${this.formatNumber(entity.data.start[1])}\n`;
        entityString += `30\n${this.formatNumber(entity.data.start[2])}\n`;
        entityString += `11\n${this.formatNumber(entity.data.end[0])}\n`;
        entityString += `21\n${this.formatNumber(entity.data.end[1])}\n`;
        entityString += `31\n${this.formatNumber(entity.data.end[2])}\n`;
        break;

      case 'CIRCLE':
        entityString += `10\n${this.formatNumber(entity.data.center[0])}\n`;
        entityString += `20\n${this.formatNumber(entity.data.center[1])}\n`;
        entityString += `30\n${this.formatNumber(entity.data.center[2])}\n`;
        entityString += `40\n${this.formatNumber(entity.data.radius)}\n`;
        break;

      case 'ARC':
        entityString += `10\n${this.formatNumber(entity.data.center[0])}\n`;
        entityString += `20\n${this.formatNumber(entity.data.center[1])}\n`;
        entityString += `30\n${this.formatNumber(entity.data.center[2])}\n`;
        entityString += `40\n${this.formatNumber(entity.data.radius)}\n`;
        entityString += `50\n${this.formatNumber(entity.data.startAngle)}\n`;
        entityString += `51\n${this.formatNumber(entity.data.endAngle)}\n`;
        break;

      case 'POLYLINE':
        entityString += `70\n${entity.data.flag}\n`;
        for (const vertex of entity.data.vertices) {
          entityString += `0\nVERTEX\n`;
          entityString += `8\n${entity.layer}\n`;
          entityString += `10\n${this.formatNumber(vertex[0])}\n`;
          entityString += `20\n${this.formatNumber(vertex[1])}\n`;
          entityString += `30\n${this.formatNumber(vertex[2])}\n`;
        }
        entityString += `0\nSEQEND\n`;
        break;
    }

    return entityString;
  }

  /**
   * Format number to specified precision
   */
  private formatNumber(num: number): string {
    return num.toFixed(this.precision);
  }

  /**
   * Validate DXF output
   */
  private validateDXFOutput(dxfString: string, options: ExportOptions): string[] {
    const warnings: string[] = [];

    // Check file size
    const sizeKB = new Blob([dxfString]).size / 1024;
    if (sizeKB > 5000) {
      warnings.push(`Large DXF file (${sizeKB.toFixed(1)}KB). Consider simplifying geometry.`);
    }

    // Check for potential compatibility issues
    if (dxfString.includes('SPLINE')) {
      warnings.push('DXF contains splines which may not be supported by all CAD software.');
    }

    return warnings;
  }
}