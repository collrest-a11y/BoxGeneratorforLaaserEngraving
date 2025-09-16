'use client';

import React, { useState } from 'react';
import { BoxDesign, AdvancedBoxDesign, HingeConfiguration, DividerSystem, LivingHingeConfig } from '@/types';
import { useBoxDesigner } from '@/stores/box-designer-store';
import { useAccessibility, useFocusManagement, useReducedMotion } from '@/hooks/use-accessibility';
import { cn } from '@/lib/utils';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Button } from '@/components/ui/button';
import { HingeControls } from './controls/HingeControls';
import { DividerSystemControls } from './controls/DividerSystemControls';
import { LivingHingeControls } from './controls/LivingHingeControls';
import { ComplexGeometryControls } from './controls/ComplexGeometryControls';
import { MultiPanelAssemblyControls } from './controls/MultiPanelAssemblyControls';
import { AdvancedPreview } from './preview/AdvancedPreview';
import { ChevronDown, ChevronRight, Settings, Layers, Zap, Shapes, Puzzle } from 'lucide-react';

interface AdvancedBoxDesignerProps {
  className?: string;
  baseDesign: BoxDesign;
  onDesignChange?: (design: AdvancedBoxDesign) => void;
  onExport?: (design: AdvancedBoxDesign) => void;
}

export function AdvancedBoxDesigner({
  className,
  baseDesign,
  onDesignChange,
  onExport,
}: AdvancedBoxDesignerProps) {
  const [isExpanded, setIsExpanded] = useState(false);
  const [activeTab, setActiveTab] = useState('hinges');
  const [advancedFeatures, setAdvancedFeatures] = useState<AdvancedBoxDesign['advancedFeatures']>({});

  // Accessibility hooks
  const { announce, addSkipLink } = useAccessibility();
  const { containerRef } = useFocusManagement();
  const prefersReducedMotion = useReducedMotion();

  // Create advanced design object
  const advancedDesign: AdvancedBoxDesign = {
    ...baseDesign,
    advancedFeatures,
  };

  React.useEffect(() => {
    if (onDesignChange) {
      onDesignChange(advancedDesign);
    }
  }, [baseDesign, advancedFeatures, onDesignChange]);

  // Setup skip links on mount
  React.useEffect(() => {
    const cleanup = addSkipLink('advanced-features', 'Skip to advanced features');
    return cleanup;
  }, [addSkipLink]);

  const toggleAdvancedMode = () => {
    const newExpanded = !isExpanded;
    setIsExpanded(newExpanded);
    announce(
      newExpanded
        ? 'Advanced features panel opened. Use tab to navigate through the controls.'
        : 'Advanced features panel closed.',
      'polite'
    );
  };

  const handleHingeChange = (hinges: HingeConfiguration[]) => {
    setAdvancedFeatures(prev => ({
      ...prev,
      hinges,
    }));
    announce('Hinge configuration updated', 'polite');
  };

  const handleDividerSystemChange = (dividerSystem: DividerSystem) => {
    setAdvancedFeatures(prev => ({
      ...prev,
      dividerSystem,
    }));
    announce('Divider system configuration updated', 'polite');
  };

  const handleLivingHingeChange = (livingHinges: LivingHingeConfig[]) => {
    setAdvancedFeatures(prev => ({
      ...prev,
      livingHinges,
    }));
    announce('Living hinge configuration updated', 'polite');
  };

  const handleExport = () => {
    if (onExport) {
      onExport(advancedDesign);
      announce('Advanced box design exported successfully', 'polite');
    }
  };

  const tabItems = [
    {
      id: 'hinges',
      label: 'Hinges',
      icon: Settings,
      description: 'Configure piano, butt, and living hinges',
    },
    {
      id: 'dividers',
      label: 'Dividers',
      icon: Layers,
      description: 'Design internal organization systems',
    },
    {
      id: 'living-hinges',
      label: 'Living Hinges',
      icon: Zap,
      description: 'Create flexible connections with stress analysis',
    },
    {
      id: 'geometry',
      label: 'Complex Geometry',
      icon: Shapes,
      description: 'Design curves and organic shapes',
    },
    {
      id: 'assembly',
      label: 'Multi-Panel Assembly',
      icon: Puzzle,
      description: 'Configure complex multi-part assemblies',
    },
  ];

  return (
    <div
      ref={containerRef}
      className={cn('advanced-box-designer w-full', className)}
      role="region"
      aria-label="Advanced Box Designer"
    >
      {/* Progressive disclosure trigger */}
      <div className="mb-6">
        <Button
          onClick={toggleAdvancedMode}
          variant="outline"
          className="w-full justify-start p-4 h-auto text-left"
          aria-expanded={isExpanded}
          aria-controls="advanced-features"
        >
          <div className="flex items-center justify-between w-full">
            <div className="flex items-center gap-3">
              {isExpanded ? (
                <ChevronDown className="h-5 w-5 text-blue-600" aria-hidden="true" />
              ) : (
                <ChevronRight className="h-5 w-5 text-gray-400" aria-hidden="true" />
              )}
              <div>
                <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100">
                  Advanced Features
                </h3>
                <p className="text-sm text-gray-600 dark:text-gray-400">
                  Professional-grade mechanical features for complex designs
                </p>
              </div>
            </div>
            <div className="text-sm text-gray-500 dark:text-gray-400">
              {isExpanded ? 'Hide' : 'Show'}
            </div>
          </div>
        </Button>
      </div>

      {/* Advanced features panel */}
      {isExpanded && (
        <div
          id="advanced-features"
          className={cn(
            'transition-all duration-300 ease-in-out',
            prefersReducedMotion && 'transition-none'
          )}
        >
          <div className="grid gap-6 lg:grid-cols-3 xl:grid-cols-4">
            {/* Advanced Controls */}
            <div className="lg:col-span-2 xl:col-span-3">
              <Tabs
                value={activeTab}
                onValueChange={setActiveTab}
                className="w-full"
                aria-label="Advanced feature configuration tabs"
              >
                <TabsList className="grid grid-cols-5 w-full mb-6">
                  {tabItems.map((tab) => {
                    const IconComponent = tab.icon;
                    return (
                      <TabsTrigger
                        key={tab.id}
                        value={tab.id}
                        className="flex flex-col items-center gap-1 p-3 text-xs"
                        aria-describedby={`${tab.id}-description`}
                      >
                        <IconComponent className="h-4 w-4" aria-hidden="true" />
                        <span>{tab.label}</span>
                        <span id={`${tab.id}-description`} className="sr-only">
                          {tab.description}
                        </span>
                      </TabsTrigger>
                    );
                  })}
                </TabsList>

                <TabsContent value="hinges" className="space-y-6">
                  <div>
                    <h4 className="text-lg font-semibold mb-3 text-gray-800 dark:text-gray-200">
                      Hinge Configuration
                    </h4>
                    <p className="text-sm text-gray-600 dark:text-gray-400 mb-4">
                      Configure piano, butt, and invisible hinges with precise mechanical specifications.
                    </p>
                    <HingeControls
                      hinges={advancedFeatures.hinges || []}
                      onChange={handleHingeChange}
                      boxDimensions={baseDesign.dimensions}
                      material={baseDesign.material}
                    />
                  </div>
                </TabsContent>

                <TabsContent value="dividers" className="space-y-6">
                  <div>
                    <h4 className="text-lg font-semibold mb-3 text-gray-800 dark:text-gray-200">
                      Divider System
                    </h4>
                    <p className="text-sm text-gray-600 dark:text-gray-400 mb-4">
                      Design internal organization with grid layouts and custom compartments.
                    </p>
                    <DividerSystemControls
                      dividerSystem={advancedFeatures.dividerSystem}
                      onChange={handleDividerSystemChange}
                      boxDimensions={baseDesign.dimensions}
                      material={baseDesign.material}
                    />
                  </div>
                </TabsContent>

                <TabsContent value="living-hinges" className="space-y-6">
                  <div>
                    <h4 className="text-lg font-semibold mb-3 text-gray-800 dark:text-gray-200">
                      Living Hinges
                    </h4>
                    <p className="text-sm text-gray-600 dark:text-gray-400 mb-4">
                      Create flexible connections with stress analysis and pattern optimization.
                    </p>
                    <LivingHingeControls
                      livingHinges={advancedFeatures.livingHinges || []}
                      onChange={handleLivingHingeChange}
                      boxDimensions={baseDesign.dimensions}
                      material={baseDesign.material}
                    />
                  </div>
                </TabsContent>

                <TabsContent value="geometry" className="space-y-6">
                  <div>
                    <h4 className="text-lg font-semibold mb-3 text-gray-800 dark:text-gray-200">
                      Complex Geometry
                    </h4>
                    <p className="text-sm text-gray-600 dark:text-gray-400 mb-4">
                      Design curved surfaces and organic shapes with laser-cutting compatibility.
                    </p>
                    <ComplexGeometryControls
                      complexGeometry={advancedFeatures.complexGeometry}
                      onChange={(complexGeometry) =>
                        setAdvancedFeatures(prev => ({ ...prev, complexGeometry }))
                      }
                      boxDimensions={baseDesign.dimensions}
                    />
                  </div>
                </TabsContent>

                <TabsContent value="assembly" className="space-y-6">
                  <div>
                    <h4 className="text-lg font-semibold mb-3 text-gray-800 dark:text-gray-200">
                      Multi-Panel Assembly
                    </h4>
                    <p className="text-sm text-gray-600 dark:text-gray-400 mb-4">
                      Configure complex assemblies with automated instruction generation.
                    </p>
                    <MultiPanelAssemblyControls
                      assembly={advancedFeatures.multiPanelAssembly}
                      onChange={(multiPanelAssembly) =>
                        setAdvancedFeatures(prev => ({ ...prev, multiPanelAssembly }))
                      }
                      baseDesign={baseDesign}
                    />
                  </div>
                </TabsContent>
              </Tabs>
            </div>

            {/* Advanced Preview Panel */}
            <aside className="lg:col-span-1 xl:col-span-1">
              <div className="sticky top-4">
                <h4 className="text-lg font-semibold mb-3 text-gray-800 dark:text-gray-200">
                  Advanced Preview
                </h4>
                <AdvancedPreview
                  design={advancedDesign}
                  activeFeature={activeTab}
                  className="w-full"
                />
              </div>
            </aside>
          </div>

          {/* Advanced Actions */}
          <div className="mt-8 pt-6 border-t border-gray-200 dark:border-gray-700">
            <div className="flex flex-col sm:flex-row justify-between items-center gap-4">
              <div className="text-sm text-gray-600 dark:text-gray-400">
                Advanced features enabled. Design complexity: {getComplexityLevel(advancedFeatures)}
              </div>

              <Button
                onClick={handleExport}
                className="w-full sm:w-auto px-6 py-2"
                disabled={!hasValidAdvancedFeatures(advancedFeatures)}
                aria-describedby="advanced-export-help"
              >
                Export Advanced Design
              </Button>
              <p id="advanced-export-help" className="sr-only">
                Export your advanced box design with all configured features as SVG for laser cutting
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// Utility functions
function getComplexityLevel(features: AdvancedBoxDesign['advancedFeatures']): string {
  let complexity = 0;

  if (features.hinges?.length) complexity += features.hinges.length;
  if (features.dividerSystem) complexity += 1;
  if (features.livingHinges?.length) complexity += features.livingHinges.length * 2;
  if (features.complexGeometry) complexity += 2;
  if (features.multiPanelAssembly) complexity += 3;

  if (complexity === 0) return 'None';
  if (complexity <= 2) return 'Basic';
  if (complexity <= 5) return 'Intermediate';
  return 'Advanced';
}

function hasValidAdvancedFeatures(features: AdvancedBoxDesign['advancedFeatures']): boolean {
  return !!(
    features.hinges?.length ||
    features.dividerSystem ||
    features.livingHinges?.length ||
    features.complexGeometry ||
    features.multiPanelAssembly
  );
}

export default AdvancedBoxDesigner;