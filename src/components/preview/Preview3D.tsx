/**
 * Real-time 3D preview component using Three.js
 * Shows assembled box with accurate material thickness rendering
 */

import React, { useRef, useEffect, useMemo, useCallback, useState } from 'react';
import * as THREE from 'three';
import type { BoxGeometry, MaterialGeometry, BoxFace } from '@/types/geometry';
import './Preview3D.css';

export interface Preview3DProps {
  geometry: BoxGeometry | null;
  options: {
    showMaterial: boolean;
    showKerf: boolean;
    showWireframe: boolean;
    materialOpacity: number;
    autoRotate: boolean;
    lighting: 'basic' | 'realistic' | 'dramatic';
  };
  onFaceSelect?: (faceId: string) => void;
}

interface Scene3D {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  renderer: THREE.WebGLRenderer;
  controls: OrbitControls;
  raycaster: THREE.Raycaster;
  mouse: THREE.Vector2;
}

// Simple orbit controls implementation
class OrbitControls {
  private camera: THREE.PerspectiveCamera;
  private domElement: HTMLElement;
  private spherical = new THREE.Spherical();
  private sphericalDelta = new THREE.Spherical();
  private scale = 1;
  private panOffset = new THREE.Vector3();
  private target = new THREE.Vector3();
  private isDragging = false;
  private rotateSpeed = 1.0;
  private zoomSpeed = 1.0;
  private panSpeed = 1.0;

  constructor(camera: THREE.PerspectiveCamera, domElement: HTMLElement) {
    this.camera = camera;
    this.domElement = domElement;
    this.setupEventListeners();
    this.update();
  }

  private setupEventListeners() {
    this.domElement.addEventListener('mousedown', this.onMouseDown);
    this.domElement.addEventListener('wheel', this.onMouseWheel);
    this.domElement.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  private onMouseDown = (event: MouseEvent) => {
    event.preventDefault();
    this.isDragging = true;

    const onMouseMove = (event: MouseEvent) => {
      if (!this.isDragging) return;

      const deltaX = event.movementX;
      const deltaY = event.movementY;

      if (event.button === 0) {
        // Rotate
        this.sphericalDelta.theta -= deltaX * this.rotateSpeed * 0.01;
        this.sphericalDelta.phi -= deltaY * this.rotateSpeed * 0.01;
      } else if (event.button === 2) {
        // Pan
        const panX = -deltaX * this.panSpeed * 0.01;
        const panY = deltaY * this.panSpeed * 0.01;
        this.panOffset.x += panX;
        this.panOffset.y += panY;
      }

      this.update();
    };

    const onMouseUp = () => {
      this.isDragging = false;
      document.removeEventListener('mousemove', onMouseMove);
      document.removeEventListener('mouseup', onMouseUp);
    };

    document.addEventListener('mousemove', onMouseMove);
    document.addEventListener('mouseup', onMouseUp);
  };

  private onMouseWheel = (event: WheelEvent) => {
    event.preventDefault();
    this.scale *= event.deltaY > 0 ? 1.1 : 0.9;
    this.update();
  };

  update() {
    this.spherical.theta += this.sphericalDelta.theta;
    this.spherical.phi += this.sphericalDelta.phi;
    this.spherical.phi = Math.max(0.1, Math.min(Math.PI - 0.1, this.spherical.phi));
    this.spherical.radius = Math.max(1, this.spherical.radius * this.scale);

    const offset = new THREE.Vector3();
    offset.setFromSpherical(this.spherical);
    this.camera.position.copy(this.target).add(offset).add(this.panOffset);
    this.camera.lookAt(this.target);

    this.sphericalDelta.set(0, 0, 0);
    this.scale = 1;
  }

  dispose() {
    this.domElement.removeEventListener('mousedown', this.onMouseDown);
    this.domElement.removeEventListener('wheel', this.onMouseWheel);
  }
}

const Preview3D: React.FC<Preview3DProps> = ({
  geometry,
  options,
  onFaceSelect,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<Scene3D | null>(null);
  const animationRef = useRef<number>();
  const [selectedFace, setSelectedFace] = useState<string | null>(null);
  const [hoveredFace, setHoveredFace] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  // Initialize Three.js scene
  const initializeScene = useCallback(() => {
    if (!containerRef.current) return null;

    const container = containerRef.current;
    const rect = container.getBoundingClientRect();

    // Scene
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xf5f5f5);

    // Camera
    const camera = new THREE.PerspectiveCamera(75, rect.width / rect.height, 0.1, 1000);
    camera.position.set(100, 100, 100);

    // Renderer
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setSize(rect.width, rect.height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.2;

    container.appendChild(renderer.domElement);

    // Controls
    const controls = new OrbitControls(camera, renderer.domElement);

    // Raycaster for interaction
    const raycaster = new THREE.Raycaster();
    const mouse = new THREE.Vector2();

    const scene3D: Scene3D = {
      scene,
      camera,
      renderer,
      controls,
      raycaster,
      mouse,
    };

    sceneRef.current = scene3D;
    return scene3D;
  }, []);

  // Setup lighting based on options
  const setupLighting = useCallback((scene: THREE.Scene, lightingType: string) => {
    // Clear existing lights
    const lights = scene.children.filter(child => child instanceof THREE.Light);
    lights.forEach(light => scene.remove(light));

    switch (lightingType) {
      case 'basic':
        {
          const ambientLight = new THREE.AmbientLight(0xffffff, 0.6);
          scene.add(ambientLight);

          const directionalLight = new THREE.DirectionalLight(0xffffff, 0.8);
          directionalLight.position.set(100, 100, 50);
          scene.add(directionalLight);
        }
        break;

      case 'realistic':
        {
          const ambientLight = new THREE.AmbientLight(0x404040, 0.4);
          scene.add(ambientLight);

          const mainLight = new THREE.DirectionalLight(0xffffff, 1.0);
          mainLight.position.set(100, 200, 50);
          mainLight.castShadow = true;
          mainLight.shadow.mapSize.width = 2048;
          mainLight.shadow.mapSize.height = 2048;
          mainLight.shadow.camera.near = 0.5;
          mainLight.shadow.camera.far = 500;
          scene.add(mainLight);

          const fillLight = new THREE.DirectionalLight(0x7777ff, 0.3);
          fillLight.position.set(-50, 50, -50);
          scene.add(fillLight);

          const rimLight = new THREE.DirectionalLight(0xffaa77, 0.2);
          rimLight.position.set(-50, 100, 100);
          scene.add(rimLight);
        }
        break;

      case 'dramatic':
        {
          const ambientLight = new THREE.AmbientLight(0x222222, 0.2);
          scene.add(ambientLight);

          const keyLight = new THREE.SpotLight(0xffffff, 1.5);
          keyLight.position.set(150, 200, 100);
          keyLight.angle = Math.PI / 6;
          keyLight.penumbra = 0.2;
          keyLight.decay = 2;
          keyLight.distance = 400;
          keyLight.castShadow = true;
          scene.add(keyLight);

          const rimLight = new THREE.DirectionalLight(0x4466ff, 0.4);
          rimLight.position.set(-100, 50, -100);
          scene.add(rimLight);
        }
        break;
    }
  }, []);

  // Create material based on options
  const createMaterial = useCallback((face: BoxFace, isHovered: boolean, isSelected: boolean) => {
    let color = 0xdeb887; // Wood color

    // Face-specific colors
    switch (face.type) {
      case 'bottom':
        color = 0x8b4513; // Darker brown
        break;
      case 'top':
        color = 0xf4a460; // Lighter brown
        break;
      case 'front':
      case 'back':
        color = 0xcd853f; // Medium brown
        break;
      case 'left':
      case 'right':
        color = 0xd2691e; // Orange brown
        break;
    }

    if (isSelected) {
      color = 0x4a90e2; // Blue for selected
    } else if (isHovered) {
      color = 0x88cc88; // Green for hovered
    }

    return new THREE.MeshPhongMaterial({
      color,
      opacity: options.materialOpacity,
      transparent: options.materialOpacity < 1,
      side: THREE.DoubleSide,
      wireframe: options.showWireframe,
    });
  }, [options.materialOpacity, options.showWireframe]);

  // Generate 3D geometry from box geometry
  const generate3DGeometry = useCallback((boxGeometry: BoxGeometry) => {
    if (!sceneRef.current) return;

    const scene = sceneRef.current.scene;

    // Clear existing geometry
    const meshes = scene.children.filter(child => child instanceof THREE.Mesh);
    meshes.forEach(mesh => {
      scene.remove(mesh);
      mesh.geometry.dispose();
      if (Array.isArray(mesh.material)) {
        mesh.material.forEach(mat => mat.dispose());
      } else {
        mesh.material.dispose();
      }
    });

    const { dimensions, material } = boxGeometry;
    const thickness = material.thickness;

    // Create each face as a separate mesh for interaction
    boxGeometry.faces.forEach((face) => {
      let geometry: THREE.BufferGeometry;
      let position = new THREE.Vector3();
      let rotation = new THREE.Euler();

      switch (face.type) {
        case 'bottom':
          geometry = new THREE.BoxGeometry(dimensions.width, thickness, dimensions.depth);
          position.set(0, -thickness / 2, 0);
          break;

        case 'top':
          geometry = new THREE.BoxGeometry(dimensions.width, thickness, dimensions.depth);
          position.set(0, dimensions.height + thickness / 2, 0);
          break;

        case 'front':
          geometry = new THREE.BoxGeometry(dimensions.width, dimensions.height, thickness);
          position.set(0, dimensions.height / 2, dimensions.depth / 2 + thickness / 2);
          break;

        case 'back':
          geometry = new THREE.BoxGeometry(dimensions.width, dimensions.height, thickness);
          position.set(0, dimensions.height / 2, -(dimensions.depth / 2 + thickness / 2));
          break;

        case 'left':
          geometry = new THREE.BoxGeometry(thickness, dimensions.height, dimensions.depth);
          position.set(-(dimensions.width / 2 + thickness / 2), dimensions.height / 2, 0);
          break;

        case 'right':
          geometry = new THREE.BoxGeometry(thickness, dimensions.height, dimensions.depth);
          position.set(dimensions.width / 2 + thickness / 2, dimensions.height / 2, 0);
          break;

        default:
          return;
      }

      const isHovered = hoveredFace === face.id;
      const isSelected = selectedFace === face.id;
      const faceData = createMaterial(face, isHovered, isSelected);

      const mesh = new THREE.Mesh(geometry, faceData);
      mesh.position.copy(position);
      mesh.rotation.copy(rotation);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.userData = { faceId: face.id, face };

      scene.add(mesh);
    });

    // Add ground plane if realistic lighting
    if (options.lighting === 'realistic' || options.lighting === 'dramatic') {
      const groundGeometry = new THREE.PlaneGeometry(200, 200);
      const groundMaterial = new THREE.MeshPhongMaterial({
        color: 0x999999,
        opacity: 0.3,
        transparent: true
      });
      const ground = new THREE.Mesh(groundGeometry, groundMaterial);
      ground.rotation.x = -Math.PI / 2;
      ground.position.y = -thickness;
      ground.receiveShadow = true;
      scene.add(ground);
    }

    // Center camera on the box
    const box = new THREE.Box3();
    box.setFromObject(scene);
    const center = box.getCenter(new THREE.Vector3());
    const size = box.getSize(new THREE.Vector3());
    const distance = Math.max(size.x, size.y, size.z) * 2;

    sceneRef.current.camera.position.set(distance, distance, distance);
    sceneRef.current.camera.lookAt(center);
    sceneRef.current.controls.target.copy(center);
    sceneRef.current.controls.update();
  }, [createMaterial, hoveredFace, selectedFace, options.lighting]);

  // Handle mouse interactions
  const handleMouseClick = useCallback((event: MouseEvent) => {
    if (!sceneRef.current || !containerRef.current) return;

    const rect = containerRef.current.getBoundingClientRect();
    sceneRef.current.mouse.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    sceneRef.current.mouse.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;

    sceneRef.current.raycaster.setFromCamera(sceneRef.current.mouse, sceneRef.current.camera);

    const meshes = sceneRef.current.scene.children.filter(child =>
      child instanceof THREE.Mesh && child.userData.faceId
    );

    const intersects = sceneRef.current.raycaster.intersectObjects(meshes);

    if (intersects.length > 0) {
      const mesh = intersects[0].object as THREE.Mesh;
      const faceId = mesh.userData.faceId;
      setSelectedFace(faceId);
      onFaceSelect?.(faceId);
    } else {
      setSelectedFace(null);
    }
  }, [onFaceSelect]);

  const handleMouseMove = useCallback((event: MouseEvent) => {
    if (!sceneRef.current || !containerRef.current) return;

    const rect = containerRef.current.getBoundingClientRect();
    sceneRef.current.mouse.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    sceneRef.current.mouse.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;

    sceneRef.current.raycaster.setFromCamera(sceneRef.current.mouse, sceneRef.current.camera);

    const meshes = sceneRef.current.scene.children.filter(child =>
      child instanceof THREE.Mesh && child.userData.faceId
    );

    const intersects = sceneRef.current.raycaster.intersectObjects(meshes);

    if (intersects.length > 0) {
      const mesh = intersects[0].object as THREE.Mesh;
      const faceId = mesh.userData.faceId;
      setHoveredFace(faceId);
      containerRef.current!.style.cursor = 'pointer';
    } else {
      setHoveredFace(null);
      containerRef.current!.style.cursor = 'grab';
    }
  }, []);

  // Animation loop
  const animate = useCallback(() => {
    if (!sceneRef.current) return;

    if (options.autoRotate) {
      sceneRef.current.scene.rotation.y += 0.01;
    }

    sceneRef.current.renderer.render(sceneRef.current.scene, sceneRef.current.camera);
    animationRef.current = requestAnimationFrame(animate);
  }, [options.autoRotate]);

  // Handle window resize
  const handleResize = useCallback(() => {
    if (!sceneRef.current || !containerRef.current) return;

    const rect = containerRef.current.getBoundingClientRect();
    sceneRef.current.camera.aspect = rect.width / rect.height;
    sceneRef.current.camera.updateProjectionMatrix();
    sceneRef.current.renderer.setSize(rect.width, rect.height);
  }, []);

  // Initialize scene
  useEffect(() => {
    const scene = initializeScene();
    if (!scene) return;

    // Setup event listeners
    containerRef.current?.addEventListener('click', handleMouseClick);
    containerRef.current?.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('resize', handleResize);

    // Start animation
    animate();

    return () => {
      if (animationRef.current) {
        cancelAnimationFrame(animationRef.current);
      }

      containerRef.current?.removeEventListener('click', handleMouseClick);
      containerRef.current?.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('resize', handleResize);

      if (sceneRef.current) {
        sceneRef.current.controls.dispose();
        sceneRef.current.renderer.dispose();
        containerRef.current?.removeChild(sceneRef.current.renderer.domElement);
      }
    };
  }, [initializeScene, handleMouseClick, handleMouseMove, handleResize, animate]);

  // Update lighting when options change
  useEffect(() => {
    if (sceneRef.current) {
      setupLighting(sceneRef.current.scene, options.lighting);
    }
  }, [options.lighting, setupLighting]);

  // Update geometry when geometry or hover/selection changes
  useEffect(() => {
    if (geometry) {
      setIsLoading(true);
      // Small delay to show loading state
      setTimeout(() => {
        generate3DGeometry(geometry);
        setIsLoading(false);
      }, 100);
    }
  }, [geometry, generate3DGeometry, hoveredFace, selectedFace]);

  if (!geometry) {
    return (
      <div className="preview-3d preview-3d--empty">
        <div className="preview-3d__placeholder">
          <svg
            className="preview-3d__placeholder-icon"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
          >
            <path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z" />
          </svg>
          <p className="preview-3d__placeholder-text">
            No geometry available for 3D preview
          </p>
          <p className="preview-3d__placeholder-hint">
            Configure box parameters to see the 3D model
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className={`preview-3d ${isLoading ? 'preview-3d--loading' : ''}`}>
      {/* Controls */}
      <div className="preview-3d__controls">
        <div className="preview-3d__info">
          <span className="preview-3d__info-item">
            {geometry.dimensions.width} × {geometry.dimensions.height} × {geometry.dimensions.depth} mm
          </span>
          <span className="preview-3d__info-item">
            Material: {geometry.material.thickness}mm
          </span>
        </div>
      </div>

      {/* 3D Viewport */}
      <div
        ref={containerRef}
        className="preview-3d__viewport"
        style={{ cursor: 'grab' }}
      />

      {/* Status */}
      {selectedFace && (
        <div className="preview-3d__status">
          <span>Selected: {selectedFace.toUpperCase()}</span>
        </div>
      )}

      {hoveredFace && hoveredFace !== selectedFace && (
        <div className="preview-3d__hover-info">
          <span>{hoveredFace.toUpperCase()}</span>
        </div>
      )}
    </div>
  );
};

export default Preview3D;