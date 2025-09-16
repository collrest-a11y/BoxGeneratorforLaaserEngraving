'use client';

import React, { useState } from 'react';
import { HingeConfiguration, HingeType, BoxDimensions, BoxMaterial } from '@/types';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Slider } from '@/components/ui/slider';
import { Switch } from '@/components/ui/switch';
import { Trash2, Plus, Settings, AlertTriangle } from 'lucide-react';
import { cn } from '@/lib/utils';

interface HingeControlsProps {
  hinges: HingeConfiguration[];
  onChange: (hinges: HingeConfiguration[]) => void;
  boxDimensions: BoxDimensions;
  material: BoxMaterial;
  className?: string;
}

export function HingeControls({
  hinges,
  onChange,
  boxDimensions,
  material,
  className,
}: HingeControlsProps) {
  const [selectedHingeId, setSelectedHingeId] = useState<string | null>(null);

  const addHinge = () => {
    const newHinge: HingeConfiguration = {
      type: 'piano',
      length: Math.min(boxDimensions.width, boxDimensions.height) * 0.8,
      clearance: 0.5,
      pinHoleDiameter: 2.0,
    };

    const updatedHinges = [...hinges, newHinge];
    onChange(updatedHinges);

    // Auto-select the new hinge
    setSelectedHingeId(newHinge.type + updatedHinges.length);
  };

  const removeHinge = (index: number) => {
    const updatedHinges = hinges.filter((_, i) => i !== index);
    onChange(updatedHinges);

    if (selectedHingeId === hinges[index].type + (index + 1)) {
      setSelectedHingeId(null);
    }
  };

  const updateHinge = (index: number, updates: Partial<HingeConfiguration>) => {
    const updatedHinges = hinges.map((hinge, i) =>
      i === index ? { ...hinge, ...updates } : hinge
    );
    onChange(updatedHinges);
  };

  const getHingeStrengthRating = (hinge: HingeConfiguration): 'low' | 'medium' | 'high' => {
    if (hinge.type === 'living') return 'low';
    if (hinge.type === 'piano') return 'high';
    return 'medium';
  };

  const getHingeComplexity = (hinge: HingeConfiguration): 'simple' | 'moderate' | 'complex' => {
    if (hinge.type === 'living') return 'moderate';
    if (hinge.type === 'invisible' || hinge.mountingHoles?.length) return 'complex';
    return 'simple';
  };

  const validateHinge = (hinge: HingeConfiguration): string[] => {
    const warnings: string[] = [];

    if (hinge.length > Math.max(boxDimensions.width, boxDimensions.height)) {
      warnings.push('Hinge length exceeds maximum box dimension');
    }

    if (hinge.type === 'piano' && hinge.pinHoleDiameter && hinge.pinHoleDiameter < 1.0) {
      warnings.push('Pin hole diameter may be too small for reliable operation');
    }

    if (hinge.type === 'butt' && hinge.leafWidth && hinge.leafWidth < material.thickness * 3) {
      warnings.push('Leaf width should be at least 3x material thickness for strength');
    }

    return warnings;
  };

  return (
    <div className={cn('hinge-controls space-y-4', className)}>
      {/* Header with Add Button */}
      <div className="flex items-center justify-between">
        <div>
          <h5 className="text-md font-medium text-gray-900 dark:text-gray-100">
            Hinges ({hinges.length})
          </h5>
          <p className="text-sm text-gray-600 dark:text-gray-400">
            Configure mechanical hinges for moving parts
          </p>
        </div>
        <Button
          onClick={addHinge}
          size="sm"
          className="flex items-center gap-2"
          aria-label="Add new hinge"
        >
          <Plus className="h-4 w-4" />
          Add Hinge
        </Button>
      </div>

      {/* Hinge List */}
      {hinges.length === 0 ? (
        <Card className="border-dashed">
          <CardContent className="flex flex-col items-center justify-center py-8 text-center">
            <Settings className="h-12 w-12 text-gray-400 mb-4" />
            <h6 className="text-md font-medium text-gray-900 dark:text-gray-100 mb-2">
              No hinges configured
            </h6>
            <p className="text-sm text-gray-600 dark:text-gray-400 mb-4">
              Add hinges to enable moving parts in your box design
            </p>
            <Button onClick={addHinge} variant="outline" size="sm">
              Add Your First Hinge
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-4">
          {hinges.map((hinge, index) => {
            const hingeId = hinge.type + (index + 1);
            const isSelected = selectedHingeId === hingeId;
            const warnings = validateHinge(hinge);
            const strengthRating = getHingeStrengthRating(hinge);
            const complexity = getHingeComplexity(hinge);

            return (
              <Card
                key={index}
                className={cn(
                  'cursor-pointer transition-colors',
                  isSelected && 'ring-2 ring-blue-500 bg-blue-50 dark:bg-blue-900/10'
                )}
                onClick={() => setSelectedHingeId(isSelected ? null : hingeId)}
              >
                <CardHeader className="pb-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <CardTitle className="text-sm capitalize">
                        {hinge.type} Hinge #{index + 1}
                      </CardTitle>
                      <div className="flex items-center gap-2">
                        <Badge
                          variant={strengthRating === 'high' ? 'default' : strengthRating === 'medium' ? 'secondary' : 'outline'}
                          className="text-xs"
                        >
                          {strengthRating} strength
                        </Badge>
                        <Badge variant="outline" className="text-xs">
                          {complexity}
                        </Badge>
                      </div>
                    </div>
                    <Button
                      onClick={(e) => {
                        e.stopPropagation();
                        removeHinge(index);
                      }}
                      size="sm"
                      variant="ghost"
                      className="text-red-600 hover:text-red-700 hover:bg-red-50"
                      aria-label={`Remove ${hinge.type} hinge ${index + 1}`}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>

                  {warnings.length > 0 && (
                    <div className="flex items-start gap-2 p-2 bg-yellow-50 dark:bg-yellow-900/20 rounded-md">
                      <AlertTriangle className="h-4 w-4 text-yellow-600 dark:text-yellow-400 mt-0.5 flex-shrink-0" />
                      <div>
                        {warnings.map((warning, i) => (
                          <p key={i} className="text-xs text-yellow-700 dark:text-yellow-300">
                            {warning}
                          </p>
                        ))}
                      </div>
                    </div>
                  )}
                </CardHeader>

                {isSelected && (
                  <CardContent className="space-y-4">
                    {/* Hinge Type */}
                    <div className="grid grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <Label htmlFor={`hinge-type-${index}`}>Hinge Type</Label>
                        <Select
                          value={hinge.type}
                          onValueChange={(value: HingeType) => updateHinge(index, { type: value })}
                        >
                          <SelectTrigger id={`hinge-type-${index}`}>
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="piano">Piano Hinge (Continuous)</SelectItem>
                            <SelectItem value="butt">Butt Hinge (Traditional)</SelectItem>
                            <SelectItem value="living">Living Hinge (Flexible)</SelectItem>
                            <SelectItem value="invisible">Invisible Hinge (Concealed)</SelectItem>
                            <SelectItem value="continuous">Continuous Hinge</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>

                      <div className="space-y-2">
                        <Label htmlFor={`hinge-length-${index}`}>
                          Length ({boxDimensions.unit})
                        </Label>
                        <Input
                          id={`hinge-length-${index}`}
                          type="number"
                          value={hinge.length}
                          onChange={(e) => updateHinge(index, { length: parseFloat(e.target.value) || 0 })}
                          min={0}
                          max={Math.max(boxDimensions.width, boxDimensions.height)}
                          step={0.1}
                        />
                      </div>
                    </div>

                    {/* Type-specific controls */}
                    {hinge.type === 'piano' && (
                      <div className="grid grid-cols-2 gap-4">
                        <div className="space-y-2">
                          <Label htmlFor={`pin-diameter-${index}`}>
                            Pin Hole Diameter ({boxDimensions.unit})
                          </Label>
                          <Input
                            id={`pin-diameter-${index}`}
                            type="number"
                            value={hinge.pinHoleDiameter || 2.0}
                            onChange={(e) => updateHinge(index, { pinHoleDiameter: parseFloat(e.target.value) || 2.0 })}
                            min={0.5}
                            max={10}
                            step={0.1}
                          />
                        </div>
                      </div>
                    )}

                    {hinge.type === 'butt' && (
                      <div className="grid grid-cols-2 gap-4">
                        <div className="space-y-2">
                          <Label htmlFor={`leaf-width-${index}`}>
                            Leaf Width ({boxDimensions.unit})
                          </Label>
                          <Input
                            id={`leaf-width-${index}`}
                            type="number"
                            value={hinge.leafWidth || material.thickness * 4}
                            onChange={(e) => updateHinge(index, { leafWidth: parseFloat(e.target.value) || material.thickness * 4 })}
                            min={material.thickness}
                            max={50}
                            step={0.1}
                          />
                        </div>
                      </div>
                    )}

                    {hinge.type === 'living' && (
                      <div className="space-y-4">
                        <div className="space-y-2">
                          <Label>Flexibility</Label>
                          <Slider
                            value={[hinge.flexPattern === 'straight' ? 50 : hinge.flexPattern === 'curved' ? 70 : 90]}
                            onValueChange={([value]) => {
                              let pattern: any = 'straight';
                              if (value > 60) pattern = 'curved';
                              if (value > 80) pattern = 'honeycomb';
                              updateHinge(index, { flexPattern: pattern });
                            }}
                            max={100}
                            step={10}
                            className="w-full"
                          />
                          <div className="flex justify-between text-xs text-gray-500">
                            <span>Rigid</span>
                            <span>Flexible</span>
                          </div>
                        </div>
                      </div>
                    )}

                    {/* Common controls */}
                    <div className="grid grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <Label htmlFor={`clearance-${index}`}>
                          Operating Clearance ({boxDimensions.unit})
                        </Label>
                        <Input
                          id={`clearance-${index}`}
                          type="number"
                          value={hinge.clearance}
                          onChange={(e) => updateHinge(index, { clearance: parseFloat(e.target.value) || 0 })}
                          min={0}
                          max={5}
                          step={0.1}
                        />
                      </div>

                      <div className="space-y-2">
                        <Label htmlFor={`hinge-material-${index}`}>Hinge Material</Label>
                        <Select
                          value={hinge.material || 'same'}
                          onValueChange={(value) => updateHinge(index, { material: value === 'same' ? undefined : value })}
                        >
                          <SelectTrigger id={`hinge-material-${index}`}>
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="same">Same as Box Material</SelectItem>
                            <SelectItem value="brass">Brass</SelectItem>
                            <SelectItem value="steel">Steel</SelectItem>
                            <SelectItem value="aluminum">Aluminum</SelectItem>
                            <SelectItem value="plastic">Plastic</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                    </div>
                  </CardContent>
                )}
              </Card>
            );
          })}
        </div>
      )}

      {hinges.length > 0 && (
        <div className="text-xs text-gray-500 dark:text-gray-400 pt-2 border-t">
          Click on a hinge card to configure its parameters. Warnings will appear for potential issues.
        </div>
      )}
    </div>
  );
}

export default HingeControls;