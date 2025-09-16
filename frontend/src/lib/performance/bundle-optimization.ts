/**
 * Bundle optimization utilities and analysis tools
 * Provides runtime bundle analysis, code splitting helpers, and performance insights
 */

import React from 'react';

/**
 * Bundle analysis data
 */
export interface BundleAnalysis {
  totalSize: number;
  compressedSize: number;
  jsFiles: Array<{
    name: string;
    size: number;
    loadTime: number;
    cached: boolean;
  }>;
  cssFiles: Array<{
    name: string;
    size: number;
    loadTime: number;
  }>;
  chunks: Array<{
    name: string;
    size: number;
    modules: string[];
    loadTime: number;
  }>;
  duplicates: Array<{
    module: string;
    chunks: string[];
    wastedBytes: number;
  }>;
  unusedCode: Array<{
    file: string;
    unusedBytes: number;
    totalBytes: number;
    percentage: number;
  }>;
}

/**
 * Code splitting configuration
 */
export interface CodeSplittingConfig {
  enableRouteBasedSplitting: boolean;
  enableComponentBasedSplitting: boolean;
  enableLibrarySplitting: boolean;
  chunkSizeThreshold: number;
  preloadCriticalChunks: boolean;
  lazyLoadThreshold: number;
}

/**
 * Bundle optimization recommendations
 */
export interface OptimizationRecommendation {
  type: 'duplicate' | 'unused' | 'large-chunk' | 'missing-compression' | 'preload-opportunity';
  severity: 'low' | 'medium' | 'high';
  description: string;
  estimatedSavings: number;
  actionRequired: string;
  affectedFiles: string[];
}

/**
 * Runtime bundle analyzer
 */
export class RuntimeBundleAnalyzer {
  private performanceEntries: PerformanceResourceTiming[] = [];
  private chunkMap = new Map<string, { size: number; modules: Set<string> }>();

  constructor() {
    this.collectPerformanceData();
  }

  /**
   * Analyze current bundle performance
   */
  analyzeBundles(): BundleAnalysis {
    const jsFiles = this.performanceEntries
      .filter(entry => entry.name.endsWith('.js') || entry.name.includes('chunk'))
      .map(entry => ({
        name: this.extractFileName(entry.name),
        size: entry.transferSize || 0,
        loadTime: entry.responseEnd - entry.requestStart,
        cached: entry.transferSize === 0 && entry.decodedBodySize > 0,
      }));

    const cssFiles = this.performanceEntries
      .filter(entry => entry.name.endsWith('.css'))
      .map(entry => ({
        name: this.extractFileName(entry.name),
        size: entry.transferSize || 0,
        loadTime: entry.responseEnd - entry.requestStart,
      }));

    const totalSize = jsFiles.reduce((sum, file) => sum + file.size, 0) +
                     cssFiles.reduce((sum, file) => sum + file.size, 0);

    return {
      totalSize,
      compressedSize: this.estimateCompressedSize(totalSize),
      jsFiles,
      cssFiles,
      chunks: this.analyzeChunks(),
      duplicates: this.findDuplicates(),
      unusedCode: this.estimateUnusedCode(),
    };
  }

  /**
   * Generate optimization recommendations
   */
  generateRecommendations(): OptimizationRecommendation[] {
    const analysis = this.analyzeBundles();
    const recommendations: OptimizationRecommendation[] = [];

    // Check for large chunks
    const largeChunks = analysis.chunks.filter(chunk => chunk.size > 250 * 1024);
    if (largeChunks.length > 0) {
      recommendations.push({
        type: 'large-chunk',
        severity: 'high',
        description: `Found ${largeChunks.length} chunks larger than 250KB`,
        estimatedSavings: largeChunks.reduce((sum, chunk) => sum + chunk.size * 0.3, 0),
        actionRequired: 'Consider splitting large chunks into smaller ones',
        affectedFiles: largeChunks.map(chunk => chunk.name),
      });
    }

    // Check for duplicates
    if (analysis.duplicates.length > 0) {
      const totalWasted = analysis.duplicates.reduce((sum, dup) => sum + dup.wastedBytes, 0);
      recommendations.push({
        type: 'duplicate',
        severity: 'medium',
        description: `Found ${analysis.duplicates.length} duplicate modules`,
        estimatedSavings: totalWasted,
        actionRequired: 'Implement proper code splitting to eliminate duplicates',
        affectedFiles: analysis.duplicates.flatMap(dup => dup.chunks),
      });
    }

    // Check for unused code
    const significantUnusedCode = analysis.unusedCode.filter(item => item.percentage > 30);
    if (significantUnusedCode.length > 0) {
      recommendations.push({
        type: 'unused',
        severity: 'medium',
        description: `Found files with significant unused code (>30%)`,
        estimatedSavings: significantUnusedCode.reduce((sum, item) => sum + item.unusedBytes, 0),
        actionRequired: 'Implement tree shaking and remove dead code',
        affectedFiles: significantUnusedCode.map(item => item.file),
      });
    }

    // Check for missing compression
    const uncompressedFiles = analysis.jsFiles.filter(file =>
      !file.cached && file.size === this.getUncompressedSize(file.name)
    );
    if (uncompressedFiles.length > 0) {
      recommendations.push({
        type: 'missing-compression',
        severity: 'high',
        description: 'Some files are not being served with compression',
        estimatedSavings: uncompressedFiles.reduce((sum, file) => sum + file.size * 0.7, 0),
        actionRequired: 'Enable gzip/brotli compression on the server',
        affectedFiles: uncompressedFiles.map(file => file.name),
      });
    }

    return recommendations;
  }

  /**
   * Track chunk loading performance
   */
  trackChunkLoad(chunkName: string, loadTime: number, size: number): void {
    const existing = this.chunkMap.get(chunkName);
    if (existing) {
      existing.size = Math.max(existing.size, size);
    } else {
      this.chunkMap.set(chunkName, {
        size,
        modules: new Set(),
      });
    }
  }

  private collectPerformanceData(): void {
    if (typeof window === 'undefined' || !window.performance) return;

    this.performanceEntries = performance.getEntriesByType('resource') as PerformanceResourceTiming[];

    // Set up observer for new resources
    if ('PerformanceObserver' in window) {
      try {
        const observer = new PerformanceObserver((list) => {
          for (const entry of list.getEntries()) {
            if (entry.entryType === 'resource') {
              this.performanceEntries.push(entry as PerformanceResourceTiming);
            }
          }
        });
        observer.observe({ entryTypes: ['resource'] });
      } catch (e) {
        console.warn('PerformanceObserver not supported');
      }
    }
  }

  private extractFileName(url: string): string {
    return url.split('/').pop() || url;
  }

  private estimateCompressedSize(totalSize: number): number {
    // Rough estimation: gzip typically achieves 70% compression
    return Math.round(totalSize * 0.3);
  }

  private analyzeChunks(): BundleAnalysis['chunks'] {
    const chunks: BundleAnalysis['chunks'] = [];

    for (const [name, data] of this.chunkMap.entries()) {
      chunks.push({
        name,
        size: data.size,
        modules: Array.from(data.modules),
        loadTime: 0, // Would need to be tracked separately
      });
    }

    return chunks;
  }

  private findDuplicates(): BundleAnalysis['duplicates'] {
    // This would require more sophisticated analysis in a real implementation
    // For now, return empty array
    return [];
  }

  private estimateUnusedCode(): BundleAnalysis['unusedCode'] {
    // This would require code coverage data in a real implementation
    // For now, return empty array
    return [];
  }

  private getUncompressedSize(fileName: string): number {
    // This would need to track original sizes
    return 0;
  }
}

/**
 * Smart code splitting utilities
 */
export class SmartCodeSplitter {
  private loadedChunks = new Set<string>();
  private preloadedChunks = new Set<string>();
  private config: CodeSplittingConfig;

  constructor(config: Partial<CodeSplittingConfig> = {}) {
    this.config = {
      enableRouteBasedSplitting: true,
      enableComponentBasedSplitting: true,
      enableLibrarySplitting: true,
      chunkSizeThreshold: 100 * 1024, // 100KB
      preloadCriticalChunks: true,
      lazyLoadThreshold: 2000, // 2 seconds
      ...config,
    };
  }

  /**
   * Create a lazy loaded component with intelligent preloading
   */
  createLazyComponent<T extends React.ComponentType<any>>(
    importFn: () => Promise<{ default: T }>,
    options: {
      chunkName?: string;
      preload?: boolean;
      priority?: 'high' | 'medium' | 'low';
    } = {}
  ): React.LazyExoticComponent<T> {
    const { chunkName, preload = false, priority = 'medium' } = options;

    const lazyComponent = React.lazy(async () => {
      const startTime = performance.now();

      try {
        const module = await importFn();
        const loadTime = performance.now() - startTime;

        if (chunkName) {
          this.loadedChunks.add(chunkName);
          // Track loading performance
          this.trackChunkPerformance(chunkName, loadTime);
        }

        return module;
      } catch (error) {
        console.error('Failed to load lazy component:', error);
        throw error;
      }
    });

    // Preload if requested
    if (preload || this.shouldPreload(chunkName, priority)) {
      this.preloadComponent(importFn, chunkName);
    }

    return lazyComponent;
  }

  /**
   * Preload a component based on user behavior
   */
  async preloadComponent(
    importFn: () => Promise<{ default: any }>,
    chunkName?: string
  ): Promise<void> {
    if (chunkName && this.preloadedChunks.has(chunkName)) return;

    try {
      await importFn();
      if (chunkName) {
        this.preloadedChunks.add(chunkName);
      }
    } catch (error) {
      console.error('Failed to preload component:', error);
    }
  }

  /**
   * Create route-based code splitting
   */
  createRouteBasedSplit(routes: Record<string, () => Promise<{ default: React.ComponentType<any> }>>) {
    const splitRoutes: Record<string, React.LazyExoticComponent<React.ComponentType<any>>> = {};

    for (const [path, importFn] of Object.entries(routes)) {
      splitRoutes[path] = this.createLazyComponent(importFn, {
        chunkName: `route-${path.replace(/[^a-zA-Z0-9]/g, '-')}`,
        priority: this.getRoutePriority(path),
      });
    }

    return splitRoutes;
  }

  /**
   * Library code splitting with vendor chunks
   */
  splitLibraries(libraries: Record<string, () => Promise<any>>) {
    const splitLibraries: Record<string, Promise<any>> = {};

    for (const [name, importFn] of Object.entries(libraries)) {
      splitLibraries[name] = this.createLibrarySplit(name, importFn);
    }

    return splitLibraries;
  }

  private shouldPreload(chunkName?: string, priority: string = 'medium'): boolean {
    if (!this.config.preloadCriticalChunks) return false;
    if (priority === 'high') return true;
    if (chunkName && this.isChunkCritical(chunkName)) return true;
    return false;
  }

  private isChunkCritical(chunkName: string): boolean {
    // Define critical chunks based on your app's needs
    const criticalChunks = ['main', 'vendor', 'common'];
    return criticalChunks.some(critical => chunkName.includes(critical));
  }

  private getRoutePriority(path: string): 'high' | 'medium' | 'low' {
    // Prioritize common routes
    if (path === '/' || path === '/home') return 'high';
    if (path.includes('dashboard') || path.includes('profile')) return 'medium';
    return 'low';
  }

  private async createLibrarySplit(name: string, importFn: () => Promise<any>): Promise<any> {
    const startTime = performance.now();

    try {
      const module = await importFn();
      const loadTime = performance.now() - startTime;

      this.trackChunkPerformance(`lib-${name}`, loadTime);

      return module;
    } catch (error) {
      console.error(`Failed to load library ${name}:`, error);
      throw error;
    }
  }

  private trackChunkPerformance(chunkName: string, loadTime: number): void {
    // This would integrate with your performance monitoring system
    if (typeof window !== 'undefined' && (window as any).gtag) {
      (window as any).gtag('event', 'chunk_load', {
        chunk_name: chunkName,
        load_time: loadTime,
      });
    }
  }
}

/**
 * Bundle size monitoring hook
 */
export function useBundleMonitoring() {
  const [analysis, setAnalysis] = React.useState<BundleAnalysis | null>(null);
  const [recommendations, setRecommendations] = React.useState<OptimizationRecommendation[]>([]);
  const analyzerRef = React.useRef<RuntimeBundleAnalyzer | null>(null);

  React.useEffect(() => {
    const analyzer = new RuntimeBundleAnalyzer();
    analyzerRef.current = analyzer;

    // Analyze bundles after initial load
    const timer = setTimeout(() => {
      const bundleAnalysis = analyzer.analyzeBundles();
      const bundleRecommendations = analyzer.generateRecommendations();

      setAnalysis(bundleAnalysis);
      setRecommendations(bundleRecommendations);
    }, 2000); // Wait 2 seconds for resources to load

    return () => clearTimeout(timer);
  }, []);

  const refreshAnalysis = React.useCallback(() => {
    if (analyzerRef.current) {
      const bundleAnalysis = analyzerRef.current.analyzeBundles();
      const bundleRecommendations = analyzerRef.current.generateRecommendations();

      setAnalysis(bundleAnalysis);
      setRecommendations(bundleRecommendations);
    }
  }, []);

  return {
    analysis,
    recommendations,
    refreshAnalysis,
  };
}

/**
 * Component for displaying bundle analysis in development
 */
export const BundleAnalysisPanel: React.FC<{
  enabled?: boolean;
  position?: 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right';
}> = ({
  enabled = process.env.NODE_ENV === 'development',
  position = 'bottom-right'
}) => {
  const { analysis, recommendations } = useBundleMonitoring();
  const [isVisible, setIsVisible] = React.useState(false);

  if (!enabled || !analysis) return null;

  const positionClasses = {
    'top-left': 'top-4 left-4',
    'top-right': 'top-4 right-4',
    'bottom-left': 'bottom-4 left-4',
    'bottom-right': 'bottom-4 right-4',
  };

  return (
    <div className={`fixed ${positionClasses[position]} z-50`}>
      <button
        onClick={() => setIsVisible(!isVisible)}
        className="bg-blue-600 text-white px-3 py-2 rounded text-sm font-medium hover:bg-blue-700"
      >
        📊 Bundle ({(analysis.totalSize / 1024).toFixed(1)}KB)
      </button>

      {isVisible && (
        <div className="mt-2 bg-white border border-gray-300 rounded-lg shadow-lg p-4 w-80 max-h-96 overflow-auto">
          <h3 className="font-semibold mb-2">Bundle Analysis</h3>

          <div className="space-y-2 text-sm">
            <div>
              <strong>Total Size:</strong> {(analysis.totalSize / 1024).toFixed(1)}KB
            </div>
            <div>
              <strong>JS Files:</strong> {analysis.jsFiles.length}
            </div>
            <div>
              <strong>CSS Files:</strong> {analysis.cssFiles.length}
            </div>
            <div>
              <strong>Chunks:</strong> {analysis.chunks.length}
            </div>
          </div>

          {recommendations.length > 0 && (
            <div className="mt-4">
              <h4 className="font-medium text-orange-600 mb-2">Recommendations</h4>
              <div className="space-y-1">
                {recommendations.slice(0, 3).map((rec, index) => (
                  <div key={index} className="text-xs p-2 bg-orange-50 rounded">
                    <div className="font-medium">{rec.type}</div>
                    <div className="text-gray-600">{rec.description}</div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

// Global instances
export const bundleAnalyzer = new RuntimeBundleAnalyzer();
export const codeSplitter = new SmartCodeSplitter();

// Utility functions for common splitting patterns
export const splitByRoute = (routes: Record<string, () => Promise<{ default: React.ComponentType<any> }>>) => {
  return codeSplitter.createRouteBasedSplit(routes);
};

export const splitComponent = <T extends React.ComponentType<any>>(
  importFn: () => Promise<{ default: T }>,
  chunkName?: string
) => {
  return codeSplitter.createLazyComponent(importFn, { chunkName });
};

export const preloadRoute = (importFn: () => Promise<{ default: any }>) => {
  return codeSplitter.preloadComponent(importFn);
};