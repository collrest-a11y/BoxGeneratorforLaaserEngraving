/**
 * Performance monitoring and metrics collection
 * Provides comprehensive performance tracking and user experience analytics
 */

import React from 'react';

/**
 * Performance metric types
 */
export interface PerformanceMetrics {
  // Core Web Vitals
  LCP?: number; // Largest Contentful Paint
  FID?: number; // First Input Delay
  CLS?: number; // Cumulative Layout Shift
  FCP?: number; // First Contentful Paint
  TTFB?: number; // Time to First Byte

  // Custom metrics
  componentRenderTime?: number;
  apiResponseTime?: number;
  imageLoadTime?: number;
  bundleLoadTime?: number;
  memoryUsage?: number;
  jsHeapSize?: number;

  // User experience metrics
  timeToInteractive?: number;
  navigationTiming?: PerformanceNavigationTiming;
  resourceTimings?: PerformanceResourceTiming[];
}

/**
 * Performance measurement categories
 */
export type MetricCategory =
  | 'navigation'
  | 'component'
  | 'api'
  | 'image'
  | 'user-interaction'
  | 'memory'
  | 'bundle';

/**
 * Performance event interface
 */
export interface PerformanceEvent {
  id: string;
  category: MetricCategory;
  name: string;
  startTime: number;
  endTime?: number;
  duration?: number;
  metadata?: Record<string, any>;
  timestamp: number;
}

/**
 * Performance threshold configuration
 */
export interface PerformanceThresholds {
  LCP: { good: number; needsImprovement: number };
  FID: { good: number; needsImprovement: number };
  CLS: { good: number; needsImprovement: number };
  apiResponse: { good: number; needsImprovement: number };
  componentRender: { good: number; needsImprovement: number };
  imageLoad: { good: number; needsImprovement: number };
}

/**
 * Default performance thresholds based on Web Vitals recommendations
 */
export const DEFAULT_THRESHOLDS: PerformanceThresholds = {
  LCP: { good: 2500, needsImprovement: 4000 },
  FID: { good: 100, needsImprovement: 300 },
  CLS: { good: 0.1, needsImprovement: 0.25 },
  apiResponse: { good: 1000, needsImprovement: 3000 },
  componentRender: { good: 16, needsImprovement: 50 },
  imageLoad: { good: 2000, needsImprovement: 4000 },
};

/**
 * Performance metrics collector and analyzer
 */
export class PerformanceCollector {
  private events: PerformanceEvent[] = [];
  private thresholds: PerformanceThresholds;
  private observers: Map<string, PerformanceObserver> = new Map();
  private listeners: Set<(event: PerformanceEvent) => void> = new Set();

  constructor(thresholds: PerformanceThresholds = DEFAULT_THRESHOLDS) {
    this.thresholds = thresholds;
    this.setupObservers();
  }

  /**
   * Start measuring a performance event
   */
  startMeasurement(
    category: MetricCategory,
    name: string,
    metadata?: Record<string, any>
  ): string {
    const id = generateId();
    const event: PerformanceEvent = {
      id,
      category,
      name,
      startTime: performance.now(),
      metadata,
      timestamp: Date.now(),
    };

    this.events.push(event);
    return id;
  }

  /**
   * End a performance measurement
   */
  endMeasurement(id: string, metadata?: Record<string, any>): void {
    const eventIndex = this.events.findIndex(e => e.id === id);
    if (eventIndex === -1) return;

    const event = this.events[eventIndex];
    const endTime = performance.now();
    const duration = endTime - event.startTime;

    event.endTime = endTime;
    event.duration = duration;
    if (metadata) {
      event.metadata = { ...event.metadata, ...metadata };
    }

    this.notifyListeners(event);
    this.analyzeThreshold(event);
  }

  /**
   * Record an instant performance metric
   */
  recordMetric(
    category: MetricCategory,
    name: string,
    value: number,
    metadata?: Record<string, any>
  ): void {
    const event: PerformanceEvent = {
      id: generateId(),
      category,
      name,
      startTime: performance.now(),
      endTime: performance.now(),
      duration: value,
      metadata,
      timestamp: Date.now(),
    };

    this.events.push(event);
    this.notifyListeners(event);
    this.analyzeThreshold(event);
  }

  /**
   * Get performance summary
   */
  getSummary(category?: MetricCategory): PerformanceMetrics {
    const filteredEvents = category
      ? this.events.filter(e => e.category === category)
      : this.events;

    const summary: PerformanceMetrics = {};

    // Calculate Core Web Vitals
    if (typeof window !== 'undefined' && 'performance' in window) {
      const navigation = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming;
      if (navigation) {
        summary.navigationTiming = navigation;
        summary.TTFB = navigation.responseStart - navigation.requestStart;
        summary.FCP = this.getFirstContentfulPaint();
        summary.LCP = this.getLargestContentfulPaint();
      }

      summary.resourceTimings = performance.getEntriesByType('resource') as PerformanceResourceTiming[];
    }

    // Calculate custom metrics
    summary.componentRenderTime = this.getAverageByCategory('component');
    summary.apiResponseTime = this.getAverageByCategory('api');
    summary.imageLoadTime = this.getAverageByCategory('image');
    summary.bundleLoadTime = this.getAverageByCategory('bundle');

    // Memory metrics
    if (typeof window !== 'undefined' && 'performance' in window) {
      const memory = (performance as any).memory;
      if (memory) {
        summary.memoryUsage = memory.usedJSHeapSize;
        summary.jsHeapSize = memory.totalJSHeapSize;
      }
    }

    return summary;
  }

  /**
   * Get events by category
   */
  getEventsByCategory(category: MetricCategory): PerformanceEvent[] {
    return this.events.filter(e => e.category === category);
  }

  /**
   * Clear all collected metrics
   */
  clear(): void {
    this.events = [];
  }

  /**
   * Subscribe to performance events
   */
  subscribe(listener: (event: PerformanceEvent) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  /**
   * Export metrics for analysis
   */
  exportMetrics(): {
    events: PerformanceEvent[];
    summary: PerformanceMetrics;
    timestamp: number;
  } {
    return {
      events: [...this.events],
      summary: this.getSummary(),
      timestamp: Date.now(),
    };
  }

  private setupObservers(): void {
    if (typeof window === 'undefined') return;

    // Observe Long Tasks
    if ('PerformanceObserver' in window) {
      try {
        const longTaskObserver = new PerformanceObserver((list) => {
          for (const entry of list.getEntries()) {
            this.recordMetric('user-interaction', 'long-task', entry.duration, {
              entryType: entry.entryType,
              startTime: entry.startTime,
            });
          }
        });
        longTaskObserver.observe({ entryTypes: ['longtask'] });
        this.observers.set('longtask', longTaskObserver);
      } catch (e) {
        console.warn('Long Task Observer not supported');
      }

      // Observe Layout Shifts
      try {
        const layoutShiftObserver = new PerformanceObserver((list) => {
          let cls = 0;
          for (const entry of list.getEntries()) {
            if (!(entry as any).hadRecentInput) {
              cls += (entry as any).value;
            }
          }
          if (cls > 0) {
            this.recordMetric('user-interaction', 'CLS', cls);
          }
        });
        layoutShiftObserver.observe({ entryTypes: ['layout-shift'] });
        this.observers.set('layout-shift', layoutShiftObserver);
      } catch (e) {
        console.warn('Layout Shift Observer not supported');
      }

      // Observe First Input Delay
      try {
        const fidObserver = new PerformanceObserver((list) => {
          for (const entry of list.getEntries()) {
            this.recordMetric('user-interaction', 'FID', (entry as any).processingStart - entry.startTime);
          }
        });
        fidObserver.observe({ entryTypes: ['first-input'] });
        this.observers.set('first-input', fidObserver);
      } catch (e) {
        console.warn('First Input Delay Observer not supported');
      }
    }
  }

  private getFirstContentfulPaint(): number | undefined {
    const fcpEntry = performance.getEntriesByName('first-contentful-paint')[0];
    return fcpEntry ? fcpEntry.startTime : undefined;
  }

  private getLargestContentfulPaint(): number | undefined {
    const lcpEntries = performance.getEntriesByType('largest-contentful-paint');
    const lastEntry = lcpEntries[lcpEntries.length - 1];
    return lastEntry ? lastEntry.startTime : undefined;
  }

  private getAverageByCategory(category: MetricCategory): number | undefined {
    const categoryEvents = this.events.filter(e => e.category === category && e.duration);
    if (categoryEvents.length === 0) return undefined;

    const total = categoryEvents.reduce((sum, event) => sum + (event.duration || 0), 0);
    return total / categoryEvents.length;
  }

  private notifyListeners(event: PerformanceEvent): void {
    this.listeners.forEach(listener => {
      try {
        listener(event);
      } catch (error) {
        console.error('Error in performance event listener:', error);
      }
    });
  }

  private analyzeThreshold(event: PerformanceEvent): void {
    if (!event.duration) return;

    let threshold: { good: number; needsImprovement: number } | undefined;

    switch (event.name) {
      case 'LCP':
        threshold = this.thresholds.LCP;
        break;
      case 'FID':
        threshold = this.thresholds.FID;
        break;
      case 'CLS':
        threshold = this.thresholds.CLS;
        break;
      default:
        if (event.category === 'api') threshold = this.thresholds.apiResponse;
        else if (event.category === 'component') threshold = this.thresholds.componentRender;
        else if (event.category === 'image') threshold = this.thresholds.imageLoad;
    }

    if (threshold) {
      let status: 'good' | 'needs-improvement' | 'poor' = 'good';
      if (event.duration > threshold.needsImprovement) {
        status = 'poor';
      } else if (event.duration > threshold.good) {
        status = 'needs-improvement';
      }

      if (status !== 'good') {
        console.warn(`Performance threshold exceeded for ${event.name}:`, {
          value: event.duration,
          threshold: threshold.good,
          status,
        });
      }
    }
  }

  /**
   * Cleanup observers
   */
  dispose(): void {
    this.observers.forEach(observer => observer.disconnect());
    this.observers.clear();
    this.listeners.clear();
  }
}

/**
 * React hook for performance monitoring
 */
export function usePerformanceMonitoring(
  enabled: boolean = true,
  thresholds?: Partial<PerformanceThresholds>
) {
  const collectorRef = React.useRef<PerformanceCollector | null>(null);
  const [metrics, setMetrics] = React.useState<PerformanceMetrics>({});

  React.useEffect(() => {
    if (!enabled) return;

    const collector = new PerformanceCollector({
      ...DEFAULT_THRESHOLDS,
      ...thresholds,
    });
    collectorRef.current = collector;

    const unsubscribe = collector.subscribe(() => {
      setMetrics(collector.getSummary());
    });

    return () => {
      unsubscribe();
      collector.dispose();
    };
  }, [enabled, thresholds]);

  const startMeasurement = React.useCallback(
    (category: MetricCategory, name: string, metadata?: Record<string, any>) => {
      return collectorRef.current?.startMeasurement(category, name, metadata);
    },
    []
  );

  const endMeasurement = React.useCallback(
    (id: string, metadata?: Record<string, any>) => {
      collectorRef.current?.endMeasurement(id, metadata);
    },
    []
  );

  const recordMetric = React.useCallback(
    (category: MetricCategory, name: string, value: number, metadata?: Record<string, any>) => {
      collectorRef.current?.recordMetric(category, name, value, metadata);
    },
    []
  );

  return {
    metrics,
    startMeasurement,
    endMeasurement,
    recordMetric,
    exportMetrics: () => collectorRef.current?.exportMetrics(),
    clear: () => collectorRef.current?.clear(),
  };
}

/**
 * Component performance measurement decorator
 */
export function withPerformanceMonitoring<P extends object>(
  Component: React.ComponentType<P>,
  componentName?: string
): React.ComponentType<P> {
  const WrappedComponent = React.forwardRef<any, P>((props, ref) => {
    const { startMeasurement, endMeasurement } = usePerformanceMonitoring();

    React.useEffect(() => {
      const measurementId = startMeasurement(
        'component',
        componentName || Component.displayName || Component.name || 'Unknown',
        { props: Object.keys(props as object).length }
      );

      return () => {
        if (measurementId) {
          endMeasurement(measurementId);
        }
      };
    });

    return <Component {...props} ref={ref} />;
  });

  WrappedComponent.displayName = `withPerformanceMonitoring(${componentName || Component.displayName || Component.name})`;

  return WrappedComponent;
}

/**
 * Performance measurement hook for individual operations
 */
export function usePerformanceMeasurement(
  category: MetricCategory,
  name: string,
  autoStart: boolean = false
) {
  const { startMeasurement, endMeasurement } = usePerformanceMonitoring();
  const measurementIdRef = React.useRef<string | null>(null);

  const start = React.useCallback((metadata?: Record<string, any>) => {
    if (measurementIdRef.current) {
      console.warn('Measurement already in progress');
      return;
    }
    measurementIdRef.current = startMeasurement(category, name, metadata);
  }, [startMeasurement, category, name]);

  const end = React.useCallback((metadata?: Record<string, any>) => {
    if (measurementIdRef.current) {
      endMeasurement(measurementIdRef.current, metadata);
      measurementIdRef.current = null;
    }
  }, [endMeasurement]);

  React.useEffect(() => {
    if (autoStart) {
      start();
    }

    return () => {
      if (measurementIdRef.current) {
        end();
      }
    };
  }, [autoStart, start, end]);

  return { start, end };
}

/**
 * User experience metrics tracker
 */
export function useUserExperienceMetrics() {
  const { recordMetric } = usePerformanceMonitoring();

  const trackUserInteraction = React.useCallback(
    (interactionType: string, metadata?: Record<string, any>) => {
      const startTime = performance.now();

      return () => {
        const duration = performance.now() - startTime;
        recordMetric('user-interaction', interactionType, duration, metadata);
      };
    },
    [recordMetric]
  );

  const trackPageView = React.useCallback(
    (pageName: string) => {
      recordMetric('navigation', 'page-view', 0, { pageName, timestamp: Date.now() });
    },
    [recordMetric]
  );

  return {
    trackUserInteraction,
    trackPageView,
  };
}

// Helper functions
function generateId(): string {
  return Math.random().toString(36).substr(2, 9);
}

// Global performance collector instance
export const globalPerformanceCollector = new PerformanceCollector();

// Auto-export metrics on page unload
if (typeof window !== 'undefined') {
  window.addEventListener('beforeunload', () => {
    const metrics = globalPerformanceCollector.exportMetrics();

    // Send metrics to analytics endpoint
    if (navigator.sendBeacon) {
      navigator.sendBeacon('/api/analytics/performance', JSON.stringify(metrics));
    }
  });
}