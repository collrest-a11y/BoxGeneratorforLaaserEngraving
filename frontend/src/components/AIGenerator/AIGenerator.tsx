'use client';

import React, { useState, useCallback } from 'react';
import { cn } from '@/lib/utils';
import {
  AIGeneratorState,
  GenerationParameters,
  DEFAULT_GENERATION_PARAMETERS,
  GenerationJob,
  GeneratedImage,
  AIModel
} from '@/types/ai-generation';
import { PromptBuilder } from './PromptBuilder/PromptBuilder';
import { GenerationQueue } from './GenerationQueue/GenerationQueue';
import { ResultGallery } from './ResultGallery/ResultGallery';
import { ModelSelector } from './ModelSelector/ModelSelector';
import { ProgressTracker } from './ProgressTracker/ProgressTracker';
import { ResponsiveLayout } from './shared/ResponsiveLayout';

interface AIGeneratorProps {
  className?: string;
  onImageGenerated?: (image: GeneratedImage) => void;
  onError?: (error: string) => void;
  onImageSelected?: (images: GeneratedImage[]) => void;
}

export const AIGenerator: React.FC<AIGeneratorProps> = ({
  className,
  onImageGenerated,
  onError,
  onImageSelected
}) => {
  const [state, setState] = useState<AIGeneratorState>({
    availableModels: MOCK_MODELS,
    activeModel: MOCK_MODELS[0] || null,
    currentParameters: DEFAULT_GENERATION_PARAMETERS,
    promptTemplates: [],
    promptHistory: [],
    jobs: [],
    currentJob: null,
    generatedImages: [],
    selectedImages: [],
    isGenerating: false,
    showAdvanced: false,
    galleryView: 'grid',
    filterBy: {
      favoriteOnly: false
    }
  });

  const handleParameterChange = useCallback((parameters: GenerationParameters) => {
    setState(prev => ({ ...prev, currentParameters: parameters }));
  }, []);

  const handleModelSelect = useCallback((model: AIModel) => {
    setState(prev => ({ ...prev, activeModel: model }));
  }, []);

  const handleGenerationStart = useCallback(async () => {
    if (!state.activeModel || !state.currentParameters.prompt.trim()) {
      onError?.('Please select a model and enter a prompt');
      return;
    }

    setState(prev => ({ ...prev, isGenerating: true }));

    try {
      const newJob: GenerationJob = {
        id: generateId(),
        status: 'processing',
        parameters: state.currentParameters,
        progress: 0,
        queuedAt: new Date(),
        startedAt: new Date(),
        results: [],
        userId: 'current-user',
        priority: 1
      };

      setState(prev => ({
        ...prev,
        currentJob: newJob,
        jobs: [...prev.jobs, newJob],
        promptHistory: [
          state.currentParameters.prompt,
          ...prev.promptHistory.filter(p => p !== state.currentParameters.prompt).slice(0, 19)
        ]
      }));

      // Simulate generation process
      await simulateGeneration(newJob, (progress) => {
        setState(prev => ({
          ...prev,
          currentJob: prev.currentJob ? { ...prev.currentJob, progress } : null
        }));
      });

      // Create mock generated image
      const generatedImage: GeneratedImage = {
        id: generateId(),
        jobId: newJob.id,
        url: `/api/placeholder/generated-${Date.now()}.png`,
        thumbnailUrl: `/api/placeholder/thumb-${Date.now()}.png`,
        seed: Math.floor(Math.random() * 1000000),
        parameters: state.currentParameters,
        generatedAt: new Date(),
        score: Math.random() * 0.3 + 0.7,
        laserCompatibility: {
          score: Math.random() * 0.4 + 0.6,
          issues: [],
          suggestions: ['Consider increasing contrast for better laser cutting']
        },
        isFavorite: false,
        isSelected: false,
        tags: []
      };

      setState(prev => ({
        ...prev,
        currentJob: { ...newJob, status: 'completed', progress: 100, completedAt: new Date(), results: [generatedImage] },
        generatedImages: [generatedImage, ...prev.generatedImages],
        isGenerating: false
      }));

      onImageGenerated?.(generatedImage);

    } catch (error) {
      console.error('Generation error:', error);
      onError?.('Failed to generate image. Please try again.');
      setState(prev => ({
        ...prev,
        isGenerating: false,
        currentJob: prev.currentJob ? { ...prev.currentJob, status: 'failed', error: error instanceof Error ? error.message : 'Unknown error' } : null
      }));
    }
  }, [state.activeModel, state.currentParameters, onError, onImageGenerated]);

  const handleImageSelection = useCallback((imageIds: string[]) => {
    const selectedImages = state.generatedImages.filter(img => imageIds.includes(img.id));
    setState(prev => ({ ...prev, selectedImages: imageIds }));
    onImageSelected?.(selectedImages);
  }, [state.generatedImages, onImageSelected]);

  const handleImageToggleFavorite = useCallback((imageId: string) => {
    setState(prev => ({
      ...prev,
      generatedImages: prev.generatedImages.map(img =>
        img.id === imageId ? { ...img, isFavorite: !img.isFavorite } : img
      )
    }));
  }, []);

  const handleJobCancel = useCallback((jobId: string) => {
    setState(prev => ({
      ...prev,
      jobs: prev.jobs.map(job =>
        job.id === jobId ? { ...job, status: 'cancelled' as const } : job
      ),
      currentJob: prev.currentJob?.id === jobId ? null : prev.currentJob,
      isGenerating: prev.currentJob?.id === jobId ? false : prev.isGenerating
    }));
  }, []);

  const handleAdvancedToggle = useCallback(() => {
    setState(prev => ({ ...prev, showAdvanced: !prev.showAdvanced }));
  }, []);

  return (
    <div
      className={cn('w-full h-full flex flex-col', className)}
      role="main"
      aria-label="AI image generation interface"
    >
      {/* Header with Model Selection */}
      <div className="border-b border-gray-200 p-4 bg-white">
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-semibold text-gray-900">AI Image Generator</h2>
          <ModelSelector
            models={state.availableModels}
            activeModel={state.activeModel}
            onModelSelect={handleModelSelect}
          />
        </div>
      </div>

      {/* Generation Progress */}
      {state.isGenerating && state.currentJob && (
        <div className="bg-blue-50 border-b border-blue-200 p-3">
          <ProgressTracker
            job={state.currentJob}
            {...(state.queuePosition && { queuePosition: state.queuePosition })}
            {...(state.estimatedWaitTime && { estimatedWaitTime: state.estimatedWaitTime })}
            onCancel={() => handleJobCancel(state.currentJob!.id)}
          />
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 overflow-hidden">
        <ResponsiveLayout
          promptPanel={
            <section aria-labelledby="prompt-heading">
              <h3 id="prompt-heading" className="sr-only">Prompt Builder</h3>
              <PromptBuilder
                parameters={state.currentParameters}
                onParametersChange={handleParameterChange}
                promptHistory={state.promptHistory}
                isGenerating={state.isGenerating}
                showAdvanced={state.showAdvanced}
                onAdvancedToggle={handleAdvancedToggle}
                onGenerate={handleGenerationStart}
              />
            </section>
          }
          galleryPanel={
            <section aria-labelledby="gallery-heading">
              <h3 id="gallery-heading" className="sr-only">Generated Images Gallery</h3>
              <ResultGallery
                images={state.generatedImages}
                selectedImages={state.selectedImages}
                onImageSelect={handleImageSelection}
                onImageFavorite={handleImageToggleFavorite}
                view={state.galleryView}
                filterBy={state.filterBy}
                onFilterChange={(filters) => setState(prev => ({ ...prev, filterBy: { ...prev.filterBy, ...filters } }))}
                onViewChange={(view) => setState(prev => ({ ...prev, galleryView: view }))}
              />
            </section>
          }
          queuePanel={
            <section aria-labelledby="queue-heading">
              <h3 id="queue-heading" className="sr-only">Generation Queue</h3>
              <GenerationQueue
                jobs={state.jobs}
                currentJob={state.currentJob}
                onJobCancel={handleJobCancel}
                onJobRetry={(jobId) => {
                  // Find and restart job
                  const job = state.jobs.find(j => j.id === jobId);
                  if (job) {
                    handleGenerationStart();
                  }
                }}
              />
            </section>
          }
        />
      </div>

      {/* Screen Reader Announcements */}
      <div aria-live="polite" aria-atomic="true" className="sr-only">
        {state.isGenerating && "Generating AI image..."}
        {state.currentJob?.status === 'completed' && "Image generation completed"}
        {state.currentJob?.status === 'failed' && "Image generation failed"}
      </div>
    </div>
  );
};

// Helper functions
function generateId(): string {
  return Math.random().toString(36).substr(2, 9);
}

async function simulateGeneration(
  _job: GenerationJob,
  onProgress: (progress: number) => void
): Promise<void> {
  const steps = 10;
  for (let i = 0; i <= steps; i++) {
    await new Promise(resolve => setTimeout(resolve, 300));
    onProgress((i / steps) * 100);
  }
}

// Mock data for development
const MOCK_MODELS: AIModel[] = [
  {
    id: 'stable_diffusion_xl',
    name: 'Stable Diffusion XL',
    description: 'High-quality image generation with excellent detail',
    type: 'stable_diffusion',
    version: '1.0',
    capabilities: {
      maxResolution: { width: 1024, height: 1024 },
      aspectRatios: ['1:1', '3:4', '4:3', '16:9', '9:16'],
      features: ['controlnet', 'inpainting', 'upscaling']
    },
    isLocal: true,
    isActive: true,
    status: 'available'
  },
  {
    id: 'stable_diffusion_2.1',
    name: 'Stable Diffusion 2.1',
    description: 'Balanced performance and quality for general use',
    type: 'stable_diffusion',
    version: '2.1',
    capabilities: {
      maxResolution: { width: 768, height: 768 },
      aspectRatios: ['1:1', '3:4', '4:3'],
      features: ['controlnet', 'inpainting']
    },
    isLocal: true,
    isActive: false,
    status: 'available'
  }
];