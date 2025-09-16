'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { Calculator, Settings, ChevronLeft, ChevronRight, Maximize2, Minimize2 } from 'lucide-react';
import {
  LaserMaterial,
  MaterialPreset,
  LaserCalculationResult,
  LaserCalculationRequest,
  LaserParameters
} from '@/types';
import { MaterialSelector } from './MaterialSelector';
import { ParameterControls } from './ParameterControls';
import { CalculationDisplay } from './CalculationDisplay';
import { RecommendationsPanel } from './RecommendationsPanel';
import { PresetManager } from './PresetManager';
import { ExportControls } from './ExportControls';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import { debounce } from 'lodash';

interface LaserCalculatorProps {
  className?: string;
  onCalculationComplete?: (result: LaserCalculationResult) => void;
  onMaterialChange?: (material: LaserMaterial) => void;
  initialMaterial?: LaserMaterial;
  initialThickness?: number;
}

interface CalculatorState {
  selectedMaterial?: LaserMaterial;
  thickness: number;
  operation: 'cut' | 'engrave';
  engraveDepth: number;
  quality: LaserParameters['quality'];
  calculationResult?: LaserCalculationResult;
  isCalculating: boolean;
}

// Mock data - in real implementation, this would come from API
const MOCK_MATERIALS: LaserMaterial[] = [
  {
    id: '1',
    name: 'Birch Plywood 3mm',
    type: 'wood',
    category: 'wood',
    thickness: 3,
    kerfCompensation: 0.08,
    color: '#D2B48C',
    properties: {
      density: 650,
      meltingPoint: 300,
      thermalConductivity: 0.16,
      absorptionCoefficient: 0.85,
    },
    cuttingParameters: [
      {
        thicknessMin: 2,
        thicknessMax: 4,
        power: 65,
        speed: 800,
        passes: 1,
        kerfWidth: 0.08,
        quality: 'standard',
      },
    ],
    engravingParameters: [
      {
        thicknessMin: 2,
        thicknessMax: 4,
        power: 25,
        speed: 1200,
        passes: 1,
        kerfWidth: 0.02,
        quality: 'standard',
      },
    ],
    validated: true,
    userAdded: false,
  },
  // Add more materials...
];

const MOCK_PRESETS: MaterialPreset[] = [
  {
    id: '1',
    name: 'Standard Plywood Cut',
    description: 'Reliable settings for 3mm plywood',
    material: MOCK_MATERIALS[0],
    defaultThickness: 3,
    tags: ['wood', 'standard', 'reliable'],
    createdBy: 'system',
    public: true,
    usageCount: 145,
    rating: 4.8,
    createdAt: '2024-01-01T00:00:00Z',
    updatedAt: '2024-01-01T00:00:00Z',
  },
];

export function LaserCalculator({
  className,
  onCalculationComplete,
  onMaterialChange,
  initialMaterial,
  initialThickness = 3,
}: LaserCalculatorProps) {
  const [state, setState] = useState<CalculatorState>({
    selectedMaterial: initialMaterial,
    thickness: initialThickness,
    operation: 'cut',
    engraveDepth: 0.5,
    quality: 'standard',
    isCalculating: false,
  });

  const [activeTab, setActiveTab] = useState<'material' | 'parameters' | 'results' | 'presets' | 'export'>('material');
  const [isExpanded, setIsExpanded] = useState(false);
  const [materials] = useState<LaserMaterial[]>(MOCK_MATERIALS);
  const [presets, setPresets] = useState<MaterialPreset[]>(MOCK_PRESETS);

  // Debounced calculation function
  const debouncedCalculate = useCallback(
    debounce(async (calculationState: CalculatorState) => {
      if (!calculationState.selectedMaterial) return;

      setState(prev => ({ ...prev, isCalculating: true }));

      try {
        // Simulate API call delay
        await new Promise(resolve => setTimeout(resolve, 800));

        const request: LaserCalculationRequest = {
          material: calculationState.selectedMaterial,
          thickness: calculationState.thickness,
          operation: calculationState.operation,
          engraveDepth: calculationState.operation === 'engrave' ? calculationState.engraveDepth : undefined,
          quality: calculationState.quality,
        };

        // Mock calculation logic
        const result: LaserCalculationResult = generateMockResult(request);

        setState(prev => ({
          ...prev,
          calculationResult: result,
          isCalculating: false,
        }));

        onCalculationComplete?.(result);
      } catch (error) {
        console.error('Calculation failed:', error);
        setState(prev => ({ ...prev, isCalculating: false }));
      }
    }, 500),
    [onCalculationComplete]
  );

  // Trigger calculation when relevant parameters change
  useEffect(() => {
    if (state.selectedMaterial) {
      debouncedCalculate(state);
    }
  }, [state.selectedMaterial, state.thickness, state.operation, state.engraveDepth, state.quality, debouncedCalculate]);

  // Mock calculation result generator
  const generateMockResult = (request: LaserCalculationRequest): LaserCalculationResult => {
    const relevantParams = request.operation === 'cut'
      ? request.material.cuttingParameters
      : request.material.engravingParameters;

    const baseParams = relevantParams[0] || {
      thicknessMin: 0,
      thicknessMax: 10,
      power: 50,
      speed: 600,
      passes: 1,
      kerfWidth: 0.1,
      quality: 'standard',
    };

    // Adjust parameters based on thickness and quality
    const thicknessFactor = request.thickness / 3; // 3mm baseline
    const qualityMultipliers = {
      draft: { power: 0.8, speed: 1.5 },
      standard: { power: 1.0, speed: 1.0 },
      high: { power: 1.1, speed: 0.8 },
      precision: { power: 1.2, speed: 0.6 },
    };

    const multiplier = qualityMultipliers[request.quality];

    const adjustedPower = Math.min(100, baseParams.power * thicknessFactor * multiplier.power);
    const adjustedSpeed = Math.max(100, baseParams.speed / thicknessFactor * multiplier.speed);
    const passes = request.thickness > 5 ? 2 : 1;

    const estimatedTime = (1000 / adjustedSpeed) * passes * 10; // Mock calculation

    return {
      parameters: {
        ...baseParams,
        power: Math.round(adjustedPower),
        speed: Math.round(adjustedSpeed),
        passes,
        quality: request.quality,
      },
      estimatedTime,
      confidence: request.material.validated ? 0.85 : 0.65,
      warnings: adjustedPower > 80 ? ['High power setting - ensure proper ventilation'] : [],
      recommendations: estimatedTime > 30 ? ['Consider using draft quality for faster cutting'] : [],
      costEstimate: {
        materialCost: 0.5,
        timeCost: estimatedTime * 0.02,
        energyCost: (adjustedPower / 100) * estimatedTime * 0.01,
        total: 0.5 + (estimatedTime * 0.02) + ((adjustedPower / 100) * estimatedTime * 0.01),
      },
    };
  };

  const handleMaterialSelect = (material: LaserMaterial) => {
    setState(prev => ({ ...prev, selectedMaterial: material }));
    onMaterialChange?.(material);
  };

  const handleThicknessChange = (thickness: number) => {
    setState(prev => ({ ...prev, thickness }));
  };

  const handleOperationChange = (operation: 'cut' | 'engrave') => {
    setState(prev => ({ ...prev, operation }));
  };

  const handleEngraveDepthChange = (depth: number) => {
    setState(prev => ({ ...prev, engraveDepth: depth }));
  };

  const handleQualityChange = (quality: LaserParameters['quality']) => {
    setState(prev => ({ ...prev, quality }));
  };

  const handleApplyRecommendation = (recommendation: any) => {
    if (recommendation.action) {
      setState(prev => ({
        ...prev,
        [recommendation.action.field]: recommendation.action.value,
      }));
    }
  };

  const handleSavePreset = (preset: Omit<MaterialPreset, 'id' | 'createdAt' | 'updatedAt'>) => {
    const newPreset: MaterialPreset = {
      ...preset,
      id: Date.now().toString(),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    setPresets(prev => [...prev, newPreset]);
  };

  const handleLoadPreset = (preset: MaterialPreset) => {
    setState(prev => ({
      ...prev,
      selectedMaterial: preset.material,
      thickness: preset.defaultThickness,
    }));
  };

  const handleDeletePreset = (presetId: string) => {
    setPresets(prev => prev.filter(p => p.id !== presetId));
  };

  const handleUpdatePreset = (preset: MaterialPreset) => {
    setPresets(prev => prev.map(p => p.id === preset.id ? preset : p));
  };

  const handleFavoriteToggle = (presetId: string) => {
    setPresets(prev => prev.map(p =>
      p.id === presetId
        ? { ...p, rating: p.rating && p.rating >= 4 ? 3 : 5 }
        : p
    ));
  };

  const handleExport = async (format: any, options: any) => {
    console.log('Exporting:', format, options);
    // Implement export logic
  };

  const handleCreateCustomMaterial = () => {
    console.log('Create custom material');
    // Implement custom material creation
  };

  // Navigation helpers for mobile
  const tabOrder = ['material', 'parameters', 'results', 'presets', 'export'] as const;
  const currentTabIndex = tabOrder.indexOf(activeTab);

  const navigateToNextTab = () => {
    const nextIndex = Math.min(currentTabIndex + 1, tabOrder.length - 1);
    setActiveTab(tabOrder[nextIndex]);
  };

  const navigateToPrevTab = () => {
    const prevIndex = Math.max(currentTabIndex - 1, 0);
    setActiveTab(tabOrder[prevIndex]);
  };

  // Responsive tab content
  const renderTabContent = () => {
    switch (activeTab) {
      case 'material':
        return (
          <MaterialSelector
            materials={materials}
            presets={presets}
            selectedMaterial={state.selectedMaterial}
            onMaterialSelect={handleMaterialSelect}
            onCreateCustomMaterial={handleCreateCustomMaterial}
          />
        );
      case 'parameters':
        return (
          <ParameterControls
            selectedMaterial={state.selectedMaterial}
            thickness={state.thickness}
            operation={state.operation}
            engraveDepth={state.engraveDepth}
            quality={state.quality}
            onThicknessChange={handleThicknessChange}
            onOperationChange={handleOperationChange}
            onEngraveDepthChange={handleEngraveDepthChange}
            onQualityChange={handleQualityChange}
          />
        );
      case 'results':
        return (
          <div className="space-y-6">
            <CalculationDisplay
              result={state.calculationResult}
              isCalculating={state.isCalculating}
            />
            <RecommendationsPanel
              result={state.calculationResult}
              selectedMaterial={state.selectedMaterial}
              thickness={state.thickness}
              operation={state.operation}
              quality={state.quality}
              onApplyRecommendation={handleApplyRecommendation}
            />
          </div>
        );
      case 'presets':
        return (
          <PresetManager
            presets={presets}
            selectedMaterial={state.selectedMaterial}
            currentCalculation={state.calculationResult}
            thickness={state.thickness}
            onSavePreset={handleSavePreset}
            onLoadPreset={handleLoadPreset}
            onDeletePreset={handleDeletePreset}
            onUpdatePreset={handleUpdatePreset}
            onFavoriteToggle={handleFavoriteToggle}
          />
        );
      case 'export':
        return (
          <ExportControls
            result={state.calculationResult}
            material={state.selectedMaterial}
            thickness={state.thickness}
            operation={state.operation}
            engraveDepth={state.operation === 'engrave' ? state.engraveDepth : undefined}
            onExport={handleExport}
          />
        );
      default:
        return null;
    }
  };

  return (
    <div className={cn('laser-calculator', className)}>
      {/* Mobile/Tablet Layout */}
      <div className="lg:hidden">
        <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-lg">
          {/* Header */}
          <div className="flex items-center justify-between p-4 border-b border-gray-200 dark:border-gray-700">
            <div className="flex items-center gap-2">
              <Calculator className="w-5 h-5 text-blue-600" />
              <h2 className="text-lg font-semibold">Laser Calculator</h2>
            </div>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setIsExpanded(!isExpanded)}
            >
              {isExpanded ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
            </Button>
          </div>

          {/* Tab Navigation */}
          <div className="flex overflow-x-auto border-b border-gray-200 dark:border-gray-700">
            {tabOrder.map((tab) => (
              <button
                key={tab}
                onClick={() => setActiveTab(tab)}
                className={cn(
                  'px-4 py-3 text-sm font-medium whitespace-nowrap border-b-2 transition-colors',
                  activeTab === tab
                    ? 'border-blue-500 text-blue-600 bg-blue-50 dark:bg-blue-900/20'
                    : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                )}
              >
                <span className="capitalize">{tab}</span>
                {tab === 'results' && state.calculationResult && (
                  <Badge variant="secondary" className="ml-2">Ready</Badge>
                )}
                {tab === 'presets' && presets.length > 0 && (
                  <Badge variant="secondary" className="ml-2">{presets.length}</Badge>
                )}
              </button>
            ))}
          </div>

          {/* Tab Content */}
          <div className={cn('p-4', isExpanded && 'min-h-screen')}>
            {renderTabContent()}
          </div>

          {/* Mobile Navigation */}
          <div className="flex items-center justify-between p-4 border-t border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800">
            <Button
              variant="outline"
              size="sm"
              onClick={navigateToPrevTab}
              disabled={currentTabIndex === 0}
              className="flex items-center gap-2"
            >
              <ChevronLeft className="w-4 h-4" />
              Previous
            </Button>
            <div className="text-sm text-gray-500">
              {currentTabIndex + 1} of {tabOrder.length}
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={navigateToNextTab}
              disabled={currentTabIndex === tabOrder.length - 1}
              className="flex items-center gap-2"
            >
              Next
              <ChevronRight className="w-4 h-4" />
            </Button>
          </div>
        </div>
      </div>

      {/* Desktop Layout */}
      <div className="hidden lg:block">
        <div className="grid grid-cols-12 gap-6">
          {/* Left Column - Material Selection & Parameters */}
          <div className="col-span-4 space-y-6">
            <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-lg p-6">
              <MaterialSelector
                materials={materials}
                presets={presets}
                selectedMaterial={state.selectedMaterial}
                onMaterialSelect={handleMaterialSelect}
                onCreateCustomMaterial={handleCreateCustomMaterial}
              />
            </div>

            <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-lg p-6">
              <ParameterControls
                selectedMaterial={state.selectedMaterial}
                thickness={state.thickness}
                operation={state.operation}
                engraveDepth={state.engraveDepth}
                quality={state.quality}
                onThicknessChange={handleThicknessChange}
                onOperationChange={handleOperationChange}
                onEngraveDepthChange={handleEngraveDepthChange}
                onQualityChange={handleQualityChange}
              />
            </div>
          </div>

          {/* Center Column - Results & Recommendations */}
          <div className="col-span-5 space-y-6">
            <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-lg p-6">
              <CalculationDisplay
                result={state.calculationResult}
                isCalculating={state.isCalculating}
              />
            </div>

            <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-lg p-6">
              <RecommendationsPanel
                result={state.calculationResult}
                selectedMaterial={state.selectedMaterial}
                thickness={state.thickness}
                operation={state.operation}
                quality={state.quality}
                onApplyRecommendation={handleApplyRecommendation}
              />
            </div>
          </div>

          {/* Right Column - Presets & Export */}
          <div className="col-span-3 space-y-6">
            <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-lg p-6">
              <PresetManager
                presets={presets}
                selectedMaterial={state.selectedMaterial}
                currentCalculation={state.calculationResult}
                thickness={state.thickness}
                onSavePreset={handleSavePreset}
                onLoadPreset={handleLoadPreset}
                onDeletePreset={handleDeletePreset}
                onUpdatePreset={handleUpdatePreset}
                onFavoriteToggle={handleFavoriteToggle}
              />
            </div>

            <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-lg p-6">
              <ExportControls
                result={state.calculationResult}
                material={state.selectedMaterial}
                thickness={state.thickness}
                operation={state.operation}
                engraveDepth={state.operation === 'engrave' ? state.engraveDepth : undefined}
                onExport={handleExport}
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}