/**
 * PDF export engine for print-ready laser cutting layouts
 * Supports multiple pages, cut guides, and assembly instructions
 */

import type {
  BoxGeometry,
  BoxFace,
  MaterialGeometry,
  Point2D,
  GeometryResult,
} from '@/types/geometry';
import type { ExportOptions } from './exportEngine';

/**
 * PDF page configuration
 */
interface PDFPage {
  width: number;  // mm
  height: number; // mm
  margins: { top: number; right: number; bottom: number; left: number };
  orientation: 'portrait' | 'landscape';
}

/**
 * PDF drawing element
 */
interface PDFElement {
  type: 'line' | 'rectangle' | 'circle' | 'text' | 'image';
  position: Point2D;
  style: {
    strokeColor?: string;
    fillColor?: string;
    lineWidth?: number;
    lineDash?: number[];
    fontSize?: number;
    fontFamily?: string;
  };
  data: any;
}

/**
 * Standard paper sizes in mm
 */
const PAPER_SIZES = {
  A4: { width: 210, height: 297 },
  A3: { width: 297, height: 420 },
  Letter: { width: 215.9, height: 279.4 },
  Legal: { width: 215.9, height: 355.6 },
  Tabloid: { width: 279.4, height: 431.8 },
} as const;

/**
 * Professional PDF exporter for laser cutting
 */
export class LaserPDFExporter {
  private precision: number;
  private scale: number;

  constructor(precision: number = 2, scale: number = 1.0) {
    this.precision = precision;
    this.scale = scale;
  }

  /**
   * Export box geometry to PDF format
   */
  async exportToPDF(
    geometry: BoxGeometry,
    options: ExportOptions
  ): Promise<GeometryResult<Uint8Array>> {
    try {
      // Calculate optimal page layout
      const pages = this.calculatePageLayout(geometry, options);

      // Generate PDF document
      const pdfDoc = await this.createPDFDocument(pages, geometry, options);

      // Convert to Uint8Array
      const pdfBytes = await this.serializePDF(pdfDoc);

      return {
        success: true,
        data: pdfBytes,
        warnings: this.validatePDFOutput(pdfBytes, options),
      };

    } catch (error) {
      return {
        success: false,
        error: {
          type: 'calculation',
          message: `PDF export failed: ${error}`,
          code: 'PDF_EXPORT_FAILED',
        },
        warnings: [],
      };
    }
  }

  /**
   * Calculate optimal page layout for parts
   */
  private calculatePageLayout(
    geometry: BoxGeometry,
    options: ExportOptions
  ): Array<{ page: PDFPage; faces: BoxFace[]; layout: Array<{ face: BoxFace; x: number; y: number }> }> {
    const pageSize = this.getPageSize(options);
    const printableArea = {
      width: pageSize.width - options.margins.left - options.margins.right,
      height: pageSize.height - options.margins.top - options.margins.bottom,
    };

    const pages: Array<{ page: PDFPage; faces: BoxFace[]; layout: Array<{ face: BoxFace; x: number; y: number }> }> = [];
    const facesToPlace = [...geometry.faces];

    while (facesToPlace.length > 0) {
      const currentPage: PDFPage = {
        width: pageSize.width,
        height: pageSize.height,
        margins: options.margins,
        orientation: options.orientation === 'auto' ? this.determineOptimalOrientation(facesToPlace, printableArea) : options.orientation,
      };

      if (currentPage.orientation === 'landscape') {
        [currentPage.width, currentPage.height] = [currentPage.height, currentPage.width];
        [printableArea.width, printableArea.height] = [printableArea.height, printableArea.width];
      }

      const pageLayout = this.packFacesOnPage(facesToPlace, printableArea, options.spacing);

      if (pageLayout.placedFaces.length === 0) {
        // No faces could fit, scale down or split large faces
        break;
      }

      pages.push({
        page: currentPage,
        faces: pageLayout.placedFaces,
        layout: pageLayout.layout,
      });

      // Remove placed faces from the list
      pageLayout.placedFaces.forEach(face => {
        const index = facesToPlace.findIndex(f => f.id === face.id);
        if (index !== -1) {
          facesToPlace.splice(index, 1);
        }
      });
    }

    return pages;
  }

  /**
   * Get page size based on options
   */
  private getPageSize(options: ExportOptions): { width: number; height: number } {
    if (options.format.maxDimensions) {
      return options.format.maxDimensions;
    }
    return PAPER_SIZES.A4;
  }

  /**
   * Determine optimal page orientation
   */
  private determineOptimalOrientation(
    faces: BoxFace[],
    printableArea: { width: number; height: number }
  ): 'portrait' | 'landscape' {
    const totalWidth = faces.reduce((sum, face) => sum + face.width, 0);
    const maxHeight = Math.max(...faces.map(face => face.height));

    // Check if landscape would be better for wide layouts
    if (totalWidth > printableArea.width && totalWidth <= printableArea.height) {
      return 'landscape';
    }

    return 'portrait';
  }

  /**
   * Pack faces onto a single page using simple bin packing
   */
  private packFacesOnPage(
    faces: BoxFace[],
    printableArea: { width: number; height: number },
    spacing: number
  ): { placedFaces: BoxFace[]; layout: Array<{ face: BoxFace; x: number; y: number }> } {
    const placedFaces: BoxFace[] = [];
    const layout: Array<{ face: BoxFace; x: number; y: number }> = [];

    let currentX = spacing;
    let currentY = spacing;
    let rowHeight = 0;

    for (const face of faces) {
      // Check if face fits in current position
      if (currentX + face.width + spacing > printableArea.width) {
        // Move to next row
        currentX = spacing;
        currentY += rowHeight + spacing;
        rowHeight = 0;

        // Check if new row fits on page
        if (currentY + face.height + spacing > printableArea.height) {
          break; // Page is full
        }
      }

      // Check if face fits in current row
      if (currentY + face.height + spacing <= printableArea.height) {
        layout.push({
          face,
          x: currentX,
          y: currentY,
        });

        placedFaces.push(face);
        currentX += face.width + spacing;
        rowHeight = Math.max(rowHeight, face.height);
      }
    }

    return { placedFaces, layout };
  }

  /**
   * Create PDF document structure
   * Note: This is a simplified implementation. In a real project,
   * you would use a library like pdf-lib or jsPDF
   */
  private async createPDFDocument(
    pages: Array<{ page: PDFPage; faces: BoxFace[]; layout: Array<{ face: BoxFace; x: number; y: number }> }>,
    geometry: BoxGeometry,
    options: ExportOptions
  ): Promise<any> {
    const doc = {
      pages: [],
      metadata: this.createPDFMetadata(geometry, options),
    };

    for (let pageIndex = 0; pageIndex < pages.length; pageIndex++) {
      const pageData = pages[pageIndex];
      const pdfPage = await this.createPDFPage(pageData, geometry, options, pageIndex + 1, pages.length);
      doc.pages.push(pdfPage);
    }

    return doc;
  }

  /**
   * Create a single PDF page
   */
  private async createPDFPage(
    pageData: { page: PDFPage; faces: BoxFace[]; layout: Array<{ face: BoxFace; x: number; y: number }> },
    geometry: BoxGeometry,
    options: ExportOptions,
    pageNumber: number,
    totalPages: number
  ): Promise<any> {
    const elements: PDFElement[] = [];

    // Add page border
    elements.push({
      type: 'rectangle',
      position: { x: 0, y: 0 },
      style: {
        strokeColor: '#CCCCCC',
        lineWidth: 0.1,
        fillColor: 'none',
      },
      data: {
        width: pageData.page.width,
        height: pageData.page.height,
      },
    });

    // Add parts to page
    for (const layoutItem of pageData.layout) {
      const face = layoutItem.face;
      const position = {
        x: pageData.page.margins.left + layoutItem.x,
        y: pageData.page.margins.top + layoutItem.y,
      };

      // Add face outline
      elements.push({
        type: 'rectangle',
        position,
        style: {
          strokeColor: '#FF0000',
          lineWidth: 0.2,
          fillColor: 'none',
        },
        data: {
          width: face.width,
          height: face.height,
        },
      });

      // Add holes
      for (const hole of face.holes) {
        const holePos = {
          x: position.x + hole.position.x,
          y: position.y + hole.position.y,
        };

        if (hole.shape === 'circle' && hole.circle) {
          elements.push({
            type: 'circle',
            position: holePos,
            style: {
              strokeColor: '#FF0000',
              lineWidth: 0.2,
              fillColor: 'none',
            },
            data: {
              radius: hole.circle.radius,
            },
          });
        } else if (hole.shape === 'rectangle' && hole.rectangle) {
          elements.push({
            type: 'rectangle',
            position: holePos,
            style: {
              strokeColor: '#FF0000',
              lineWidth: 0.2,
              fillColor: 'none',
            },
            data: {
              width: hole.rectangle.width,
              height: hole.rectangle.height,
            },
          });
        }
      }

      // Add face label
      if (options.includeLabels) {
        elements.push({
          type: 'text',
          position: { x: position.x + 2, y: position.y - 2 },
          style: {
            fontSize: 8,
            fontFamily: 'Helvetica',
            strokeColor: '#000000',
          },
          data: {
            text: face.type.toUpperCase(),
          },
        });
      }

      // Add dimensions
      if (options.includeDimensions) {
        // Width dimension
        elements.push({
          type: 'text',
          position: { x: position.x + face.width / 2 - 10, y: position.y + face.height + 5 },
          style: {
            fontSize: 6,
            fontFamily: 'Helvetica',
            strokeColor: '#666666',
          },
          data: {
            text: `${face.width.toFixed(1)}mm`,
          },
        });

        // Height dimension
        elements.push({
          type: 'text',
          position: { x: position.x + face.width + 2, y: position.y + face.height / 2 },
          style: {
            fontSize: 6,
            fontFamily: 'Helvetica',
            strokeColor: '#666666',
          },
          data: {
            text: `${face.height.toFixed(1)}mm`,
          },
        });
      }

      // Add cut guides if enabled
      if (options.includeGuides) {
        const guideElements = this.createCutGuides(face, position);
        elements.push(...guideElements);
      }
    }

    // Add header with project info
    elements.push(...this.createPageHeader(pageData.page, geometry, pageNumber, totalPages));

    // Add footer with cutting information
    elements.push(...this.createPageFooter(pageData.page, geometry, options));

    return {
      size: { width: pageData.page.width, height: pageData.page.height },
      elements,
    };
  }

  /**
   * Create cut guides for assembly
   */
  private createCutGuides(face: BoxFace, position: Point2D): PDFElement[] {
    const guides: PDFElement[] = [];

    // Center cross guides
    const centerX = position.x + face.width / 2;
    const centerY = position.y + face.height / 2;

    // Horizontal center line
    guides.push({
      type: 'line',
      position: { x: position.x - 2, y: centerY },
      style: {
        strokeColor: '#CCCCCC',
        lineWidth: 0.1,
        lineDash: [1, 1],
      },
      data: {
        end: { x: position.x + face.width + 2, y: centerY },
      },
    });

    // Vertical center line
    guides.push({
      type: 'line',
      position: { x: centerX, y: position.y - 2 },
      style: {
        strokeColor: '#CCCCCC',
        lineWidth: 0.1,
        lineDash: [1, 1],
      },
      data: {
        end: { x: centerX, y: position.y + face.height + 2 },
      },
    });

    return guides;
  }

  /**
   * Create page header
   */
  private createPageHeader(
    page: PDFPage,
    geometry: BoxGeometry,
    pageNumber: number,
    totalPages: number
  ): PDFElement[] {
    const headerY = 15;
    const elements: PDFElement[] = [];

    // Title
    elements.push({
      type: 'text',
      position: { x: page.margins.left, y: headerY },
      style: {
        fontSize: 14,
        fontFamily: 'Helvetica-Bold',
        strokeColor: '#000000',
      },
      data: {
        text: `Laser Cut Box - ${geometry.id}`,
      },
    });

    // Page number
    elements.push({
      type: 'text',
      position: { x: page.width - page.margins.right - 40, y: headerY },
      style: {
        fontSize: 10,
        fontFamily: 'Helvetica',
        strokeColor: '#000000',
      },
      data: {
        text: `Page ${pageNumber} of ${totalPages}`,
      },
    });

    // Header line
    elements.push({
      type: 'line',
      position: { x: page.margins.left, y: headerY + 5 },
      style: {
        strokeColor: '#000000',
        lineWidth: 0.2,
      },
      data: {
        end: { x: page.width - page.margins.right, y: headerY + 5 },
      },
    });

    return elements;
  }

  /**
   * Create page footer with cutting information
   */
  private createPageFooter(
    page: PDFPage,
    geometry: BoxGeometry,
    options: ExportOptions
  ): PDFElement[] {
    const footerY = page.height - 20;
    const elements: PDFElement[] = [];

    // Footer line
    elements.push({
      type: 'line',
      position: { x: page.margins.left, y: footerY },
      style: {
        strokeColor: '#000000',
        lineWidth: 0.2,
      },
      data: {
        end: { x: page.width - page.margins.right, y: footerY },
      },
    });

    // Material information
    const materialInfo = [
      `Material: ${geometry.material.thickness}mm thick`,
      `Kerf: ${geometry.material.kerf}mm`,
      `Est. Cut Time: ${geometry.estimatedCutTime.toFixed(1)} min`,
    ];

    materialInfo.forEach((info, index) => {
      elements.push({
        type: 'text',
        position: { x: page.margins.left + (index * 80), y: footerY + 8 },
        style: {
          fontSize: 8,
          fontFamily: 'Helvetica',
          strokeColor: '#666666',
        },
        data: {
          text: info,
        },
      });
    });

    // Cutting instructions
    elements.push({
      type: 'text',
      position: { x: page.margins.left, y: footerY + 16 },
      style: {
        fontSize: 8,
        fontFamily: 'Helvetica',
        strokeColor: '#666666',
      },
      data: {
        text: 'Cut on red lines. Score on green lines. Engrave on blue lines.',
      },
    });

    return elements;
  }

  /**
   * Create PDF metadata
   */
  private createPDFMetadata(geometry: BoxGeometry, options: ExportOptions): any {
    return {
      title: `Laser Cut Box - ${geometry.id}`,
      author: 'Epic Interactive Box Generator',
      subject: 'Laser Cutting Layout',
      keywords: 'laser cutting, box, parametric, CAD',
      creator: 'Epic Interactive Box Generator',
      producer: 'Epic Interactive Box Generator PDF Export',
      creationDate: new Date(),
      modificationDate: new Date(),
    };
  }

  /**
   * Serialize PDF document to bytes
   * Note: This is a placeholder. In a real implementation,
   * you would use a proper PDF library
   */
  private async serializePDF(doc: any): Promise<Uint8Array> {
    // This is a simplified PDF serialization
    // In practice, you would use pdf-lib, jsPDF, or similar

    const pdfContent = this.generateSimplePDF(doc);
    const encoder = new TextEncoder();
    return encoder.encode(pdfContent);
  }

  /**
   * Generate a simple PDF string representation
   * Note: This creates a basic PDF structure for demonstration
   */
  private generateSimplePDF(doc: any): string {
    let pdf = '%PDF-1.4\n';

    // Objects
    let objectId = 1;
    const objects: string[] = [];

    // Catalog
    objects.push(`${objectId} 0 obj\n<<\n/Type /Catalog\n/Pages ${objectId + 1} 0 R\n>>\nendobj\n`);
    objectId++;

    // Pages object
    const pageRefs = doc.pages.map((_: any, index: number) => `${objectId + 1 + index} 0 R`).join(' ');
    objects.push(`${objectId} 0 obj\n<<\n/Type /Pages\n/Kids [${pageRefs}]\n/Count ${doc.pages.length}\n>>\nendobj\n`);
    objectId++;

    // Page objects
    for (const page of doc.pages) {
      const pageContent = this.generatePageContent(page);
      const contentLength = pageContent.length;

      // Page object
      objects.push(`${objectId} 0 obj\n<<\n/Type /Page\n/Parent 2 0 R\n/MediaBox [0 0 ${page.size.width * 2.83465} ${page.size.height * 2.83465}]\n/Contents ${objectId + 1} 0 R\n>>\nendobj\n`);
      objectId++;

      // Content stream
      objects.push(`${objectId} 0 obj\n<<\n/Length ${contentLength}\n>>\nstream\n${pageContent}\nendstream\nendobj\n`);
      objectId++;
    }

    // Add objects to PDF
    const xrefStart = pdf.length;
    objects.forEach(obj => {
      pdf += obj;
    });

    // Cross-reference table
    pdf += 'xref\n';
    pdf += `0 ${objects.length + 1}\n`;
    pdf += '0000000000 65535 f \n';

    let offset = 9; // Initial offset after "%PDF-1.4\n"
    for (const obj of objects) {
      pdf += String(offset).padStart(10, '0') + ' 00000 n \n';
      offset += obj.length;
    }

    // Trailer
    pdf += 'trailer\n';
    pdf += `<<\n/Size ${objects.length + 1}\n/Root 1 0 R\n>>\n`;
    pdf += 'startxref\n';
    pdf += xrefStart + '\n';
    pdf += '%%EOF\n';

    return pdf;
  }

  /**
   * Generate PDF page content stream
   */
  private generatePageContent(page: any): string {
    let content = '';

    for (const element of page.elements) {
      switch (element.type) {
        case 'rectangle':
          const x = element.position.x * 2.83465; // Convert mm to points
          const y = (page.size.height - element.position.y) * 2.83465;
          const w = element.data.width * 2.83465;
          const h = element.data.height * 2.83465;

          content += `${element.style.lineWidth || 1} w\n`;
          content += `${x} ${y - h} ${w} ${h} re\n`;
          content += 'S\n'; // Stroke
          break;

        case 'line':
          const x1 = element.position.x * 2.83465;
          const y1 = (page.size.height - element.position.y) * 2.83465;
          const x2 = element.data.end.x * 2.83465;
          const y2 = (page.size.height - element.data.end.y) * 2.83465;

          content += `${element.style.lineWidth || 1} w\n`;
          content += `${x1} ${y1} m\n`;
          content += `${x2} ${y2} l\n`;
          content += 'S\n'; // Stroke
          break;

        case 'circle':
          const cx = element.position.x * 2.83465;
          const cy = (page.size.height - element.position.y) * 2.83465;
          const r = element.data.radius * 2.83465;

          content += `${element.style.lineWidth || 1} w\n`;
          content += `${cx + r} ${cy} m\n`;
          content += `${cx + r} ${cy + r * 0.552} ${cx + r * 0.552} ${cy + r} ${cx} ${cy + r} c\n`;
          content += `${cx - r * 0.552} ${cy + r} ${cx - r} ${cy + r * 0.552} ${cx - r} ${cy} c\n`;
          content += `${cx - r} ${cy - r * 0.552} ${cx - r * 0.552} ${cy - r} ${cx} ${cy - r} c\n`;
          content += `${cx + r * 0.552} ${cy - r} ${cx + r} ${cy - r * 0.552} ${cx + r} ${cy} c\n`;
          content += 'S\n'; // Stroke
          break;

        case 'text':
          const tx = element.position.x * 2.83465;
          const ty = (page.size.height - element.position.y) * 2.83465;

          content += 'BT\n';
          content += `/F1 ${element.style.fontSize || 12} Tf\n`;
          content += `${tx} ${ty} Td\n`;
          content += `(${element.data.text}) Tj\n`;
          content += 'ET\n';
          break;
      }
    }

    return content;
  }

  /**
   * Validate PDF output
   */
  private validatePDFOutput(pdfBytes: Uint8Array, options: ExportOptions): string[] {
    const warnings: string[] = [];

    // Check file size
    const sizeKB = pdfBytes.length / 1024;
    if (sizeKB > 10000) {
      warnings.push(`Large PDF file (${sizeKB.toFixed(1)}KB). Consider reducing complexity or splitting into multiple files.`);
    }

    // Check for potential printing issues
    if (options.includeGuides) {
      warnings.push('Guide lines included. Ensure these are not cut by the laser.');
    }

    return warnings;
  }
}