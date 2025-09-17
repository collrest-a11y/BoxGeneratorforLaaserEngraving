/**
 * Layer management system for laser software compatibility
 * Provides standardized layer organization and software-specific optimizations
 */

import type { ExportLayer, ExportOptions } from './exportEngine';
import type { MaterialPreset } from './materialPresets';

/**
 * Laser software profiles with specific layer requirements
 */
export interface LaserSoftwareProfile {
  id: string;
  name: string;
  version?: string;
  website?: string;

  // Layer capabilities
  maxLayers: number;
  supportsCustomColors: boolean;
  supportsLineTypes: boolean;
  supportsPowerSettings: boolean;
  supportsSpeedSettings: boolean;

  // Color conventions
  defaultCutColor: string;
  defaultEngraveColor: string;
  defaultScoreColor: string;

  // File format preferences
  preferredFormat: 'svg' | 'dxf' | 'pdf';
  supportedFormats: string[];

  // Software-specific features
  features: {
    layerOrdering: boolean;
    variablePower: boolean;
    passThrough: boolean;
    camera: boolean;
    autoFocus: boolean;
  };

  // Export optimizations
  optimizations: {
    hairlineStroke: boolean;
    removeGroups: boolean;
    flattenPaths: boolean;
    optimizeOrder: boolean;
  };
}

/**
 * Layer cutting order optimization
 */
export interface CuttingOrder {
  layers: Array<{
    layerId: string;
    priority: number;
    description: string;
    estimatedTime: number; // minutes
  }>;
  totalTime: number;
  notes: string[];
}

/**
 * Predefined laser software profiles
 */
export const LASER_SOFTWARE_PROFILES: LaserSoftwareProfile[] = [
  {
    id: 'lightburn',
    name: 'LightBurn',
    version: '1.4+',
    website: 'https://lightburnsoftware.com',
    maxLayers: 32,
    supportsCustomColors: true,
    supportsLineTypes: true,
    supportsPowerSettings: true,
    supportsSpeedSettings: true,
    defaultCutColor: '#FF0000',
    defaultEngraveColor: '#000000',
    defaultScoreColor: '#00FF00',
    preferredFormat: 'svg',
    supportedFormats: ['svg', 'dxf', 'ai', 'pdf'],
    features: {
      layerOrdering: true,
      variablePower: true,
      passThrough: false,
      camera: true,
      autoFocus: true,
    },
    optimizations: {
      hairlineStroke: true,
      removeGroups: false,
      flattenPaths: false,
      optimizeOrder: true,
    },
  },
  {
    id: 'lasergrbl',
    name: 'LaserGRBL',
    version: '4.0+',
    website: 'https://lasergrbl.com',
    maxLayers: 8,
    supportsCustomColors: false,
    supportsLineTypes: false,
    supportsPowerSettings: true,
    supportsSpeedSettings: true,
    defaultCutColor: '#000000',
    defaultEngraveColor: '#808080',
    defaultScoreColor: '#000000',
    preferredFormat: 'svg',
    supportedFormats: ['svg', 'dxf'],
    features: {
      layerOrdering: false,
      variablePower: true,
      passThrough: false,
      camera: false,
      autoFocus: false,
    },
    optimizations: {
      hairlineStroke: true,
      removeGroups: true,
      flattenPaths: true,
      optimizeOrder: false,
    },
  },
  {
    id: 'glowforge',
    name: 'Glowforge App',
    website: 'https://glowforge.com',
    maxLayers: 16,
    supportsCustomColors: true,
    supportsLineTypes: false,
    supportsPowerSettings: false,
    supportsSpeedSettings: false,
    defaultCutColor: '#FF0000',
    defaultEngraveColor: '#000000',
    defaultScoreColor: '#0000FF',
    preferredFormat: 'svg',
    supportedFormats: ['svg', 'pdf'],
    features: {
      layerOrdering: true,
      variablePower: false,
      passThrough: true,
      camera: true,
      autoFocus: true,
    },
    optimizations: {
      hairlineStroke: true,
      removeGroups: false,
      flattenPaths: false,
      optimizeOrder: true,
    },
  },
  {
    id: 'rdworks',
    name: 'RDWorks',
    website: 'https://rdworkslab.com',
    maxLayers: 16,
    supportsCustomColors: true,
    supportsLineTypes: true,
    supportsPowerSettings: true,
    supportsSpeedSettings: true,
    defaultCutColor: '#FF0000',
    defaultEngraveColor: '#000000',
    defaultScoreColor: '#00FF00',
    preferredFormat: 'dxf',
    supportedFormats: ['dxf', 'svg'],
    features: {
      layerOrdering: true,
      variablePower: true,
      passThrough: false,
      camera: false,
      autoFocus: false,
    },
    optimizations: {
      hairlineStroke: false,
      removeGroups: true,
      flattenPaths: true,
      optimizeOrder: true,
    },
  },
  {
    id: 'k40whisperer',
    name: 'K40 Whisperer',
    website: 'https://www.scorchworks.com/K40whisperer/k40whisperer.html',
    maxLayers: 4,
    supportsCustomColors: false,
    supportsLineTypes: false,
    supportsPowerSettings: true,
    supportsSpeedSettings: true,
    defaultCutColor: '#000000',
    defaultEngraveColor: '#808080',
    defaultScoreColor: '#000000',
    preferredFormat: 'svg',
    supportedFormats: ['svg', 'dxf'],
    features: {
      layerOrdering: false,
      variablePower: false,
      passThrough: false,
      camera: false,
      autoFocus: false,
    },
    optimizations: {
      hairlineStroke: true,
      removeGroups: true,
      flattenPaths: true,
      optimizeOrder: false,
    },
  },
];

/**
 * Standard layer presets for different cutting operations
 */
export const STANDARD_LAYER_PRESETS = {
  basic: [
    { name: 'Cut', type: 'cut', color: '#FF0000', priority: 3 },
    { name: 'Engrave', type: 'engrave', color: '#000000', priority: 1 },
  ],
  advanced: [
    { name: 'Cut', type: 'cut', color: '#FF0000', priority: 4 },
    { name: 'Score', type: 'score', color: '#00FF00', priority: 3 },
    { name: 'Engrave', type: 'engrave', color: '#0000FF', priority: 2 },
    { name: 'Guide', type: 'guide', color: '#888888', priority: 1 },
  ],
  production: [
    { name: 'Cut-Through', type: 'cut', color: '#FF0000', priority: 5 },
    { name: 'Cut-Partial', type: 'score', color: '#FF8000', priority: 4 },
    { name: 'Score-Deep', type: 'score', color: '#00FF00', priority: 3 },
    { name: 'Score-Light', type: 'score', color: '#80FF00', priority: 2 },
    { name: 'Engrave', type: 'engrave', color: '#0000FF', priority: 1 },
  ],
} as const;

/**
 * Layer manager for organizing cutting operations
 */
export class LayerManager {
  private softwareProfiles: LaserSoftwareProfile[];

  constructor() {
    this.softwareProfiles = [...LASER_SOFTWARE_PROFILES];
  }

  /**
   * Get all supported software profiles
   */
  getSoftwareProfiles(): LaserSoftwareProfile[] {
    return this.softwareProfiles;
  }

  /**
   * Get software profile by ID
   */
  getSoftwareProfile(id: string): LaserSoftwareProfile | null {
    return this.softwareProfiles.find(profile => profile.id === id) || null;
  }

  /**
   * Optimize layers for specific laser software
   */
  optimizeForSoftware(
    layers: ExportLayer[],
    softwareId: string,
    material?: MaterialPreset
  ): ExportLayer[] {
    const profile = this.getSoftwareProfile(softwareId);
    if (!profile) {
      return layers;
    }

    let optimizedLayers = [...layers];

    // Limit layer count
    if (optimizedLayers.length > profile.maxLayers) {
      optimizedLayers = this.consolidateLayers(optimizedLayers, profile.maxLayers);
    }

    // Adjust colors for software compatibility
    optimizedLayers = optimizedLayers.map(layer => ({
      ...layer,
      color: this.getOptimalColor(layer, profile),
    }));

    // Remove unsupported features
    if (!profile.supportsLineTypes) {
      optimizedLayers = optimizedLayers.map(layer => ({
        ...layer,
        // Remove stroke dash arrays if not supported
      }));
    }

    // Optimize layer order
    if (profile.features.layerOrdering) {
      optimizedLayers = this.optimizeCuttingOrder(optimizedLayers, material);
    }

    return optimizedLayers;
  }

  /**
   * Get optimal color for layer based on software profile
   */
  private getOptimalColor(layer: ExportLayer, profile: LaserSoftwareProfile): string {
    if (!profile.supportsCustomColors) {
      // Use software defaults
      switch (layer.type) {
        case 'cut':
          return profile.defaultCutColor;
        case 'engrave':
          return profile.defaultEngraveColor;
        case 'score':
          return profile.defaultScoreColor;
        default:
          return profile.defaultCutColor;
      }
    }

    // Software supports custom colors, keep original
    return layer.color;
  }

  /**
   * Consolidate layers when software has layer limits
   */
  private consolidateLayers(layers: ExportLayer[], maxLayers: number): ExportLayer[] {
    if (layers.length <= maxLayers) {
      return layers;
    }

    // Group similar layer types
    const layerGroups = new Map<string, ExportLayer[]>();

    for (const layer of layers) {
      const key = layer.type;
      if (!layerGroups.has(key)) {
        layerGroups.set(key, []);
      }
      layerGroups.get(key)!.push(layer);
    }

    const consolidated: ExportLayer[] = [];

    // Merge layers within each group
    for (const [type, groupLayers] of layerGroups) {
      if (groupLayers.length === 1) {
        consolidated.push(groupLayers[0]);
      } else {
        // Merge multiple layers of same type
        const merged: ExportLayer = {
          name: `${type.charAt(0).toUpperCase() + type.slice(1)}`,
          type: groupLayers[0].type,
          color: groupLayers[0].color,
          strokeWidth: Math.max(...groupLayers.map(l => l.strokeWidth)),
          power: Math.max(...groupLayers.map(l => l.power || 0)),
          speed: Math.min(...groupLayers.map(l => l.speed || Infinity)),
          passes: Math.max(...groupLayers.map(l => l.passes || 1)),
          priority: Math.max(...groupLayers.map(l => l.priority)),
          enabled: groupLayers.some(l => l.enabled),
        };
        consolidated.push(merged);
      }
    }

    return consolidated.slice(0, maxLayers);
  }

  /**
   * Optimize cutting order for efficiency and quality
   */
  private optimizeCuttingOrder(
    layers: ExportLayer[],
    material?: MaterialPreset
  ): ExportLayer[] {
    const optimized = [...layers];

    // Sort by priority (engrave first, cut last)
    optimized.sort((a, b) => a.priority - b.priority);

    // Material-specific optimizations
    if (material) {
      switch (material.type) {
        case 'acrylic':
          // For acrylic, avoid heat buildup by spacing cuts
          return this.optimizeForHeatSensitive(optimized);

        case 'wood':
          // For wood, minimize burn marks by cutting inside parts first
          return this.optimizeForBurnReduction(optimized);

        case 'cardboard':
          // For cardboard, cut quickly to avoid charring
          return this.optimizeForSpeed(optimized);
      }
    }

    return optimized;
  }

  /**
   * Optimize cutting order for heat-sensitive materials
   */
  private optimizeForHeatSensitive(layers: ExportLayer[]): ExportLayer[] {
    // Separate engraving and cutting
    const engraveLayers = layers.filter(l => l.type === 'engrave' || l.type === 'score');
    const cutLayers = layers.filter(l => l.type === 'cut');

    // Do all engraving first, then cutting
    return [...engraveLayers, ...cutLayers];
  }

  /**
   * Optimize cutting order to reduce burn marks
   */
  private optimizeForBurnReduction(layers: ExportLayer[]): ExportLayer[] {
    // Cut internal features before external cuts
    return layers.sort((a, b) => {
      // Internal cuts (smaller features) first
      if (a.type === 'cut' && b.type === 'cut') {
        return (a.strokeWidth || 0) - (b.strokeWidth || 0);
      }
      return a.priority - b.priority;
    });
  }

  /**
   * Optimize cutting order for speed
   */
  private optimizeForSpeed(layers: ExportLayer[]): ExportLayer[] {
    // Sort by speed (fastest operations first)
    return layers.sort((a, b) => {
      const speedA = a.speed || 1000;
      const speedB = b.speed || 1000;
      return speedB - speedA; // Descending speed (fastest first)
    });
  }

  /**
   * Calculate optimal cutting order and time estimation
   */
  calculateCuttingOrder(
    layers: ExportLayer[],
    totalPerimeter: number,
    material?: MaterialPreset
  ): CuttingOrder {
    const optimizedLayers = material
      ? this.optimizeCuttingOrder(layers, material)
      : layers;

    const orderData = optimizedLayers.map((layer, index) => {
      const layerPerimeter = totalPerimeter / layers.length; // Simplified distribution
      const speed = layer.speed || 1000; // mm/min
      const passes = layer.passes || 1;
      const estimatedTime = (layerPerimeter * passes) / speed; // minutes

      return {
        layerId: layer.name,
        priority: index + 1,
        description: this.getLayerDescription(layer),
        estimatedTime,
      };
    });

    const totalTime = orderData.reduce((sum, item) => sum + item.estimatedTime, 0);

    const notes = this.generateCuttingNotes(optimizedLayers, material);

    return {
      layers: orderData,
      totalTime,
      notes,
    };
  }

  /**
   * Get descriptive text for layer operation
   */
  private getLayerDescription(layer: ExportLayer): string {
    const operations = {
      cut: 'Cut through material',
      score: 'Score (partial cut)',
      engrave: 'Surface engraving',
      guide: 'Guide lines (no cut)',
    };

    let description = operations[layer.type] || 'Unknown operation';

    if (layer.power) {
      description += ` at ${layer.power}% power`;
    }

    if (layer.speed) {
      description += `, ${layer.speed} mm/min`;
    }

    if (layer.passes && layer.passes > 1) {
      description += `, ${layer.passes} passes`;
    }

    return description;
  }

  /**
   * Generate cutting notes and warnings
   */
  private generateCuttingNotes(
    layers: ExportLayer[],
    material?: MaterialPreset
  ): string[] {
    const notes: string[] = [];

    // General cutting order notes
    const cutLayers = layers.filter(l => l.type === 'cut');
    const engraveLayers = layers.filter(l => l.type === 'engrave');

    if (engraveLayers.length > 0 && cutLayers.length > 0) {
      notes.push('Engraving operations are performed before cutting to maintain part stability.');
    }

    // Material-specific notes
    if (material) {
      switch (material.type) {
        case 'acrylic':
          notes.push('For acrylic: Remove protective film before engraving, keep for cutting.');
          if (material.cuttingProfile.edgeQuality === 'excellent') {
            notes.push('Flame-polished edges expected. Disable air assist for best results.');
          }
          break;

        case 'wood':
          notes.push('For wood: Use air assist to reduce burn marks and remove debris.');
          if (material.cuttingProfile.hazeProduction === 'high') {
            notes.push('High smoke production expected. Ensure adequate ventilation.');
          }
          break;

        case 'cardboard':
          notes.push('For cardboard: Cut quickly to minimize charring. Watch for flare-ups.');
          break;
      }

      // Safety notes
      if (material.cuttingProfile.flamability === 'high') {
        notes.push('SAFETY: Material is highly flammable. Do not leave laser unattended.');
      }

      if (material.cuttingProfile.toxicity !== 'none') {
        notes.push('SAFETY: Material may produce harmful fumes. Use proper ventilation.');
      }
    }

    // Technical notes
    const highPowerLayers = layers.filter(l => (l.power || 0) > 80);
    if (highPowerLayers.length > 0) {
      notes.push('High power settings detected. Check material compatibility.');
    }

    const multiPassLayers = layers.filter(l => (l.passes || 1) > 1);
    if (multiPassLayers.length > 0) {
      notes.push('Multiple passes required for some operations. Ensure consistent material placement.');
    }

    return notes;
  }

  /**
   * Create layer preset for specific software
   */
  createPresetForSoftware(
    softwareId: string,
    complexity: 'basic' | 'advanced' | 'production' = 'basic'
  ): ExportLayer[] {
    const profile = this.getSoftwareProfile(softwareId);
    if (!profile) {
      return [];
    }

    const preset = STANDARD_LAYER_PRESETS[complexity];

    return preset.map((layer, index) => ({
      name: layer.name,
      type: layer.type as ExportLayer['type'],
      color: this.getOptimalColor(layer as ExportLayer, profile),
      strokeWidth: layer.type === 'cut' ? 0.1 : layer.type === 'score' ? 0.05 : 0.02,
      power: layer.type === 'cut' ? 80 : layer.type === 'score' ? 30 : 60,
      speed: layer.type === 'cut' ? 800 : layer.type === 'score' ? 1500 : 2000,
      passes: 1,
      priority: layer.priority,
      enabled: true,
    }));
  }

  /**
   * Validate layer configuration for software compatibility
   */
  validateForSoftware(
    layers: ExportLayer[],
    softwareId: string
  ): { valid: boolean; warnings: string[]; errors: string[] } {
    const profile = this.getSoftwareProfile(softwareId);
    if (!profile) {
      return {
        valid: false,
        warnings: [],
        errors: [`Unknown software profile: ${softwareId}`],
      };
    }

    const warnings: string[] = [];
    const errors: string[] = [];

    // Check layer count
    if (layers.length > profile.maxLayers) {
      errors.push(`Too many layers: ${layers.length}. Maximum for ${profile.name}: ${profile.maxLayers}`);
    }

    // Check features
    for (const layer of layers) {
      if (layer.power && !profile.supportsPowerSettings) {
        warnings.push(`${profile.name} does not support power settings. Layer "${layer.name}" power setting will be ignored.`);
      }

      if (layer.speed && !profile.supportsSpeedSettings) {
        warnings.push(`${profile.name} does not support speed settings. Layer "${layer.name}" speed setting will be ignored.`);
      }
    }

    return {
      valid: errors.length === 0,
      warnings,
      errors,
    };
  }
}