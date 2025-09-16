'use client';

import React from 'react';
import { cn } from '@/lib/utils';
import { ProcessingJob } from '@/types/image-processing';
import {
  Clock,
  CheckCircle,
  XCircle,
  AlertCircle,
  Loader2,
  Pause
} from 'lucide-react';

interface ProcessingProgressProps {
  progress: number;
  status: ProcessingJob['status'];
  className?: string;
  showDetails?: boolean;
  estimatedTimeRemaining?: number;
  currentStage?: string;
  error?: string;
}

export const ProcessingProgress: React.FC<ProcessingProgressProps> = ({
  progress,
  status,
  className,
  showDetails = true,
  estimatedTimeRemaining,
  currentStage,
  error
}) => {
  const getStatusIcon = () => {
    switch (status) {
      case 'pending':
        return <Clock className="w-4 h-4 text-gray-500" />;
      case 'processing':
        return <Loader2 className="w-4 h-4 text-blue-500 animate-spin" />;
      case 'completed':
        return <CheckCircle className="w-4 h-4 text-green-500" />;
      case 'failed':
        return <XCircle className="w-4 h-4 text-red-500" />;
      case 'cancelled':
        return <Pause className="w-4 h-4 text-yellow-500" />;
      default:
        return <AlertCircle className="w-4 h-4 text-gray-500" />;
    }
  };

  const getStatusText = () => {
    switch (status) {
      case 'pending':
        return 'Queued for processing';
      case 'processing':
        return currentStage || 'Processing image...';
      case 'completed':
        return 'Processing completed';
      case 'failed':
        return error || 'Processing failed';
      case 'cancelled':
        return 'Processing cancelled';
      default:
        return 'Unknown status';
    }
  };

  const getStatusColor = () => {
    switch (status) {
      case 'pending':
        return 'text-gray-600';
      case 'processing':
        return 'text-blue-600';
      case 'completed':
        return 'text-green-600';
      case 'failed':
        return 'text-red-600';
      case 'cancelled':
        return 'text-yellow-600';
      default:
        return 'text-gray-600';
    }
  };

  const getProgressBarColor = () => {
    switch (status) {
      case 'processing':
        return 'bg-blue-500';
      case 'completed':
        return 'bg-green-500';
      case 'failed':
        return 'bg-red-500';
      case 'cancelled':
        return 'bg-yellow-500';
      default:
        return 'bg-gray-500';
    }
  };

  const formatTime = (seconds: number): string => {
    if (seconds < 60) {
      return `${Math.round(seconds)}s`;
    }
    const minutes = Math.floor(seconds / 60);
    const remainingSeconds = seconds % 60;
    return `${minutes}m ${Math.round(remainingSeconds)}s`;
  };

  return (
    <div className={cn('space-y-3', className)}>
      {/* Status Header */}
      <div className="flex items-center space-x-2">
        {getStatusIcon()}
        <span className={cn('text-sm font-medium', getStatusColor())}>
          {getStatusText()}
        </span>
        {status === 'processing' && (
          <span className="text-xs text-gray-500">
            {progress.toFixed(1)}%
          </span>
        )}
      </div>

      {/* Progress Bar */}
      {(status === 'processing' || status === 'completed') && (
        <div className="relative">
          <div className="w-full bg-gray-200 rounded-full h-2">
            <div
              className={cn('h-2 rounded-full transition-all duration-300', getProgressBarColor())}
              style={{ width: `${Math.min(progress, 100)}%` }}
            />
          </div>
          {status === 'processing' && (
            <div className="absolute right-0 top-0 h-2 w-8 bg-gradient-to-r from-transparent to-white opacity-50 rounded-full animate-pulse" />
          )}
        </div>
      )}

      {/* Details */}
      {showDetails && (
        <div className="space-y-1">
          {/* Estimated Time Remaining */}
          {status === 'processing' && estimatedTimeRemaining && (
            <div className="text-xs text-gray-500 flex items-center space-x-1">
              <Clock className="w-3 h-3" />
              <span>Est. {formatTime(estimatedTimeRemaining)} remaining</span>
            </div>
          )}

          {/* Error Details */}
          {status === 'failed' && error && (
            <div className="text-xs text-red-600 bg-red-50 border border-red-200 rounded p-2">
              <div className="flex items-start space-x-1">
                <AlertCircle className="w-3 h-3 mt-0.5 flex-shrink-0" />
                <span>{error}</span>
              </div>
            </div>
          )}

          {/* Processing Stages */}
          {status === 'processing' && (
            <div className="text-xs text-gray-500">
              <ProcessingStages currentStage={currentStage} progress={progress} />
            </div>
          )}
        </div>
      )}
    </div>
  );
};

interface ProcessingStagesProps {
  currentStage?: string;
  progress: number;
}

const ProcessingStages: React.FC<ProcessingStagesProps> = ({ currentStage, progress }) => {
  const stages = [
    { name: 'Uploading', range: [0, 10] },
    { name: 'Preprocessing', range: [10, 25] },
    { name: 'Edge Detection', range: [25, 45] },
    { name: 'Transform Application', range: [45, 75] },
    { name: 'Post-processing', range: [75, 90] },
    { name: 'Export Generation', range: [90, 100] }
  ];

  const getCurrentStageFromProgress = () => {
    return stages.find(stage => progress >= stage.range[0] && progress <= stage.range[1]);
  };

  const activeStage = currentStage || getCurrentStageFromProgress()?.name || 'Processing';

  return (
    <div className="space-y-1">
      <div className="font-medium">Current Stage: {activeStage}</div>
      <div className="flex space-x-1">
        {stages.map((stage, index) => {
          const isActive = stage.name === activeStage;
          const isCompleted = progress > stage.range[1];

          return (
            <div
              key={stage.name}
              className={cn(
                'flex-1 h-1 rounded-full transition-colors',
                {
                  'bg-green-400': isCompleted,
                  'bg-blue-400': isActive,
                  'bg-gray-200': !isActive && !isCompleted
                }
              )}
            />
          );
        })}
      </div>
      <div className="text-xs text-gray-400">
        {stages.map((stage, index) => (
          <span key={stage.name} className={cn('mr-2', {
            'text-blue-600 font-medium': stage.name === activeStage
          })}>
            {stage.name}
          </span>
        ))}
      </div>
    </div>
  );
};