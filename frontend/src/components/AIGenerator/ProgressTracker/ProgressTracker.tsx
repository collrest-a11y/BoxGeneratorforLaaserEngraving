'use client';

import React, { useEffect, useState } from 'react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { GenerationJob } from '@/types/ai-generation';
import {
  X,
  Clock,
  Zap,
  Cpu,
  HardDrive,
  Activity,
  Pause,
  Play,
  BarChart3
} from 'lucide-react';

interface ProgressTrackerProps {
  job: GenerationJob;
  queuePosition?: number;
  estimatedWaitTime?: number;
  onCancel: () => void;
  className?: string;
}

export const ProgressTracker: React.FC<ProgressTrackerProps> = ({
  job,
  queuePosition,
  estimatedWaitTime,
  onCancel,
  className
}) => {
  const [elapsedTime, setElapsedTime] = useState(0);
  const [currentStep, setCurrentStep] = useState<string>('Initializing...');

  useEffect(() => {
    if (job.status !== 'processing' || !job.startedAt) return;

    const interval = setInterval(() => {
      const elapsed = Math.floor((new Date().getTime() - job.startedAt!.getTime()) / 1000);
      setElapsedTime(elapsed);
    }, 1000);

    return () => clearInterval(interval);
  }, [job.status, job.startedAt]);

  useEffect(() => {
    // Update current step based on progress
    if (job.progress === 0) {
      setCurrentStep('Initializing model...');
    } else if (job.progress < 10) {
      setCurrentStep('Loading model weights...');
    } else if (job.progress < 20) {
      setCurrentStep('Processing prompt...');
    } else if (job.progress < 90) {
      setCurrentStep(`Generating image (step ${Math.floor(job.progress / 4)} of ${job.parameters.steps})`);
    } else if (job.progress < 95) {
      setCurrentStep('Optimizing for laser...');
    } else if (job.progress < 100) {
      setCurrentStep('Finalizing image...');
    } else {
      setCurrentStep('Complete!');
    }
  }, [job.progress, job.parameters.steps]);

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return mins > 0 ? `${mins}m ${secs}s` : `${secs}s`;
  };

  const getProgressColor = () => {
    if (job.progress < 30) return 'bg-blue-500';
    if (job.progress < 70) return 'bg-purple-500';
    return 'bg-green-500';
  };

  const estimatedTotal = job.estimatedDuration || (job.parameters.steps * 2);
  const remainingTime = Math.max(0, Math.ceil(estimatedTotal - elapsedTime));

  return (
    <div className={cn('bg-white border border-blue-200 rounded-lg overflow-hidden', className)}>
      {/* Header */}
      <div className="p-4 bg-gradient-to-r from-blue-50 to-purple-50 border-b border-blue-200">
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <div className="relative">
              <div className="w-8 h-8 bg-blue-100 rounded-full flex items-center justify-center">
                <Zap className="w-4 h-4 text-blue-600 animate-pulse" />
              </div>
              <div className="absolute -top-1 -right-1 w-3 h-3 bg-green-400 rounded-full animate-ping" />
            </div>

            <div>
              <h4 className="text-sm font-semibold text-gray-900">AI Generation in Progress</h4>
              <p className="text-xs text-gray-600">
                {job.parameters.batchSize} image{job.parameters.batchSize > 1 ? 's' : ''} •
                {job.parameters.width}×{job.parameters.height} •
                {job.parameters.steps} steps
              </p>
            </div>
          </div>

          <Button
            variant="ghost"
            size="sm"
            onClick={onCancel}
            className="text-red-600 hover:text-red-700 hover:bg-red-50"
          >
            <X className="w-4 h-4" />
          </Button>
        </div>
      </div>

      {/* Progress Bar */}
      <div className="p-4">
        <div className="space-y-4">
          {/* Main Progress */}
          <div>
            <div className="flex items-center justify-between text-sm mb-2">
              <span className="font-medium text-gray-900">{currentStep}</span>
              <span className="font-semibold text-blue-600">{Math.round(job.progress)}%</span>
            </div>

            <div className="w-full bg-gray-200 rounded-full h-2.5 overflow-hidden">
              <div
                className={cn(
                  'h-2.5 rounded-full transition-all duration-300 ease-out',
                  getProgressColor()
                )}
                style={{ width: `${Math.min(100, Math.max(0, job.progress))}%` }}
              />
            </div>
          </div>

          {/* Detailed Stats */}
          <div className="grid grid-cols-2 gap-4 pt-2 border-t border-gray-100">
            <div className="space-y-2">
              <div className="flex items-center space-x-2 text-xs text-gray-600">
                <Clock className="w-3 h-3" />
                <span>Time Elapsed</span>
              </div>
              <p className="text-sm font-semibold text-gray-900">
                {formatTime(elapsedTime)}
              </p>
            </div>

            <div className="space-y-2">
              <div className="flex items-center space-x-2 text-xs text-gray-600">
                <Activity className="w-3 h-3" />
                <span>ETA Remaining</span>
              </div>
              <p className="text-sm font-semibold text-gray-900">
                {job.progress >= 100 ? 'Complete!' : formatTime(remainingTime)}
              </p>
            </div>
          </div>

          {/* Queue Info */}
          {queuePosition && queuePosition > 1 && (
            <div className="p-3 bg-yellow-50 border border-yellow-200 rounded-lg">
              <div className="flex items-center space-x-2">
                <BarChart3 className="w-4 h-4 text-yellow-600" />
                <div className="text-sm">
                  <span className="font-medium text-yellow-800">
                    Position #{queuePosition} in queue
                  </span>
                  {estimatedWaitTime && (
                    <span className="text-yellow-600 ml-2">
                      • ~{formatTime(estimatedWaitTime)} wait
                    </span>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Prompt Preview */}
          <div className="space-y-2">
            <div className="flex items-center space-x-2 text-xs text-gray-600">
              <span>Prompt</span>
            </div>
            <p className="text-sm text-gray-700 bg-gray-50 p-2 rounded border line-clamp-2">
              {job.parameters.prompt}
            </p>
          </div>

          {/* System Resources (Mock) */}
          <div className="grid grid-cols-3 gap-3 pt-2 border-t border-gray-100">
            <div className="text-center">
              <div className="flex items-center justify-center space-x-1 text-xs text-gray-500 mb-1">
                <Cpu className="w-3 h-3" />
                <span>GPU</span>
              </div>
              <div className="text-sm font-semibold text-green-600">85%</div>
              <div className="w-full bg-gray-200 rounded-full h-1 mt-1">
                <div className="bg-green-500 h-1 rounded-full" style={{ width: '85%' }} />
              </div>
            </div>

            <div className="text-center">
              <div className="flex items-center justify-center space-x-1 text-xs text-gray-500 mb-1">
                <HardDrive className="w-3 h-3" />
                <span>VRAM</span>
              </div>
              <div className="text-sm font-semibold text-blue-600">12.1GB</div>
              <div className="w-full bg-gray-200 rounded-full h-1 mt-1">
                <div className="bg-blue-500 h-1 rounded-full" style={{ width: '76%' }} />
              </div>
            </div>

            <div className="text-center">
              <div className="flex items-center justify-center space-x-1 text-xs text-gray-500 mb-1">
                <Activity className="w-3 h-3" />
                <span>Speed</span>
              </div>
              <div className="text-sm font-semibold text-purple-600">2.3 it/s</div>
              <div className="text-xs text-gray-500 mt-1">
                {job.parameters.sampler}
              </div>
            </div>
          </div>

          {/* Laser Optimization Status */}
          {job.parameters.laserOptimization.enabled && (
            <div className="bg-green-50 border border-green-200 rounded-lg p-3">
              <div className="flex items-center space-x-2">
                <Zap className="w-4 h-4 text-green-600" />
                <div className="text-sm">
                  <span className="font-medium text-green-800">Laser Optimization Enabled</span>
                  <p className="text-green-700 text-xs mt-1">
                    Contrast: +{Math.round(job.parameters.laserOptimization.contrastBoost * 100)}% •
                    Edge Enhancement: +{Math.round(job.parameters.laserOptimization.edgeEnhancement * 100)}% •
                    Material: {job.parameters.laserOptimization.materialType}
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* Generation Tips */}
          <div className="bg-blue-50 border border-blue-200 rounded-lg p-3">
            <div className="text-xs text-blue-800">
              <p className="font-medium mb-1">💡 Generation Tip</p>
              <p>
                {job.progress < 50
                  ? "The AI is analyzing your prompt and building the initial image structure. This is the most compute-intensive phase."
                  : "Now refining details and applying laser-specific optimizations for the best engraving results."
                }
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};