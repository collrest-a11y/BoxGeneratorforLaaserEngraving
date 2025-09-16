'use client';

import React, { useState, useCallback, useMemo } from 'react';
import {
  BoxDesign,
  AdvancedBoxPanel,
  AssemblyStep,
  AssemblyMarker,
  BoxDimensions
} from '@/types';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Progress } from '@/components/ui/progress';
import {
  Puzzle,
  Plus,
  Trash2,
  Move,
  RotateCw,
  Eye,
  EyeOff,
  ChevronUp,
  ChevronDown,
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Download,
  FileText,
  Clock,
  CheckCircle
} from 'lucide-react';
import { cn } from '@/lib/utils';

interface MultiPanelAssemblyControlsProps {
  assembly?: {
    panels: AdvancedBoxPanel[];
    assemblySequence: AssemblyStep[];
  };
  onChange: (assembly: {
    panels: AdvancedBoxPanel[];
    assemblySequence: AssemblyStep[];
  }) => void;
  baseDesign: BoxDesign;
  className?: string;
}

export function MultiPanelAssemblyControls({
  assembly,
  onChange,
  baseDesign,
  className,
}: MultiPanelAssemblyControlsProps) {
  const [activeTab, setActiveTab] = useState('panels');
  const [selectedPanel, setSelectedPanel] = useState<string | null>(null);
  const [selectedStep, setSelectedStep] = useState<number | null>(null);
  const [previewStep, setPreviewStep] = useState<number>(0);
  const [isAnimating, setIsAnimating] = useState(false);

  const currentAssembly = assembly || {
    panels: generateDefaultPanels(baseDesign),
    assemblySequence: generateDefaultAssemblySequence(),
  };

  const updateAssembly = useCallback((updates: Partial<typeof currentAssembly>) => {
    const updated = { ...currentAssembly, ...updates };
    onChange(updated);
  }, [currentAssembly, onChange]);

  // Panel Management
  const addPanel = useCallback(() => {
    const newPanel: AdvancedBoxPanel = {
      id: `panel-${Date.now()}`,
      name: `Custom Panel ${currentAssembly.panels.length + 1}`,
      type: 'side',
      dimensions: {
        width: baseDesign.dimensions.width,
        height: baseDesign.dimensions.height,
      },
      cutPath: generateBasicPanelPath(baseDesign.dimensions.width, baseDesign.dimensions.height),
      advancedFeatures: {
        assemblyMarkers: [],
      },
    };

    updateAssembly({
      panels: [...currentAssembly.panels, newPanel],
    });
  }, [currentAssembly.panels, updateAssembly, baseDesign]);

  const updatePanel = useCallback((id: string, updates: Partial<AdvancedBoxPanel>) => {
    updateAssembly({
      panels: currentAssembly.panels.map(panel =>
        panel.id === id ? { ...panel, ...updates } : panel
      ),
    });
  }, [currentAssembly.panels, updateAssembly]);

  const removePanel = useCallback((id: string) => {
    updateAssembly({
      panels: currentAssembly.panels.filter(panel => panel.id !== id),
      // Also remove from assembly sequence
      assemblySequence: currentAssembly.assemblySequence.map(step => ({
        ...step,
        partIds: step.partIds.filter(partId => partId !== id),
      })).filter(step => step.partIds.length > 0),
    });
  }, [currentAssembly, updateAssembly]);

  // Assembly Step Management
  const addAssemblyStep = useCallback(() => {
    const newStep: AssemblyStep = {
      stepNumber: currentAssembly.assemblySequence.length + 1,
      instruction: `Step ${currentAssembly.assemblySequence.length + 1}: Assemble components`,
      partIds: [],
    };

    updateAssembly({
      assemblySequence: [...currentAssembly.assemblySequence, newStep],
    });
  }, [currentAssembly.assemblySequence, updateAssembly]);

  const updateAssemblyStep = useCallback((stepNumber: number, updates: Partial<AssemblyStep>) => {
    updateAssembly({
      assemblySequence: currentAssembly.assemblySequence.map(step =>
        step.stepNumber === stepNumber ? { ...step, ...updates } : step
      ),
    });
  }, [currentAssembly.assemblySequence, updateAssembly]);

  const removeAssemblyStep = useCallback((stepNumber: number) => {
    const filteredSteps = currentAssembly.assemblySequence
      .filter(step => step.stepNumber !== stepNumber)
      .map((step, index) => ({ ...step, stepNumber: index + 1 }));

    updateAssembly({
      assemblySequence: filteredSteps,
    });
  }, [currentAssembly.assemblySequence, updateAssembly]);

  const moveStep = useCallback((stepNumber: number, direction: 'up' | 'down') => {
    const steps = [...currentAssembly.assemblySequence];
    const currentIndex = steps.findIndex(step => step.stepNumber === stepNumber);

    if (currentIndex === -1) return;

    const targetIndex = direction === 'up' ? currentIndex - 1 : currentIndex + 1;

    if (targetIndex < 0 || targetIndex >= steps.length) return;

    // Swap steps
    [steps[currentIndex], steps[targetIndex]] = [steps[targetIndex], steps[currentIndex]];

    // Renumber
    const renumbered = steps.map((step, index) => ({
      ...step,
      stepNumber: index + 1,
    }));

    updateAssembly({ assemblySequence: renumbered });
  }, [currentAssembly.assemblySequence, updateAssembly]);

  // Assembly Markers
  const addAssemblyMarker = useCallback((panelId: string) => {
    const panel = currentAssembly.panels.find(p => p.id === panelId);
    if (!panel) return;

    const newMarker: AssemblyMarker = {
      id: `marker-${Date.now()}`,
      position: {
        x: panel.dimensions.width / 2,
        y: panel.dimensions.height / 2
      },
      type: 'alignment',
      label: 'M1',
    };

    updatePanel(panelId, {
      advancedFeatures: {
        ...panel.advancedFeatures,
        assemblyMarkers: [
          ...(panel.advancedFeatures?.assemblyMarkers || []),
          newMarker,
        ],
      },
    });
  }, [currentAssembly.panels, updatePanel]);

  // Animation control
  const toggleAnimation = useCallback(() => {
    setIsAnimating(!isAnimating);
  }, [isAnimating]);

  const nextStep = useCallback(() => {
    setPreviewStep(Math.min(previewStep + 1, currentAssembly.assemblySequence.length));
  }, [previewStep, currentAssembly.assemblySequence.length]);

  const prevStep = useCallback(() => {
    setPreviewStep(Math.max(previewStep - 1, 0));
  }, [previewStep]);

  const resetPreview = useCallback(() => {
    setPreviewStep(0);
  }, []);

  // Statistics
  const assemblyStats = useMemo(() => {
    const totalParts = currentAssembly.panels.length;
    const totalSteps = currentAssembly.assemblySequence.length;
    const estimatedTime = totalSteps * 3; // 3 minutes per step estimate
    const complexity = Math.min(totalParts + totalSteps, 10);

    return {
      totalParts,
      totalSteps,
      estimatedTime,
      complexity,
    };
  }, [currentAssembly]);

  return (
    <div className={cn('multi-panel-assembly-controls space-y-6', className)}>
      {/* Header with Stats */}
      <div className="flex items-center justify-between">
        <div>
          <h5 className="text-md font-medium text-gray-900 dark:text-gray-100">
            Multi-Panel Assembly
          </h5>
          <p className="text-sm text-gray-600 dark:text-gray-400">
            Configure complex assemblies with automated instruction generation
          </p>
        </div>
        <div className="flex items-center gap-4">
          <Badge variant="outline" className="flex items-center gap-1">
            <Puzzle className="h-3 w-3" />
            {assemblyStats.totalParts} parts
          </Badge>
          <Badge variant="outline" className="flex items-center gap-1">
            <FileText className="h-3 w-3" />
            {assemblyStats.totalSteps} steps
          </Badge>
          <Badge variant="outline" className="flex items-center gap-1">
            <Clock className="h-3 w-3" />
            ~{assemblyStats.estimatedTime}m
          </Badge>
        </div>
      </div>

      {/* Assembly Complexity Indicator */}
      <Card>
        <CardContent className="p-4">
          <div className="flex items-center justify-between mb-2">
            <span className="text-sm font-medium">Assembly Complexity</span>
            <Badge variant={assemblyStats.complexity > 7 ? 'destructive' : assemblyStats.complexity > 4 ? 'secondary' : 'default'}>
              {assemblyStats.complexity > 7 ? 'Advanced' : assemblyStats.complexity > 4 ? 'Intermediate' : 'Basic'}
            </Badge>
          </div>
          <Progress value={assemblyStats.complexity * 10} className="h-2" />
          <p className="text-xs text-gray-500 mt-1">
            Based on part count, assembly steps, and feature complexity
          </p>
        </CardContent>
      </Card>

      <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
        <TabsList className="grid w-full grid-cols-3">
          <TabsTrigger value="panels" className="flex items-center gap-2">
            <Move className="h-4 w-4" />
            Panels ({currentAssembly.panels.length})
          </TabsTrigger>
          <TabsTrigger value="sequence" className="flex items-center gap-2">
            <FileText className="h-4 w-4" />
            Assembly Steps ({currentAssembly.assemblySequence.length})
          </TabsTrigger>
          <TabsTrigger value="preview" className="flex items-center gap-2">
            <Eye className="h-4 w-4" />
            3D Preview
          </TabsTrigger>
        </TabsList>

        {/* Panels Tab */}
        <TabsContent value="panels" className="space-y-4">
          <div className="flex items-center justify-between">
            <h6 className="text-sm font-medium">Panel Configuration</h6>
            <Button onClick={addPanel} size="sm" className="flex items-center gap-2">
              <Plus className="h-4 w-4" />
              Add Panel
            </Button>
          </div>

          <div className="space-y-3">
            {currentAssembly.panels.map((panel, index) => (
              <Card
                key={panel.id}
                className={cn(
                  'cursor-pointer transition-colors',
                  selectedPanel === panel.id && 'ring-2 ring-blue-500 bg-blue-50 dark:bg-blue-900/10'
                )}
                onClick={() => setSelectedPanel(selectedPanel === panel.id ? null : panel.id)}
              >
                <CardHeader className="pb-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <CardTitle className="text-sm">
                        {panel.name}
                      </CardTitle>
                      <Badge variant="outline" className="text-xs capitalize">
                        {panel.type}
                      </Badge>
                    </div>
                    <div className="flex items-center gap-2">
                      <Button
                        onClick={(e) => {
                          e.stopPropagation();
                          addAssemblyMarker(panel.id);
                        }}
                        size="sm"
                        variant="ghost"
                        title="Add assembly marker"
                      >
                        <Plus className="h-4 w-4" />
                      </Button>
                      <Button
                        onClick={(e) => {
                          e.stopPropagation();
                          removePanel(panel.id);
                        }}
                        size="sm"
                        variant="ghost"
                        className="text-red-600"
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>

                  {panel.advancedFeatures?.assemblyMarkers && panel.advancedFeatures.assemblyMarkers.length > 0 && (
                    <div className="flex items-center gap-2 text-xs text-gray-500">
                      <span>{panel.advancedFeatures.assemblyMarkers.length} assembly markers</span>
                    </div>
                  )}
                </CardHeader>

                {selectedPanel === panel.id && (
                  <CardContent className="space-y-4">
                    <div className="grid grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <Label>Panel Name</Label>
                        <Input
                          value={panel.name}
                          onChange={(e) => updatePanel(panel.id, { name: e.target.value })}
                          placeholder="Enter panel name"
                        />
                      </div>
                      <div className="space-y-2">
                        <Label>Panel Type</Label>
                        <Select
                          value={panel.type}
                          onValueChange={(value: 'side' | 'top' | 'bottom' | 'divider') =>
                            updatePanel(panel.id, { type: value })
                          }
                        >
                          <SelectTrigger>
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="side">Side Panel</SelectItem>
                            <SelectItem value="top">Top Panel</SelectItem>
                            <SelectItem value="bottom">Bottom Panel</SelectItem>
                            <SelectItem value="divider">Divider Panel</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <Label>Width ({baseDesign.dimensions.unit})</Label>
                        <Input
                          type="number"
                          value={panel.dimensions.width}
                          onChange={(e) => updatePanel(panel.id, {
                            dimensions: {
                              ...panel.dimensions,
                              width: parseFloat(e.target.value) || 0
                            }
                          })}
                          step={0.1}
                        />
                      </div>
                      <div className="space-y-2">
                        <Label>Height ({baseDesign.dimensions.unit})</Label>
                        <Input
                          type="number"
                          value={panel.dimensions.height}
                          onChange={(e) => updatePanel(panel.id, {
                            dimensions: {
                              ...panel.dimensions,
                              height: parseFloat(e.target.value) || 0
                            }
                          })}
                          step={0.1}
                        />
                      </div>
                    </div>

                    {/* Assembly Markers */}
                    {panel.advancedFeatures?.assemblyMarkers && panel.advancedFeatures.assemblyMarkers.length > 0 && (
                      <div className="space-y-2">
                        <Label>Assembly Markers</Label>
                        <div className="grid grid-cols-2 gap-2">
                          {panel.advancedFeatures.assemblyMarkers.map((marker, markerIndex) => (
                            <div key={marker.id} className="flex items-center gap-2 p-2 border rounded">
                              <span className="text-xs font-mono">{marker.label}</span>
                              <Badge variant="outline" className="text-xs">
                                {marker.type}
                              </Badge>
                              <Button
                                size="sm"
                                variant="ghost"
                                className="text-red-600 ml-auto"
                                onClick={() => {
                                  updatePanel(panel.id, {
                                    advancedFeatures: {
                                      ...panel.advancedFeatures,
                                      assemblyMarkers: panel.advancedFeatures?.assemblyMarkers?.filter(
                                        m => m.id !== marker.id
                                      ) || [],
                                    },
                                  });
                                }}
                              >
                                <Trash2 className="h-3 w-3" />
                              </Button>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </CardContent>
                )}
              </Card>
            ))}
          </div>
        </TabsContent>

        {/* Assembly Sequence Tab */}
        <TabsContent value="sequence" className="space-y-4">
          <div className="flex items-center justify-between">
            <h6 className="text-sm font-medium">Assembly Sequence</h6>
            <Button onClick={addAssemblyStep} size="sm" className="flex items-center gap-2">
              <Plus className="h-4 w-4" />
              Add Step
            </Button>
          </div>

          {currentAssembly.assemblySequence.length === 0 ? (
            <Card className="border-dashed">
              <CardContent className="flex flex-col items-center justify-center py-8 text-center">
                <FileText className="h-12 w-12 text-gray-400 mb-4" />
                <p className="text-sm text-gray-600 dark:text-gray-400 mb-4">
                  No assembly steps defined. Create step-by-step instructions.
                </p>
                <Button onClick={addAssemblyStep} variant="outline" size="sm">
                  Add First Step
                </Button>
              </CardContent>
            </Card>
          ) : (
            <div className="space-y-3">
              {currentAssembly.assemblySequence.map((step, index) => (
                <Card
                  key={step.stepNumber}
                  className={cn(
                    'cursor-pointer transition-colors',
                    selectedStep === step.stepNumber && 'ring-2 ring-blue-500 bg-blue-50 dark:bg-blue-900/10'
                  )}
                  onClick={() => setSelectedStep(selectedStep === step.stepNumber ? null : step.stepNumber)}
                >
                  <CardHeader className="pb-3">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <Badge variant="outline">
                          Step {step.stepNumber}
                        </Badge>
                        <CardTitle className="text-sm">
                          {step.instruction.slice(0, 50)}{step.instruction.length > 50 ? '...' : ''}
                        </CardTitle>
                      </div>
                      <div className="flex items-center gap-1">
                        <Button
                          onClick={(e) => {
                            e.stopPropagation();
                            moveStep(step.stepNumber, 'up');
                          }}
                          size="sm"
                          variant="ghost"
                          disabled={index === 0}
                        >
                          <ChevronUp className="h-4 w-4" />
                        </Button>
                        <Button
                          onClick={(e) => {
                            e.stopPropagation();
                            moveStep(step.stepNumber, 'down');
                          }}
                          size="sm"
                          variant="ghost"
                          disabled={index === currentAssembly.assemblySequence.length - 1}
                        >
                          <ChevronDown className="h-4 w-4" />
                        </Button>
                        <Button
                          onClick={(e) => {
                            e.stopPropagation();
                            removeAssemblyStep(step.stepNumber);
                          }}
                          size="sm"
                          variant="ghost"
                          className="text-red-600"
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>

                    {step.partIds.length > 0 && (
                      <div className="flex items-center gap-2 text-xs text-gray-500">
                        <span>Parts: {step.partIds.length}</span>
                        <div className="flex gap-1">
                          {step.partIds.slice(0, 3).map((partId) => {
                            const panel = currentAssembly.panels.find(p => p.id === partId);
                            return (
                              <Badge key={partId} variant="outline" className="text-xs">
                                {panel?.name || partId}
                              </Badge>
                            );
                          })}
                          {step.partIds.length > 3 && (
                            <Badge variant="outline" className="text-xs">
                              +{step.partIds.length - 3}
                            </Badge>
                          )}
                        </div>
                      </div>
                    )}
                  </CardHeader>

                  {selectedStep === step.stepNumber && (
                    <CardContent className="space-y-4">
                      <div className="space-y-2">
                        <Label>Step Instruction</Label>
                        <textarea
                          className="w-full p-3 border rounded-md resize-none"
                          rows={3}
                          value={step.instruction}
                          onChange={(e) => updateAssemblyStep(step.stepNumber, { instruction: e.target.value })}
                          placeholder="Enter detailed assembly instruction..."
                        />
                      </div>

                      <div className="space-y-2">
                        <Label>Parts Required</Label>
                        <div className="grid grid-cols-2 gap-2">
                          {currentAssembly.panels.map((panel) => (
                            <label key={panel.id} className="flex items-center space-x-2">
                              <input
                                type="checkbox"
                                checked={step.partIds.includes(panel.id)}
                                onChange={(e) => {
                                  const newPartIds = e.target.checked
                                    ? [...step.partIds, panel.id]
                                    : step.partIds.filter(id => id !== panel.id);
                                  updateAssemblyStep(step.stepNumber, { partIds: newPartIds });
                                }}
                                className="rounded"
                              />
                              <span className="text-sm">{panel.name}</span>
                            </label>
                          ))}
                        </div>
                      </div>
                    </CardContent>
                  )}
                </Card>
              ))}
            </div>
          )}
        </TabsContent>

        {/* 3D Preview Tab */}
        <TabsContent value="preview" className="space-y-4">
          <div className="flex items-center justify-between">
            <h6 className="text-sm font-medium">Assembly Animation</h6>
            <div className="flex items-center gap-2">
              <Button
                onClick={resetPreview}
                size="sm"
                variant="outline"
                className="flex items-center gap-2"
              >
                <SkipBack className="h-4 w-4" />
                Reset
              </Button>
              <Button
                onClick={prevStep}
                size="sm"
                variant="outline"
                disabled={previewStep === 0}
              >
                <ChevronUp className="h-4 w-4" />
              </Button>
              <Button
                onClick={toggleAnimation}
                size="sm"
                variant={isAnimating ? 'destructive' : 'default'}
                className="flex items-center gap-2"
              >
                {isAnimating ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                {isAnimating ? 'Pause' : 'Play'}
              </Button>
              <Button
                onClick={nextStep}
                size="sm"
                variant="outline"
                disabled={previewStep >= currentAssembly.assemblySequence.length}
              >
                <ChevronDown className="h-4 w-4" />
              </Button>
              <Button
                size="sm"
                variant="outline"
                className="flex items-center gap-2"
              >
                <Download className="h-4 w-4" />
                Export
              </Button>
            </div>
          </div>

          {/* Step Progress */}
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center justify-between mb-2">
                <span className="text-sm font-medium">
                  Step {previewStep} of {currentAssembly.assemblySequence.length}
                </span>
                <span className="text-xs text-gray-500">
                  {previewStep === 0 ? 'Ready to start' :
                   previewStep >= currentAssembly.assemblySequence.length ? 'Assembly complete' :
                   currentAssembly.assemblySequence[previewStep - 1]?.instruction}
                </span>
              </div>
              <Progress
                value={previewStep === 0 ? 0 : (previewStep / currentAssembly.assemblySequence.length) * 100}
                className="h-2"
              />
            </CardContent>
          </Card>

          {/* 3D Preview Placeholder */}
          <Card className="h-96">
            <CardContent className="flex flex-col items-center justify-center h-full text-center">
              <Puzzle className="h-16 w-16 text-gray-400 mb-4" />
              <h6 className="text-lg font-medium mb-2">3D Assembly Preview</h6>
              <p className="text-sm text-gray-600 dark:text-gray-400 mb-4">
                Interactive 3D visualization of the assembly process
              </p>
              <Badge variant="outline">Preview Coming Soon</Badge>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}

// Utility functions
function generateDefaultPanels(design: BoxDesign): AdvancedBoxPanel[] {
  const panels: AdvancedBoxPanel[] = [
    {
      id: 'front',
      name: 'Front Panel',
      type: 'side',
      dimensions: { width: design.dimensions.width, height: design.dimensions.height },
      cutPath: generateBasicPanelPath(design.dimensions.width, design.dimensions.height),
      advancedFeatures: { assemblyMarkers: [] },
    },
    {
      id: 'back',
      name: 'Back Panel',
      type: 'side',
      dimensions: { width: design.dimensions.width, height: design.dimensions.height },
      cutPath: generateBasicPanelPath(design.dimensions.width, design.dimensions.height),
      advancedFeatures: { assemblyMarkers: [] },
    },
    {
      id: 'left',
      name: 'Left Panel',
      type: 'side',
      dimensions: { width: design.dimensions.length, height: design.dimensions.height },
      cutPath: generateBasicPanelPath(design.dimensions.length, design.dimensions.height),
      advancedFeatures: { assemblyMarkers: [] },
    },
    {
      id: 'right',
      name: 'Right Panel',
      type: 'side',
      dimensions: { width: design.dimensions.length, height: design.dimensions.height },
      cutPath: generateBasicPanelPath(design.dimensions.length, design.dimensions.height),
      advancedFeatures: { assemblyMarkers: [] },
    },
    {
      id: 'bottom',
      name: 'Bottom Panel',
      type: 'bottom',
      dimensions: { width: design.dimensions.width, height: design.dimensions.length },
      cutPath: generateBasicPanelPath(design.dimensions.width, design.dimensions.length),
      advancedFeatures: { assemblyMarkers: [] },
    },
  ];

  if (design.features.hasLid) {
    panels.push({
      id: 'top',
      name: 'Top Panel',
      type: 'top',
      dimensions: { width: design.dimensions.width, height: design.dimensions.length },
      cutPath: generateBasicPanelPath(design.dimensions.width, design.dimensions.length),
      advancedFeatures: { assemblyMarkers: [] },
    });
  }

  return panels;
}

function generateDefaultAssemblySequence(): AssemblyStep[] {
  return [
    {
      stepNumber: 1,
      instruction: 'Start by laying the bottom panel flat on your work surface.',
      partIds: ['bottom'],
    },
    {
      stepNumber: 2,
      instruction: 'Attach the front and back panels to the bottom panel, ensuring finger joints align properly.',
      partIds: ['front', 'back'],
    },
    {
      stepNumber: 3,
      instruction: 'Connect the left and right side panels to complete the box structure.',
      partIds: ['left', 'right'],
    },
    {
      stepNumber: 4,
      instruction: 'If present, attach the top panel to complete the assembly.',
      partIds: ['top'],
    },
  ];
}

function generateBasicPanelPath(width: number, height: number): string {
  return `M 0 0 L ${width} 0 L ${width} ${height} L 0 ${height} Z`;
}

export default MultiPanelAssemblyControls;