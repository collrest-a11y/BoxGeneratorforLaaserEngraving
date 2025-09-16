'use client';

import React, { useCallback, useState, useRef } from 'react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import {
  UploadedImage,
  DragDropState,
  UploadProgress,
  SUPPORTED_IMAGE_TYPES,
  MAX_FILE_SIZE,
  MAX_BATCH_SIZE
} from '@/types/image-processing';
import { Upload, X, Image, FileImage, AlertCircle } from 'lucide-react';

interface ImageUploadProps {
  onUpload: (files: File[]) => Promise<void>;
  isUploading: boolean;
  uploadedImages: UploadedImage[];
  currentImage: UploadedImage | null;
  onImageSelect: (image: UploadedImage) => void;
  className?: string;
}

export const ImageUpload: React.FC<ImageUploadProps> = ({
  onUpload,
  isUploading,
  uploadedImages,
  currentImage,
  onImageSelect,
  className
}) => {
  const [dragState, setDragState] = useState<DragDropState>({
    isDragActive: false,
    isDragReject: false,
    isDragAccept: false
  });
  const [uploadProgress, setUploadProgress] = useState<UploadProgress | null>(null);
  const [errors, setErrors] = useState<string[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const validateFiles = useCallback((files: File[]): { valid: File[]; errors: string[] } => {
    const valid: File[] = [];
    const errors: string[] = [];

    if (files.length > MAX_BATCH_SIZE) {
      errors.push(`Maximum ${MAX_BATCH_SIZE} files allowed at once`);
      return { valid, errors };
    }

    for (const file of files) {
      // Check file type
      if (!SUPPORTED_IMAGE_TYPES.includes(file.type as any)) {
        errors.push(`${file.name}: Unsupported file type (${file.type})`);
        continue;
      }

      // Check file size
      if (file.size > MAX_FILE_SIZE) {
        errors.push(`${file.name}: File too large (${formatFileSize(file.size)}). Maximum size is ${formatFileSize(MAX_FILE_SIZE)}`);
        continue;
      }

      valid.push(file);
    }

    return { valid, errors };
  }, []);

  const handleDragEnter = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();

    const items = Array.from(e.dataTransfer.items);
    const hasValidFiles = items.some(item =>
      item.kind === 'file' && SUPPORTED_IMAGE_TYPES.includes(item.type as any)
    );

    setDragState({
      isDragActive: true,
      isDragAccept: hasValidFiles,
      isDragReject: !hasValidFiles
    });
  }, []);

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();

    // Only reset if leaving the drop zone entirely
    if (!e.currentTarget.contains(e.relatedTarget as Node)) {
      setDragState({
        isDragActive: false,
        isDragAccept: false,
        isDragReject: false
      });
    }
  }, []);

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
  }, []);

  const handleDrop = useCallback(async (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();

    setDragState({
      isDragActive: false,
      isDragAccept: false,
      isDragReject: false
    });

    const droppedFiles = Array.from(e.dataTransfer.files);
    const { valid, errors } = validateFiles(droppedFiles);

    setErrors(errors);

    if (valid.length > 0) {
      await onUpload(valid);
    }
  }, [validateFiles, onUpload]);

  const handleFileSelect = useCallback(async (e: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFiles = Array.from(e.target.files || []);
    const { valid, errors } = validateFiles(selectedFiles);

    setErrors(errors);

    if (valid.length > 0) {
      await onUpload(valid);
    }

    // Reset input
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  }, [validateFiles, onUpload]);

  const handleBrowseClick = useCallback(() => {
    fileInputRef.current?.click();
  }, []);

  const handleRemoveImage = useCallback((imageId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    // TODO: Implement image removal
    console.log('Remove image:', imageId);
  }, []);

  return (
    <div className={cn('space-y-4', className)}>
      {/* Drop Zone */}
      <div
        className={cn(
          'relative border-2 border-dashed rounded-lg p-8 text-center transition-colors',
          {
            'border-gray-300 hover:border-gray-400': !dragState.isDragActive,
            'border-blue-500 bg-blue-50': dragState.isDragAccept,
            'border-red-500 bg-red-50': dragState.isDragReject,
            'opacity-50 pointer-events-none': isUploading
          }
        )}
        onDragEnter={handleDragEnter}
        onDragLeave={handleDragLeave}
        onDragOver={handleDragOver}
        onDrop={handleDrop}
      >
        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept={SUPPORTED_IMAGE_TYPES.join(',')}
          onChange={handleFileSelect}
          className="hidden"
        />

        <div className="space-y-4">
          <div className="mx-auto w-12 h-12 flex items-center justify-center rounded-full bg-gray-100">
            <Upload className="w-6 h-6 text-gray-600" />
          </div>

          <div>
            <p className="text-lg font-medium text-gray-900">
              {dragState.isDragActive
                ? dragState.isDragAccept
                  ? 'Drop images here'
                  : 'Unsupported file type'
                : 'Drag & drop images here'
              }
            </p>
            <p className="text-sm text-gray-500 mt-1">
              or{' '}
              <button
                type="button"
                onClick={handleBrowseClick}
                className="text-blue-600 hover:text-blue-700 font-medium"
                disabled={isUploading}
              >
                browse to upload
              </button>
            </p>
          </div>

          <div className="text-xs text-gray-400">
            <p>Supports: JPEG, PNG, GIF, BMP, TIFF, SVG</p>
            <p>Max file size: {formatFileSize(MAX_FILE_SIZE)} • Max {MAX_BATCH_SIZE} files</p>
          </div>
        </div>

        {isUploading && (
          <div className="absolute inset-0 bg-white bg-opacity-90 flex items-center justify-center">
            <div className="text-center">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600 mx-auto"></div>
              <p className="mt-2 text-sm text-gray-600">Uploading...</p>
              {uploadProgress && (
                <p className="text-xs text-gray-500">
                  {uploadProgress.percentage.toFixed(1)}%
                </p>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Error Messages */}
      {errors.length > 0 && (
        <div className="bg-red-50 border border-red-200 rounded-lg p-3">
          <div className="flex items-center space-x-2 text-red-800">
            <AlertCircle className="w-4 h-4" />
            <span className="font-medium">Upload Errors</span>
          </div>
          <ul className="mt-2 text-sm text-red-700 space-y-1">
            {errors.map((error, index) => (
              <li key={index}>• {error}</li>
            ))}
          </ul>
        </div>
      )}

      {/* Uploaded Images List */}
      {uploadedImages.length > 0 && (
        <div className="space-y-2">
          <h3 className="text-sm font-medium text-gray-900">
            Uploaded Images ({uploadedImages.length})
          </h3>
          <div className="space-y-2 max-h-64 overflow-y-auto">
            {uploadedImages.map((image) => (
              <div
                key={image.id}
                className={cn(
                  'flex items-center space-x-3 p-3 rounded-lg border cursor-pointer transition-colors',
                  {
                    'border-blue-500 bg-blue-50': currentImage?.id === image.id,
                    'border-gray-200 hover:border-gray-300': currentImage?.id !== image.id
                  }
                )}
                onClick={() => onImageSelect(image)}
              >
                <div className="flex-shrink-0">
                  {image.type.startsWith('image/') ? (
                    <img
                      src={image.url}
                      alt={image.name}
                      className="w-10 h-10 object-cover rounded"
                    />
                  ) : (
                    <div className="w-10 h-10 bg-gray-100 rounded flex items-center justify-center">
                      <FileImage className="w-5 h-5 text-gray-500" />
                    </div>
                  )}
                </div>

                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-gray-900 truncate">
                    {image.name}
                  </p>
                  <p className="text-xs text-gray-500">
                    {formatFileSize(image.size)} • {image.width}×{image.height}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={(e) => handleRemoveImage(image.id, e)}
                  className="flex-shrink-0 p-1 text-gray-400 hover:text-red-500 transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

function formatFileSize(bytes: number): string {
  const units = ['B', 'KB', 'MB', 'GB'];
  let size = bytes;
  let unitIndex = 0;

  while (size >= 1024 && unitIndex < units.length - 1) {
    size /= 1024;
    unitIndex++;
  }

  return `${size.toFixed(unitIndex === 0 ? 0 : 1)} ${units[unitIndex]}`;
}