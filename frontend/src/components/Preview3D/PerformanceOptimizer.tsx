'use client';

import React, { useMemo, useCallback, useRef, useEffect } from 'react';
import { extend, useFrame, useThree } from '@react-three/fiber';
import { InstancedMesh, Matrix4, Object3D } from 'three';
import { BoxConfiguration, BoxPanel } from '@/types/box';

interface PerformanceOptimizerProps {
  configuration: BoxConfiguration;
  panels: BoxPanel[];
  lowQualityThreshold?: number; // FPS threshold below which to enable low quality mode
  children: React.ReactNode;
}

interface PerformanceState {
  fps: number;
  frameTime: number;
  lowQualityMode: boolean;
  lodLevel: number; // Level of detail: 0 = highest, 2 = lowest
  instancedRendering: boolean;
}

/**
 * Performance optimizer component that adjusts rendering quality based on performance
 */
export function PerformanceOptimizer({
  configuration,
  panels,
  lowQualityThreshold = 30,
  children,
}: PerformanceOptimizerProps) {
  const [performance, setPerformance] = React.useState<PerformanceState>({
    fps: 60,
    frameTime: 16.67,
    lowQualityMode: false,
    lodLevel: 0,
    instancedRendering: false,
  });

  const frameCountRef = useRef(0);
  const lastTimeRef = useRef(performance.now());
  const fpsHistoryRef = useRef<number[]>([]);

  // Monitor frame rate
  useFrame(() => {
    frameCountRef.current++;
    const currentTime = performance.now();

    if (currentTime - lastTimeRef.current >= 1000) {
      const fps = Math.round((frameCountRef.current * 1000) / (currentTime - lastTimeRef.current));
      const frameTime = (currentTime - lastTimeRef.current) / frameCountRef.current;

      // Keep FPS history for smoothing
      fpsHistoryRef.current.push(fps);
      if (fpsHistoryRef.current.length > 10) {
        fpsHistoryRef.current.shift();
      }

      const averageFps = fpsHistoryRef.current.reduce((a, b) => a + b, 0) / fpsHistoryRef.current.length;

      setPerformance(prev => {
        const newLowQualityMode = averageFps < lowQualityThreshold;
        const newLodLevel = averageFps < 20 ? 2 : averageFps < 40 ? 1 : 0;

        return {
          fps: Math.round(averageFps),
          frameTime,
          lowQualityMode: newLowQualityMode,
          lodLevel: newLodLevel,
          instancedRendering: panels.length > 10, // Use instancing for many panels
        };
      });

      frameCountRef.current = 0;
      lastTimeRef.current = currentTime;
    }
  });

  // Provide performance context to children
  const performanceContext = useMemo(() => ({
    ...performance,
    shouldUseWireframe: performance.lowQualityMode,
    shouldReduceQuality: performance.lodLevel > 0,
    shouldUseInstancing: performance.instancedRendering,
    maxShadowMapSize: performance.lodLevel === 0 ? 2048 : performance.lodLevel === 1 ? 1024 : 512,
    enableShadows: performance.lodLevel < 2,
    enableReflections: performance.lodLevel === 0,
  }), [performance]);

  return (
    <PerformanceContext.Provider value={performanceContext}>
      {children}
    </PerformanceContext.Provider>
  );
}

/**
 * Performance context for sharing performance state
 */
export const PerformanceContext = React.createContext<{
  fps: number;
  frameTime: number;
  lowQualityMode: boolean;
  lodLevel: number;
  instancedRendering: boolean;
  shouldUseWireframe: boolean;
  shouldReduceQuality: boolean;
  shouldUseInstancing: boolean;
  maxShadowMapSize: number;
  enableShadows: boolean;
  enableReflections: boolean;
} | null>(null);

/**
 * Hook to access performance state
 */
export function usePerformance() {
  const context = React.useContext(PerformanceContext);
  if (!context) {
    throw new Error('usePerformance must be used within a PerformanceOptimizer');
  }
  return context;
}

/**
 * Optimized box component that adapts to performance
 */
export function OptimizedBox3D({
  configuration,
  panels = [],
  showWireframe: forceWireframe = false,
  showDimensions = false,
  exploded = false,
  explodeDistance = 20,
  opacity = 0.8,
}: {
  configuration: BoxConfiguration;
  panels?: BoxPanel[];
  showWireframe?: boolean;
  showDimensions?: boolean;
  exploded?: boolean;
  explodeDistance?: number;
  opacity?: number;
}) {
  const performance = usePerformance();
  const groupRef = useRef<THREE.Group>(null);

  const { dimensions, material } = configuration;
  const { length, width, height } = dimensions;
  const { thickness } = material;

  // Adaptive wireframe based on performance
  const showWireframe = forceWireframe || performance.shouldUseWireframe;

  // Level of detail geometry
  const lodGeometry = useMemo(() => {
    const segments = performance.lodLevel === 0 ? 1 : 1; // Could reduce segments for lower LOD
    return [length, thickness, width, segments, segments, segments];
  }, [length, width, thickness, performance.lodLevel]);

  // Instanced rendering for multiple panels when performance is low
  const instancedMeshes = useMemo(() => {
    if (!performance.shouldUseInstancing || panels.length <= 1) {
      return null;
    }

    const instances = panels.map((panel, index) => ({
      panel,
      matrix: new Matrix4(),
      position: [index * (panel.width + 10), 0, 0] as [number, number, number],
    }));

    return instances;
  }, [panels, performance.shouldUseInstancing]);

  // Auto-rotate with performance awareness
  useFrame((state) => {
    if (groupRef.current && !exploded && performance.fps > 45) {
      groupRef.current.rotation.y = Math.sin(state.clock.elapsedTime * 0.3) * 0.2;
    }
  });

  // Render using instancing for better performance
  if (instancedMeshes) {
    return (
      <group ref={groupRef}>
        <InstancedBoxes
          instances={instancedMeshes}
          geometry={lodGeometry}
          showWireframe={showWireframe}
          opacity={opacity}
        />
      </group>
    );
  }

  // Standard rendering for fewer panels
  return (
    <group ref={groupRef}>
      {panels.map((panel, index) => (
        <IndividualPanel
          key={panel.id}
          panel={panel}
          configuration={configuration}
          showWireframe={showWireframe}
          opacity={opacity}
          lodLevel={performance.lodLevel}
          position={[index * (panel.width + 10), 0, 0]}
        />
      ))}
    </group>
  );
}

/**
 * Instanced rendering component for many panels
 */
function InstancedBoxes({
  instances,
  geometry,
  showWireframe,
  opacity,
}: {
  instances: Array<{ panel: BoxPanel; matrix: Matrix4; position: [number, number, number] }>;
  geometry: number[];
  showWireframe: boolean;
  opacity: number;
}) {
  const meshRef = useRef<InstancedMesh>(null);

  useEffect(() => {
    if (!meshRef.current) return;

    instances.forEach((instance, index) => {
      const { position } = instance;
      instance.matrix.setPosition(position[0], position[1], position[2]);
      meshRef.current!.setMatrixAt(index, instance.matrix);
    });

    meshRef.current.instanceMatrix.needsUpdate = true;
  }, [instances]);

  return (
    <instancedMesh ref={meshRef} args={[undefined, undefined, instances.length]}>
      <boxGeometry args={geometry} />
      <meshStandardMaterial
        color="#e3f2fd"
        transparent
        opacity={opacity}
        wireframe={showWireframe}
      />
    </instancedMesh>
  );
}

/**
 * Individual panel component with LOD
 */
function IndividualPanel({
  panel,
  configuration,
  showWireframe,
  opacity,
  lodLevel,
  position,
}: {
  panel: BoxPanel;
  configuration: BoxConfiguration;
  showWireframe: boolean;
  opacity: number;
  lodLevel: number;
  position: [number, number, number];
}) {
  // Reduce geometry complexity for lower LOD
  const segments = lodLevel === 0 ? 1 : 1;

  return (
    <group position={position}>
      <mesh>
        <boxGeometry args={[panel.width, panel.thickness, panel.height, segments, segments, segments]} />
        <meshStandardMaterial
          color={getPanelColor(panel.name)}
          transparent
          opacity={opacity}
          wireframe={showWireframe}
          side={2}
        />
      </mesh>

      {/* Only show edges in high quality mode */}
      {lodLevel === 0 && showWireframe && (
        <lineSegments>
          <edgesGeometry>
            <boxGeometry args={[panel.width, panel.thickness, panel.height]} />
          </edgesGeometry>
          <lineBasicMaterial color="#333333" />
        </lineSegments>
      )}
    </group>
  );
}

/**
 * Performance-aware lighting component
 */
export function OptimizedLighting() {
  const performance = usePerformance();
  const { gl } = useThree();

  // Adjust shadow map size based on performance
  useEffect(() => {
    if (gl.shadowMap) {
      gl.shadowMap.setSize(performance.maxShadowMapSize, performance.maxShadowMapSize);
    }
  }, [gl, performance.maxShadowMapSize]);

  return (
    <>
      <ambientLight intensity={0.4} />

      {/* Main directional light with adaptive shadows */}
      <directionalLight
        position={[100, 100, 50]}
        intensity={0.8}
        castShadow={performance.enableShadows}
        shadow-mapSize={[performance.maxShadowMapSize, performance.maxShadowMapSize]}
        shadow-camera-far={performance.lodLevel === 0 ? 500 : 300}
        shadow-camera-left={-100}
        shadow-camera-right={100}
        shadow-camera-top={100}
        shadow-camera-bottom={-100}
      />

      {/* Additional lights only in high quality mode */}
      {performance.lodLevel === 0 && (
        <pointLight position={[-50, 50, 50]} intensity={0.3} />
      )}
    </>
  );
}

/**
 * Memoized panel color function
 */
const getPanelColor = React.memo((panelName: string): string => {
  const colors = {
    top: '#e3f2fd',
    bottom: '#f3e5f5',
    front: '#e8f5e8',
    back: '#e8f5e8',
    left: '#fff3e0',
    right: '#fff3e0',
  };
  return colors[panelName.toLowerCase() as keyof typeof colors] || '#f5f5f5';
});

/**
 * Performance monitoring utilities
 */
export class PerformanceMonitor {
  private static instance: PerformanceMonitor;
  private observers: Array<(metrics: PerformanceMetrics) => void> = [];

  static getInstance(): PerformanceMonitor {
    if (!this.instance) {
      this.instance = new PerformanceMonitor();
    }
    return this.instance;
  }

  subscribe(callback: (metrics: PerformanceMetrics) => void): () => void {
    this.observers.push(callback);
    return () => {
      this.observers = this.observers.filter(obs => obs !== callback);
    };
  }

  reportMetrics(metrics: PerformanceMetrics): void {
    this.observers.forEach(callback => callback(metrics));
  }
}

export interface PerformanceMetrics {
  fps: number;
  frameTime: number;
  memoryUsage?: number;
  triangleCount?: number;
  drawCalls?: number;
}

/**
 * Hook for monitoring Three.js performance
 */
export function useThreePerformance() {
  const { gl } = useThree();
  const [metrics, setMetrics] = React.useState<PerformanceMetrics>({
    fps: 60,
    frameTime: 16.67,
  });

  useFrame(() => {
    if (gl.info) {
      setMetrics(prev => ({
        ...prev,
        triangleCount: gl.info.render.triangles,
        drawCalls: gl.info.render.calls,
      }));
    }
  });

  return metrics;
}