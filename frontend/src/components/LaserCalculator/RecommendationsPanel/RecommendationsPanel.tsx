'use client';

import React, { useState } from 'react';
import {
  Lightbulb,
  AlertTriangle,
  CheckCircle,
  TrendingUp,
  Zap,
  Clock,
  Target,
  Settings,
  ChevronDown,
  ChevronUp,
  Info,
  AlertCircle,
  Shield,
  Thermometer
} from 'lucide-react';
import { LaserCalculationResult, LaserMaterial, LaserParameters } from '@/types';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

interface RecommendationsPanelProps {
  result?: LaserCalculationResult;
  selectedMaterial?: LaserMaterial;
  thickness: number;
  operation: 'cut' | 'engrave';
  quality: LaserParameters['quality'];
  onApplyRecommendation: (recommendation: OptimizationRecommendation) => void;
  className?: string;
}

interface OptimizationRecommendation {
  id: string;
  type: 'power' | 'speed' | 'passes' | 'quality' | 'material' | 'safety';
  title: string;
  description: string;
  impact: 'high' | 'medium' | 'low';
  category: 'performance' | 'quality' | 'safety' | 'cost';
  action?: {
    label: string;
    value: any;
    field: string;
  };
  reason: string;
}

export function RecommendationsPanel({
  result,
  selectedMaterial,
  thickness,
  operation,
  quality,
  onApplyRecommendation,
  className,
}: RecommendationsPanelProps) {
  const [expandedSections, setExpandedSections] = useState<Set<string>>(new Set(['performance']));

  const generateRecommendations = (): OptimizationRecommendation[] => {
    const recommendations: OptimizationRecommendation[] = [];

    if (!result || !selectedMaterial) return recommendations;

    // Performance recommendations
    if (result.confidence < 0.7) {
      recommendations.push({
        id: 'low-confidence',
        type: 'material',
        title: 'Low Parameter Confidence',
        description: 'Consider using a tested material or calibrating custom settings',
        impact: 'high',
        category: 'performance',
        reason: 'Current material parameters have low confidence rating',
      });
    }

    if (result.estimatedTime > 60 && result.parameters.passes > 1) {
      recommendations.push({
        id: 'reduce-passes',
        type: 'passes',
        title: 'Reduce Cut Passes',
        description: 'Increase power slightly to reduce passes and save time',
        impact: 'medium',
        category: 'performance',
        action: {
          label: 'Increase power by 10%',
          value: Math.min(100, result.parameters.power + 10),
          field: 'power',
        },
        reason: 'Multi-pass cutting is taking significant time',
      });
    }

    if (result.parameters.speed < 500 && operation === 'cut') {
      recommendations.push({
        id: 'increase-speed',
        type: 'speed',
        title: 'Increase Cut Speed',
        description: 'Speed can be increased for this material thickness',
        impact: 'medium',
        category: 'performance',
        action: {
          label: 'Increase to 750 mm/min',
          value: 750,
          field: 'speed',
        },
        reason: 'Material can handle faster cutting speeds',
      });
    }

    // Quality recommendations
    if (quality === 'draft' && thickness > 3) {
      recommendations.push({
        id: 'quality-upgrade',
        type: 'quality',
        title: 'Consider Higher Quality',
        description: 'Thicker materials benefit from higher quality settings',
        impact: 'medium',
        category: 'quality',
        action: {
          label: 'Switch to Standard quality',
          value: 'standard',
          field: 'quality',
        },
        reason: 'Thick materials require more precise cutting',
      });
    }

    if (result.parameters.kerfWidth > thickness * 0.1) {
      recommendations.push({
        id: 'kerf-warning',
        type: 'material',
        title: 'High Kerf-to-Thickness Ratio',
        description: 'Kerf width is significant compared to material thickness',
        impact: 'medium',
        category: 'quality',
        reason: 'Large kerf may affect joint precision and material strength',
      });
    }

    // Safety recommendations
    if (result.parameters.power > 80) {
      recommendations.push({
        id: 'high-power-safety',
        type: 'safety',
        title: 'High Power Setting',
        description: 'Ensure proper ventilation and fire safety measures',
        impact: 'high',
        category: 'safety',
        reason: 'High power increases fire risk and fume production',
      });
    }

    if (selectedMaterial.category === 'metal' && !result.parameters.airAssist) {
      recommendations.push({
        id: 'metal-air-assist',
        type: 'safety',
        title: 'Enable Air Assist for Metal',
        description: 'Air assist prevents metal oxidation and improves cut quality',
        impact: 'high',
        category: 'safety',
        reason: 'Metal cutting generates significant heat and sparks',
      });
    }

    // Cost optimization
    if (result.costEstimate && result.costEstimate.total > 10) {
      recommendations.push({
        id: 'cost-optimization',
        type: 'material',
        title: 'Consider Alternative Material',
        description: 'Similar materials may offer better cost efficiency',
        impact: 'low',
        category: 'cost',
        reason: 'Current material selection has high cost per cut',
      });
    }

    return recommendations;
  };

  const recommendations = generateRecommendations();

  const groupedRecommendations = recommendations.reduce((groups, rec) => {
    if (!groups[rec.category]) {
      groups[rec.category] = [];
    }
    groups[rec.category].push(rec);
    return groups;
  }, {} as Record<string, OptimizationRecommendation[]>);

  const toggleSection = (section: string) => {
    const newExpanded = new Set(expandedSections);
    if (newExpanded.has(section)) {
      newExpanded.delete(section);
    } else {
      newExpanded.add(section);
    }
    setExpandedSections(newExpanded);
  };

  const getImpactColor = (impact: string) => {
    switch (impact) {
      case 'high': return 'text-red-600 bg-red-50 border-red-200';
      case 'medium': return 'text-yellow-600 bg-yellow-50 border-yellow-200';
      case 'low': return 'text-blue-600 bg-blue-50 border-blue-200';
      default: return 'text-gray-600 bg-gray-50 border-gray-200';
    }
  };

  const getCategoryIcon = (category: string) => {
    switch (category) {
      case 'performance': return TrendingUp;
      case 'quality': return Target;
      case 'safety': return Shield;
      case 'cost': return Clock;
      default: return Settings;
    }
  };

  const getCategoryColor = (category: string) => {
    switch (category) {
      case 'performance': return 'text-green-600';
      case 'quality': return 'text-blue-600';
      case 'safety': return 'text-red-600';
      case 'cost': return 'text-purple-600';
      default: return 'text-gray-600';
    }
  };

  const getTypeIcon = (type: string) => {
    switch (type) {
      case 'power': return Zap;
      case 'speed': return TrendingUp;
      case 'passes': return Target;
      case 'quality': return CheckCircle;
      case 'material': return Settings;
      case 'safety': return Shield;
      default: return Info;
    }
  };

  if (!result) {
    return (
      <div className={cn('recommendations-panel', className)}>
        <div className="flex items-center justify-center p-8 border-2 border-dashed border-gray-300 dark:border-gray-600 rounded-lg">
          <div className="text-center space-y-3">
            <Lightbulb className="w-8 h-8 mx-auto text-gray-400" />
            <p className="text-sm text-gray-600 dark:text-gray-400">
              Recommendations will appear after calculation
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className={cn('recommendations-panel space-y-4', className)}>
      {/* Header */}
      <div className="flex items-center justify-between">
        <h3 className="text-lg font-semibold text-gray-900 dark:text-white flex items-center gap-2">
          <Lightbulb className="w-5 h-5" />
          Recommendations
        </h3>
        <Badge variant="outline">
          {recommendations.length} suggestions
        </Badge>
      </div>

      {recommendations.length === 0 ? (
        <div className="bg-green-50 dark:bg-green-900/20 p-4 rounded-lg border border-green-200 dark:border-green-800">
          <div className="flex items-center gap-2 text-green-800 dark:text-green-300">
            <CheckCircle className="w-5 h-5" />
            <span className="font-medium">Optimal Settings</span>
          </div>
          <p className="text-sm text-green-700 dark:text-green-300 mt-1">
            Current parameters are well-optimized for your material and requirements.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {Object.entries(groupedRecommendations).map(([category, recs]) => {
            const isExpanded = expandedSections.has(category);
            const CategoryIcon = getCategoryIcon(category);
            const categoryColor = getCategoryColor(category);

            return (
              <div key={category} className="border border-gray-200 dark:border-gray-700 rounded-lg">
                <button
                  onClick={() => toggleSection(category)}
                  className="w-full flex items-center justify-between p-3 hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors"
                >
                  <div className="flex items-center gap-2">
                    <CategoryIcon className={cn('w-4 h-4', categoryColor)} />
                    <span className="font-medium capitalize">{category}</span>
                    <Badge variant="secondary" className="text-xs">
                      {recs.length}
                    </Badge>
                  </div>
                  {isExpanded ? (
                    <ChevronUp className="w-4 h-4 text-gray-500" />
                  ) : (
                    <ChevronDown className="w-4 h-4 text-gray-500" />
                  )}
                </button>

                {isExpanded && (
                  <div className="border-t border-gray-200 dark:border-gray-700 p-3 space-y-3">
                    {recs.map((rec) => {
                      const TypeIcon = getTypeIcon(rec.type);
                      return (
                        <div
                          key={rec.id}
                          className={cn(
                            'p-3 rounded-lg border',
                            getImpactColor(rec.impact)
                          )}
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div className="flex items-start gap-3 flex-1">
                              <TypeIcon className="w-4 h-4 mt-0.5 flex-shrink-0" />
                              <div className="flex-1">
                                <div className="flex items-center gap-2 mb-1">
                                  <h4 className="font-medium text-sm">{rec.title}</h4>
                                  <Badge
                                    variant="outline"
                                    className={cn(
                                      'text-xs',
                                      rec.impact === 'high' && 'border-red-300 text-red-700',
                                      rec.impact === 'medium' && 'border-yellow-300 text-yellow-700',
                                      rec.impact === 'low' && 'border-blue-300 text-blue-700'
                                    )}
                                  >
                                    {rec.impact} impact
                                  </Badge>
                                </div>
                                <p className="text-sm mb-2">{rec.description}</p>
                                <div className="flex items-start gap-1 text-xs text-gray-600">
                                  <Info className="w-3 h-3 mt-0.5 flex-shrink-0" />
                                  <span>{rec.reason}</span>
                                </div>
                              </div>
                            </div>
                            {rec.action && (
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => onApplyRecommendation(rec)}
                                className="flex-shrink-0"
                              >
                                {rec.action.label}
                              </Button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Quick Actions */}
      {recommendations.some(r => r.action) && (
        <div className="bg-gray-50 dark:bg-gray-800 p-4 rounded-lg">
          <h4 className="font-medium text-sm mb-3 flex items-center gap-2">
            <Settings className="w-4 h-4" />
            Quick Optimizations
          </h4>
          <div className="flex flex-wrap gap-2">
            {recommendations
              .filter(r => r.action)
              .slice(0, 3)
              .map((rec) => (
                <Button
                  key={rec.id}
                  size="sm"
                  variant="outline"
                  onClick={() => onApplyRecommendation(rec)}
                  className="text-xs"
                >
                  {rec.action!.label}
                </Button>
              ))}
          </div>
        </div>
      )}

      {/* Safety Warnings */}
      {groupedRecommendations.safety && groupedRecommendations.safety.length > 0 && (
        <div className="bg-red-50 dark:bg-red-900/20 p-4 rounded-lg border border-red-200 dark:border-red-800">
          <div className="flex items-center gap-2 text-red-800 dark:text-red-300 mb-2">
            <AlertTriangle className="w-4 h-4" />
            <span className="font-medium">Safety Reminders</span>
          </div>
          <ul className="space-y-1 text-sm text-red-700 dark:text-red-300">
            {groupedRecommendations.safety.map((rec, index) => (
              <li key={index} className="flex items-start gap-2">
                <span className="text-red-500 mt-0.5">•</span>
                {rec.description}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}