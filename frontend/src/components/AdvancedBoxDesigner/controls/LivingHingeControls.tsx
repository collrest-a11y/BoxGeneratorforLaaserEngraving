'use client';

import React, { useState, useCallback, useMemo } from 'react';
import { LivingHingeConfig, LivingHingePattern, BoxDimensions, BoxMaterial } from '@/types';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Slider } from '@/components/ui/slider';
import { Progress } from '@/components/ui/progress';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Zap, Plus, Trash2, AlertTriangle, Activity, Target, Gauge } from 'lucide-react';
import { cn } from '@/lib/utils';

interface LivingHingeControlsProps {
  livingHinges: LivingHingeConfig[];
  onChange: (hinges: LivingHingeConfig[]) => void;
  boxDimensions: BoxDimensions;
  material: BoxMaterial;
  className?: string;
}

export function LivingHingeControls({
  livingHinges,
  onChange,
  boxDimensions,
  material,
  className,
}: LivingHingeControlsProps) {
  const [selectedHingeIndex, setSelectedHingeIndex] = useState<number | null>(null);
  const [activeTab, setActiveTab] = useState('design');

  const addLivingHinge = useCallback(() => {
    const newHinge: LivingHingeConfig = {
      pattern: 'straight',
      cutWidth: 0.2,
      spacing: 1.0,
      bendRadius: 10,
      flexibility: 0.5,
      stressAnalysis: calculateStressAnalysis({
        pattern: 'straight',
        cutWidth: 0.2,
        spacing: 1.0,
        bendRadius: 10,
        flexibility: 0.5,
      }, material),
    };

    const updatedHinges = [...livingHinges, newHinge];
    onChange(updatedHinges);
    setSelectedHingeIndex(updatedHinges.length - 1);
  }, [livingHinges, onChange, material]);

  const removeLivingHinge = useCallback((index: number) => {
    const updatedHinges = livingHinges.filter((_, i) => i !== index);
    onChange(updatedHinges);
    if (selectedHingeIndex === index) {
      setSelectedHingeIndex(null);
    } else if (selectedHingeIndex !== null && selectedHingeIndex > index) {
      setSelectedHingeIndex(selectedHingeIndex - 1);
    }
  }, [livingHinges, onChange, selectedHingeIndex]);

  const updateLivingHinge = useCallback((index: number, updates: Partial<LivingHingeConfig>) => {
    const updatedHinges = livingHinges.map((hinge, i) => {
      if (i === index) {
        const updated = { ...hinge, ...updates };
        // Recalculate stress analysis when parameters change
        if (updates.pattern || updates.cutWidth || updates.spacing || updates.bendRadius || updates.flexibility) {
          updated.stressAnalysis = calculateStressAnalysis(updated, material);
        }
        return updated;
      }
      return hinge;
    });
    onChange(updatedHinges);
  }, [livingHinges, onChange, material]);

  const getFlexibilityRating = (flexibility: number): string => {
    if (flexibility < 0.3) return 'Rigid';
    if (flexibility < 0.6) return 'Medium';
    if (flexibility < 0.8) return 'Flexible';
    return 'Very Flexible';
  };

  const getStressRating = (stress?: { maxStress: number; safetyFactor: number }): {
    level: 'safe' | 'moderate' | 'high';
    color: string;
  } => {
    if (!stress) return { level: 'moderate', color: 'yellow' };

    if (stress.safetyFactor > 3) return { level: 'safe', color: 'green' };
    if (stress.safetyFactor > 1.5) return { level: 'moderate', color: 'yellow' };
    return { level: 'high', color: 'red' };
  };

  const patterns: { value: LivingHingePattern; label: string; description: string; complexity: number }[] = [
    { value: 'straight', label: 'Straight Cuts', description: 'Simple parallel cuts', complexity: 1 },
    { value: 'curved', label: 'Curved Cuts', description: 'Curved cut pattern for smoother flex', complexity: 2 },
    { value: 'honeycomb', label: 'Honeycomb', description: 'Hexagonal pattern for multi-directional flex', complexity: 3 },
    { value: 'wave', label: 'Wave Pattern', description: 'Sinusoidal cuts for organic movement', complexity: 3 },
    { value: 'custom', label: 'Custom Pattern', description: 'User-defined cutting pattern', complexity: 4 },
  ];

  return (
    <div className={cn('living-hinge-controls space-y-6', className)}>
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h5 className="text-md font-medium text-gray-900 dark:text-gray-100">
            Living Hinges ({livingHinges.length})
          </h5>
          <p className="text-sm text-gray-600 dark:text-gray-400">
            Flexible connections using cut patterns and material properties
          </p>
        </div>
        <Button
          onClick={addLivingHinge}
          size="sm"
          className="flex items-center gap-2"
          aria-label="Add new living hinge"
        >
          <Plus className="h-4 w-4" />
          Add Living Hinge
        </Button>
      </div>

      {/* Material Compatibility Warning */}
      <MaterialCompatibilityWarning material={material} />

      {/* Hinge List */}
      {livingHinges.length === 0 ? (
        <Card className="border-dashed">
          <CardContent className="flex flex-col items-center justify-center py-8 text-center">
            <Zap className="h-12 w-12 text-gray-400 mb-4" />
            <h6 className="text-md font-medium text-gray-900 dark:text-gray-100 mb-2">
              No living hinges configured
            </h6>
            <p className="text-sm text-gray-600 dark:text-gray-400 mb-4">
              Add flexible connections that bend without breaking
            </p>
            <Button onClick={addLivingHinge} variant="outline" size="sm">
              Add Your First Living Hinge
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-4">
          {livingHinges.map((hinge, index) => {
            const isSelected = selectedHingeIndex === index;
            const stressRating = getStressRating(hinge.stressAnalysis);
            const flexibilityRating = getFlexibilityRating(hinge.flexibility);

            return (
              <Card
                key={index}
                className={cn(
                  'cursor-pointer transition-colors',
                  isSelected && 'ring-2 ring-blue-500 bg-blue-50 dark:bg-blue-900/10'
                )}
                onClick={() => setSelectedHingeIndex(isSelected ? null : index)}
              >
                <CardHeader className="pb-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <CardTitle className="text-sm">
                        Living Hinge #{index + 1}
                      </CardTitle>
                      <div className="flex items-center gap-2">
                        <Badge variant="outline" className="text-xs capitalize">
                          {hinge.pattern}
                        </Badge>
                        <Badge variant="secondary" className="text-xs">
                          {flexibilityRating}
                        </Badge>
                        <Badge
                          variant={stressRating.level === 'safe' ? 'default' : 'destructive'}
                          className="text-xs"
                        >
                          {hinge.stressAnalysis?.safetyFactor.toFixed(1)}x safety
                        </Badge>
                      </div>
                    </div>
                    <Button
                      onClick={(e) => {
                        e.stopPropagation();
                        removeLivingHinge(index);
                      }}
                      size="sm"
                      variant="ghost"
                      className="text-red-600 hover:text-red-700"
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>

                  {/* Stress visualization */}
                  {hinge.stressAnalysis && (
                    <div className="flex items-center gap-4 text-xs">
                      <div className="flex items-center gap-1">
                        <Activity className="h-3 w-3" />
                        <span>Max Stress: {hinge.stressAnalysis.maxStress.toFixed(1)} MPa</span>
                      </div>
                      <div className="flex items-center gap-1">
                        <Target className="h-3 w-3" />
                        <span>Fatigue: {(hinge.stressAnalysis.fatigueRating / 1000).toFixed(0)}k cycles</span>
                      </div>
                    </div>
                  )}
                </CardHeader>

                {isSelected && (
                  <CardContent>
                    <Tabs value={activeTab} onValueChange={setActiveTab}>
                      <TabsList className="grid w-full grid-cols-3">
                        <TabsTrigger value="design">Design</TabsTrigger>
                        <TabsTrigger value="analysis">Stress Analysis</TabsTrigger>
                        <TabsTrigger value="preview">Preview</TabsTrigger>
                      </TabsList>

                      <TabsContent value="design" className="space-y-4 mt-4">
                        {/* Pattern Selection */}
                        <div className="space-y-2">
                          <Label>Hinge Pattern</Label>
                          <Select
                            value={hinge.pattern}
                            onValueChange={(value: LivingHingePattern) =>
                              updateLivingHinge(index, { pattern: value })
                            }
                          >
                            <SelectTrigger>
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              {patterns.map((pattern) => (
                                <SelectItem key={pattern.value} value={pattern.value}>
                                  <div className="flex items-center justify-between w-full">
                                    <span>{pattern.label}</span>
                                    <Badge variant="outline" className="ml-2">
                                      Level {pattern.complexity}
                                    </Badge>
                                  </div>
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                          <p className="text-xs text-gray-500">
                            {patterns.find(p => p.value === hinge.pattern)?.description}
                          </p>
                        </div>

                        {/* Cut Parameters */}
                        <div className="grid grid-cols-2 gap-4">
                          <div className="space-y-2">
                            <Label>Cut Width ({boxDimensions.unit})</Label>
                            <Input
                              type="number"
                              value={hinge.cutWidth}
                              onChange={(e) => updateLivingHinge(index, {
                                cutWidth: parseFloat(e.target.value) || 0.1
                              })}
                              min={0.1}
                              max={material.thickness * 0.8}
                              step={0.05}
                            />
                            <p className="text-xs text-gray-500">
                              Typically 0.1-0.5{boxDimensions.unit}
                            </p>
                          </div>

                          <div className="space-y-2">
                            <Label>Cut Spacing ({boxDimensions.unit})</Label>
                            <Input
                              type="number"
                              value={hinge.spacing}
                              onChange={(e) => updateLivingHinge(index, {
                                spacing: parseFloat(e.target.value) || 1.0
                              })}
                              min={0.5}
                              max={10}
                              step={0.1}
                            />
                            <p className="text-xs text-gray-500">
                              Distance between cuts
                            </p>
                          </div>
                        </div>

                        {/* Flexibility Control */}
                        <div className="space-y-2">
                          <div className="flex items-center justify-between">
                            <Label>Flexibility</Label>
                            <span className="text-sm font-medium">{flexibilityRating}</span>
                          </div>
                          <Slider
                            value={[hinge.flexibility * 100]}
                            onValueChange={([value]) =>
                              updateLivingHinge(index, { flexibility: value / 100 })
                            }
                            max={100}
                            step={1}
                            className="w-full"
                          />
                          <div className="flex justify-between text-xs text-gray-500">
                            <span>Rigid</span>
                            <span>Very Flexible</span>
                          </div>
                        </div>

                        {/* Target Bend Radius */}
                        <div className="space-y-2">
                          <Label>Target Bend Radius ({boxDimensions.unit})</Label>
                          <Input
                            type="number"
                            value={hinge.bendRadius}
                            onChange={(e) => updateLivingHinge(index, {
                              bendRadius: parseFloat(e.target.value) || 5
                            })}
                            min={1}
                            max={100}
                            step={0.5}
                          />
                          <p className="text-xs text-gray-500">
                            Minimum radius for bending (smaller = tighter bend)
                          </p>
                        </div>
                      </TabsContent>

                      <TabsContent value="analysis" className="space-y-4 mt-4">
                        {hinge.stressAnalysis ? (
                          <StressAnalysisDisplay
                            analysis={hinge.stressAnalysis}
                            material={material}
                            boxDimensions={boxDimensions}
                          />
                        ) : (
                          <div className="text-center py-8 text-gray-500">
                            <Activity className="h-12 w-12 mx-auto mb-4 text-gray-400" />
                            <p>Calculating stress analysis...</p>
                          </div>
                        )}
                      </TabsContent>

                      <TabsContent value="preview" className="space-y-4 mt-4">
                        <LivingHingePreview
                          config={hinge}
                          boxDimensions={boxDimensions}
                          className="w-full h-32"
                        />
                      </TabsContent>
                    </Tabs>
                  </CardContent>
                )}
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}

// Material compatibility warning component
function MaterialCompatibilityWarning({ material }: { material: BoxMaterial }) {
  const compatibility = useMemo(() => {
    const thickness = material.thickness;
    let suitability: 'excellent' | 'good' | 'fair' | 'poor' = 'poor';
    let warnings: string[] = [];

    // Check material type
    if (material.type === 'wood') {
      suitability = thickness <= 3 ? 'excellent' : thickness <= 6 ? 'good' : 'fair';
      if (thickness > 6) warnings.push('Thick wood may crack when flexed');
    } else if (material.type === 'acrylic') {
      suitability = thickness <= 2 ? 'good' : thickness <= 4 ? 'fair' : 'poor';
      if (thickness > 2) warnings.push('Acrylic may stress-whiten or crack');
    } else if (material.type === 'leather') {
      suitability = 'excellent';
    } else {
      suitability = 'fair';
      warnings.push('Material compatibility not tested');
    }

    if (thickness < 1) {
      warnings.push('Very thin material may be too fragile');
    }

    return { suitability, warnings };
  }, [material]);

  if (compatibility.suitability === 'excellent' && compatibility.warnings.length === 0) {
    return null;
  }

  return (
    <Card className={cn(
      'border-l-4',
      compatibility.suitability === 'excellent' ? 'border-l-green-500 bg-green-50 dark:bg-green-900/20' :
      compatibility.suitability === 'good' ? 'border-l-blue-500 bg-blue-50 dark:bg-blue-900/20' :
      compatibility.suitability === 'fair' ? 'border-l-yellow-500 bg-yellow-50 dark:bg-yellow-900/20' :
      'border-l-red-500 bg-red-50 dark:bg-red-900/20'
    )}>
      <CardContent className="p-4">
        <div className="flex items-start gap-2">
          <AlertTriangle className={cn(
            'h-4 w-4 mt-0.5',
            compatibility.suitability === 'poor' ? 'text-red-600' :
            compatibility.suitability === 'fair' ? 'text-yellow-600' :
            'text-blue-600'
          )} />
          <div>
            <p className="text-sm font-medium">
              Material Compatibility: <span className="capitalize">{compatibility.suitability}</span>
            </p>
            {compatibility.warnings.map((warning, i) => (
              <p key={i} className="text-xs text-gray-600 dark:text-gray-400 mt-1">
                • {warning}
              </p>
            ))}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

// Stress analysis display component
function StressAnalysisDisplay({
  analysis,
  material,
  boxDimensions,
}: {
  analysis: NonNullable<LivingHingeConfig['stressAnalysis']>;
  material: BoxMaterial;
  boxDimensions: BoxDimensions;
}) {
  const maxStressPercent = Math.min((analysis.maxStress / getYieldStrength(material.type)) * 100, 100);
  const fatiguePercent = Math.min((analysis.fatigueRating / 100000) * 100, 100);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-4">
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center gap-2 mb-2">
              <Gauge className="h-4 w-4 text-blue-600" />
              <span className="text-sm font-medium">Max Stress</span>
            </div>
            <div className="text-2xl font-bold text-gray-900 dark:text-gray-100">
              {analysis.maxStress.toFixed(1)} MPa
            </div>
            <Progress value={maxStressPercent} className="mt-2" />
            <p className="text-xs text-gray-500 mt-1">
              {maxStressPercent.toFixed(0)}% of material limit
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <div className="flex items-center gap-2 mb-2">
              <Activity className="h-4 w-4 text-green-600" />
              <span className="text-sm font-medium">Safety Factor</span>
            </div>
            <div className="text-2xl font-bold text-gray-900 dark:text-gray-100">
              {analysis.safetyFactor.toFixed(1)}x
            </div>
            <Badge
              variant={analysis.safetyFactor > 3 ? 'default' : analysis.safetyFactor > 1.5 ? 'secondary' : 'destructive'}
              className="mt-2"
            >
              {analysis.safetyFactor > 3 ? 'Safe' : analysis.safetyFactor > 1.5 ? 'Moderate' : 'High Risk'}
            </Badge>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardContent className="p-4">
          <div className="flex items-center gap-2 mb-2">
            <Target className="h-4 w-4 text-purple-600" />
            <span className="text-sm font-medium">Fatigue Life</span>
          </div>
          <div className="text-lg font-bold text-gray-900 dark:text-gray-100">
            {(analysis.fatigueRating / 1000).toFixed(0)}k cycles
          </div>
          <Progress value={fatiguePercent} className="mt-2" />
          <p className="text-xs text-gray-500 mt-1">
            Expected lifetime under repeated flexing
          </p>
        </CardContent>
      </Card>

      {analysis.safetyFactor < 2 && (
        <Card className="border-red-200 bg-red-50 dark:bg-red-900/20">
          <CardContent className="p-4">
            <div className="flex items-start gap-2">
              <AlertTriangle className="h-4 w-4 text-red-600 mt-0.5" />
              <div>
                <p className="text-sm font-medium text-red-800 dark:text-red-200">
                  Low Safety Factor
                </p>
                <p className="text-xs text-red-700 dark:text-red-300 mt-1">
                  Consider increasing cut spacing or reducing flexibility to improve safety margin.
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

// Preview component for living hinge patterns
function LivingHingePreview({
  config,
  boxDimensions,
  className,
}: {
  config: LivingHingeConfig;
  boxDimensions: BoxDimensions;
  className?: string;
}) {
  const previewLength = Math.min(boxDimensions.width, boxDimensions.height) * 0.8;
  const cutCount = Math.floor(previewLength / config.spacing);

  return (
    <div className={cn('border rounded bg-gray-50 dark:bg-gray-900 p-4', className)}>
      <svg
        viewBox={`0 0 ${previewLength} 20`}
        className="w-full h-full"
        style={{ aspectRatio: `${previewLength} / 20` }}
      >
        {/* Base material */}
        <rect
          x={0}
          y={5}
          width={previewLength}
          height={10}
          fill="currentColor"
          fillOpacity={0.2}
          stroke="currentColor"
          strokeWidth={0.5}
        />

        {/* Living hinge cuts */}
        {Array.from({ length: cutCount }).map((_, i) => {
          const x = i * config.spacing + config.spacing / 2;

          if (config.pattern === 'straight') {
            return (
              <line
                key={i}
                x1={x}
                y1={6}
                x2={x}
                y2={14}
                stroke="white"
                strokeWidth={config.cutWidth * 10} // Scaled for visibility
              />
            );
          } else if (config.pattern === 'curved') {
            return (
              <path
                key={i}
                d={`M ${x} 6 Q ${x + 1} 10 ${x} 14`}
                stroke="white"
                strokeWidth={config.cutWidth * 10}
                fill="none"
              />
            );
          } else if (config.pattern === 'wave') {
            const waveOffset = Math.sin((i / cutCount) * Math.PI * 4) * 2;
            return (
              <line
                key={i}
                x1={x + waveOffset}
                y1={6}
                x2={x - waveOffset}
                y2={14}
                stroke="white"
                strokeWidth={config.cutWidth * 10}
              />
            );
          }

          return null;
        })}

        {/* Flexibility indicator */}
        <text
          x={previewLength / 2}
          y={25}
          textAnchor="middle"
          className="text-xs fill-current"
        >
          {getFlexibilityRating(config.flexibility)} • {cutCount} cuts
        </text>
      </svg>
    </div>
  );
}

// Utility functions
function calculateStressAnalysis(
  config: LivingHingeConfig,
  material: BoxMaterial
): NonNullable<LivingHingeConfig['stressAnalysis']> {
  // Simplified stress calculation based on beam bending theory
  const yieldStrength = getYieldStrength(material.type);
  const effectiveThickness = material.thickness * (1 - config.flexibility);

  // Calculate maximum stress based on bending radius
  const maxStress = (material.thickness * 200) / (2 * config.bendRadius); // Simplified formula

  const safetyFactor = yieldStrength / maxStress;

  // Fatigue life estimation (simplified S-N curve approach)
  const stressRatio = maxStress / yieldStrength;
  const fatigueRating = Math.floor(100000 * Math.pow(1 - stressRatio, 3));

  return {
    maxStress,
    safetyFactor,
    fatigueRating: Math.max(1000, fatigueRating),
  };
}

function getYieldStrength(materialType: string): number {
  // Approximate yield strengths in MPa
  switch (materialType) {
    case 'wood': return 40;
    case 'acrylic': return 70;
    case 'leather': return 20;
    case 'metal': return 250;
    default: return 50;
  }
}

function getFlexibilityRating(flexibility: number): string {
  if (flexibility < 0.3) return 'Rigid';
  if (flexibility < 0.6) return 'Medium';
  if (flexibility < 0.8) return 'Flexible';
  return 'Very Flexible';
}

export default LivingHingeControls;