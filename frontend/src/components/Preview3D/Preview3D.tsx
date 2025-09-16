'use client';

import React, { Suspense, useState, useCallback } from 'react';
import { Canvas } from '@react-three/fiber';
import { OrbitControls, PerspectiveCamera, Environment, Grid } from '@react-three/drei';
import { Box3D } from './Box3D';
import { Preview3DControls } from './Preview3DControls';
import { BoxConfiguration, BoxPanel, Viewport3DState, Camera3DSettings } from '@/types/box';

interface Preview3DProps {
  configuration: BoxConfiguration;
  panels?: BoxPanel[];
  className?: string;
  onExportRequest?: (format: 'svg' | 'dxf' | 'pdf') => void;
  onPrintRequest?: () => void;
}

/**
 * Main 3D preview component that provides real-time visualization of laser-cut boxes
 * Includes camera controls, lighting, and export functionality
 */
export function Preview3D({
  configuration,
  panels = [],
  className = '',
  onExportRequest,
  onPrintRequest,
}: Preview3DProps) {
  const [viewport, setViewport] = useState<Viewport3DState>({
    camera: {
      position: [100, 80, 100],
      target: [0, 0, 0],
      zoom: 1,
    },
    showWireframe: true,
    showDimensions: false,
    exploded: false,
    explodeDistance: 20,
  });

  // Calculate optimal camera distance based on box dimensions
  const optimalCameraDistance = React.useMemo(() => {
    const { length, width, height } = configuration.dimensions;
    const maxDimension = Math.max(length, width, height);
    return Math.max(maxDimension * 2, 150);
  }, [configuration.dimensions]);

  const handleViewportChange = useCallback((updates: Partial<Viewport3DState>) => {
    setViewport(prev => ({ ...prev, ...updates }));
  }, []);

  const handleResetView = useCallback(() => {
    setViewport(prev => ({
      ...prev,
      camera: {
        position: [optimalCameraDistance, optimalCameraDistance * 0.8, optimalCameraDistance],
        target: [0, 0, 0],
        zoom: 1,
      },
    }));
  }, [optimalCameraDistance]);

  const handleExport = useCallback((format: 'svg' | 'dxf' | 'pdf') => {
    onExportRequest?.(format);
  }, [onExportRequest]);

  return (
    <div className={`relative w-full h-full ${className}`}>
      {/* 3D Canvas */}
      <Canvas
        className="w-full h-full"
        camera={{
          position: viewport.camera.position,
          fov: 50,
          near: 0.1,
          far: 2000,
        }}
        shadows
        gl={{ antialias: true, alpha: true }}
      >
        <Suspense fallback={<LoadingIndicator />}>
          {/* Lighting setup */}
          <ambientLight intensity={0.4} />
          <directionalLight
            position={[100, 100, 50]}
            intensity={0.8}
            castShadow
            shadow-mapSize={[2048, 2048]}
            shadow-camera-far={500}
            shadow-camera-left={-100}
            shadow-camera-right={100}
            shadow-camera-top={100}
            shadow-camera-bottom={-100}
          />
          <pointLight position={[-50, 50, 50]} intensity={0.3} />

          {/* Environment for better reflections */}
          <Environment preset="studio" />

          {/* Grid for reference */}
          <Grid
            args={[200, 200]}
            cellSize={10}
            cellThickness={0.5}
            cellColor="#e0e0e0"
            sectionSize={50}
            sectionThickness={1}
            sectionColor="#bdbdbd"
            position={[0, -configuration.dimensions.height / 2 - 10, 0]}
          />

          {/* Main box component */}
          <Box3D
            configuration={configuration}
            panels={panels}
            showWireframe={viewport.showWireframe}
            showDimensions={viewport.showDimensions}
            exploded={viewport.exploded}
            explodeDistance={viewport.explodeDistance}
          />

          {/* Camera controls */}
          <OrbitControls
            target={viewport.camera.target}
            enableDamping
            dampingFactor={0.05}
            enablePan={true}
            enableZoom={true}
            enableRotate={true}
            minDistance={50}
            maxDistance={500}
            maxPolarAngle={Math.PI}
            minPolarAngle={0}
          />
        </Suspense>
      </Canvas>

      {/* Control panel overlay */}
      <div className="absolute top-4 right-4 z-10">
        <Preview3DControls
          viewport={viewport}
          onViewportChange={handleViewportChange}
          onResetView={handleResetView}
          onExport={handleExport}
          onPrint={onPrintRequest}
          configuration={configuration}
        />
      </div>

      {/* Performance indicator */}
      <PerformanceMonitor />
    </div>
  );
}

/**
 * Loading indicator for Suspense
 */
function LoadingIndicator() {
  return (
    <mesh>
      <boxGeometry args={[1, 1, 1]} />
      <meshStandardMaterial color="#e0e0e0" wireframe />
    </mesh>
  );
}

/**
 * Performance monitoring component
 */
function PerformanceMonitor() {
  const [fps, setFps] = useState(60);

  React.useEffect(() => {
    let frameCount = 0;
    let lastTime = performance.now();

    function updateFps() {
      const currentTime = performance.now();
      frameCount++;

      if (currentTime - lastTime >= 1000) {
        setFps(Math.round(frameCount * 1000 / (currentTime - lastTime)));
        frameCount = 0;
        lastTime = currentTime;
      }

      requestAnimationFrame(updateFps);
    }

    updateFps();
  }, []);

  // Only show if performance is poor
  if (fps >= 45) return null;

  return (
    <div className="absolute bottom-4 left-4 bg-yellow-100 border border-yellow-400 text-yellow-800 px-3 py-2 rounded-md text-sm">
      Performance: {fps} FPS
      {fps < 30 && (
        <div className="text-xs mt-1">
          Consider reducing quality settings
        </div>
      )}
    </div>
  );
}