'use client';

import React from 'react';
import { Button } from '@/components/ui/button';
import { X, CheckCircle, AlertCircle, Download } from 'lucide-react';
import { DownloadProgress as DownloadProgressType } from '@/lib/export/download-manager';

interface DownloadProgressProps {
  progress: DownloadProgressType | null;
  onClose: () => void;
  onRetry?: () => void;
}

/**
 * Progress indicator for file downloads with error handling
 */
export function DownloadProgress({ progress, onClose, onRetry }: DownloadProgressProps) {
  if (!progress) return null;

  const getStageDisplay = (stage: DownloadProgressType['stage']) => {
    const stages = {
      preparing: 'Preparing Export',
      generating: 'Generating File',
      optimizing: 'Optimizing Paths',
      downloading: 'Downloading',
      complete: 'Complete',
      error: 'Error',
    };
    return stages[stage] || stage;
  };

  const getProgressColor = (stage: DownloadProgressType['stage']) => {
    if (stage === 'error') return 'bg-red-500';
    if (stage === 'complete') return 'bg-green-500';
    return 'bg-blue-500';
  };

  const getIcon = (stage: DownloadProgressType['stage']) => {
    if (stage === 'error') return <AlertCircle className="w-4 h-4 text-red-500" />;
    if (stage === 'complete') return <CheckCircle className="w-4 h-4 text-green-500" />;
    return <Download className="w-4 h-4 text-blue-500 animate-pulse" />;
  };

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
      <div className="bg-white rounded-lg shadow-xl p-6 max-w-md w-full mx-4">
        {/* Header */}
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            {getIcon(progress.stage)}
            <h3 className="text-lg font-semibold">
              {getStageDisplay(progress.stage)}
            </h3>
          </div>
          <Button
            variant="ghost"
            size="sm"
            onClick={onClose}
            className="h-8 w-8 p-0"
          >
            <X className="w-4 h-4" />
          </Button>
        </div>

        {/* Progress bar */}
        {progress.stage !== 'error' && progress.stage !== 'complete' && (
          <div className="mb-4">
            <div className="flex justify-between text-sm text-gray-600 mb-1">
              <span>{progress.message}</span>
              <span>{progress.progress}%</span>
            </div>
            <div className="w-full bg-gray-200 rounded-full h-2">
              <div
                className={`h-2 rounded-full transition-all duration-300 ${getProgressColor(progress.stage)}`}
                style={{ width: `${progress.progress}%` }}
              />
            </div>
          </div>
        )}

        {/* Message */}
        <div className="mb-4">
          <p className="text-sm text-gray-700">{progress.message}</p>
          {progress.error && (
            <p className="text-sm text-red-600 mt-2 p-2 bg-red-50 rounded border border-red-200">
              {progress.error}
            </p>
          )}
        </div>

        {/* Action buttons */}
        <div className="flex justify-end gap-2">
          {progress.stage === 'error' && onRetry && (
            <Button onClick={onRetry} size="sm">
              Retry
            </Button>
          )}
          <Button
            variant={progress.stage === 'complete' ? 'default' : 'outline'}
            onClick={onClose}
            size="sm"
          >
            {progress.stage === 'complete' ? 'Done' : 'Cancel'}
          </Button>
        </div>

        {/* Stage indicators */}
        <div className="mt-4 flex justify-between text-xs text-gray-400">
          {['preparing', 'generating', 'optimizing', 'downloading', 'complete'].map((stage, index) => {
            const isCurrent = progress.stage === stage;
            const isPast = ['preparing', 'generating', 'optimizing', 'downloading', 'complete'].indexOf(progress.stage) > index;
            const isError = progress.stage === 'error';

            return (
              <div
                key={stage}
                className={`flex flex-col items-center ${
                  isCurrent ? 'text-blue-600' : isPast ? 'text-green-600' : isError ? 'text-red-600' : 'text-gray-400'
                }`}
              >
                <div
                  className={`w-2 h-2 rounded-full mb-1 ${
                    isCurrent ? 'bg-blue-600' : isPast ? 'bg-green-600' : isError ? 'bg-red-600' : 'bg-gray-300'
                  }`}
                />
                <span className="capitalize">{stage}</span>
              </div>
            );
          })}
        </div>

        {/* Tips for different stages */}
        {progress.stage === 'generating' && (
          <div className="mt-3 p-2 bg-blue-50 rounded text-xs text-blue-700">
            💡 Tip: Large designs may take longer to process
          </div>
        )}

        {progress.stage === 'optimizing' && (
          <div className="mt-3 p-2 bg-yellow-50 rounded text-xs text-yellow-700">
            🔧 Optimizing cut paths for efficient laser operation
          </div>
        )}

        {progress.stage === 'complete' && (
          <div className="mt-3 p-2 bg-green-50 rounded text-xs text-green-700">
            ✅ File downloaded successfully! Check your Downloads folder
          </div>
        )}
      </div>
    </div>
  );
}