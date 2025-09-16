/**
 * Lazy loading utilities for components and resources
 * Provides dynamic imports, intersection observer, and progressive loading
 */

import React from 'react';

/**
 * Lazy loading configuration options
 */
export interface LazyLoadOptions {
  threshold?: number; // Intersection observer threshold (0-1)
  rootMargin?: string; // Root margin for intersection observer
  fallback?: React.ComponentType; // Fallback component while loading
  retry?: boolean; // Enable retry on error
  preload?: boolean; // Preload component on hover/focus
}

/**
 * Component lazy loading with error boundary and retry
 */
export function lazyWithRetry<T extends React.ComponentType<any>>(
  componentImport: () => Promise<{ default: T }>,
  options: LazyLoadOptions = {}
): React.LazyExoticComponent<T> {
  return React.lazy(async () => {
    let retries = 0;
    const maxRetries = options.retry ? 3 : 0;

    while (retries <= maxRetries) {
      try {
        return await componentImport();
      } catch (error) {
        retries++;
        if (retries > maxRetries) {
          throw error;
        }
        // Wait before retry with exponential backoff
        await new Promise(resolve => setTimeout(resolve, Math.pow(2, retries) * 1000));
      }
    }

    throw new Error('Max retries exceeded');
  });
}

/**
 * Preload a lazy component
 */
export function preloadComponent<T extends React.ComponentType<any>>(
  componentImport: () => Promise<{ default: T }>
): Promise<void> {
  return componentImport().then(() => {}).catch(console.error);
}

/**
 * React Suspense wrapper with error boundary
 */
interface SuspenseWrapperProps {
  children: React.ReactNode;
  fallback?: React.ReactNode;
  onError?: (error: Error) => void;
}

export const SuspenseWrapper: React.FC<SuspenseWrapperProps> = ({
  children,
  fallback = <LazyLoadingSpinner />,
  onError
}) => {
  return (
    <LazyErrorBoundary onError={onError}>
      <React.Suspense fallback={fallback}>
        {children}
      </React.Suspense>
    </LazyErrorBoundary>
  );
};

/**
 * Error boundary for lazy loading
 */
class LazyErrorBoundary extends React.Component<
  { children: React.ReactNode; onError?: (error: Error) => void },
  { hasError: boolean; error?: Error }
> {
  constructor(props: any) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo) {
    console.error('Lazy loading error:', error, errorInfo);
    this.props.onError?.(error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <LazyLoadingError
          error={this.state.error}
          onRetry={() => this.setState({ hasError: false, error: undefined })}
        />
      );
    }

    return this.props.children;
  }
}

/**
 * Intersection Observer hook for lazy loading
 */
export function useIntersectionObserver(
  options: IntersectionObserverInit = {}
): [React.RefObject<Element>, boolean] {
  const [isIntersecting, setIsIntersecting] = React.useState(false);
  const targetRef = React.useRef<Element>(null);

  React.useEffect(() => {
    const target = targetRef.current;
    if (!target) return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setIsIntersecting(true);
          observer.disconnect(); // Stop observing once visible
        }
      },
      {
        threshold: 0.1,
        rootMargin: '50px',
        ...options
      }
    );

    observer.observe(target);

    return () => observer.disconnect();
  }, []);

  return [targetRef, isIntersecting];
}

/**
 * Lazy image loading with progressive enhancement
 */
interface LazyImageProps extends React.ImgHTMLAttributes<HTMLImageElement> {
  src: string;
  placeholderSrc?: string;
  blurDataURL?: string;
  onLoad?: () => void;
  onError?: () => void;
  progressive?: boolean;
}

export const LazyImage: React.FC<LazyImageProps> = ({
  src,
  placeholderSrc,
  blurDataURL,
  onLoad,
  onError,
  progressive = true,
  className,
  ...imgProps
}) => {
  const [imageRef, isVisible] = useIntersectionObserver({
    rootMargin: '50px'
  });
  const [loaded, setLoaded] = React.useState(false);
  const [error, setError] = React.useState(false);
  const [currentSrc, setCurrentSrc] = React.useState(
    placeholderSrc || blurDataURL || ''
  );

  React.useEffect(() => {
    if (!isVisible || loaded) return;

    const img = new Image();

    img.onload = () => {
      setCurrentSrc(src);
      setLoaded(true);
      onLoad?.();
    };

    img.onerror = () => {
      setError(true);
      onError?.();
    };

    img.src = src;
  }, [isVisible, src, loaded, onLoad, onError]);

  if (error) {
    return (
      <div
        className={`bg-gray-200 flex items-center justify-center ${className}`}
        style={{ aspectRatio: imgProps.width && imgProps.height ? `${imgProps.width}/${imgProps.height}` : undefined }}
      >
        <span className="text-gray-500 text-sm">Image failed to load</span>
      </div>
    );
  }

  return (
    <img
      ref={imageRef as React.RefObject<HTMLImageElement>}
      src={currentSrc}
      className={`transition-opacity duration-300 ${
        loaded ? 'opacity-100' : 'opacity-70'
      } ${className}`}
      {...imgProps}
      loading="lazy"
    />
  );
};

/**
 * Lazy content loading based on visibility
 */
interface LazyContentProps {
  children: React.ReactNode | (() => React.ReactNode);
  fallback?: React.ReactNode;
  height?: number | string;
  className?: string;
}

export const LazyContent: React.FC<LazyContentProps> = ({
  children,
  fallback = <LazyLoadingSpinner />,
  height = 200,
  className
}) => {
  const [contentRef, isVisible] = useIntersectionObserver({
    rootMargin: '100px'
  });
  const [loaded, setLoaded] = React.useState(false);

  React.useEffect(() => {
    if (isVisible && !loaded) {
      // Small delay to ensure smooth animation
      const timer = setTimeout(() => setLoaded(true), 50);
      return () => clearTimeout(timer);
    }
  }, [isVisible, loaded]);

  const content = typeof children === 'function' ? children() : children;

  return (
    <div
      ref={contentRef as React.RefObject<HTMLDivElement>}
      className={className}
      style={{ minHeight: typeof height === 'number' ? `${height}px` : height }}
    >
      {loaded ? content : fallback}
    </div>
  );
};

/**
 * Route-based code splitting utilities
 */
export const createLazyRoute = <T extends React.ComponentType<any>>(
  componentImport: () => Promise<{ default: T }>,
  options: LazyLoadOptions = {}
) => {
  const LazyComponent = lazyWithRetry(componentImport, options);

  return (props: React.ComponentProps<T>) => (
    <SuspenseWrapper fallback={options.fallback ? <options.fallback /> : undefined}>
      <LazyComponent {...props} />
    </SuspenseWrapper>
  );
};

/**
 * Preload routes based on user interaction
 */
export function useRoutePreloading() {
  const preloadedRoutes = React.useRef<Set<string>>(new Set());

  const preloadRoute = React.useCallback((routeImport: () => Promise<any>, routePath: string) => {
    if (preloadedRoutes.current.has(routePath)) return;

    preloadedRoutes.current.add(routePath);
    routeImport().catch(console.error);
  }, []);

  return preloadRoute;
}

/**
 * Component for preloading on hover/focus
 */
interface PreloadOnHoverProps {
  children: React.ReactNode;
  onPreload: () => Promise<void>;
  disabled?: boolean;
}

export const PreloadOnHover: React.FC<PreloadOnHoverProps> = ({
  children,
  onPreload,
  disabled = false
}) => {
  const [preloaded, setPreloaded] = React.useState(false);

  const handlePreload = React.useCallback(() => {
    if (disabled || preloaded) return;

    setPreloaded(true);
    onPreload().catch(console.error);
  }, [onPreload, disabled, preloaded]);

  return (
    <div
      onMouseEnter={handlePreload}
      onFocus={handlePreload}
    >
      {children}
    </div>
  );
};

/**
 * Bundle size analysis utilities
 */
export function analyzeBundleSize() {
  if (typeof window !== 'undefined' && 'performance' in window) {
    const navigation = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming;
    const resources = performance.getEntriesByType('resource') as PerformanceResourceTiming[];

    const jsResources = resources.filter(resource =>
      resource.name.endsWith('.js') || resource.name.includes('chunk')
    );

    return {
      totalJSSize: jsResources.reduce((total, resource) =>
        total + (resource.transferSize || 0), 0
      ),
      jsFiles: jsResources.length,
      loadTime: navigation.loadEventEnd - navigation.navigationStart,
      domContentLoaded: navigation.domContentLoadedEventEnd - navigation.navigationStart
    };
  }

  return null;
}

// Default components
const LazyLoadingSpinner: React.FC = () => (
  <div className="flex items-center justify-center p-8">
    <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600" />
  </div>
);

const LazyLoadingError: React.FC<{
  error?: Error;
  onRetry: () => void;
}> = ({ error, onRetry }) => (
  <div className="flex flex-col items-center justify-center p-8 text-center">
    <div className="text-red-500 mb-4">
      <svg className="w-12 h-12 mx-auto" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.964-.833-2.732 0L3.732 16.5c-.77.833.192 2.5 1.732 2.5z" />
      </svg>
    </div>
    <h3 className="text-lg font-medium text-gray-900 mb-2">Failed to load component</h3>
    <p className="text-sm text-gray-600 mb-4">
      {error?.message || 'An error occurred while loading this component.'}
    </p>
    <button
      onClick={onRetry}
      className="px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700 transition-colors"
    >
      Try Again
    </button>
  </div>
);