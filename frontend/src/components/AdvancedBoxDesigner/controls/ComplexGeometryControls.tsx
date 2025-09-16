'use client';

import React, { useState, useCallback, useRef } from 'react';
import {
  ComplexGeometry,
  BezierCurve,
  OrganicShape,
  InterlockingSystem,
  ArtisticElement,
  BoxDimensions,
} from '@/types';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Slider } from '@/components/ui/slider';
import { Switch } from '@/components/ui/switch';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Shapes,
  Bezier,
  Palette,
  Puzzle,
  Plus,
  Trash2,
  Upload,
  Download,
  AlertTriangle,
  Spline,
  Circle,
  Square,
} from 'lucide-react';
import { cn } from '@/lib/utils';

interface ComplexGeometryControlsProps {
  complexGeometry?: ComplexGeometry;
  onChange: (geometry: ComplexGeometry) => void;
  boxDimensions: BoxDimensions;
  className?: string;
}

export function ComplexGeometryControls({
  complexGeometry,
  onChange,
  boxDimensions,
  className,
}: ComplexGeometryControlsProps) {
  const [activeTab, setActiveTab] = useState('curves');
  const [selectedElement, setSelectedElement] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const geometry: ComplexGeometry = complexGeometry || {
    curves: [],
    organicShapes: [],
    interlockingSystems: [],
    artisticElements: [],
  };

  const updateGeometry = useCallback((updates: Partial<ComplexGeometry>) => {
    const updated = { ...geometry, ...updates };
    onChange(updated);
  }, [geometry, onChange]);

  // Bezier Curve Functions
  const addBezierCurve = useCallback(() => {
    const newCurve: BezierCurve = {
      id: `curve-${Date.now()}`,
      controlPoints: [
        { x: 10, y: 10 },
        { x: boxDimensions.width * 0.3, y: boxDimensions.length * 0.3 },
        { x: boxDimensions.width * 0.7, y: boxDimensions.length * 0.7 },
        { x: boxDimensions.width - 10, y: boxDimensions.length - 10 },
      ],
      segments: 20,
      developable: true,
    };

    updateGeometry({
      curves: [...geometry.curves, newCurve],
    });
  }, [geometry.curves, updateGeometry, boxDimensions]);

  const updateBezierCurve = useCallback((id: string, updates: Partial<BezierCurve>) => {
    updateGeometry({
      curves: geometry.curves.map(curve =>
        curve.id === id ? { ...curve, ...updates } : curve
      ),
    });
  }, [geometry.curves, updateGeometry]);

  const removeBezierCurve = useCallback((id: string) => {
    updateGeometry({
      curves: geometry.curves.filter(curve => curve.id !== id),
    });
  }, [geometry.curves, updateGeometry]);

  // Organic Shape Functions
  const addOrganicShape = useCallback(() => {
    const newShape: OrganicShape = {
      id: `shape-${Date.now()}`,
      shapeType: 'parametric',
      parameters: {
        roughness: 0.1,
        complexity: 0.5,
        symmetry: 0.8,
      },
      pathData: generateParametricShape(boxDimensions, {
        roughness: 0.1,
        complexity: 0.5,
        symmetry: 0.8,
      }),
      manufacturabilityCheck: {
        isValid: true,
        minRadius: 2.0,
        warnings: [],
      },
    };

    updateGeometry({
      organicShapes: [...geometry.organicShapes, newShape],
    });
  }, [geometry.organicShapes, updateGeometry, boxDimensions]);

  const updateOrganicShape = useCallback((id: string, updates: Partial<OrganicShape>) => {
    const updatedShapes = geometry.organicShapes.map(shape => {
      if (shape.id === id) {
        const updated = { ...shape, ...updates };
        // Regenerate path if parameters changed
        if (updates.parameters && updated.shapeType === 'parametric') {
          updated.pathData = generateParametricShape(boxDimensions, updated.parameters!);
          updated.manufacturabilityCheck = checkManufacturability(updated.pathData);
        }
        return updated;
      }
      return shape;
    });

    updateGeometry({ organicShapes: updatedShapes });
  }, [geometry.organicShapes, updateGeometry, boxDimensions]);

  const removeOrganicShape = useCallback((id: string) => {
    updateGeometry({
      organicShapes: geometry.organicShapes.filter(shape => shape.id !== id),
    });
  }, [geometry.organicShapes, updateGeometry]);

  // Artistic Element Functions
  const addArtisticElement = useCallback(() => {
    const newElement: ArtisticElement = {
      id: `art-${Date.now()}`,
      type: 'pattern',
      pathData: generatePatternElement(boxDimensions, 'geometric'),
      structural: false,
      layer: 'overlay',
    };

    updateGeometry({
      artisticElements: [...geometry.artisticElements, newElement],
    });
  }, [geometry.artisticElements, updateGeometry, boxDimensions]);

  const updateArtisticElement = useCallback((id: string, updates: Partial<ArtisticElement>) => {
    updateGeometry({
      artisticElements: geometry.artisticElements.map(element =>
        element.id === id ? { ...element, ...updates } : element
      ),
    });
  }, [geometry.artisticElements, updateGeometry]);

  const removeArtisticElement = useCallback((id: string) => {
    updateGeometry({
      artisticElements: geometry.artisticElements.filter(element => element.id !== id),
    });
  }, [geometry.artisticElements, updateGeometry]);

  const handleFileImport = useCallback((event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (e) => {
      const content = e.target?.result as string;
      if (file.name.endsWith('.svg')) {
        // Import SVG as organic shape
        const newShape: OrganicShape = {
          id: `imported-${Date.now()}`,
          shapeType: 'imported',
          pathData: extractPathFromSVG(content),
          manufacturabilityCheck: checkManufacturability(extractPathFromSVG(content)),
        };
        updateGeometry({
          organicShapes: [...geometry.organicShapes, newShape],
        });
      }
    };
    reader.readAsText(file);
  }, [geometry.organicShapes, updateGeometry]);

  const totalComplexity = geometry.curves.length * 2 +
    geometry.organicShapes.length * 3 +
    geometry.artisticElements.length * 1 +
    geometry.interlockingSystems.length * 5;

  return (
    <div className={cn('complex-geometry-controls space-y-6', className)}>
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h5 className="text-md font-medium text-gray-900 dark:text-gray-100">
            Complex Geometry
          </h5>
          <p className="text-sm text-gray-600 dark:text-gray-400">
            Design curved surfaces and organic shapes with laser-cutting compatibility
          </p>
        </div>
        <Badge variant={totalComplexity > 10 ? 'destructive' : totalComplexity > 5 ? 'secondary' : 'default'}>
          Complexity: {totalComplexity}
        </Badge>
      </div>

      {/* Complexity Warning */}
      {totalComplexity > 10 && (
        <Card className="border-yellow-200 bg-yellow-50 dark:bg-yellow-900/20">
          <CardContent className="p-4">
            <div className="flex items-start gap-2">
              <AlertTriangle className="h-4 w-4 text-yellow-600 mt-0.5" />
              <div>
                <p className="text-sm font-medium text-yellow-800 dark:text-yellow-200">
                  High Complexity Design
                </p>
                <p className="text-xs text-yellow-700 dark:text-yellow-300 mt-1">
                  Complex geometries may require specialized laser settings and multiple passes.
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
        <TabsList className="grid w-full grid-cols-4">
          <TabsTrigger value="curves" className="flex items-center gap-2">
            <Bezier className="h-4 w-4" />
            Curves ({geometry.curves.length})
          </TabsTrigger>
          <TabsTrigger value="organic" className="flex items-center gap-2">
            <Circle className="h-4 w-4" />
            Organic ({geometry.organicShapes.length})
          </TabsTrigger>
          <TabsTrigger value="artistic" className="flex items-center gap-2">
            <Palette className="h-4 w-4" />
            Artistic ({geometry.artisticElements.length})
          </TabsTrigger>
          <TabsTrigger value="interlocking" className="flex items-center gap-2">
            <Puzzle className="h-4 w-4" />
            Interlocking ({geometry.interlockingSystems.length})
          </TabsTrigger>
        </TabsList>

        {/* Bezier Curves */}
        <TabsContent value="curves" className="space-y-4">
          <div className="flex items-center justify-between">
            <h6 className="text-sm font-medium">Bezier Curves</h6>
            <Button onClick={addBezierCurve} size="sm" className="flex items-center gap-2">
              <Plus className="h-4 w-4" />
              Add Curve
            </Button>
          </div>

          {geometry.curves.length === 0 ? (
            <Card className="border-dashed">
              <CardContent className="flex flex-col items-center justify-center py-8 text-center">
                <Spline className="h-12 w-12 text-gray-400 mb-4" />
                <p className="text-sm text-gray-600 dark:text-gray-400 mb-4">
                  No curves defined. Create smooth curves for elegant designs.
                </p>
                <Button onClick={addBezierCurve} variant="outline" size="sm">
                  Add Your First Curve
                </Button>
              </CardContent>
            </Card>
          ) : (
            <div className="space-y-3">
              {geometry.curves.map((curve, index) => (
                <Card key={curve.id}>
                  <CardHeader className="pb-3">
                    <div className="flex items-center justify-between">
                      <CardTitle className="text-sm">
                        Curve #{index + 1}
                      </CardTitle>
                      <div className="flex items-center gap-2">
                        <Badge variant={curve.developable ? 'default' : 'destructive'}>
                          {curve.developable ? 'Developable' : 'Non-developable'}
                        </Badge>
                        <Button
                          onClick={() => removeBezierCurve(curve.id)}
                          size="sm"
                          variant="ghost"
                          className="text-red-600"
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>
                  </CardHeader>

                  <CardContent className="space-y-4">
                    <div className="grid grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <Label>Segments</Label>
                        <Slider
                          value={[curve.segments]}
                          onValueChange={([value]) =>
                            updateBezierCurve(curve.id, { segments: value })
                          }
                          min={5}
                          max={50}
                          step={1}
                        />
                        <div className="flex justify-between text-xs text-gray-500">
                          <span>5</span>
                          <span>{curve.segments}</span>
                          <span>50</span>
                        </div>
                      </div>

                      <div className="space-y-2">
                        <div className="flex items-center justify-between">
                          <Label>Developable Surface</Label>
                          <Switch
                            checked={curve.developable}
                            onCheckedChange={(checked) =>
                              updateBezierCurve(curve.id, { developable: checked })
                            }
                          />
                        </div>
                        <p className="text-xs text-gray-500">
                          Can be flattened for laser cutting
                        </p>
                      </div>
                    </div>

                    <CurvePreview
                      curve={curve}
                      boxDimensions={boxDimensions}
                      className="w-full h-24"
                    />
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>

        {/* Organic Shapes */}
        <TabsContent value="organic" className="space-y-4">
          <div className="flex items-center justify-between">
            <h6 className="text-sm font-medium">Organic Shapes</h6>
            <div className="flex items-center gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept=".svg,.dxf"
                onChange={handleFileImport}
                className="hidden"
              />
              <Button
                onClick={() => fileInputRef.current?.click()}
                size="sm"
                variant="outline"
                className="flex items-center gap-2"
              >
                <Upload className="h-4 w-4" />
                Import
              </Button>
              <Button onClick={addOrganicShape} size="sm" className="flex items-center gap-2">
                <Plus className="h-4 w-4" />
                Add Shape
              </Button>
            </div>
          </div>

          {geometry.organicShapes.length === 0 ? (
            <Card className="border-dashed">
              <CardContent className="flex flex-col items-center justify-center py-8 text-center">
                <Circle className="h-12 w-12 text-gray-400 mb-4" />
                <p className="text-sm text-gray-600 dark:text-gray-400 mb-4">
                  No organic shapes defined. Create flowing, natural forms.
                </p>
                <div className="flex items-center gap-2">
                  <Button onClick={addOrganicShape} variant="outline" size="sm">
                    Generate Shape
                  </Button>
                  <Button
                    onClick={() => fileInputRef.current?.click()}
                    variant="outline"
                    size="sm"
                  >
                    Import SVG
                  </Button>
                </div>
              </CardContent>
            </Card>
          ) : (
            <div className="space-y-3">
              {geometry.organicShapes.map((shape, index) => (
                <Card key={shape.id}>
                  <CardHeader className="pb-3">
                    <div className="flex items-center justify-between">
                      <CardTitle className="text-sm capitalize">
                        {shape.shapeType} Shape #{index + 1}
                      </CardTitle>
                      <div className="flex items-center gap-2">
                        <Badge variant={shape.manufacturabilityCheck.isValid ? 'default' : 'destructive'}>
                          {shape.manufacturabilityCheck.isValid ? 'Valid' : 'Issues'}
                        </Badge>
                        <Button
                          onClick={() => removeOrganicShape(shape.id)}
                          size="sm"
                          variant="ghost"
                          className="text-red-600"
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>

                    {shape.manufacturabilityCheck.warnings.length > 0 && (
                      <div className="text-xs text-yellow-600">
                        ⚠ {shape.manufacturabilityCheck.warnings.join(', ')}
                      </div>
                    )}
                  </CardHeader>

                  {shape.shapeType === 'parametric' && shape.parameters && (
                    <CardContent className="space-y-4">
                      <div className="grid grid-cols-3 gap-4">
                        <div className="space-y-2">
                          <Label>Roughness</Label>
                          <Slider
                            value={[shape.parameters.roughness * 100]}
                            onValueChange={([value]) =>
                              updateOrganicShape(shape.id, {
                                parameters: { ...shape.parameters!, roughness: value / 100 }
                              })
                            }
                            max={100}
                          />
                        </div>
                        <div className="space-y-2">
                          <Label>Complexity</Label>
                          <Slider
                            value={[shape.parameters.complexity * 100]}
                            onValueChange={([value]) =>
                              updateOrganicShape(shape.id, {
                                parameters: { ...shape.parameters!, complexity: value / 100 }
                              })
                            }
                            max={100}
                          />
                        </div>
                        <div className="space-y-2">
                          <Label>Symmetry</Label>
                          <Slider
                            value={[shape.parameters.symmetry * 100]}
                            onValueChange={([value]) =>
                              updateOrganicShape(shape.id, {
                                parameters: { ...shape.parameters!, symmetry: value / 100 }
                              })
                            }
                            max={100}
                          />
                        </div>
                      </div>
                    </CardContent>
                  )}
                </Card>
              ))}
            </div>
          )}
        </TabsContent>

        {/* Artistic Elements */}
        <TabsContent value="artistic" className="space-y-4">
          <div className="flex items-center justify-between">
            <h6 className="text-sm font-medium">Artistic Elements</h6>
            <Button onClick={addArtisticElement} size="sm" className="flex items-center gap-2">
              <Plus className="h-4 w-4" />
              Add Element
            </Button>
          </div>

          {geometry.artisticElements.length === 0 ? (
            <Card className="border-dashed">
              <CardContent className="flex flex-col items-center justify-center py-8 text-center">
                <Palette className="h-12 w-12 text-gray-400 mb-4" />
                <p className="text-sm text-gray-600 dark:text-gray-400 mb-4">
                  No artistic elements defined. Add decorative patterns and designs.
                </p>
                <Button onClick={addArtisticElement} variant="outline" size="sm">
                  Add Artistic Element
                </Button>
              </CardContent>
            </Card>
          ) : (
            <div className="space-y-3">
              {geometry.artisticElements.map((element, index) => (
                <Card key={element.id}>
                  <CardHeader className="pb-3">
                    <div className="flex items-center justify-between">
                      <CardTitle className="text-sm capitalize">
                        {element.type} #{index + 1}
                      </CardTitle>
                      <div className="flex items-center gap-2">
                        <Badge variant={element.structural ? 'destructive' : 'secondary'}>
                          {element.structural ? 'Structural' : 'Decorative'}
                        </Badge>
                        <Button
                          onClick={() => removeArtisticElement(element.id)}
                          size="sm"
                          variant="ghost"
                          className="text-red-600"
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>
                  </CardHeader>

                  <CardContent className="space-y-4">
                    <div className="grid grid-cols-3 gap-4">
                      <div className="space-y-2">
                        <Label>Type</Label>
                        <Select
                          value={element.type}
                          onValueChange={(value: ArtisticElement['type']) =>
                            updateArtisticElement(element.id, { type: value })
                          }
                        >
                          <SelectTrigger>
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="pattern">Pattern</SelectItem>
                            <SelectItem value="filigree">Filigree</SelectItem>
                            <SelectItem value="cutout">Cutout</SelectItem>
                            <SelectItem value="inlay">Inlay</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>

                      <div className="space-y-2">
                        <Label>Layer</Label>
                        <Select
                          value={element.layer}
                          onValueChange={(value: ArtisticElement['layer']) =>
                            updateArtisticElement(element.id, { layer: value })
                          }
                        >
                          <SelectTrigger>
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="background">Background</SelectItem>
                            <SelectItem value="foreground">Foreground</SelectItem>
                            <SelectItem value="overlay">Overlay</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>

                      <div className="space-y-2">
                        <div className="flex items-center justify-between">
                          <Label>Structural</Label>
                          <Switch
                            checked={element.structural}
                            onCheckedChange={(checked) =>
                              updateArtisticElement(element.id, { structural: checked })
                            }
                          />
                        </div>
                        <p className="text-xs text-gray-500">
                          Affects box strength
                        </p>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>

        {/* Interlocking Systems */}
        <TabsContent value="interlocking" className="space-y-4">
          <div className="text-center py-8">
            <Puzzle className="h-16 w-16 text-gray-400 mx-auto mb-4" />
            <h6 className="text-lg font-medium mb-2">Interlocking Systems</h6>
            <p className="text-sm text-gray-600 dark:text-gray-400 mb-4">
              Complex multi-part assemblies with automatic part generation
            </p>
            <Badge variant="outline">Coming Soon</Badge>
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}

// Curve preview component
function CurvePreview({
  curve,
  boxDimensions,
  className,
}: {
  curve: BezierCurve;
  boxDimensions: BoxDimensions;
  className?: string;
}) {
  const pathData = generateBezierPath(curve.controlPoints, curve.segments);

  return (
    <div className={cn('border rounded bg-gray-50 dark:bg-gray-900', className)}>
      <svg
        viewBox={`0 0 ${boxDimensions.width} ${boxDimensions.length}`}
        className="w-full h-full"
      >
        <path
          d={pathData}
          stroke="currentColor"
          strokeWidth="2"
          fill="none"
          opacity={0.8}
        />
        {curve.controlPoints.map((point, i) => (
          <circle
            key={i}
            cx={point.x}
            cy={point.y}
            r="3"
            fill="currentColor"
            opacity={0.6}
          />
        ))}
      </svg>
    </div>
  );
}

// Utility functions
function generateBezierPath(points: Array<{ x: number; y: number }>, segments: number): string {
  if (points.length < 2) return '';

  let path = `M ${points[0].x} ${points[0].y}`;

  if (points.length === 2) {
    path += ` L ${points[1].x} ${points[1].y}`;
  } else if (points.length === 3) {
    path += ` Q ${points[1].x} ${points[1].y} ${points[2].x} ${points[2].y}`;
  } else if (points.length >= 4) {
    path += ` C ${points[1].x} ${points[1].y} ${points[2].x} ${points[2].y} ${points[3].x} ${points[3].y}`;
  }

  return path;
}

function generateParametricShape(
  dimensions: BoxDimensions,
  parameters: { [key: string]: number }
): string {
  const { roughness = 0.1, complexity = 0.5, symmetry = 0.8 } = parameters;
  const centerX = dimensions.width / 2;
  const centerY = dimensions.length / 2;
  const radiusX = dimensions.width * 0.3;
  const radiusY = dimensions.length * 0.3;

  let path = '';
  const points = Math.floor(6 + complexity * 20);

  for (let i = 0; i <= points; i++) {
    const angle = (i / points) * 2 * Math.PI;
    const noise = (Math.random() - 0.5) * roughness * 20;
    const symNoise = symmetry > 0.5 ? Math.sin(angle * 4) * (1 - symmetry) * 10 : noise;

    const x = centerX + (radiusX + symNoise) * Math.cos(angle);
    const y = centerY + (radiusY + symNoise) * Math.sin(angle);

    if (i === 0) {
      path += `M ${x} ${y}`;
    } else {
      path += ` L ${x} ${y}`;
    }
  }

  path += ' Z';
  return path;
}

function generatePatternElement(
  dimensions: BoxDimensions,
  patternType: string
): string {
  const centerX = dimensions.width / 2;
  const centerY = dimensions.length / 2;

  if (patternType === 'geometric') {
    // Simple geometric pattern
    return `M ${centerX - 20} ${centerY - 20} L ${centerX + 20} ${centerY - 20} L ${centerX + 20} ${centerY + 20} L ${centerX - 20} ${centerY + 20} Z`;
  }

  return '';
}

function checkManufacturability(pathData: string): {
  isValid: boolean;
  minRadius: number;
  warnings: string[];
} {
  const warnings: string[] = [];
  let minRadius = 5.0; // Minimum safe radius for laser cutting

  // Simple analysis - in a real implementation, this would parse the path data
  if (pathData.includes('C') || pathData.includes('Q')) {
    // Has curves - check for tight radii
    minRadius = 2.0;
    warnings.push('Curved paths detected - verify minimum radius');
  }

  if (pathData.length > 1000) {
    warnings.push('Complex path - may require slower cutting speed');
  }

  return {
    isValid: warnings.length === 0,
    minRadius,
    warnings,
  };
}

function extractPathFromSVG(svgContent: string): string {
  // Simple SVG path extraction - in a real implementation, use a proper SVG parser
  const pathMatch = svgContent.match(/<path[^>]*d="([^"]*)"[^>]*>/);
  return pathMatch ? pathMatch[1] : '';
}

export default ComplexGeometryControls;