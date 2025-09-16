/**
 * Preview3D component exports
 * 3D Visualization & Export functionality for laser-cut box designer
 */

// Main components
export { Preview3D } from './Preview3D';
export { Box3D } from './Box3D';
export { Preview3DControls } from './Preview3DControls';
export { DownloadProgress } from './DownloadProgress';
export { PrintPreview } from './PrintPreview';

// Performance optimization
export {
  PerformanceOptimizer,
  OptimizedBox3D,
  OptimizedLighting,
  PerformanceContext,
  usePerformance,
  PerformanceMonitor,
  useThreePerformance,
} from './PerformanceOptimizer';

// Re-export related functionality
export { useBoxPreview, usePreviewPerformance } from '../../hooks/useBoxPreview';
export { SVGExporter } from '../../lib/export/svg-exporter';
export { DownloadManager, createDownloadManager, quickDownload } from '../../lib/export/download-manager';
export { ExportValidator, PathOptimizer, validateAndOptimizeExport } from '../../lib/export/export-validator';

// Types
export type {
  BoxConfiguration,
  BoxPanel,
  SVGPath,
  ExportOptions,
  Viewport3DState,
  PreviewUpdateEvent,
} from '../../types/box';

export type { DownloadProgress as DownloadProgressType } from '../../lib/export/download-manager';
export type { ValidationResult, OptimizationResult } from '../../lib/export/export-validator';