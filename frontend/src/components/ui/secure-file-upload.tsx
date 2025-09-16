"use client";

import * as React from "react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import {
  validateFile,
  SecureFileUploader,
  FileValidationResult,
  UploadProgress,
} from "@/lib/security";
import { useCSRF } from "@/lib/security";

/**
 * File upload component props
 */
export interface SecureFileUploadProps {
  onFileSelect?: (file: File | null) => void;
  onUploadComplete?: (response: any) => void;
  onUploadProgress?: (progress: UploadProgress) => void;
  onUploadError?: (error: string) => void;
  uploadUrl?: string;
  accept?: string;
  multiple?: boolean;
  maxFiles?: number;
  className?: string;
  disabled?: boolean;
  showPreview?: boolean;
  dragAndDrop?: boolean;
}

/**
 * Secure file upload component with comprehensive validation
 */
export function SecureFileUpload({
  onFileSelect,
  onUploadComplete,
  onUploadProgress,
  onUploadError,
  uploadUrl,
  accept,
  multiple = false,
  maxFiles = 1,
  className,
  disabled = false,
  showPreview = true,
  dragAndDrop = true,
}: SecureFileUploadProps) {
  const [selectedFiles, setSelectedFiles] = React.useState<File[]>([]);
  const [validationResults, setValidationResults] = React.useState<FileValidationResult[]>([]);
  const [uploading, setUploading] = React.useState(false);
  const [uploadProgress, setUploadProgress] = React.useState<UploadProgress | null>(null);
  const [dragOver, setDragOver] = React.useState(false);

  const fileInputRef = React.useRef<HTMLInputElement>(null);
  const uploaderRef = React.useRef<SecureFileUploader>();
  const { token: csrfToken } = useCSRF();

  // Initialize uploader
  React.useEffect(() => {
    uploaderRef.current = new SecureFileUploader();
    return () => {
      uploaderRef.current?.abort();
    };
  }, []);

  const handleFileSelection = React.useCallback(async (files: FileList) => {
    const fileArray = Array.from(files).slice(0, multiple ? maxFiles : 1);
    const results: FileValidationResult[] = [];

    // Validate each file
    for (const file of fileArray) {
      const result = await validateFile(file);
      results.push(result);
    }

    const validFiles = results
      .filter(result => result.isValid)
      .map(result => result.file!)
      .filter(Boolean);

    setSelectedFiles(validFiles);
    setValidationResults(results);

    // Notify parent component
    if (onFileSelect) {
      onFileSelect(validFiles.length > 0 ? validFiles[0] : null);
    }
  }, [multiple, maxFiles, onFileSelect]);

  const handleFileInputChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = event.target.files;
    if (files && files.length > 0) {
      handleFileSelection(files);
    }
  };

  const handleDrop = React.useCallback((event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDragOver(false);

    if (disabled || !dragAndDrop) return;

    const files = event.dataTransfer.files;
    if (files && files.length > 0) {
      handleFileSelection(files);
    }
  }, [disabled, dragAndDrop, handleFileSelection]);

  const handleDragOver = React.useCallback((event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    if (!disabled && dragAndDrop) {
      setDragOver(true);
    }
  }, [disabled, dragAndDrop]);

  const handleDragLeave = React.useCallback((event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDragOver(false);
  }, []);

  const handleUpload = React.useCallback(async () => {
    if (!uploadUrl || selectedFiles.length === 0 || !uploaderRef.current) {
      return;
    }

    setUploading(true);
    setUploadProgress(null);

    try {
      for (const file of selectedFiles) {
        const response = await uploaderRef.current.uploadFile(
          file,
          uploadUrl,
          (progress) => {
            setUploadProgress(progress);
            onUploadProgress?.(progress);
          },
          csrfToken?.token
        );

        const result = await response.json();
        onUploadComplete?.(result);
      }
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Upload failed';
      onUploadError?.(errorMessage);
    } finally {
      setUploading(false);
      setUploadProgress(null);
    }
  }, [uploadUrl, selectedFiles, csrfToken, onUploadComplete, onUploadProgress, onUploadError]);

  const handleRemoveFile = (index: number) => {
    const newFiles = selectedFiles.filter((_, i) => i !== index);
    const newResults = validationResults.filter((_, i) => i !== index);

    setSelectedFiles(newFiles);
    setValidationResults(newResults);

    if (onFileSelect) {
      onFileSelect(newFiles.length > 0 ? newFiles[0] : null);
    }
  };

  const handleBrowseFiles = () => {
    fileInputRef.current?.click();
  };

  const hasValidationErrors = validationResults.some(result => !result.isValid);

  return (
    <div className={cn("space-y-4", className)}>
      {/* Hidden file input */}
      <input
        ref={fileInputRef}
        type="file"
        accept={accept}
        multiple={multiple}
        onChange={handleFileInputChange}
        className="hidden"
        disabled={disabled}
      />

      {/* Drop zone */}
      <div
        className={cn(
          "border-2 border-dashed rounded-lg p-6 text-center transition-colors",
          {
            "border-blue-400 bg-blue-50": dragOver && !disabled,
            "border-gray-300 hover:border-gray-400": !dragOver && !disabled,
            "border-gray-200 bg-gray-50 cursor-not-allowed": disabled,
            "border-red-400 bg-red-50": hasValidationErrors,
          }
        )}
        onDrop={handleDrop}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
      >
        <div className="space-y-2">
          <div className="text-4xl">📁</div>
          <div className="text-lg font-medium">
            {dragOver ? 'Drop files here' : 'Upload Files'}
          </div>
          <div className="text-sm text-muted-foreground">
            {dragAndDrop ? 'Drag and drop files here or' : 'Click the button below to select files'}
          </div>
          <Button
            type="button"
            variant="outline"
            onClick={handleBrowseFiles}
            disabled={disabled}
          >
            Browse Files
          </Button>
          <div className="text-xs text-muted-foreground">
            🔒 All files are validated for security before upload
          </div>
        </div>
      </div>

      {/* Validation errors */}
      {hasValidationErrors && (
        <div className="space-y-2">
          {validationResults.map((result, index) => {
            if (result.isValid) return null;
            return (
              <div
                key={index}
                className="p-3 text-sm text-red-700 bg-red-100 border border-red-300 rounded-md"
              >
                <div className="font-medium">
                  File validation failed: {result.metadata?.originalName || 'Unknown file'}
                </div>
                <ul className="mt-1 list-disc list-inside">
                  {result.errors.map((error, i) => (
                    <li key={i}>{error}</li>
                  ))}
                </ul>
              </div>
            );
          })}
        </div>
      )}

      {/* Selected files preview */}
      {showPreview && selectedFiles.length > 0 && (
        <div className="space-y-2">
          <h4 className="font-medium">Selected Files:</h4>
          {selectedFiles.map((file, index) => (
            <FilePreview
              key={index}
              file={file}
              onRemove={() => handleRemoveFile(index)}
              disabled={uploading}
            />
          ))}
        </div>
      )}

      {/* Upload progress */}
      {uploadProgress && (
        <div className="space-y-2">
          <div className="flex justify-between text-sm">
            <span>Uploading...</span>
            <span>{Math.round(uploadProgress.percentage)}%</span>
          </div>
          <div className="h-2 bg-gray-200 rounded-full overflow-hidden">
            <div
              className="h-full bg-blue-500 transition-all duration-300"
              style={{ width: `${uploadProgress.percentage}%` }}
            />
          </div>
          <div className="text-xs text-muted-foreground">
            {formatFileSize(uploadProgress.speed)}/s • {Math.round(uploadProgress.timeRemaining)}s remaining
          </div>
        </div>
      )}

      {/* Upload button */}
      {uploadUrl && selectedFiles.length > 0 && !hasValidationErrors && (
        <Button
          onClick={handleUpload}
          disabled={uploading || disabled}
          className="w-full"
        >
          {uploading ? 'Uploading...' : `Upload ${selectedFiles.length} file${selectedFiles.length > 1 ? 's' : ''}`}
        </Button>
      )}
    </div>
  );
}

/**
 * File preview component
 */
interface FilePreviewProps {
  file: File;
  onRemove: () => void;
  disabled?: boolean;
}

function FilePreview({ file, onRemove, disabled }: FilePreviewProps) {
  const [preview, setPreview] = React.useState<string | null>(null);

  // Generate preview for images
  React.useEffect(() => {
    if (file.type.startsWith('image/')) {
      const url = URL.createObjectURL(file);
      setPreview(url);
      return () => URL.revokeObjectURL(url);
    }
  }, [file]);

  const getFileIcon = (type: string) => {
    if (type.startsWith('image/')) return '🖼️';
    if (type.startsWith('video/')) return '🎥';
    if (type.startsWith('audio/')) return '🎵';
    if (type.includes('pdf')) return '📄';
    if (type.includes('text')) return '📝';
    return '📋';
  };

  return (
    <div className="flex items-center p-3 border rounded-lg bg-gray-50">
      {/* File icon or preview */}
      <div className="flex-shrink-0 mr-3">
        {preview ? (
          <img
            src={preview}
            alt={file.name}
            className="w-10 h-10 object-cover rounded"
          />
        ) : (
          <div className="text-2xl">{getFileIcon(file.type)}</div>
        )}
      </div>

      {/* File info */}
      <div className="flex-1 min-w-0">
        <div className="text-sm font-medium truncate">{file.name}</div>
        <div className="text-xs text-muted-foreground">
          {formatFileSize(file.size)} • {file.type}
        </div>
      </div>

      {/* Remove button */}
      <Button
        type="button"
        variant="ghost"
        size="sm"
        onClick={onRemove}
        disabled={disabled}
        className="flex-shrink-0 ml-2"
      >
        ❌
      </Button>
    </div>
  );
}

/**
 * Format file size utility
 */
function formatFileSize(bytes: number): string {
  if (bytes === 0) return '0 Bytes';

  const k = 1024;
  const sizes = ['Bytes', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));

  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
}

/**
 * Simple file upload hook
 */
export function useSecureFileUpload() {
  const [uploading, setUploading] = React.useState(false);
  const [progress, setProgress] = React.useState<UploadProgress | null>(null);
  const [error, setError] = React.useState<string | null>(null);

  const { token: csrfToken } = useCSRF();

  const upload = React.useCallback(
    async (file: File, uploadUrl: string): Promise<Response> => {
      // Validate file first
      const validation = await validateFile(file);
      if (!validation.isValid) {
        throw new Error(`File validation failed: ${validation.errors.join(', ')}`);
      }

      setUploading(true);
      setError(null);
      setProgress(null);

      try {
        const uploader = new SecureFileUploader();
        const response = await uploader.uploadFile(
          file,
          uploadUrl,
          (progressData) => setProgress(progressData),
          csrfToken?.token
        );

        return response;
      } catch (err) {
        const errorMessage = err instanceof Error ? err.message : 'Upload failed';
        setError(errorMessage);
        throw err;
      } finally {
        setUploading(false);
        setProgress(null);
      }
    },
    [csrfToken]
  );

  return {
    upload,
    uploading,
    progress,
    error,
    clearError: () => setError(null),
  };
}