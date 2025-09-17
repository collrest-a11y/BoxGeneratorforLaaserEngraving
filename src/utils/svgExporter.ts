/**
 * Enhanced SVG export engine with layer separation and laser software compatibility
 * Extends the base SVG generator with professional laser cutting features
 */

import type {
  BoxGeometry,
  BoxFace,
  MaterialGeometry,
  Point2D,
  PathCommand,
  GeometryPath,
  GeometryResult,
} from '@/types/geometry';
import type { ExportOptions, ExportLayer } from './exportEngine';
import { SVGPathGenerator, LINE_TYPES } from './svgPathGenerator';

/**
 * SVG layer configuration for laser software
 */
interface SVGLayer {
  id: string;
  name: string;
  color: string;
  strokeWidth: number;
  strokeDasharray?: string;
  opacity: number;
  visible: boolean;
  locked: boolean;
  laserSettings?: {
    power: number;
    speed: number;
    passes: number;
  };
}

/**
 * SVG export metadata embedded in the file
 */
interface SVGMetadata {
  generator: string;
  version: string;
  created: string;
  materialThickness: number;
  kerfWidth: number;
  units: string;
  partCount: number;
  totalArea: number;
  estimatedCutTime: number;
}

/**
 * Enhanced SVG exporter for laser cutting
 */
export class LaserSVGExporter {
  private pathGenerator: SVGPathGenerator;
  private precision: number;

  constructor(precision: number = 3) {
    this.pathGenerator = new SVGPathGenerator(precision);
    this.precision = precision;
  }

  /**
   * Export box geometry to professional SVG format
   */
  async exportToSVG(
    geometry: BoxGeometry,
    options: ExportOptions
  ): Promise<GeometryResult<string>> {
    try {
      const layoutPaths = this.generateLayeredLayout(geometry, options);
      const bounds = this.pathGenerator.calculateLayoutBounds(geometry, options.spacing);

      // Apply margins
      const totalWidth = bounds.width + options.margins.left + options.margins.right;
      const totalHeight = bounds.height + options.margins.top + options.margins.bottom;

      const viewBox = `0 0 ${totalWidth.toFixed(this.precision)} ${totalHeight.toFixed(this.precision)}`;

      // Create SVG document
      const svgDoc = this.createSVGDocument(totalWidth, totalHeight, viewBox, options.units);

      // Add metadata
      const metadata = this.createMetadata(geometry, options);
      svgDoc.metadata = this.serializeMetadata(metadata);

      // Add layers and styles
      svgDoc.defs = this.createDefinitions(options);

      // Add content layers
      svgDoc.layers = this.createLayers(layoutPaths, options, geometry);

      // Serialize to SVG string
      const svgString = this.serializeSVG(svgDoc);

      return {
        success: true,
        data: svgString,
        warnings: this.validateSVGOutput(svgString, options),
      };

    } catch (error) {
      return {
        success: false,
        error: {
          type: 'calculation',
          message: `SVG export failed: ${error}`,
          code: 'SVG_EXPORT_FAILED',
        },
        warnings: [],
      };
    }
  }

  /**
   * Generate layout with layer separation
   */
  private generateLayeredLayout(
    geometry: BoxGeometry,
    options: ExportOptions
  ): Map<string, Array<{ path: string; face: BoxFace; id: string }>> {
    const layeredPaths = new Map<string, Array<{ path: string; face: BoxFace; id: string }>>();

    // Initialize layers
    if (options.separateLayers) {
      options.layers.forEach(layer => {
        if (layer.enabled) {
          layeredPaths.set(layer.name, []);
        }
      });
    } else {
      layeredPaths.set('Default', []);
    }

    let currentX = options.margins.left;
    const currentY = options.margins.top;

    // Process each face
    for (const face of geometry.faces) {
      const facePosition = { x: currentX, y: currentY };

      // Generate paths for this face
      const facePaths = this.generateFacePaths(face, facePosition, geometry.material, options);

      // Distribute paths to appropriate layers
      for (const pathData of facePaths) {
        const layerName = this.determineLayer(pathData.type, options);
        const layer = layeredPaths.get(layerName);
        if (layer) {
          layer.push({
            path: pathData.path,
            face,
            id: pathData.id,
          });
        }
      }

      currentX += face.width + options.spacing;
    }

    return layeredPaths;
  }

  /**
   * Generate all paths for a single face
   */
  private generateFacePaths(
    face: BoxFace,
    position: Point2D,
    material: MaterialGeometry,
    options: ExportOptions
  ): Array<{ path: string; type: 'cut' | 'score' | 'engrave' | 'guide'; id: string }> {
    const paths: Array<{ path: string; type: 'cut' | 'score' | 'engrave' | 'guide'; id: string }> = [];

    // Face outline (cutting path)
    const outlinePath = this.pathGenerator.generateRectanglePath(
      position,
      face.width,
      face.height,
      'cut'
    );
    paths.push({
      path: outlinePath.path,
      type: 'cut',
      id: `${face.id}-outline`,
    });

    // Finger joints (cutting paths with scoring for fold lines)
    for (const joint of face.joints) {
      if (joint.type === 'finger') {
        const jointPaths = this.generateJointPaths(face, joint, position, material);
        paths.push(...jointPaths);
      }
    }

    // Holes (cutting paths)
    for (const hole of face.holes) {
      const holePos = {
        x: position.x + hole.position.x,
        y: position.y + hole.position.y,
      };

      let holePath: string;
      if (hole.shape === 'circle' && hole.circle) {
        const circlePath = this.pathGenerator.generateCirclePath(holePos, hole.circle.radius);
        holePath = circlePath.path;
      } else if (hole.shape === 'rectangle' && hole.rectangle) {
        const rectPath = this.pathGenerator.generateRectanglePath(
          holePos,
          hole.rectangle.width,
          hole.rectangle.height,
          'cut'
        );
        holePath = rectPath.path;
      } else {
        continue;
      }

      paths.push({
        path: holePath,
        type: 'cut',
        id: `${face.id}-hole-${hole.id}`,
      });
    }

    // Engravings
    for (const engraving of face.engravings) {
      for (const path of engraving.paths) {
        paths.push({
          path: this.pathGenerator.commandsToPath(path.commands),
          type: 'engrave',
          id: `${face.id}-engraving-${engraving.id}`,
        });
      }
    }

    // Guide lines (if enabled)
    if (options.includeGuides) {
      const guidePaths = this.generateGuidePaths(face, position);
      paths.push(...guidePaths);
    }

    return paths;
  }

  /**
   * Generate finger joint paths with proper cutting order
   */
  private generateJointPaths(
    face: BoxFace,
    joint: any,
    position: Point2D,
    material: MaterialGeometry
  ): Array<{ path: string; type: 'cut' | 'score'; id: string }> {
    const paths: Array<{ path: string; type: 'cut' | 'score'; id: string }> = [];

    // This is a simplified implementation
    // In practice, finger joint generation would be more complex
    const edgeLength = joint.edge === 'top' || joint.edge === 'bottom' ? face.width : face.height;

    // For now, just add the edge as a cut line
    // TODO: Implement actual finger joint path generation
    paths.push({
      path: `M ${position.x},${position.y} L ${position.x + edgeLength},${position.y}`,
      type: 'cut',
      id: `${face.id}-joint-${joint.edge}`,
    });

    return paths;
  }

  /**
   * Generate guide paths for assembly
   */
  private generateGuidePaths(
    face: BoxFace,
    position: Point2D
  ): Array<{ path: string; type: 'guide'; id: string }> {
    const guides: Array<{ path: string; type: 'guide'; id: string }> = [];

    // Center cross guides
    const centerX = position.x + face.width / 2;
    const centerY = position.y + face.height / 2;

    // Horizontal center line
    guides.push({
      path: `M ${position.x},${centerY} L ${position.x + face.width},${centerY}`,
      type: 'guide',
      id: `${face.id}-guide-h`,
    });

    // Vertical center line
    guides.push({
      path: `M ${centerX},${position.y} L ${centerX},${position.y + face.height}`,
      type: 'guide',
      id: `${face.id}-guide-v`,
    });

    return guides;
  }

  /**
   * Determine which layer a path belongs to
   */
  private determineLayer(pathType: 'cut' | 'score' | 'engrave' | 'guide', options: ExportOptions): string {
    if (!options.separateLayers) {
      return 'Default';
    }

    const layer = options.layers.find(l => l.type === pathType && l.enabled);
    return layer ? layer.name : 'Default';
  }

  /**
   * Create SVG document structure
   */
  private createSVGDocument(
    width: number,
    height: number,
    viewBox: string,
    units: string
  ): any {
    return {
      width: `${width.toFixed(this.precision)}${units}`,
      height: `${height.toFixed(this.precision)}${units}`,
      viewBox,
      xmlns: 'http://www.w3.org/2000/svg',
      'xmlns:xlink': 'http://www.w3.org/1999/xlink',
      version: '1.1',
    };
  }

  /**
   * Create metadata for the SVG
   */
  private createMetadata(geometry: BoxGeometry, options: ExportOptions): SVGMetadata {
    const totalArea = geometry.faces.reduce((sum, face) => sum + (face.width * face.height), 0);

    return {
      generator: 'Epic Interactive Box Generator',
      version: '1.0.0',
      created: new Date().toISOString(),
      materialThickness: geometry.material.thickness,
      kerfWidth: geometry.material.kerf,
      units: options.units,
      partCount: geometry.faces.length,
      totalArea,
      estimatedCutTime: geometry.estimatedCutTime,
    };
  }

  /**
   * Create SVG definitions section
   */
  private createDefinitions(options: ExportOptions): string {
    let defs = '<defs>\n  <style type="text/css"><![CDATA[\n';

    // Default styles
    defs += '    .cut-line { fill: none; stroke: #FF0000; stroke-width: 0.1mm; }\n';
    defs += '    .score-line { fill: none; stroke: #00FF00; stroke-width: 0.05mm; stroke-dasharray: 2,1; }\n';
    defs += '    .engrave-line { fill: none; stroke: #0000FF; stroke-width: 0.02mm; }\n';
    defs += '    .guide-line { fill: none; stroke: #888888; stroke-width: 0.02mm; stroke-dasharray: 1,1; opacity: 0.5; }\n';

    // Layer-specific styles
    if (options.separateLayers) {
      for (const layer of options.layers) {
        if (layer.enabled) {
          const className = `layer-${layer.name.toLowerCase().replace(/\s+/g, '-')}`;
          defs += `    .${className} { fill: none; stroke: ${layer.color}; stroke-width: ${layer.strokeWidth}mm;`;
          if (layer.type === 'score' || layer.type === 'guide') {
            defs += ' stroke-dasharray: 2,1;';
          }
          defs += ' }\n';
        }
      }
    }

    defs += '    .face-label { font-family: Arial, sans-serif; font-size: 3mm; fill: #333; }\n';
    defs += '  ]]></style>\n</defs>\n';

    return defs;
  }

  /**
   * Create layer groups
   */
  private createLayers(
    layeredPaths: Map<string, Array<{ path: string; face: BoxFace; id: string }>>,
    options: ExportOptions,
    geometry: BoxGeometry
  ): string {
    let layersContent = '';

    // Sort layers by priority (cut order)
    const sortedLayers = Array.from(layeredPaths.entries()).sort((a, b) => {
      const layerA = options.layers.find(l => l.name === a[0]);
      const layerB = options.layers.find(l => l.name === b[0]);
      return (layerA?.priority || 0) - (layerB?.priority || 0);
    });

    for (const [layerName, paths] of sortedLayers) {
      const layer = options.layers.find(l => l.name === layerName);
      const layerId = layerName.toLowerCase().replace(/\s+/g, '-');

      layersContent += `  <g id="layer-${layerId}" class="layer" data-layer-name="${layerName}"`;

      // Add laser settings as data attributes
      if (layer?.power !== undefined) {
        layersContent += ` data-laser-power="${layer.power}"`;
      }
      if (layer?.speed !== undefined) {
        layersContent += ` data-laser-speed="${layer.speed}"`;
      }
      if (layer?.passes !== undefined) {
        layersContent += ` data-laser-passes="${layer.passes}"`;
      }

      layersContent += '>\n';

      // Add paths to layer
      for (const pathData of paths) {
        const className = layer ? `layer-${layerId}` : 'cut-line';
        layersContent += `    <path id="${pathData.id}" d="${pathData.path}" class="${className}" />\n`;
      }

      layersContent += '  </g>\n';
    }

    // Add labels if enabled
    if (options.includeLabels) {
      layersContent += this.createLabels(geometry, options);
    }

    return layersContent;
  }

  /**
   * Create face labels
   */
  private createLabels(geometry: BoxGeometry, options: ExportOptions): string {
    let labelsContent = '  <g id="labels" class="labels">\n';

    let currentX = options.margins.left;
    const currentY = options.margins.top;

    for (const face of geometry.faces) {
      const labelX = currentX + 2;
      const labelY = currentY - 2;

      labelsContent += `    <text x="${labelX}" y="${labelY}" class="face-label">${face.type.toUpperCase()}</text>\n`;

      // Add dimensions
      if (options.includeDimensions) {
        const dimY = currentY + face.height + 5;
        labelsContent += `    <text x="${labelX}" y="${dimY}" class="face-label">${face.width.toFixed(1)}×${face.height.toFixed(1)}mm</text>\n`;
      }

      currentX += face.width + options.spacing;
    }

    labelsContent += '  </g>\n';
    return labelsContent;
  }

  /**
   * Serialize metadata to XML
   */
  private serializeMetadata(metadata: SVGMetadata): string {
    let metaContent = '  <metadata>\n';
    metaContent += '    <rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">\n';
    metaContent += '      <rdf:Description>\n';

    for (const [key, value] of Object.entries(metadata)) {
      metaContent += `        <${key}>${value}</${key}>\n`;
    }

    metaContent += '      </rdf:Description>\n';
    metaContent += '    </rdf:RDF>\n';
    metaContent += '  </metadata>\n';

    return metaContent;
  }

  /**
   * Serialize complete SVG document
   */
  private serializeSVG(svgDoc: any): string {
    let svg = '<?xml version="1.0" encoding="UTF-8"?>\n';
    svg += '<svg';

    // Add attributes
    for (const [key, value] of Object.entries(svgDoc)) {
      if (typeof value === 'string' && !['metadata', 'defs', 'layers'].includes(key)) {
        svg += ` ${key}="${value}"`;
      }
    }

    svg += '>\n';

    // Add metadata
    if (svgDoc.metadata) {
      svg += svgDoc.metadata;
    }

    // Add definitions
    if (svgDoc.defs) {
      svg += svgDoc.defs;
    }

    // Add layers
    if (svgDoc.layers) {
      svg += svgDoc.layers;
    }

    svg += '</svg>';

    return svg;
  }

  /**
   * Validate SVG output
   */
  private validateSVGOutput(svgString: string, options: ExportOptions): string[] {
    const warnings: string[] = [];

    // Check file size
    const sizeKB = new Blob([svgString]).size / 1024;
    if (sizeKB > 1000) {
      warnings.push(`Large SVG file (${sizeKB.toFixed(1)}KB). Consider reducing precision or simplifying geometry.`);
    }

    // Check for potential laser software compatibility issues
    if (svgString.includes('stroke-dasharray') && options.optimizeForSpeed) {
      warnings.push('Dashed lines may not be supported by all laser software when optimizing for speed.');
    }

    return warnings;
  }
}

/**
 * SVG optimization utilities
 */
export class SVGOptimizer {
  /**
   * Optimize SVG for laser cutting
   */
  static optimizeForLaser(svgString: string): string {
    let optimized = svgString;

    // Remove unnecessary whitespace
    optimized = optimized.replace(/>\s+</g, '><');

    // Round coordinates to remove excessive precision
    optimized = optimized.replace(/(\d+\.\d{4,})/g, (match) => {
      return parseFloat(match).toFixed(3);
    });

    // Remove empty groups
    optimized = optimized.replace(/<g[^>]*>\s*<\/g>/g, '');

    return optimized;
  }

  /**
   * Convert SVG to laser software specific format
   */
  static convertForLaserSoftware(
    svgString: string,
    software: 'lightburn' | 'lasergrbl' | 'generic'
  ): string {
    let converted = svgString;

    switch (software) {
      case 'lightburn':
        // LightBurn preferences
        converted = converted.replace(/stroke-width="([^"]*mm)"/g, 'stroke-width="0.1mm"');
        break;

      case 'lasergrbl':
        // LaserGRBL preferences
        converted = converted.replace(/stroke-dasharray="[^"]*"/g, '');
        break;

      case 'generic':
      default:
        // Generic laser software - minimal changes
        break;
    }

    return converted;
  }
}