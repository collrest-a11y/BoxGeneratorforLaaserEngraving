'use client';

import React, { useMemo, useRef } from 'react';
import { Mesh, BoxGeometry, EdgesGeometry, LineSegments } from 'three';
import { useFrame } from '@react-three/fiber';
import { BoxConfiguration, BoxPanel } from '@/types/box';

interface Box3DProps {
  configuration: BoxConfiguration;
  panels?: BoxPanel[];
  showWireframe?: boolean;
  showDimensions?: boolean;
  exploded?: boolean;
  explodeDistance?: number;
  opacity?: number;
}

/**
 * 3D representation of a laser-cut box using Three.js
 * Renders individual panels with proper positioning based on box configuration
 */
export function Box3D({
  configuration,
  panels = [],
  showWireframe = true,
  showDimensions = false,
  exploded = false,
  explodeDistance = 20,
  opacity = 0.8,
}: Box3DProps) {
  const groupRef = useRef<THREE.Group>(null);

  const { dimensions, material } = configuration;
  const { length, width, height } = dimensions;
  const { thickness } = material;

  // Calculate panel positions for exploded view
  const panelPositions = useMemo(() => {
    const offset = exploded ? explodeDistance : 0;
    const halfThickness = thickness / 2;

    return {
      // Bottom panel (lying flat)
      bottom: {
        position: [0, -(height / 2) - offset, 0] as [number, number, number],
        rotation: [0, 0, 0] as [number, number, number],
        dimensions: [length, thickness, width],
      },
      // Top panel (lying flat, above)
      top: {
        position: [0, (height / 2) + offset, 0] as [number, number, number],
        rotation: [0, 0, 0] as [number, number, number],
        dimensions: [length, thickness, width],
      },
      // Front panel
      front: {
        position: [0, 0, (width / 2) + offset] as [number, number, number],
        rotation: [Math.PI / 2, 0, 0] as [number, number, number],
        dimensions: [length, thickness, height],
      },
      // Back panel
      back: {
        position: [0, 0, -(width / 2) - offset] as [number, number, number],
        rotation: [Math.PI / 2, 0, 0] as [number, number, number],
        dimensions: [length, thickness, height],
      },
      // Left panel
      left: {
        position: [-(length / 2) - offset, 0, 0] as [number, number, number],
        rotation: [0, 0, Math.PI / 2] as [number, number, number],
        dimensions: [thickness, height, width],
      },
      // Right panel
      right: {
        position: [(length / 2) + offset, 0, 0] as [number, number, number],
        rotation: [0, 0, Math.PI / 2] as [number, number, number],
        dimensions: [thickness, height, width],
      },
    };
  }, [length, width, height, thickness, exploded, explodeDistance]);

  // Auto-rotate for better visualization
  useFrame((state) => {
    if (groupRef.current && !exploded) {
      groupRef.current.rotation.y = Math.sin(state.clock.elapsedTime * 0.3) * 0.2;
    }
  });

  return (
    <group ref={groupRef}>
      {Object.entries(panelPositions).map(([panelName, panelData]) => {
        // Only render panels that should exist based on configuration
        if (panelName === 'top' && !configuration.hasLid) return null;
        if (panelName === 'bottom' && !configuration.hasBottom) return null;

        return (
          <group key={panelName}>
            {/* Main panel geometry */}
            <mesh
              position={panelData.position}
              rotation={panelData.rotation}
            >
              <boxGeometry args={panelData.dimensions} />
              <meshStandardMaterial
                color={getPanelColor(panelName)}
                transparent
                opacity={opacity}
                side={2} // DoubleSide for proper rendering
              />
            </mesh>

            {/* Wireframe edges */}
            {showWireframe && (
              <lineSegments
                position={panelData.position}
                rotation={panelData.rotation}
              >
                <edgesGeometry>
                  <boxGeometry args={panelData.dimensions} />
                </edgesGeometry>
                <lineBasicMaterial color="#333333" linewidth={1} />
              </lineSegments>
            )}

            {/* Joint indicators (simplified representation) */}
            {configuration.joints.type === 'finger' && (
              <JointIndicators
                panelName={panelName}
                panelData={panelData}
                configuration={configuration}
              />
            )}
          </group>
        );
      })}

      {/* Dimension indicators */}
      {showDimensions && (
        <DimensionIndicators
          dimensions={dimensions}
          exploded={exploded}
          explodeDistance={explodeDistance}
        />
      )}
    </group>
  );
}

/**
 * Get appropriate color for each panel type
 */
function getPanelColor(panelName: string): string {
  const colors = {
    top: '#e3f2fd',      // Light blue
    bottom: '#f3e5f5',   // Light purple
    front: '#e8f5e8',    // Light green
    back: '#e8f5e8',     // Light green
    left: '#fff3e0',     // Light orange
    right: '#fff3e0',    // Light orange
  };
  return colors[panelName as keyof typeof colors] || '#f5f5f5';
}

/**
 * Component to show joint indicators (simplified finger joints visualization)
 */
function JointIndicators({
  panelName,
  panelData,
  configuration,
}: {
  panelName: string;
  panelData: any;
  configuration: BoxConfiguration;
}) {
  // Simplified finger joint visualization
  // In a full implementation, this would show actual finger patterns
  if (panelName === 'top' || panelName === 'bottom') return null;

  const jointColor = '#ff6b6b';
  const jointSize = 2;

  return (
    <mesh
      position={[
        panelData.position[0],
        panelData.position[1],
        panelData.position[2] + (panelName === 'front' ? 0.1 : -0.1),
      ]}
      rotation={panelData.rotation}
    >
      <boxGeometry args={[jointSize, jointSize, 0.2]} />
      <meshStandardMaterial color={jointColor} transparent opacity={0.7} />
    </mesh>
  );
}

/**
 * Component to show dimension lines and labels
 */
function DimensionIndicators({
  dimensions,
  exploded,
  explodeDistance,
}: {
  dimensions: { length: number; width: number; height: number };
  exploded: boolean;
  explodeDistance: number;
}) {
  const offset = exploded ? explodeDistance * 1.5 : 10;

  return (
    <group>
      {/* Length dimension line */}
      <mesh position={[0, -dimensions.height / 2 - offset, dimensions.width / 2 + offset]}>
        <boxGeometry args={[dimensions.length, 0.5, 0.5]} />
        <meshStandardMaterial color="#ff9800" />
      </mesh>

      {/* Width dimension line */}
      <mesh position={[dimensions.length / 2 + offset, -dimensions.height / 2 - offset, 0]}>
        <boxGeometry args={[0.5, 0.5, dimensions.width]} />
        <meshStandardMaterial color="#2196f3" />
      </mesh>

      {/* Height dimension line */}
      <mesh position={[dimensions.length / 2 + offset, 0, dimensions.width / 2 + offset]}>
        <boxGeometry args={[0.5, dimensions.height, 0.5]} />
        <meshStandardMaterial color="#4caf50" />
      </mesh>
    </group>
  );
}