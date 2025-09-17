/**
 * Material-specific presets and kerf compensation integration
 * Provides optimized settings for different materials and laser setups
 */

import type { MaterialGeometry, GeometryResult } from '@/types/geometry';
import type { ExportOptions, ExportLayer } from './exportEngine';
import { MaterialCalculations, MaterialTypeCalculations } from './materialCalculations';

/**
 * Material preset definition
 */
export interface MaterialPreset {
  id: string;
  name: string;
  type: 'wood' | 'acrylic' | 'metal' | 'fabric' | 'cardboard' | 'custom';
  thickness: number; // mm
  kerf: number; // mm
  minFeatureSize: number; // mm
  maxCutSpeed: number; // mm/min
  recommendedPower: number; // percentage
  description: string;

  // Advanced properties
  density: number; // g/cm³
  thermalProperties: {
    meltingPoint?: number; // °C
    flashPoint?: number; // °C
    thermalConductivity: number; // W/m·K
  };

  // Cutting characteristics
  cuttingProfile: {
    hazeProduction: 'low' | 'medium' | 'high';
    edgeQuality: 'excellent' | 'good' | 'fair' | 'poor';
    flamability: 'low' | 'medium' | 'high';
    toxicity: 'none' | 'low' | 'medium' | 'high';
  };

  // Export optimization
  exportSettings: {
    kerfCompensation: 'inside' | 'outside' | 'both';
    layerOptimization: boolean;
    speedOptimization: boolean;
  };

  // Laser-specific settings
  laserSettings: {
    [laserType: string]: {
      power: number;
      speed: number;
      passes: number;
      airAssist: boolean;
      notes?: string;
    };
  };
}

/**
 * Laser setup configuration
 */
export interface LaserSetup {
  id: string;
  name: string;
  type: 'CO2' | 'fiber' | 'diode';
  power: number; // watts
  bedSize: { width: number; height: number }; // mm
  accuracy: number; // mm
  kerf: number; // typical kerf width mm
  softwareCompatibility: string[];
}

/**
 * Predefined material presets
 */
export const MATERIAL_PRESETS: MaterialPreset[] = [
  // Wood materials
  {
    id: 'plywood-3mm',
    name: '3mm Plywood',
    type: 'wood',
    thickness: 3.0,
    kerf: 0.15,
    minFeatureSize: 1.0,
    maxCutSpeed: 800,
    recommendedPower: 70,
    description: 'Standard 3mm birch plywood, good for boxes and enclosures',
    density: 0.65,
    thermalProperties: {
      flashPoint: 250,
      thermalConductivity: 0.12,
    },
    cuttingProfile: {
      hazeProduction: 'medium',
      edgeQuality: 'good',
      flamability: 'medium',
      toxicity: 'low',
    },
    exportSettings: {
      kerfCompensation: 'outside',
      layerOptimization: true,
      speedOptimization: true,
    },
    laserSettings: {
      'CO2-40W': {
        power: 70,
        speed: 800,
        passes: 1,
        airAssist: true,
        notes: 'Good edge quality with air assist',
      },
      'CO2-60W': {
        power: 50,
        speed: 1200,
        passes: 1,
        airAssist: true,
      },
    },
  },
  {
    id: 'mdf-3mm',
    name: '3mm MDF',
    type: 'wood',
    thickness: 3.0,
    kerf: 0.12,
    minFeatureSize: 1.2,
    maxCutSpeed: 600,
    recommendedPower: 75,
    description: 'Medium Density Fiberboard, smooth edges but more toxic',
    density: 0.75,
    thermalProperties: {
      flashPoint: 260,
      thermalConductivity: 0.15,
    },
    cuttingProfile: {
      hazeProduction: 'high',
      edgeQuality: 'excellent',
      flamability: 'medium',
      toxicity: 'medium',
    },
    exportSettings: {
      kerfCompensation: 'outside',
      layerOptimization: true,
      speedOptimization: false,
    },
    laserSettings: {
      'CO2-40W': {
        power: 75,
        speed: 600,
        passes: 1,
        airAssist: true,
        notes: 'Requires good ventilation',
      },
    },
  },

  // Acrylic materials
  {
    id: 'acrylic-3mm',
    name: '3mm Clear Acrylic',
    type: 'acrylic',
    thickness: 3.0,
    kerf: 0.20,
    minFeatureSize: 0.8,
    maxCutSpeed: 1000,
    recommendedPower: 60,
    description: 'Clear cast acrylic, excellent edge quality with flame polishing',
    density: 1.18,
    thermalProperties: {
      meltingPoint: 160,
      thermalConductivity: 0.19,
    },
    cuttingProfile: {
      hazeProduction: 'low',
      edgeQuality: 'excellent',
      flamability: 'low',
      toxicity: 'low',
    },
    exportSettings: {
      kerfCompensation: 'inside',
      layerOptimization: true,
      speedOptimization: true,
    },
    laserSettings: {
      'CO2-40W': {
        power: 60,
        speed: 1000,
        passes: 1,
        airAssist: false,
        notes: 'No air assist for flame-polished edges',
      },
      'CO2-60W': {
        power: 40,
        speed: 1500,
        passes: 1,
        airAssist: false,
      },
    },
  },
  {
    id: 'acrylic-5mm',
    name: '5mm Clear Acrylic',
    type: 'acrylic',
    thickness: 5.0,
    kerf: 0.25,
    minFeatureSize: 1.0,
    maxCutSpeed: 600,
    recommendedPower: 80,
    description: 'Thicker acrylic for structural applications',
    density: 1.18,
    thermalProperties: {
      meltingPoint: 160,
      thermalConductivity: 0.19,
    },
    cuttingProfile: {
      hazeProduction: 'low',
      edgeQuality: 'excellent',
      flamability: 'low',
      toxicity: 'low',
    },
    exportSettings: {
      kerfCompensation: 'inside',
      layerOptimization: true,
      speedOptimization: false,
    },
    laserSettings: {
      'CO2-40W': {
        power: 80,
        speed: 400,
        passes: 2,
        airAssist: false,
      },
      'CO2-60W': {
        power: 60,
        speed: 600,
        passes: 1,
        airAssist: false,
      },
    },
  },

  // Cardboard materials
  {
    id: 'cardboard-2mm',
    name: '2mm Corrugated Cardboard',
    type: 'cardboard',
    thickness: 2.0,
    kerf: 0.08,
    minFeatureSize: 0.5,
    maxCutSpeed: 2000,
    recommendedPower: 30,
    description: 'Rapid prototyping material, very fast cutting',
    density: 0.15,
    thermalProperties: {
      flashPoint: 230,
      thermalConductivity: 0.05,
    },
    cuttingProfile: {
      hazeProduction: 'low',
      edgeQuality: 'fair',
      flamability: 'high',
      toxicity: 'none',
    },
    exportSettings: {
      kerfCompensation: 'outside',
      layerOptimization: false,
      speedOptimization: true,
    },
    laserSettings: {
      'CO2-40W': {
        power: 30,
        speed: 2000,
        passes: 1,
        airAssist: true,
        notes: 'Watch for flare-ups',
      },
    },
  },
];

/**
 * Common laser setups
 */
export const LASER_SETUPS: LaserSetup[] = [
  {
    id: 'k40-co2',
    name: 'K40 CO2 Laser',
    type: 'CO2',
    power: 40,
    bedSize: { width: 300, height: 200 },
    accuracy: 0.1,
    kerf: 0.15,
    softwareCompatibility: ['LaserGRBL', 'LightBurn', 'K40 Whisperer'],
  },
  {
    id: 'glowforge-basic',
    name: 'Glowforge Basic',
    type: 'CO2',
    power: 40,
    bedSize: { width: 279, height: 495 },
    accuracy: 0.1,
    kerf: 0.15,
    softwareCompatibility: ['Glowforge App'],
  },
  {
    id: 'universal-vls3.50',
    name: 'Universal VLS3.50',
    type: 'CO2',
    power: 50,
    bedSize: { width: 406, height: 305 },
    accuracy: 0.025,
    kerf: 0.12,
    softwareCompatibility: ['Universal Control Panel', 'LightBurn'],
  },
];

/**
 * Material preset manager
 */
export class MaterialPresetManager {
  private presets: MaterialPreset[];
  private laserSetups: LaserSetup[];

  constructor() {
    this.presets = [...MATERIAL_PRESETS];
    this.laserSetups = [...LASER_SETUPS];
  }

  /**
   * Get all available material presets
   */
  getPresets(): MaterialPreset[] {
    return this.presets;
  }

  /**
   * Get presets by material type
   */
  getPresetsByType(type: MaterialPreset['type']): MaterialPreset[] {
    return this.presets.filter(preset => preset.type === type);
  }

  /**
   * Get preset by ID
   */
  getPreset(id: string): MaterialPreset | null {
    return this.presets.find(preset => preset.id === id) || null;
  }

  /**
   * Get optimized export settings for a material
   */
  getOptimizedExportSettings(
    materialId: string,
    laserSetupId?: string
  ): GeometryResult<ExportOptions> {
    const preset = this.getPreset(materialId);
    if (!preset) {
      return {
        success: false,
        error: {
          type: 'validation',
          message: `Material preset not found: ${materialId}`,
          code: 'PRESET_NOT_FOUND',
        },
        warnings: [],
      };
    }

    const laserSetup = laserSetupId ? this.getLaserSetup(laserSetupId) : null;

    try {
      // Create material geometry
      const materialGeometry: MaterialGeometry = {
        thickness: preset.thickness,
        kerf: preset.kerf,
        burn: preset.kerf / 2,
        minFeatureSize: preset.minFeatureSize,
      };

      // Create optimized layers
      const layers = this.createOptimizedLayers(preset, laserSetup);

      // Create export options
      const exportOptions: Partial<ExportOptions> = {
        applyKerf: true,
        kerfMethod: preset.exportSettings.kerfCompensation,
        separateLayers: preset.exportSettings.layerOptimization,
        layers,
        optimizeForSpeed: preset.exportSettings.speedOptimization,
        precision: this.getOptimalPrecision(preset),
        units: 'mm',
        sheetSize: laserSetup?.bedSize,
      };

      return {
        success: true,
        data: exportOptions as ExportOptions,
        warnings: this.getPresetWarnings(preset, laserSetup),
      };

    } catch (error) {
      return {
        success: false,
        error: {
          type: 'calculation',
          message: `Failed to create export settings: ${error}`,
          code: 'EXPORT_SETTINGS_FAILED',
        },
        warnings: [],
      };
    }
  }

  /**
   * Get laser setup by ID
   */
  getLaserSetup(id: string): LaserSetup | null {
    return this.laserSetups.find(setup => setup.id === id) || null;
  }

  /**
   * Create optimized layer configuration
   */
  private createOptimizedLayers(
    preset: MaterialPreset,
    laserSetup: LaserSetup | null
  ): ExportLayer[] {
    const layers: ExportLayer[] = [];

    // Get laser-specific settings if available
    const laserSettings = laserSetup && preset.laserSettings[laserSetup.id]
      ? preset.laserSettings[laserSetup.id]
      : preset.laserSettings['CO2-40W'] || {
          power: preset.recommendedPower,
          speed: preset.maxCutSpeed,
          passes: 1,
          airAssist: true,
        };

    // Cut layer (highest priority)
    layers.push({
      name: 'Cut',
      type: 'cut',
      color: '#FF0000',
      strokeWidth: 0.1,
      power: laserSettings.power,
      speed: laserSettings.speed,
      passes: laserSettings.passes,
      priority: 3,
      enabled: true,
    });

    // Score layer (medium priority)
    layers.push({
      name: 'Score',
      type: 'score',
      color: '#00FF00',
      strokeWidth: 0.05,
      power: Math.round(laserSettings.power * 0.3),
      speed: Math.round(laserSettings.speed * 3),
      passes: 1,
      priority: 2,
      enabled: true,
    });

    // Engrave layer (lowest priority)
    layers.push({
      name: 'Engrave',
      type: 'engrave',
      color: '#0000FF',
      strokeWidth: 0.02,
      power: Math.round(laserSettings.power * 0.8),
      speed: Math.round(laserSettings.speed * 5),
      passes: 1,
      priority: 1,
      enabled: true,
    });

    return layers;
  }

  /**
   * Get optimal precision for material
   */
  private getOptimalPrecision(preset: MaterialPreset): number {
    // Higher precision for materials with smaller kerf
    if (preset.kerf <= 0.1) return 3;
    if (preset.kerf <= 0.2) return 2;
    return 1;
  }

  /**
   * Get warnings for preset and laser combination
   */
  private getPresetWarnings(
    preset: MaterialPreset,
    laserSetup: LaserSetup | null
  ): string[] {
    const warnings: string[] = [];

    // Material safety warnings
    if (preset.cuttingProfile.toxicity === 'high') {
      warnings.push('Material produces toxic fumes. Ensure adequate ventilation.');
    }

    if (preset.cuttingProfile.flamability === 'high') {
      warnings.push('Material is highly flammable. Monitor cutting closely.');
    }

    // Laser compatibility warnings
    if (laserSetup) {
      if (preset.recommendedPower > laserSetup.power) {
        warnings.push(`Material may require higher power than laser provides (${preset.recommendedPower}W > ${laserSetup.power}W).`);
      }

      const bedArea = laserSetup.bedSize.width * laserSetup.bedSize.height;
      if (bedArea < 50000) { // Small bed warning
        warnings.push('Small laser bed may limit part size and layout efficiency.');
      }
    }

    // Edge quality warnings
    if (preset.cuttingProfile.edgeQuality === 'poor') {
      warnings.push('Material may produce poor edge quality. Consider post-processing.');
    }

    return warnings;
  }

  /**
   * Calculate kerf compensation for specific material and laser
   */
  calculateKerfCompensation(
    materialId: string,
    laserSetupId?: string,
    customSettings?: { power: number; speed: number }
  ): GeometryResult<number> {
    const preset = this.getPreset(materialId);
    if (!preset) {
      return {
        success: false,
        error: {
          type: 'validation',
          message: `Material preset not found: ${materialId}`,
          code: 'PRESET_NOT_FOUND',
        },
        warnings: [],
      };
    }

    const laserSetup = laserSetupId ? this.getLaserSetup(laserSetupId) : null;
    const settings = customSettings || (laserSetup && preset.laserSettings[laserSetup.id])
      ? preset.laserSettings[laserSetup.id]
      : { power: preset.recommendedPower, speed: preset.maxCutSpeed };

    try {
      // Base kerf from material
      let kerfCompensation = preset.kerf / 2;

      // Adjust based on laser settings
      if (settings.power > preset.recommendedPower) {
        kerfCompensation *= 1.1; // Higher power increases kerf
      }

      if (settings.speed < preset.maxCutSpeed * 0.5) {
        kerfCompensation *= 1.05; // Slower speed slightly increases kerf
      }

      // Adjust based on material thermal properties
      if (preset.type === 'acrylic' && preset.thermalProperties.meltingPoint) {
        kerfCompensation *= 1.2; // Acrylic melts and expands kerf
      }

      return {
        success: true,
        data: Math.round(kerfCompensation * 1000) / 1000, // Round to 3 decimal places
        warnings: [],
      };

    } catch (error) {
      return {
        success: false,
        error: {
          type: 'calculation',
          message: `Failed to calculate kerf compensation: ${error}`,
          code: 'KERF_CALCULATION_FAILED',
        },
        warnings: [],
      };
    }
  }

  /**
   * Add custom material preset
   */
  addCustomPreset(preset: MaterialPreset): void {
    this.presets.push(preset);
  }

  /**
   * Validate material preset
   */
  validatePreset(preset: MaterialPreset): GeometryResult<boolean> {
    const warnings: string[] = [];

    if (preset.thickness <= 0) {
      return {
        success: false,
        error: {
          type: 'validation',
          message: 'Material thickness must be positive',
          code: 'INVALID_THICKNESS',
        },
        warnings,
      };
    }

    if (preset.kerf < 0) {
      return {
        success: false,
        error: {
          type: 'validation',
          message: 'Kerf width cannot be negative',
          code: 'INVALID_KERF',
        },
        warnings,
      };
    }

    if (preset.kerf > preset.thickness) {
      warnings.push('Kerf width larger than material thickness is unusual');
    }

    if (preset.minFeatureSize < preset.kerf * 2) {
      warnings.push('Minimum feature size should be at least twice the kerf width');
    }

    return {
      success: true,
      data: true,
      warnings,
    };
  }

  /**
   * Get material recommendations for a given application
   */
  getRecommendations(
    requirements: {
      thickness?: { min: number; max: number };
      strength?: 'low' | 'medium' | 'high';
      appearance?: 'functional' | 'presentation' | 'prototype';
      budget?: 'low' | 'medium' | 'high';
      safety?: 'minimal' | 'standard' | 'strict';
    }
  ): MaterialPreset[] {
    let recommendations = this.presets;

    // Filter by thickness
    if (requirements.thickness) {
      recommendations = recommendations.filter(preset =>
        preset.thickness >= requirements.thickness!.min &&
        preset.thickness <= requirements.thickness!.max
      );
    }

    // Filter by safety requirements
    if (requirements.safety === 'strict') {
      recommendations = recommendations.filter(preset =>
        preset.cuttingProfile.toxicity === 'none' ||
        preset.cuttingProfile.toxicity === 'low'
      );
    }

    // Sort by suitability score
    return recommendations.sort((a, b) => {
      return this.calculateSuitabilityScore(b, requirements) -
             this.calculateSuitabilityScore(a, requirements);
    });
  }

  /**
   * Calculate suitability score for material recommendation
   */
  private calculateSuitabilityScore(
    preset: MaterialPreset,
    requirements: any
  ): number {
    let score = 0;

    // Edge quality score
    const edgeQualityScore = {
      excellent: 4,
      good: 3,
      fair: 2,
      poor: 1,
    };
    score += edgeQualityScore[preset.cuttingProfile.edgeQuality];

    // Safety score
    const safetyScore = {
      none: 4,
      low: 3,
      medium: 2,
      high: 1,
    };
    score += safetyScore[preset.cuttingProfile.toxicity];

    // Material type bonuses
    if (requirements.appearance === 'presentation' && preset.type === 'acrylic') {
      score += 2;
    }
    if (requirements.appearance === 'prototype' && preset.type === 'cardboard') {
      score += 2;
    }

    return score;
  }
}