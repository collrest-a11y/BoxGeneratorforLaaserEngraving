'use client';

import React, { useState, useCallback } from 'react';
import { DividerSystem, Compartment, RemovableInsert, BoxDimensions, BoxMaterial } from '@/types';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Grid, Layout, Plus, Trash2, Move, RotateCcw, Calculator } from 'lucide-react';
import { cn } from '@/lib/utils';

interface DividerSystemControlsProps {
  dividerSystem?: DividerSystem;
  onChange: (system: DividerSystem) => void;
  boxDimensions: BoxDimensions;
  material: BoxMaterial;
  className?: string;
}

export function DividerSystemControls({
  dividerSystem,
  onChange,
  boxDimensions,
  material,
  className,
}: DividerSystemControlsProps) {
  const [activeTab, setActiveTab] = useState('grid');
  const [selectedCompartment, setSelectedCompartment] = useState<string | null>(null);

  const system: DividerSystem = dividerSystem || {
    type: 'grid',
    gridConfig: {
      rows: 2,
      columns: 2,
      pattern: 'rectangular',
    },
  };

  const handleSystemTypeChange = useCallback((type: DividerSystem['type']) => {
    const newSystem: DividerSystem = {
      ...system,
      type,
    };

    // Initialize appropriate config based on type
    if (type === 'grid' && !newSystem.gridConfig) {
      newSystem.gridConfig = {
        rows: 2,
        columns: 2,
        pattern: 'rectangular',
      };
    } else if (type === 'custom' && !newSystem.customCompartments) {
      newSystem.customCompartments = generateDefaultCompartments(boxDimensions, 2, 2);
    } else if (type === 'removable' && !newSystem.removableInserts) {
      newSystem.removableInserts = [generateDefaultRemovableInsert(boxDimensions)];
    }

    onChange(newSystem);
  }, [system, onChange, boxDimensions]);

  const handleGridConfigChange = useCallback((updates: Partial<DividerSystem['gridConfig']>) => {
    if (system.type !== 'grid') return;

    const newSystem: DividerSystem = {
      ...system,
      gridConfig: {
        ...system.gridConfig!,
        ...updates,
      },
    };

    onChange(newSystem);
  }, [system, onChange]);

  const handleAddCompartment = useCallback(() => {
    const newCompartment: Compartment = {
      id: `compartment-${Date.now()}`,
      x: 10,
      y: 10,
      width: boxDimensions.width * 0.3,
      height: boxDimensions.height * 0.3,
      depth: boxDimensions.height * 0.8,
    };

    const newSystem: DividerSystem = {
      ...system,
      customCompartments: [...(system.customCompartments || []), newCompartment],
    };

    onChange(newSystem);
    setSelectedCompartment(newCompartment.id);
  }, [system, onChange, boxDimensions]);

  const handleRemoveCompartment = useCallback((id: string) => {
    const newSystem: DividerSystem = {
      ...system,
      customCompartments: system.customCompartments?.filter(c => c.id !== id) || [],
    };

    onChange(newSystem);
    if (selectedCompartment === id) {
      setSelectedCompartment(null);
    }
  }, [system, onChange, selectedCompartment]);

  const handleUpdateCompartment = useCallback((id: string, updates: Partial<Compartment>) => {
    const newSystem: DividerSystem = {
      ...system,
      customCompartments: system.customCompartments?.map(c =>
        c.id === id ? { ...c, ...updates } : c
      ) || [],
    };

    onChange(newSystem);
  }, [system, onChange]);

  const calculateMaterialUsage = useCallback((): { area: number; efficiency: number } => {
    const boxArea = boxDimensions.width * boxDimensions.length;
    let dividerArea = 0;

    if (system.type === 'grid' && system.gridConfig) {
      const { rows, columns } = system.gridConfig;
      const horizontalDividers = (rows - 1) * boxDimensions.width * boxDimensions.height;
      const verticalDividers = (columns - 1) * boxDimensions.length * boxDimensions.height;
      dividerArea = (horizontalDividers + verticalDividers) * material.thickness;
    } else if (system.type === 'custom' && system.customCompartments) {
      // Estimate based on compartment perimeters
      dividerArea = system.customCompartments.reduce((total, comp) => {
        const perimeter = 2 * (comp.width + comp.height);
        return total + perimeter * material.thickness;
      }, 0);
    }

    const efficiency = boxArea > 0 ? 1 - (dividerArea / boxArea) : 0;
    return { area: dividerArea, efficiency: Math.max(0, efficiency) };
  }, [system, boxDimensions, material]);

  const materialUsage = calculateMaterialUsage();

  return (
    <div className={cn('divider-system-controls space-y-6', className)}>
      {/* System Type Selection */}
      <div className="space-y-4">
        <div>
          <Label>Divider System Type</Label>
          <p className="text-sm text-gray-600 dark:text-gray-400 mb-3">
            Choose how you want to organize the interior space
          </p>
        </div>

        <div className="grid grid-cols-3 gap-3">
          {[
            { type: 'grid' as const, icon: Grid, label: 'Grid System', desc: 'Regular grid layout' },
            { type: 'custom' as const, icon: Layout, label: 'Custom Layout', desc: 'Flexible compartments' },
            { type: 'removable' as const, icon: Move, label: 'Removable Inserts', desc: 'Modular organization' },
          ].map(({ type, icon: Icon, label, desc }) => (
            <Card
              key={type}
              className={cn(
                'cursor-pointer transition-colors border-2',
                system.type === type && 'border-blue-500 bg-blue-50 dark:bg-blue-900/10'
              )}
              onClick={() => handleSystemTypeChange(type)}
            >
              <CardContent className="p-4 text-center">
                <Icon className="h-8 w-8 mx-auto mb-2 text-gray-600 dark:text-gray-400" />
                <h6 className="font-medium text-sm mb-1">{label}</h6>
                <p className="text-xs text-gray-500">{desc}</p>
              </CardContent>
            </Card>
          ))}
        </div>
      </div>

      {/* Material Usage Summary */}
      <Card className="bg-gray-50 dark:bg-gray-900/20">
        <CardContent className="p-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Calculator className="h-4 w-4 text-gray-600" />
              <span className="text-sm font-medium">Material Usage</span>
            </div>
            <div className="flex items-center gap-4 text-sm">
              <span>Area: {materialUsage.area.toFixed(1)} {boxDimensions.unit}²</span>
              <Badge variant={materialUsage.efficiency > 0.7 ? 'default' : 'secondary'}>
                {(materialUsage.efficiency * 100).toFixed(1)}% efficient
              </Badge>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Configuration Controls */}
      <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
        <TabsList className="grid w-full grid-cols-2">
          <TabsTrigger value="configuration">Configuration</TabsTrigger>
          <TabsTrigger value="preview">Layout Preview</TabsTrigger>
        </TabsList>

        <TabsContent value="configuration" className="space-y-6">
          {/* Grid System Controls */}
          {system.type === 'grid' && system.gridConfig && (
            <Card>
              <CardHeader>
                <CardTitle className="text-lg flex items-center gap-2">
                  <Grid className="h-5 w-5" />
                  Grid Configuration
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="grid-rows">Rows</Label>
                    <Input
                      id="grid-rows"
                      type="number"
                      value={system.gridConfig.rows}
                      onChange={(e) => handleGridConfigChange({ rows: parseInt(e.target.value) || 1 })}
                      min={1}
                      max={10}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="grid-columns">Columns</Label>
                    <Input
                      id="grid-columns"
                      type="number"
                      value={system.gridConfig.columns}
                      onChange={(e) => handleGridConfigChange({ columns: parseInt(e.target.value) || 1 })}
                      min={1}
                      max={10}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="grid-pattern">Pattern</Label>
                    <Select
                      value={system.gridConfig.pattern}
                      onValueChange={(value: 'rectangular' | 'hexagonal') =>
                        handleGridConfigChange({ pattern: value })
                      }
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="rectangular">Rectangular Grid</SelectItem>
                        <SelectItem value="hexagonal">Hexagonal Grid</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label>Auto-calculate Dimensions</Label>
                    <div className="flex items-center gap-2">
                      <Switch
                        checked={!system.gridConfig.cellWidth && !system.gridConfig.cellHeight}
                        onCheckedChange={(checked) => {
                          if (checked) {
                            handleGridConfigChange({ cellWidth: undefined, cellHeight: undefined });
                          } else {
                            handleGridConfigChange({
                              cellWidth: boxDimensions.width / system.gridConfig!.columns,
                              cellHeight: boxDimensions.length / system.gridConfig!.rows,
                            });
                          }
                        }}
                      />
                      <span className="text-sm text-gray-600">Auto-size cells</span>
                    </div>
                  </div>
                </div>

                {(system.gridConfig.cellWidth || system.gridConfig.cellHeight) && (
                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label htmlFor="cell-width">
                        Cell Width ({boxDimensions.unit})
                      </Label>
                      <Input
                        id="cell-width"
                        type="number"
                        value={system.gridConfig.cellWidth || ''}
                        onChange={(e) => handleGridConfigChange({ cellWidth: parseFloat(e.target.value) || undefined })}
                        step={0.1}
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="cell-height">
                        Cell Height ({boxDimensions.unit})
                      </Label>
                      <Input
                        id="cell-height"
                        type="number"
                        value={system.gridConfig.cellHeight || ''}
                        onChange={(e) => handleGridConfigChange({ cellHeight: parseFloat(e.target.value) || undefined })}
                        step={0.1}
                      />
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          )}

          {/* Custom Compartments */}
          {system.type === 'custom' && (
            <Card>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <CardTitle className="text-lg flex items-center gap-2">
                    <Layout className="h-5 w-5" />
                    Custom Compartments ({system.customCompartments?.length || 0})
                  </CardTitle>
                  <Button onClick={handleAddCompartment} size="sm" className="flex items-center gap-2">
                    <Plus className="h-4 w-4" />
                    Add Compartment
                  </Button>
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                {!system.customCompartments?.length ? (
                  <div className="text-center py-8 text-gray-500">
                    <Layout className="h-12 w-12 mx-auto mb-4 text-gray-400" />
                    <p className="mb-4">No compartments defined</p>
                    <Button onClick={handleAddCompartment} variant="outline">
                      Add Your First Compartment
                    </Button>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {system.customCompartments.map((compartment) => (
                      <Card
                        key={compartment.id}
                        className={cn(
                          'cursor-pointer',
                          selectedCompartment === compartment.id && 'ring-2 ring-blue-500'
                        )}
                        onClick={() => setSelectedCompartment(
                          selectedCompartment === compartment.id ? null : compartment.id
                        )}
                      >
                        <CardContent className="p-4">
                          <div className="flex items-center justify-between mb-2">
                            <h6 className="font-medium">
                              {compartment.label || `Compartment ${compartment.id.split('-')[1]}`}
                            </h6>
                            <Button
                              onClick={(e) => {
                                e.stopPropagation();
                                handleRemoveCompartment(compartment.id);
                              }}
                              size="sm"
                              variant="ghost"
                              className="text-red-600 hover:text-red-700"
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </div>

                          {selectedCompartment === compartment.id && (
                            <div className="grid grid-cols-2 gap-3 mt-4">
                              <div className="space-y-2">
                                <Label>Label</Label>
                                <Input
                                  value={compartment.label || ''}
                                  onChange={(e) => handleUpdateCompartment(compartment.id, { label: e.target.value })}
                                  placeholder="Compartment name"
                                />
                              </div>
                              <div className="space-y-2">
                                <Label>Width ({boxDimensions.unit})</Label>
                                <Input
                                  type="number"
                                  value={compartment.width}
                                  onChange={(e) => handleUpdateCompartment(compartment.id, { width: parseFloat(e.target.value) || 0 })}
                                  step={0.1}
                                />
                              </div>
                              <div className="space-y-2">
                                <Label>Height ({boxDimensions.unit})</Label>
                                <Input
                                  type="number"
                                  value={compartment.height}
                                  onChange={(e) => handleUpdateCompartment(compartment.id, { height: parseFloat(e.target.value) || 0 })}
                                  step={0.1}
                                />
                              </div>
                              <div className="space-y-2">
                                <Label>X Position ({boxDimensions.unit})</Label>
                                <Input
                                  type="number"
                                  value={compartment.x}
                                  onChange={(e) => handleUpdateCompartment(compartment.id, { x: parseFloat(e.target.value) || 0 })}
                                  step={0.1}
                                />
                              </div>
                            </div>
                          )}
                        </CardContent>
                      </Card>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          )}

          {/* Removable Inserts */}
          {system.type === 'removable' && (
            <Card>
              <CardHeader>
                <CardTitle className="text-lg flex items-center gap-2">
                  <Move className="h-5 w-5" />
                  Removable Inserts
                </CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-sm text-gray-600 dark:text-gray-400 mb-4">
                  Modular inserts that can be removed or rearranged. Each insert includes press-fit tolerances.
                </p>
                <div className="space-y-2">
                  <Label>Tolerance ({boxDimensions.unit})</Label>
                  <Input
                    type="number"
                    value={system.removableInserts?.[0]?.tolerance || 0.1}
                    onChange={(e) => {
                      const tolerance = parseFloat(e.target.value) || 0.1;
                      const newSystem: DividerSystem = {
                        ...system,
                        removableInserts: system.removableInserts?.map(insert => ({
                          ...insert,
                          tolerance,
                        })) || [],
                      };
                      onChange(newSystem);
                    }}
                    step={0.01}
                    min={0}
                    max={1}
                  />
                  <p className="text-xs text-gray-500">
                    Clearance for easy insertion and removal (typically 0.05-0.15 {boxDimensions.unit})
                  </p>
                </div>
              </CardContent>
            </Card>
          )}
        </TabsContent>

        <TabsContent value="preview" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Layout Preview</CardTitle>
            </CardHeader>
            <CardContent>
              <DividerPreview
                system={system}
                boxDimensions={boxDimensions}
                className="w-full h-64"
              />
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}

// Utility functions
function generateDefaultCompartments(
  dimensions: BoxDimensions,
  rows: number,
  columns: number
): Compartment[] {
  const compartments: Compartment[] = [];
  const cellWidth = dimensions.width / columns;
  const cellHeight = dimensions.length / rows;

  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < columns; col++) {
      compartments.push({
        id: `compartment-${row}-${col}`,
        x: col * cellWidth,
        y: row * cellHeight,
        width: cellWidth,
        height: cellHeight,
        depth: dimensions.height * 0.8,
      });
    }
  }

  return compartments;
}

function generateDefaultRemovableInsert(dimensions: BoxDimensions): RemovableInsert {
  return {
    id: `insert-${Date.now()}`,
    tolerance: 0.1,
    compartments: generateDefaultCompartments(dimensions, 2, 2),
    tabDesign: {
      hasTab: true,
      tabWidth: 10,
      tabHeight: 5,
    },
  };
}

// Simple preview component
function DividerPreview({
  system,
  boxDimensions,
  className,
}: {
  system: DividerSystem;
  boxDimensions: BoxDimensions;
  className?: string;
}) {
  return (
    <div className={cn('border rounded bg-gray-50 dark:bg-gray-900 relative', className)}>
      <svg
        viewBox={`0 0 ${boxDimensions.width} ${boxDimensions.length}`}
        className="w-full h-full"
        style={{ aspectRatio: `${boxDimensions.width} / ${boxDimensions.length}` }}
      >
        {/* Box outline */}
        <rect
          x={0}
          y={0}
          width={boxDimensions.width}
          height={boxDimensions.length}
          fill="none"
          stroke="currentColor"
          strokeWidth={2}
        />

        {/* Grid lines */}
        {system.type === 'grid' && system.gridConfig && (
          <>
            {/* Horizontal lines */}
            {Array.from({ length: system.gridConfig.rows - 1 }).map((_, i) => {
              const y = ((i + 1) * boxDimensions.length) / system.gridConfig!.rows;
              return (
                <line
                  key={`h-${i}`}
                  x1={0}
                  y1={y}
                  x2={boxDimensions.width}
                  y2={y}
                  stroke="currentColor"
                  strokeWidth={1}
                  opacity={0.6}
                />
              );
            })}
            {/* Vertical lines */}
            {Array.from({ length: system.gridConfig.columns - 1 }).map((_, i) => {
              const x = ((i + 1) * boxDimensions.width) / system.gridConfig!.columns;
              return (
                <line
                  key={`v-${i}`}
                  x1={x}
                  y1={0}
                  x2={x}
                  y2={boxDimensions.length}
                  stroke="currentColor"
                  strokeWidth={1}
                  opacity={0.6}
                />
              );
            })}
          </>
        )}

        {/* Custom compartments */}
        {system.type === 'custom' && system.customCompartments && (
          <>
            {system.customCompartments.map((comp) => (
              <rect
                key={comp.id}
                x={comp.x}
                y={comp.y}
                width={comp.width}
                height={comp.height}
                fill="currentColor"
                fillOpacity={0.1}
                stroke="currentColor"
                strokeWidth={1}
              />
            ))}
          </>
        )}
      </svg>
    </div>
  );
}

export default DividerSystemControls;