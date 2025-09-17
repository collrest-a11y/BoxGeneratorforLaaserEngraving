/**
 * Enhanced material recommendation engine with kerf calibration integration
 * Provides intelligent material suggestions based on kerf test results and usage patterns
 */

import type { MaterialPreset, LaserSetup } from './materialPresets';
import type { KerfTestResult } from './kerfTestGenerator';
import { MaterialPresetManager } from './materialPresets';
import { MaterialCalculations, MaterialTypeCalculations } from './materialCalculations';

/**
 * Kerf calibration data storage
 */
export interface KerfCalibrationData {
  materialId: string;
  laserSetupId?: string;
  testResults: KerfTestResult[];
  calibratedKerf: number;
  confidenceLevel: number;
  lastUpdated: Date;
  usageCount: number;
  userNotes?: string;
}

/**
 * Enhanced recommendation criteria including calibration history
 */
export interface RecommendationCriteria {
  // Basic requirements
  thickness?: { min: number; max: number };
  strength?: 'low' | 'medium' | 'high';
  appearance?: 'functional' | 'presentation' | 'prototype';
  budget?: 'low' | 'medium' | 'high';
  safety?: 'minimal' | 'standard' | 'strict';

  // Laser requirements
  laserSetup?: LaserSetup;
  requiredPrecision?: number; // mm tolerance
  maxCutTime?: number; // minutes

  // Project requirements
  jointType?: 'finger' | 'tab' | 'rabbet' | 'butt';
  assemblyTolerance?: 'tight' | 'normal' | 'loose';
  expectedLifetime?: 'temporary' | 'permanent';

  // Calibration preferences
  preferCalibratedMaterials?: boolean;
  minConfidenceLevel?: number;
  allowExtrapolation?: boolean; // Use similar material calibrations
}

/**
 * Material recommendation with calibration insights
 */
export interface MaterialRecommendation {
  material: MaterialPreset;
  score: number;
  rank: number;

  // Calibration status
  calibrationStatus: 'calibrated' | 'similar' | 'estimated' | 'uncalibrated';
  effectiveKerf: number;
  kerfConfidence: number;

  // Performance predictions
  expectedPrecision: number;
  expectedCutTime: number;
  expectedCost: number;

  // Fit analysis
  strengths: string[];
  weaknesses: string[];
  warnings: string[];
  recommendations: string[];

  // Related data
  calibrationData?: KerfCalibrationData;
  similarMaterials?: MaterialPreset[];
}

/**
 * Material recommendation engine with calibration intelligence
 */
export class MaterialRecommendationEngine {
  private materialManager: MaterialPresetManager;
  private calibrationDatabase: Map<string, KerfCalibrationData[]>;

  constructor() {
    this.materialManager = new MaterialPresetManager();
    this.calibrationDatabase = new Map();
    this.loadCalibrationData();
  }

  /**
   * Get intelligent material recommendations
   */
  getRecommendations(criteria: RecommendationCriteria): MaterialRecommendation[] {
    const candidates = this.getCandidateMaterials(criteria);
    const scoredCandidates = candidates.map(material =>
      this.scoreMaterial(material, criteria)
    );

    // Sort by score and assign ranks
    const sortedRecommendations = scoredCandidates
      .sort((a, b) => b.score - a.score)
      .map((rec, index) => ({ ...rec, rank: index + 1 }));

    return sortedRecommendations;
  }

  /**
   * Add kerf calibration data
   */
  addCalibrationData(data: KerfCalibrationData): void {
    const key = this.getCalibrationKey(data.materialId, data.laserSetupId);

    if (!this.calibrationDatabase.has(key)) {
      this.calibrationDatabase.set(key, []);
    }

    const existingData = this.calibrationDatabase.get(key)!;
    const existingIndex = existingData.findIndex(d => d.materialId === data.materialId);

    if (existingIndex >= 0) {
      existingData[existingIndex] = data;
    } else {
      existingData.push(data);
    }

    this.saveCalibrationData();
  }

  /**
   * Get calibration data for material and laser combination
   */
  getCalibrationData(materialId: string, laserSetupId?: string): KerfCalibrationData | null {
    const key = this.getCalibrationKey(materialId, laserSetupId);
    const dataArray = this.calibrationDatabase.get(key);

    return dataArray?.[0] || null;
  }

  /**
   * Update calibration usage statistics
   */
  updateUsageStats(materialId: string, laserSetupId?: string): void {
    const data = this.getCalibrationData(materialId, laserSetupId);
    if (data) {
      data.usageCount++;
      data.lastUpdated = new Date();
      this.addCalibrationData(data);
    }
  }

  /**
   * Get materials that need calibration
   */
  getMaterialsNeedingCalibration(laserSetupId?: string): MaterialPreset[] {
    const allMaterials = this.materialManager.getPresets();

    return allMaterials.filter(material => {
      const calibrationData = this.getCalibrationData(material.id, laserSetupId);
      return !calibrationData || calibrationData.confidenceLevel < 0.7;
    });
  }

  /**
   * Extrapolate kerf data from similar materials
   */
  extrapolateKerfData(
    targetMaterial: MaterialPreset,
    laserSetupId?: string
  ): { kerf: number; confidence: number } | null {
    // Find similar materials with calibration data
    const similarMaterials = this.findSimilarMaterials(targetMaterial);
    const calibratedSimilar = similarMaterials
      .map(material => ({
        material,
        calibration: this.getCalibrationData(material.id, laserSetupId),
      }))
      .filter(item => item.calibration && item.calibration.confidenceLevel > 0.5);

    if (calibratedSimilar.length === 0) return null;

    // Weight by similarity and confidence
    let weightedKerf = 0;
    let totalWeight = 0;

    calibratedSimilar.forEach(({ material, calibration }) => {
      const similarity = this.calculateMaterialSimilarity(targetMaterial, material);
      const weight = similarity * calibration!.confidenceLevel;

      weightedKerf += calibration!.calibratedKerf * weight;
      totalWeight += weight;
    });

    const extrapolatedKerf = weightedKerf / totalWeight;
    const confidence = Math.min(0.8, totalWeight / calibratedSimilar.length);

    return { kerf: extrapolatedKerf, confidence };
  }

  /**
   * Get candidate materials based on basic criteria
   */
  private getCandidateMaterials(criteria: RecommendationCriteria): MaterialPreset[] {
    let candidates = this.materialManager.getPresets();

    // Filter by thickness
    if (criteria.thickness) {
      candidates = candidates.filter(material =>
        material.thickness >= criteria.thickness!.min &&
        material.thickness <= criteria.thickness!.max
      );
    }

    // Filter by safety requirements
    if (criteria.safety === 'strict') {
      candidates = candidates.filter(material =>
        ['none', 'low'].includes(material.cuttingProfile.toxicity)
      );
    }

    // Filter by laser compatibility
    if (criteria.laserSetup) {
      candidates = candidates.filter(material =>
        material.recommendedPower <= criteria.laserSetup!.power * 1.2 // Allow 20% overdrive
      );
    }

    return candidates;
  }

  /**
   * Score a material against criteria
   */
  private scoreMaterial(material: MaterialPreset, criteria: RecommendationCriteria): MaterialRecommendation {
    let score = 0;
    const strengths: string[] = [];
    const weaknesses: string[] = [];
    const warnings: string[] = [];
    const recommendations: string[] = [];

    // Base material properties score (0-40 points)
    score += this.scoreBasicProperties(material, criteria, strengths, weaknesses);

    // Calibration status score (0-30 points)
    const calibrationInfo = this.scoreCalibration(material, criteria, strengths, weaknesses, warnings);
    score += calibrationInfo.score;

    // Laser compatibility score (0-20 points)
    score += this.scoreLaserCompatibility(material, criteria, strengths, weaknesses, warnings);

    // Application suitability score (0-10 points)
    score += this.scoreApplicationSuitability(material, criteria, strengths, weaknesses, recommendations);

    // Calculate effective kerf and precision
    const effectiveKerf = calibrationInfo.effectiveKerf;
    const kerfConfidence = calibrationInfo.confidence;
    const expectedPrecision = this.calculateExpectedPrecision(material, effectiveKerf, criteria);
    const expectedCutTime = this.calculateExpectedCutTime(material, criteria);
    const expectedCost = this.calculateExpectedCost(material, criteria);

    // Generate specific recommendations
    this.generateSpecificRecommendations(material, criteria, calibrationInfo, recommendations);

    return {
      material,
      score: Math.min(100, score),
      rank: 0, // Will be set later
      calibrationStatus: calibrationInfo.status,
      effectiveKerf,
      kerfConfidence,
      expectedPrecision,
      expectedCutTime,
      expectedCost,
      strengths,
      weaknesses,
      warnings,
      recommendations,
      calibrationData: calibrationInfo.calibrationData,
      similarMaterials: calibrationInfo.similarMaterials,
    };
  }

  /**
   * Score basic material properties
   */
  private scoreBasicProperties(
    material: MaterialPreset,
    criteria: RecommendationCriteria,
    strengths: string[],
    weaknesses: string[]
  ): number {
    let score = 0;

    // Edge quality (0-10 points)
    const edgeQualityScore = {
      excellent: 10,
      good: 7,
      fair: 4,
      poor: 1,
    };
    score += edgeQualityScore[material.cuttingProfile.edgeQuality];

    if (material.cuttingProfile.edgeQuality === 'excellent') {
      strengths.push('Excellent edge quality');
    } else if (material.cuttingProfile.edgeQuality === 'poor') {
      weaknesses.push('Poor edge quality may require finishing');
    }

    // Safety (0-10 points)
    const safetyScore = {
      none: 10,
      low: 7,
      medium: 4,
      high: 1,
    };
    score += safetyScore[material.cuttingProfile.toxicity];

    if (material.cuttingProfile.toxicity === 'none') {
      strengths.push('No toxic fumes during cutting');
    } else if (material.cuttingProfile.toxicity === 'high') {
      weaknesses.push('Produces toxic fumes - requires ventilation');
    }

    // Cutting speed (0-10 points)
    const speedNormalized = Math.min(10, material.maxCutSpeed / 200);
    score += speedNormalized;

    if (material.maxCutSpeed > 1000) {
      strengths.push('Fast cutting speeds');
    } else if (material.maxCutSpeed < 500) {
      weaknesses.push('Slower cutting speeds');
    }

    // Material type bonuses (0-10 points)
    if (criteria.appearance === 'presentation' && material.type === 'acrylic') {
      score += 5;
      strengths.push('Excellent for presentation projects');
    }
    if (criteria.appearance === 'prototype' && material.type === 'cardboard') {
      score += 5;
      strengths.push('Ideal for rapid prototyping');
    }
    if (criteria.strength === 'high' && material.type === 'wood') {
      score += 3;
      strengths.push('Good structural strength');
    }

    return score;
  }

  /**
   * Score calibration status and kerf accuracy
   */
  private scoreCalibration(
    material: MaterialPreset,
    criteria: RecommendationCriteria,
    strengths: string[],
    weaknesses: string[],
    warnings: string[]
  ): {
    score: number;
    status: 'calibrated' | 'similar' | 'estimated' | 'uncalibrated';
    effectiveKerf: number;
    confidence: number;
    calibrationData?: KerfCalibrationData;
    similarMaterials?: MaterialPreset[];
  } {
    const calibrationData = this.getCalibrationData(material.id, criteria.laserSetup?.id);

    if (calibrationData && calibrationData.confidenceLevel > 0.7) {
      // Well calibrated material
      strengths.push(`Calibrated kerf: ${calibrationData.calibratedKerf.toFixed(3)}mm`);
      return {
        score: 30,
        status: 'calibrated',
        effectiveKerf: calibrationData.calibratedKerf,
        confidence: calibrationData.confidenceLevel,
        calibrationData,
      };
    }

    if (calibrationData && calibrationData.confidenceLevel > 0.4) {
      // Partially calibrated
      warnings.push('Material calibration has low confidence - consider retesting');
      return {
        score: 20,
        status: 'similar',
        effectiveKerf: calibrationData.calibratedKerf,
        confidence: calibrationData.confidenceLevel,
        calibrationData,
      };
    }

    // Try extrapolation from similar materials
    if (criteria.allowExtrapolation !== false) {
      const extrapolated = this.extrapolateKerfData(material, criteria.laserSetup?.id);
      if (extrapolated && extrapolated.confidence > 0.5) {
        const similarMaterials = this.findSimilarMaterials(material);
        strengths.push(`Kerf estimated from similar materials: ${extrapolated.kerf.toFixed(3)}mm`);
        return {
          score: 15,
          status: 'similar',
          effectiveKerf: extrapolated.kerf,
          confidence: extrapolated.confidence,
          similarMaterials,
        };
      }
    }

    // Fall back to material preset kerf
    weaknesses.push('Material not calibrated - using estimated kerf');
    return {
      score: 5,
      status: 'uncalibrated',
      effectiveKerf: material.kerf,
      confidence: 0.3,
    };
  }

  /**
   * Score laser compatibility
   */
  private scoreLaserCompatibility(
    material: MaterialPreset,
    criteria: RecommendationCriteria,
    strengths: string[],
    weaknesses: string[],
    warnings: string[]
  ): number {
    if (!criteria.laserSetup) return 10; // Neutral score if no laser specified

    let score = 0;
    const laser = criteria.laserSetup;

    // Power compatibility (0-10 points)
    if (material.recommendedPower <= laser.power * 0.8) {
      score += 10;
      strengths.push('Well within laser power capability');
    } else if (material.recommendedPower <= laser.power) {
      score += 7;
    } else if (material.recommendedPower <= laser.power * 1.2) {
      score += 4;
      warnings.push('Material requires high laser power settings');
    } else {
      score += 0;
      weaknesses.push('Material may exceed laser power capacity');
    }

    // Laser-specific settings (0-5 points)
    if (material.laserSettings[laser.id]) {
      score += 5;
      strengths.push('Optimized settings available for your laser');
    }

    // Bed size compatibility (0-5 points)
    const bedArea = laser.bedSize.width * laser.bedSize.height;
    if (bedArea > 100000) {
      score += 5; // Large bed - no restrictions
    } else if (bedArea > 50000) {
      score += 3; // Medium bed
    } else {
      score += 1; // Small bed
      warnings.push('Small laser bed may limit part size');
    }

    return score;
  }

  /**
   * Score application suitability
   */
  private scoreApplicationSuitability(
    material: MaterialPreset,
    criteria: RecommendationCriteria,
    strengths: string[],
    weaknesses: string[],
    recommendations: string[]
  ): number {
    let score = 0;

    // Joint type compatibility
    if (criteria.jointType) {
      const jointSuitability = this.assessJointSuitability(material, criteria.jointType);
      score += jointSuitability.score;

      if (jointSuitability.suitable) {
        strengths.push(`Good for ${criteria.jointType} joints`);
      } else {
        weaknesses.push(jointSuitability.reason);
      }
    }

    // Assembly tolerance requirements
    if (criteria.assemblyTolerance) {
      const toleranceScore = this.assessToleranceCapability(material, criteria.assemblyTolerance);
      score += toleranceScore;
    }

    return Math.min(10, score);
  }

  /**
   * Generate specific recommendations for the material
   */
  private generateSpecificRecommendations(
    material: MaterialPreset,
    criteria: RecommendationCriteria,
    calibrationInfo: any,
    recommendations: string[]
  ): void {
    // Calibration recommendations
    if (calibrationInfo.status === 'uncalibrated') {
      recommendations.push('Run kerf calibration test for optimal results');
    } else if (calibrationInfo.confidence < 0.7) {
      recommendations.push('Consider recalibrating for better accuracy');
    }

    // Laser settings recommendations
    if (criteria.laserSetup && material.laserSettings[criteria.laserSetup.id]) {
      const settings = material.laserSettings[criteria.laserSetup.id];
      recommendations.push(`Use ${settings.power}% power at ${settings.speed} mm/min`);

      if (settings.airAssist) {
        recommendations.push('Enable air assist for best edge quality');
      } else {
        recommendations.push('Disable air assist to prevent melting');
      }
    }

    // Application-specific recommendations
    if (criteria.requiredPrecision && criteria.requiredPrecision < 0.1) {
      recommendations.push('Consider test cuts for critical dimensions');
    }

    if (material.cuttingProfile.flamability === 'high') {
      recommendations.push('Monitor cutting closely to prevent flare-ups');
    }

    if (material.type === 'acrylic' && criteria.jointType === 'finger') {
      recommendations.push('Consider flame polishing for better joint appearance');
    }
  }

  /**
   * Calculate expected precision for material and settings
   */
  private calculateExpectedPrecision(
    material: MaterialPreset,
    effectiveKerf: number,
    criteria: RecommendationCriteria
  ): number {
    // Base precision from material properties
    let precision = material.minFeatureSize * 0.1;

    // Kerf uncertainty contribution
    const kerfUncertainty = effectiveKerf * 0.1; // 10% of kerf width
    precision = Math.sqrt(precision * precision + kerfUncertainty * kerfUncertainty);

    // Laser accuracy contribution
    if (criteria.laserSetup) {
      const laserAccuracy = criteria.laserSetup.accuracy;
      precision = Math.sqrt(precision * precision + laserAccuracy * laserAccuracy);
    }

    return precision;
  }

  /**
   * Calculate expected cutting time
   */
  private calculateExpectedCutTime(
    material: MaterialPreset,
    criteria: RecommendationCriteria
  ): number {
    // Base time per unit perimeter
    const baseTimePerMm = 60 / material.maxCutSpeed; // seconds per mm

    // Complexity factor based on joint type
    let complexityFactor = 1.0;
    if (criteria.jointType === 'finger') {
      complexityFactor = 1.5; // Finger joints take longer
    } else if (criteria.jointType === 'tab') {
      complexityFactor = 1.2;
    }

    return baseTimePerMm * complexityFactor;
  }

  /**
   * Calculate expected cost per area
   */
  private calculateExpectedCost(
    material: MaterialPreset,
    criteria: RecommendationCriteria
  ): number {
    // Simple cost model based on material type and thickness
    const baseCostPerSqMm = {
      cardboard: 0.0001,
      wood: 0.0005,
      acrylic: 0.001,
      metal: 0.002,
      fabric: 0.0003,
      custom: 0.0005,
    };

    const baseCost = baseCostPerSqMm[material.type] || 0.0005;
    const thicknessFactor = 1 + (material.thickness / 10); // Thicker is more expensive

    return baseCost * thicknessFactor;
  }

  /**
   * Assess joint type suitability
   */
  private assessJointSuitability(
    material: MaterialPreset,
    jointType: string
  ): { score: number; suitable: boolean; reason: string } {
    const minFeature = material.minFeatureSize;
    const thickness = material.thickness;

    switch (jointType) {
      case 'finger':
        if (minFeature > thickness / 2) {
          return { score: 2, suitable: false, reason: 'Material too coarse for finger joints' };
        }
        return { score: 5, suitable: true, reason: 'Good for finger joints' };

      case 'tab':
        if (thickness < 2) {
          return { score: 2, suitable: false, reason: 'Material too thin for reliable tabs' };
        }
        return { score: 4, suitable: true, reason: 'Suitable for tab joints' };

      case 'rabbet':
        if (thickness < 3) {
          return { score: 1, suitable: false, reason: 'Material too thin for rabbet joints' };
        }
        return { score: 3, suitable: true, reason: 'Can be used for rabbet joints' };

      case 'butt':
        return { score: 3, suitable: true, reason: 'Suitable for butt joints' };

      default:
        return { score: 2, suitable: true, reason: 'General purpose joint capability' };
    }
  }

  /**
   * Assess tolerance capability
   */
  private assessToleranceCapability(material: MaterialPreset, tolerance: string): number {
    const kerf = material.kerf;
    const edgeQuality = material.cuttingProfile.edgeQuality;

    let score = 0;

    if (tolerance === 'tight') {
      if (kerf < 0.1 && edgeQuality === 'excellent') {
        score = 3;
      } else if (kerf < 0.15 && ['excellent', 'good'].includes(edgeQuality)) {
        score = 2;
      } else {
        score = 0;
      }
    } else if (tolerance === 'normal') {
      if (kerf < 0.2) {
        score = 3;
      } else {
        score = 2;
      }
    } else { // loose
      score = 3; // All materials can achieve loose tolerances
    }

    return score;
  }

  /**
   * Find materials similar to the target material
   */
  private findSimilarMaterials(target: MaterialPreset): MaterialPreset[] {
    return this.materialManager.getPresets()
      .filter(material => material.id !== target.id)
      .filter(material => {
        // Same type
        if (material.type !== target.type) return false;

        // Similar thickness (within 50%)
        const thicknessDiff = Math.abs(material.thickness - target.thickness) / target.thickness;
        if (thicknessDiff > 0.5) return false;

        return true;
      })
      .sort((a, b) => this.calculateMaterialSimilarity(target, b) - this.calculateMaterialSimilarity(target, a));
  }

  /**
   * Calculate similarity score between materials
   */
  private calculateMaterialSimilarity(material1: MaterialPreset, material2: MaterialPreset): number {
    if (material1.type !== material2.type) return 0;

    let similarity = 1.0;

    // Thickness similarity
    const thicknessDiff = Math.abs(material1.thickness - material2.thickness);
    similarity *= Math.exp(-thicknessDiff / 2); // Exponential decay

    // Kerf similarity
    const kerfDiff = Math.abs(material1.kerf - material2.kerf);
    similarity *= Math.exp(-kerfDiff / 0.1);

    // Density similarity
    const densityDiff = Math.abs(material1.density - material2.density);
    similarity *= Math.exp(-densityDiff / 0.5);

    return similarity;
  }

  /**
   * Generate calibration key for database storage
   */
  private getCalibrationKey(materialId: string, laserSetupId?: string): string {
    return laserSetupId ? `${materialId}-${laserSetupId}` : materialId;
  }

  /**
   * Load calibration data from storage
   */
  private loadCalibrationData(): void {
    try {
      const stored = localStorage.getItem('materialCalibrationData');
      if (stored) {
        const data = JSON.parse(stored);
        this.calibrationDatabase = new Map(data);
      }
    } catch (error) {
      console.warn('Failed to load calibration data:', error);
    }
  }

  /**
   * Save calibration data to storage
   */
  private saveCalibrationData(): void {
    try {
      const data = Array.from(this.calibrationDatabase.entries());
      localStorage.setItem('materialCalibrationData', JSON.stringify(data));
    } catch (error) {
      console.warn('Failed to save calibration data:', error);
    }
  }

  /**
   * Export calibration data for backup
   */
  exportCalibrationData(): string {
    const data = Array.from(this.calibrationDatabase.entries());
    return JSON.stringify(data, null, 2);
  }

  /**
   * Import calibration data from backup
   */
  importCalibrationData(jsonData: string): boolean {
    try {
      const data = JSON.parse(jsonData);
      this.calibrationDatabase = new Map(data);
      this.saveCalibrationData();
      return true;
    } catch (error) {
      console.error('Failed to import calibration data:', error);
      return false;
    }
  }

  /**
   * Clear all calibration data
   */
  clearCalibrationData(): void {
    this.calibrationDatabase.clear();
    localStorage.removeItem('materialCalibrationData');
  }
}