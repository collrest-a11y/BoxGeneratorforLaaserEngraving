'use client';

import React, { useState, useCallback } from 'react';
import { cn } from '@/lib/utils';
import {
  ImageProcessorState,
  UploadedImage,
  ProcessingParameters,
  DEFAULT_PROCESSING_PARAMETERS
} from '@/types/image-processing';
import { ImageUpload } from './UploadInterface/ImageUpload';
import { ProcessingPreview } from './PreviewArea/ProcessingPreview';
import { TransformControls } from './TransformControls/TransformControls';
import { ProcessingProgress } from './ProgressIndicator/ProcessingProgress';
import { ExportControls } from './ExportControls/ExportControls';
import { ResponsiveLayout } from './ResponsiveLayout';

interface ImageProcessorProps {
  className?: string;
  onImageProcessed?: (imageUrl: string) => void;
  onError?: (error: string) => void;
}

export const ImageProcessor: React.FC<ImageProcessorProps> = ({
  className,
  onImageProcessed,
  onError
}) => {
  const [state, setState] = useState<ImageProcessorState>({
    uploadedImages: [],
    currentImage: null,
    processingJobs: [],
    currentJob: null,
    parameters: DEFAULT_PROCESSING_PARAMETERS,
    preview: null,
    history: [],
    isUploading: false,
    isProcessing: false
  });

  const handleImageUpload = useCallback(async (files: File[]) => {
    setState(prev => ({ ...prev, isUploading: true }));

    try {
      // Process uploaded files
      const newImages: UploadedImage[] = [];

      for (const file of files) {
        // Create object URL for preview
        const url = URL.createObjectURL(file);

        // Get image dimensions
        const { width, height } = await getImageDimensions(url);

        const uploadedImage: UploadedImage = {
          id: generateId(),
          name: file.name,
          size: file.size,
          type: file.type,
          url,
          width,
          height,
          uploadedAt: new Date()
        };

        newImages.push(uploadedImage);
      }

      setState(prev => ({
        ...prev,
        uploadedImages: [...prev.uploadedImages, ...newImages],
        currentImage: newImages[0] || prev.currentImage,
        isUploading: false
      }));

    } catch (error) {
      console.error('Upload error:', error);
      onError?.('Failed to upload images. Please try again.');
      setState(prev => ({ ...prev, isUploading: false }));
    }
  }, [onError]);

  const handleParameterChange = useCallback((parameters: ProcessingParameters) => {
    setState(prev => ({ ...prev, parameters }));
  }, []);

  const handleImageSelect = useCallback((image: UploadedImage) => {
    setState(prev => ({ ...prev, currentImage: image }));
  }, []);

  const handleProcessingStart = useCallback(async () => {
    if (!state.currentImage) return;

    setState(prev => ({ ...prev, isProcessing: true }));

    try {
      // In a real implementation, this would call the backend API
      // For now, we'll simulate processing
      await simulateProcessing(state.currentImage, state.parameters);

      setState(prev => ({ ...prev, isProcessing: false }));
      onImageProcessed?.(state.currentImage.url);

    } catch (error) {
      console.error('Processing error:', error);
      onError?.('Failed to process image. Please try again.');
      setState(prev => ({ ...prev, isProcessing: false }));
    }
  }, [state.currentImage, state.parameters, onImageProcessed, onError]);

  const handleExport = useCallback(async (format: 'png' | 'svg' | 'pdf') => {
    if (!state.currentImage) return;

    try {
      // In a real implementation, this would trigger download
      console.log(`Exporting ${state.currentImage.name} as ${format}`);
    } catch (error) {
      console.error('Export error:', error);
      onError?.('Failed to export image. Please try again.');
    }
  }, [state.currentImage, onError]);

  return (
    <div
      className={cn('w-full h-full', className)}
      role="main"
      aria-label="Image processing interface"
    >
      {/* Processing Status Header */}
      {state.isProcessing && (
        <div className="bg-blue-50 border-b border-blue-200 p-3" role="status" aria-live="polite">
          <ProcessingProgress
            progress={state.currentJob?.progress || 0}
            status={state.currentJob?.status || 'pending'}
            showDetails={false}
          />
        </div>
      )}

      {/* Responsive Layout */}
      <ResponsiveLayout
        uploadPanel={
          <section aria-labelledby="upload-heading">
            <h3 id="upload-heading" className="sr-only">Image Upload</h3>
            <ImageUpload
              onUpload={handleImageUpload}
              isUploading={state.isUploading}
              uploadedImages={state.uploadedImages}
              currentImage={state.currentImage}
              onImageSelect={handleImageSelect}
            />
          </section>
        }
        previewPanel={
          <section aria-labelledby="preview-heading">
            <h3 id="preview-heading" className="sr-only">Image Preview</h3>
            <ProcessingPreview
              currentImage={state.currentImage}
              parameters={state.parameters}
              isProcessing={state.isProcessing}
              preview={state.preview}
            />
          </section>
        }
        controlsPanel={
          <section aria-labelledby="controls-heading">
            <h3 id="controls-heading" className="sr-only">Processing Controls and Export</h3>
            <div className="space-y-6">
              <TransformControls
                parameters={state.parameters}
                onParametersChange={handleParameterChange}
                isProcessing={state.isProcessing}
                onProcess={handleProcessingStart}
              />

              <ExportControls
                currentImage={state.currentImage}
                onExport={handleExport}
                isProcessing={state.isProcessing}
              />
            </div>
          </section>
        }
      />

      {/* Screen Reader Announcements */}
      <div aria-live="polite" aria-atomic="true" className="sr-only">
        {state.isUploading && "Uploading images..."}
        {state.isProcessing && "Processing image..."}
        {state.currentImage && `Current image: ${state.currentImage.name}`}
      </div>
    </div>
  );
};

// Helper functions
function generateId(): string {
  return Math.random().toString(36).substr(2, 9);
}

function getImageDimensions(url: string): Promise<{ width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      resolve({ width: img.naturalWidth, height: img.naturalHeight });
    };
    img.onerror = reject;
    img.src = url;
  });
}

async function simulateProcessing(
  image: UploadedImage,
  parameters: ProcessingParameters
): Promise<void> {
  // Simulate processing delay
  await new Promise(resolve => setTimeout(resolve, 2000));
}