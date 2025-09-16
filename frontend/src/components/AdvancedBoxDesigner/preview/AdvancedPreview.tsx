'use client';

import React, { useState, useMemo } from 'react';
import { AdvancedBoxDesign } from '@/types';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import { Label } from '@/components/ui/label';
import { Progress } from '@/components/ui/progress';
import {
  Eye,
  EyeOff,
  RotateCcw,
  ZoomIn,
  ZoomOut,
  Move,
  Settings,
  Layers,
  Zap,
  Shapes,
  Puzzle,
  AlertTriangle,
  CheckCircle,
  Clock,
} from 'lucide-react';
import { cn } from '@/lib/utils';

interface AdvancedPreviewProps {
  design: AdvancedBoxDesign;
  activeFeature?: string;
  className?: string;
}

export function AdvancedPreview({
  design,
  activeFeature = 'overview',
  className,
}: AdvancedPreviewProps) {
  const [viewMode, setViewMode] = useState<'2d' | '3d' | 'exploded'>('2d');
  const [showFeatures, setShowFeatures] = useState({
    hinges: true,
    dividers: true,
    livingHinges: true,
    geometry: true,
    assembly: true,
  });
  const [zoom, setZoom] = useState(100);
  const [rotation, setRotation] = useState({ x: 0, y: 0, z: 0 });

  // Calculate preview statistics
  const previewStats = useMemo(() => {
    const features = design.advancedFeatures;
    const stats = {
      hingeCount: features.hinges?.length || 0,
      livingHingeCount: features.livingHinges?.length || 0,
      compartmentCount: features.dividerSystem?.customCompartments?.length || 0,
      complexityScore: 0,
      manufacturabilityIssues: 0,
      estimatedCutTime: 0,
    };

    // Calculate complexity
    stats.complexityScore += stats.hingeCount * 2;
    stats.complexityScore += stats.livingHingeCount * 3;
    stats.complexityScore += stats.compartmentCount * 1;
    if (features.complexGeometry) {
      stats.complexityScore += features.complexGeometry.curves.length * 2;
      stats.complexityScore += features.complexGeometry.organicShapes.length * 3;
    }

    // Check for manufacturability issues
    features.livingHinges?.forEach(hinge => {
      if (hinge.stressAnalysis && hinge.stressAnalysis.safetyFactor < 2) {
        stats.manufacturabilityIssues++;
      }
    });

    features.complexGeometry?.organicShapes.forEach(shape => {
      if (!shape.manufacturabilityCheck.isValid) {
        stats.manufacturabilityIssues++;
      }
    });

    // Estimate cut time (simplified)
    const baseTime = design.dimensions.width * design.dimensions.height * 0.001; // Base time
    stats.estimatedCutTime = baseTime * (1 + stats.complexityScore * 0.2);

    return stats;
  }, [design]);

  const getComplexityLevel = (score: number) => {
    if (score < 5) return { level: 'Basic', color: 'green' };
    if (score < 15) return { level: 'Intermediate', color: 'yellow' };
    return { level: 'Advanced', color: 'red' };
  };

  const complexity = getComplexityLevel(previewStats.complexityScore);

  return (
    <div className={cn('advanced-preview space-y-4', className)}>
      {/* Preview Controls */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-sm flex items-center gap-2">
            <Eye className="h-4 w-4" />
            Preview Controls
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {/* View Mode */}
          <div className="space-y-2">
            <Label className="text-xs">View Mode</Label>
            <div className="grid grid-cols-3 gap-1">
              {[
                { mode: '2d' as const, label: '2D' },
                { mode: '3d' as const, label: '3D' },
                { mode: 'exploded' as const, label: 'Exploded' },
              ].map(({ mode, label }) => (
                <Button
                  key={mode}
                  onClick={() => setViewMode(mode)}
                  size="sm"
                  variant={viewMode === mode ? 'default' : 'outline'}
                  className="text-xs"
                >
                  {label}
                </Button>
              ))}
            </div>
          </div>

          {/* Feature Toggles */}
          <div className="space-y-2">
            <Label className="text-xs">Show Features</Label>
            <div className="space-y-2">
              {[
                { key: 'hinges' as const, label: 'Hinges', icon: Settings, count: previewStats.hingeCount },
                { key: 'dividers' as const, label: 'Dividers', icon: Layers, count: previewStats.compartmentCount },
                { key: 'livingHinges' as const, label: 'Living Hinges', icon: Zap, count: previewStats.livingHingeCount },
                { key: 'geometry' as const, label: 'Complex Geometry', icon: Shapes, count: 0 },
                { key: 'assembly' as const, label: 'Assembly', icon: Puzzle, count: 0 },
              ].map(({ key, label, icon: Icon, count }) => (
                <div key={key} className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Switch
                      checked={showFeatures[key]}
                      onCheckedChange={(checked) =>
                        setShowFeatures(prev => ({ ...prev, [key]: checked }))
                      }
                      size="sm"
                    />
                    <Icon className="h-3 w-3" />
                    <span className="text-xs">{label}</span>
                  </div>
                  {count > 0 && (
                    <Badge variant="outline" className="text-xs">
                      {count}
                    </Badge>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Zoom Control */}
          <div className="space-y-2">
            <Label className="text-xs">Zoom: {zoom}%</Label>
            <div className="flex items-center gap-2">
              <Button
                onClick={() => setZoom(Math.max(25, zoom - 25))}
                size="sm"
                variant="outline"
                className="p-1"
              >
                <ZoomOut className="h-3 w-3" />
              </Button>
              <div className="flex-1">
                <Progress value={zoom} max={200} className="h-2" />
              </div>
              <Button
                onClick={() => setZoom(Math.min(200, zoom + 25))}
                size="sm"
                variant="outline"
                className="p-1"
              >
                <ZoomIn className="h-3 w-3" />
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Preview Statistics */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-sm">Design Analysis</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {/* Complexity */}
          <div className="flex items-center justify-between">
            <span className="text-xs text-gray-600">Complexity</span>
            <Badge
              variant={complexity.color === 'green' ? 'default' : complexity.color === 'yellow' ? 'secondary' : 'destructive'}
              className="text-xs"
            >
              {complexity.level}
            </Badge>
          </div>

          {/* Manufacturability */}
          <div className="flex items-center justify-between">
            <span className="text-xs text-gray-600">Manufacturability</span>
            <div className="flex items-center gap-1">
              {previewStats.manufacturabilityIssues === 0 ? (
                <CheckCircle className="h-3 w-3 text-green-600" />
              ) : (
                <AlertTriangle className="h-3 w-3 text-yellow-600" />
              )}
              <span className="text-xs">
                {previewStats.manufacturabilityIssues === 0
                  ? 'Good'
                  : `${previewStats.manufacturabilityIssues} issues`
                }
              </span>
            </div>
          </div>

          {/* Estimated Cut Time */}
          <div className="flex items-center justify-between">
            <span className="text-xs text-gray-600">Est. Cut Time</span>
            <div className="flex items-center gap-1">
              <Clock className="h-3 w-3" />
              <span className="text-xs">{previewStats.estimatedCutTime.toFixed(1)}min</span>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Feature-specific Preview */}
      <Card className="flex-1">
        <CardHeader className="pb-3">
          <CardTitle className="text-sm capitalize">
            {activeFeature === 'hinges' && 'Hinge Preview'}
            {activeFeature === 'dividers' && 'Divider Layout'}
            {activeFeature === 'living-hinges' && 'Living Hinge Analysis'}
            {activeFeature === 'geometry' && 'Complex Geometry'}
            {activeFeature === 'assembly' && 'Assembly Preview'}
            {!['hinges', 'dividers', 'living-hinges', 'geometry', 'assembly'].includes(activeFeature) && 'Design Overview'}
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="aspect-square bg-gray-50 dark:bg-gray-900 rounded-lg flex items-center justify-center relative overflow-hidden">
            {/* Preview Content */}
            {activeFeature === 'hinges' && (
              <HingePreview
                hinges={design.advancedFeatures.hinges || []}
                boxDimensions={design.dimensions}
                showFeatures={showFeatures}
                zoom={zoom}
              />
            )}

            {activeFeature === 'dividers' && (
              <DividerPreview
                dividerSystem={design.advancedFeatures.dividerSystem}
                boxDimensions={design.dimensions}
                showFeatures={showFeatures}
                zoom={zoom}
              />
            )}

            {activeFeature === 'living-hinges' && (
              <LivingHingePreview
                livingHinges={design.advancedFeatures.livingHinges || []}
                boxDimensions={design.dimensions}
                showFeatures={showFeatures}
                zoom={zoom}
              />
            )}

            {activeFeature === 'geometry' && (
              <GeometryPreview
                complexGeometry={design.advancedFeatures.complexGeometry}
                boxDimensions={design.dimensions}
                showFeatures={showFeatures}
                zoom={zoom}
              />
            )}

            {activeFeature === 'assembly' && (
              <AssemblyPreview
                assembly={design.advancedFeatures.multiPanelAssembly}
                boxDimensions={design.dimensions}
                showFeatures={showFeatures}
                zoom={zoom}
              />
            )}

            {!['hinges', 'dividers', 'living-hinges', 'geometry', 'assembly'].includes(activeFeature) && (
              <OverviewPreview
                design={design}
                showFeatures={showFeatures}
                zoom={zoom}
                viewMode={viewMode}
              />
            )}

            {/* Zoom indicator */}
            <div className="absolute top-2 right-2 text-xs text-gray-500 bg-white/80 dark:bg-gray-800/80 px-2 py-1 rounded">
              {zoom}%
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Active Feature Info */}
      {activeFeature !== 'overview' && (
        <Card>
          <CardContent className="p-3">
            <FeatureInfo activeFeature={activeFeature} design={design} />
          </CardContent>
        </Card>
      )}
    </div>
  );
}

// Feature-specific preview components
function HingePreview({ hinges, boxDimensions, showFeatures, zoom }: any) {
  if (!showFeatures.hinges || hinges.length === 0) {
    return (
      <div className="text-center text-gray-400">
        <Settings className="h-8 w-8 mx-auto mb-2" />
        <p className="text-xs">No hinges configured</p>
      </div>
    );
  }

  return (
    <svg
      viewBox={`0 0 ${boxDimensions.width} ${boxDimensions.height}`}
      className="w-full h-full"
      style={{ transform: `scale(${zoom / 100})` }}
    >
      {/* Box outline */}
      <rect
        x={0}
        y={0}
        width={boxDimensions.width}
        height={boxDimensions.height}
        fill="none"
        stroke="currentColor"
        strokeWidth={2}
        opacity={0.3}
      />

      {/* Hinges */}
      {hinges.map((hinge: any, index: number) => (
        <g key={index}>
          <rect
            x={10}
            y={10 + index * 30}
            width={hinge.length}
            height={8}
            fill="currentColor"
            fillOpacity={0.6}
            rx={2}
          />
          <text
            x={15}
            y={20 + index * 30}
            className="text-xs fill-current"
            fontSize="8"
          >
            {hinge.type} hinge
          </text>
        </g>
      ))}
    </svg>
  );
}

function DividerPreview({ dividerSystem, boxDimensions, showFeatures, zoom }: any) {
  if (!showFeatures.dividers || !dividerSystem) {
    return (
      <div className="text-center text-gray-400">
        <Layers className="h-8 w-8 mx-auto mb-2" />
        <p className="text-xs">No dividers configured</p>
      </div>
    );
  }

  return (
    <svg
      viewBox={`0 0 ${boxDimensions.width} ${boxDimensions.length}`}
      className="w-full h-full"
      style={{ transform: `scale(${zoom / 100})` }}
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

      {/* Grid dividers */}
      {dividerSystem.type === 'grid' && dividerSystem.gridConfig && (
        <>
          {/* Horizontal lines */}
          {Array.from({ length: dividerSystem.gridConfig.rows - 1 }).map((_, i) => {
            const y = ((i + 1) * boxDimensions.length) / dividerSystem.gridConfig.rows;
            return (
              <line
                key={`h-${i}`}
                x1={0}
                y1={y}
                x2={boxDimensions.width}
                y2={y}
                stroke="currentColor"
                strokeWidth={2}
                opacity={0.8}
              />
            );
          })}
          {/* Vertical lines */}
          {Array.from({ length: dividerSystem.gridConfig.columns - 1 }).map((_, i) => {
            const x = ((i + 1) * boxDimensions.width) / dividerSystem.gridConfig.columns;
            return (
              <line
                key={`v-${i}`}
                x1={x}
                y1={0}
                x2={x}
                y2={boxDimensions.length}
                stroke="currentColor"
                strokeWidth={2}
                opacity={0.8}
              />
            );
          })}
        </>
      )}

      {/* Custom compartments */}
      {dividerSystem.type === 'custom' && dividerSystem.customCompartments && (
        <>
          {dividerSystem.customCompartments.map((comp: any) => (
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
  );
}

function LivingHingePreview({ livingHinges, boxDimensions, showFeatures, zoom }: any) {
  if (!showFeatures.livingHinges || livingHinges.length === 0) {
    return (
      <div className="text-center text-gray-400">
        <Zap className="h-8 w-8 mx-auto mb-2" />
        <p className="text-xs">No living hinges configured</p>
      </div>
    );
  }

  return (
    <div className="w-full h-full flex flex-col items-center justify-center space-y-4">
      {livingHinges.slice(0, 3).map((hinge: any, index: number) => (
        <div key={index} className="w-full flex items-center justify-between text-xs">
          <span className="capitalize">{hinge.pattern} pattern</span>
          <div className="flex items-center gap-2">
            <div className="w-16 h-2 bg-gray-200 rounded overflow-hidden">
              <div
                className="h-full bg-blue-500"
                style={{ width: `${hinge.flexibility * 100}%` }}
              />
            </div>
            <span>{(hinge.flexibility * 100).toFixed(0)}%</span>
          </div>
        </div>
      ))}
      {livingHinges.length > 3 && (
        <p className="text-xs text-gray-500">+{livingHinges.length - 3} more</p>
      )}
    </div>
  );
}

function GeometryPreview({ complexGeometry, boxDimensions, showFeatures, zoom }: any) {
  if (!showFeatures.geometry || !complexGeometry) {
    return (
      <div className="text-center text-gray-400">
        <Shapes className="h-8 w-8 mx-auto mb-2" />
        <p className="text-xs">No complex geometry</p>
      </div>
    );
  }

  return (
    <svg
      viewBox={`0 0 ${boxDimensions.width} ${boxDimensions.height}`}
      className="w-full h-full"
      style={{ transform: `scale(${zoom / 100})` }}
    >
      {/* Curves */}
      {complexGeometry.curves?.map((curve: any, index: number) => (
        <path
          key={index}
          d={`M ${curve.controlPoints[0]?.x || 0} ${curve.controlPoints[0]?.y || 0} C ${curve.controlPoints[1]?.x || 0} ${curve.controlPoints[1]?.y || 0} ${curve.controlPoints[2]?.x || 0} ${curve.controlPoints[2]?.y || 0} ${curve.controlPoints[3]?.x || 0} ${curve.controlPoints[3]?.y || 0}`}
          stroke="currentColor"
          strokeWidth={2}
          fill="none"
          opacity={0.8}
        />
      ))}

      {/* Organic shapes */}
      {complexGeometry.organicShapes?.map((shape: any, index: number) => (
        <path
          key={`shape-${index}`}
          d={shape.pathData}
          stroke="currentColor"
          strokeWidth={1}
          fill="currentColor"
          fillOpacity={0.1}
        />
      ))}
    </svg>
  );
}

function AssemblyPreview({ assembly, boxDimensions, showFeatures, zoom }: any) {
  if (!showFeatures.assembly || !assembly) {
    return (
      <div className="text-center text-gray-400">
        <Puzzle className="h-8 w-8 mx-auto mb-2" />
        <p className="text-xs">No assembly configured</p>
      </div>
    );
  }

  return (
    <div className="w-full h-full flex flex-col items-center justify-center space-y-2 text-xs">
      <div className="grid grid-cols-2 gap-4 w-full">
        <div className="text-center">
          <p className="font-medium">{assembly.panels?.length || 0}</p>
          <p className="text-gray-500">Panels</p>
        </div>
        <div className="text-center">
          <p className="font-medium">{assembly.assemblySequence?.length || 0}</p>
          <p className="text-gray-500">Steps</p>
        </div>
      </div>
    </div>
  );
}

function OverviewPreview({ design, showFeatures, zoom, viewMode }: any) {
  return (
    <svg
      viewBox={`0 0 ${design.dimensions.width} ${design.dimensions.height}`}
      className="w-full h-full"
      style={{ transform: `scale(${zoom / 100})` }}
    >
      {/* Box outline */}
      <rect
        x={0}
        y={0}
        width={design.dimensions.width}
        height={design.dimensions.height}
        fill="none"
        stroke="currentColor"
        strokeWidth={2}
      />

      {/* Feature indicators */}
      {design.advancedFeatures.hinges && showFeatures.hinges && (
        <circle
          cx={20}
          cy={20}
          r={8}
          fill="blue"
          fillOpacity={0.6}
        />
      )}

      {design.advancedFeatures.dividerSystem && showFeatures.dividers && (
        <rect
          x={design.dimensions.width / 2 - 20}
          y={design.dimensions.height / 2 - 1}
          width={40}
          height={2}
          fill="green"
          fillOpacity={0.6}
        />
      )}

      {design.advancedFeatures.livingHinges && showFeatures.livingHinges && (
        <path
          d={`M ${design.dimensions.width - 40} 20 Q ${design.dimensions.width - 20} 30 ${design.dimensions.width - 40} 40`}
          stroke="orange"
          strokeWidth={3}
          fill="none"
          opacity={0.8}
        />
      )}
    </svg>
  );
}

function FeatureInfo({ activeFeature, design }: any) {
  const features = design.advancedFeatures;

  const info = {
    hinges: {
      icon: Settings,
      title: 'Hinge Configuration',
      count: features.hinges?.length || 0,
      description: 'Mechanical hinges for moving parts',
    },
    dividers: {
      icon: Layers,
      title: 'Divider System',
      count: features.dividerSystem?.customCompartments?.length || 0,
      description: 'Internal organization and compartments',
    },
    'living-hinges': {
      icon: Zap,
      title: 'Living Hinges',
      count: features.livingHinges?.length || 0,
      description: 'Flexible connections using material properties',
    },
    geometry: {
      icon: Shapes,
      title: 'Complex Geometry',
      count: (features.complexGeometry?.curves?.length || 0) + (features.complexGeometry?.organicShapes?.length || 0),
      description: 'Curved surfaces and organic shapes',
    },
    assembly: {
      icon: Puzzle,
      title: 'Multi-Panel Assembly',
      count: features.multiPanelAssembly?.panels?.length || 0,
      description: 'Complex multi-part assembly system',
    },
  };

  const currentInfo = info[activeFeature as keyof typeof info];

  if (!currentInfo) return null;

  const Icon = currentInfo.icon;

  return (
    <div className="flex items-center gap-3">
      <Icon className="h-4 w-4 text-blue-600" />
      <div className="flex-1">
        <h6 className="text-sm font-medium">{currentInfo.title}</h6>
        <p className="text-xs text-gray-600 dark:text-gray-400">
          {currentInfo.description}
        </p>
      </div>
      <Badge variant="outline" className="text-xs">
        {currentInfo.count} items
      </Badge>
    </div>
  );
}

export default AdvancedPreview;