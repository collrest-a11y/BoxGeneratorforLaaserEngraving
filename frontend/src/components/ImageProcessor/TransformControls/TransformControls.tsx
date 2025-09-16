'use client';

import React, { useCallback, useState } from 'react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { ProcessingParameters } from '@/types/image-processing';
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from '@/components/ui/tabs';
import { EdgeDetectionControls } from './EdgeDetectionControls';
import { ContrastControls } from './ContrastControls';
import { HalftoneControls } from './HalftoneControls';
import { LineArtControls } from './LineArtControls';
import { BackgroundControls } from './BackgroundControls';
import { OutputControls } from './OutputControls';
import {
  Play,
  RotateCcw,
  Save,
  Settings,
  Zap,
  Palette,
  Scissors,
  FileOutput
} from 'lucide-react';

interface TransformControlsProps {
  parameters: ProcessingParameters;
  onParametersChange: (parameters: ProcessingParameters) => void;
  isProcessing: boolean;
  onProcess: () => void;
  className?: string;
}

export const TransformControls: React.FC<TransformControlsProps> = ({
  parameters,
  onParametersChange,
  isProcessing,
  onProcess,
  className
}) => {
  const [presets, setPresets] = useState<{ [key: string]: ProcessingParameters }>({});
  const [activeTab, setActiveTab] = useState('edge-detection');

  const handleParameterUpdate = useCallback(
    <K extends keyof ProcessingParameters>(
      category: K,
      updates: Partial<ProcessingParameters[K]>
    ) => {
      onParametersChange({
        ...parameters,
        [category]: {
          ...parameters[category],
          ...updates
        }
      });
    },
    [parameters, onParametersChange]
  );

  const handleResetToDefaults = useCallback(() => {
    // Reset to default values would come from a constants file
    console.log('Reset to defaults');
  }, []);

  const handleSavePreset = useCallback(() => {
    const presetName = prompt('Enter preset name:');
    if (presetName) {
      setPresets(prev => ({
        ...prev,
        [presetName]: { ...parameters }
      }));
    }
  }, [parameters]);

  const handleLoadPreset = useCallback((presetName: string) => {
    const preset = presets[presetName];
    if (preset) {
      onParametersChange(preset);
    }
  }, [presets, onParametersChange]);

  const getProcessButtonText = () => {
    if (isProcessing) return 'Processing...';
    return 'Process Image';
  };

  return (
    <div className={cn('space-y-4', className)}>
      {/* Header */}
      <div className="flex items-center justify-between">
        <h3 className="text-lg font-medium text-gray-900">Transform Controls</h3>
        <div className="flex space-x-2">
          <Button
            variant="outline"
            size="sm"
            onClick={handleSavePreset}
            disabled={isProcessing}
          >
            <Save className="w-4 h-4 mr-1" />
            Save
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={handleResetToDefaults}
            disabled={isProcessing}
          >
            <RotateCcw className="w-4 h-4 mr-1" />
            Reset
          </Button>
        </div>
      </div>

      {/* Presets */}
      {Object.keys(presets).length > 0 && (
        <div className="space-y-2">
          <Label className="text-sm font-medium">Saved Presets</Label>
          <div className="flex flex-wrap gap-2">
            {Object.keys(presets).map((presetName) => (
              <Button
                key={presetName}
                variant="outline"
                size="sm"
                onClick={() => handleLoadPreset(presetName)}
                disabled={isProcessing}
                className="h-7 text-xs"
              >
                {presetName}
              </Button>
            ))}
          </div>
        </div>
      )}

      {/* Processing Controls Tabs */}
      <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
        <TabsList className="grid w-full grid-cols-3 lg:grid-cols-6">
          <TabsTrigger value="edge-detection" className="text-xs">
            <Zap className="w-3 h-3 mr-1" />
            Edge
          </TabsTrigger>
          <TabsTrigger value="contrast" className="text-xs">
            <Settings className="w-3 h-3 mr-1" />
            Contrast
          </TabsTrigger>
          <TabsTrigger value="halftone" className="text-xs">
            <Palette className="w-3 h-3 mr-1" />
            Halftone
          </TabsTrigger>
          <TabsTrigger value="line-art" className="text-xs">
            <Palette className="w-3 h-3 mr-1" />
            Line Art
          </TabsTrigger>
          <TabsTrigger value="background" className="text-xs">
            <Scissors className="w-3 h-3 mr-1" />
            Background
          </TabsTrigger>
          <TabsTrigger value="output" className="text-xs">
            <FileOutput className="w-3 h-3 mr-1" />
            Output
          </TabsTrigger>
        </TabsList>

        <div className="mt-4 min-h-[300px]">
          <TabsContent value="edge-detection" className="space-y-4">
            <EdgeDetectionControls
              parameters={parameters.edgeDetection}
              onParametersChange={(updates) => handleParameterUpdate('edgeDetection', updates)}
              disabled={isProcessing}
            />
          </TabsContent>

          <TabsContent value="contrast" className="space-y-4">
            <ContrastControls
              parameters={parameters.contrast}
              onParametersChange={(updates) => handleParameterUpdate('contrast', updates)}
              disabled={isProcessing}
            />
          </TabsContent>

          <TabsContent value="halftone" className="space-y-4">
            <HalftoneControls
              parameters={parameters.halftone}
              onParametersChange={(updates) => handleParameterUpdate('halftone', updates)}
              disabled={isProcessing}
            />
          </TabsContent>

          <TabsContent value="line-art" className="space-y-4">
            <LineArtControls
              parameters={parameters.lineArt}
              onParametersChange={(updates) => handleParameterUpdate('lineArt', updates)}
              disabled={isProcessing}
            />
          </TabsContent>

          <TabsContent value="background" className="space-y-4">
            <BackgroundControls
              parameters={parameters.backgroundRemoval}
              onParametersChange={(updates) => handleParameterUpdate('backgroundRemoval', updates)}
              disabled={isProcessing}
            />
          </TabsContent>

          <TabsContent value="output" className="space-y-4">
            <OutputControls
              parameters={parameters.output}
              onParametersChange={(updates) => handleParameterUpdate('output', updates)}
              disabled={isProcessing}
            />
          </TabsContent>
        </div>
      </Tabs>

      {/* Process Button */}
      <div className="pt-4 border-t">
        <Button
          onClick={onProcess}
          disabled={isProcessing}
          className="w-full"
          size="lg"
        >
          {isProcessing ? (
            <>
              <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white mr-2" />
              {getProcessButtonText()}
            </>
          ) : (
            <>
              <Play className="w-4 h-4 mr-2" />
              {getProcessButtonText()}
            </>
          )}
        </Button>
      </div>
    </div>
  );
};