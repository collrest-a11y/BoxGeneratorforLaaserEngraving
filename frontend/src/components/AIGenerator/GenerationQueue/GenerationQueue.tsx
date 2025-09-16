'use client';

import React from 'react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { GenerationJob } from '@/types/ai-generation';
import {
  Clock,
  X,
  RotateCcw,
  CheckCircle,
  AlertCircle,
  Play,
  Pause,
  Calendar
} from 'lucide-react';

interface GenerationQueueProps {
  jobs: GenerationJob[];
  currentJob: GenerationJob | null;
  onJobCancel: (jobId: string) => void;
  onJobRetry: (jobId: string) => void;
  className?: string;
}

export const GenerationQueue: React.FC<GenerationQueueProps> = ({
  jobs,
  currentJob,
  onJobCancel,
  onJobRetry,
  className
}) => {
  const queuedJobs = jobs.filter(job => job.status === 'queued');
  const processingJobs = jobs.filter(job => job.status === 'processing');
  const completedJobs = jobs.filter(job =>
    job.status === 'completed' || job.status === 'failed' || job.status === 'cancelled'
  );

  const formatDuration = (startTime?: Date, endTime?: Date) => {
    if (!startTime) return '--';
    const end = endTime || new Date();
    const diff = Math.floor((end.getTime() - startTime.getTime()) / 1000);
    return `${diff}s`;
  };

  const getStatusIcon = (status: GenerationJob['status']) => {
    switch (status) {
      case 'queued':
        return <Clock className="w-4 h-4 text-blue-500" />;
      case 'processing':
        return <Play className="w-4 h-4 text-blue-600 animate-pulse" />;
      case 'completed':
        return <CheckCircle className="w-4 h-4 text-green-500" />;
      case 'failed':
        return <AlertCircle className="w-4 h-4 text-red-500" />;
      case 'cancelled':
        return <Pause className="w-4 h-4 text-gray-500" />;
      default:
        return <Clock className="w-4 h-4 text-gray-400" />;
    }
  };

  const getStatusColor = (status: GenerationJob['status']) => {
    switch (status) {
      case 'queued':
        return 'bg-blue-50 border-blue-200';
      case 'processing':
        return 'bg-blue-100 border-blue-300';
      case 'completed':
        return 'bg-green-50 border-green-200';
      case 'failed':
        return 'bg-red-50 border-red-200';
      case 'cancelled':
        return 'bg-gray-50 border-gray-200';
      default:
        return 'bg-gray-50 border-gray-200';
    }
  };

  return (
    <div className={cn('bg-white border-l border-gray-200 flex flex-col h-full', className)}>
      {/* Header */}
      <div className="p-4 border-b border-gray-200">
        <h3 className="text-lg font-medium text-gray-900">Generation Queue</h3>
        <p className="text-sm text-gray-600 mt-1">
          {processingJobs.length + queuedJobs.length} active • {completedJobs.length} completed
        </p>
      </div>

      {/* Queue List */}
      <div className="flex-1 overflow-y-auto">
        {jobs.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-32 text-gray-500">
            <Clock className="w-8 h-8 mb-2" />
            <p className="text-sm">No generation jobs yet</p>
          </div>
        ) : (
          <div className="p-4 space-y-3">
            {/* Current Processing Job */}
            {processingJobs.map((job) => (
              <div
                key={job.id}
                className={cn(
                  'p-3 rounded-lg border-2',
                  getStatusColor(job.status),
                  job.id === currentJob?.id && 'ring-2 ring-blue-300'
                )}
              >
                <div className="flex items-start justify-between">
                  <div className="flex items-start space-x-3 flex-1 min-w-0">
                    {getStatusIcon(job.status)}
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-gray-900 truncate">
                        {job.parameters.prompt}
                      </p>
                      <div className="flex items-center space-x-2 mt-1">
                        <span className="text-xs text-gray-500">
                          {job.parameters.batchSize} image{job.parameters.batchSize > 1 ? 's' : ''} •
                          {job.parameters.width}×{job.parameters.height}
                        </span>
                        <span className="text-xs text-blue-600 font-medium">
                          {Math.round(job.progress)}% complete
                        </span>
                      </div>

                      {/* Progress Bar */}
                      <div className="w-full bg-gray-200 rounded-full h-1.5 mt-2">
                        <div
                          className="bg-blue-600 h-1.5 rounded-full transition-all duration-300"
                          style={{ width: `${job.progress}%` }}
                        />
                      </div>

                      <div className="flex items-center justify-between text-xs text-gray-500 mt-1">
                        <span>
                          Started: {formatDuration(job.startedAt, new Date())} ago
                        </span>
                        <span>
                          ETA: {Math.max(0, Math.round((100 - job.progress) / 10))}s
                        </span>
                      </div>
                    </div>
                  </div>

                  {job.status === 'processing' && (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => onJobCancel(job.id)}
                      className="text-red-600 hover:text-red-700 hover:bg-red-50"
                    >
                      <X className="w-4 h-4" />
                    </Button>
                  )}
                </div>
              </div>
            ))}

            {/* Queued Jobs */}
            {queuedJobs.map((job, index) => (
              <div
                key={job.id}
                className={cn('p-3 rounded-lg border', getStatusColor(job.status))}
              >
                <div className="flex items-start justify-between">
                  <div className="flex items-start space-x-3 flex-1 min-w-0">
                    {getStatusIcon(job.status)}
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-gray-900 truncate">
                        {job.parameters.prompt}
                      </p>
                      <div className="flex items-center justify-between mt-1">
                        <span className="text-xs text-gray-500">
                          {job.parameters.batchSize} image{job.parameters.batchSize > 1 ? 's' : ''} •
                          {job.parameters.width}×{job.parameters.height}
                        </span>
                        <span className="text-xs text-blue-600 font-medium">
                          #{index + 1} in queue
                        </span>
                      </div>
                      <div className="text-xs text-gray-500 mt-1">
                        <Calendar className="w-3 h-3 inline mr-1" />
                        Queued {formatDuration(job.queuedAt, new Date())} ago
                      </div>
                    </div>
                  </div>

                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => onJobCancel(job.id)}
                    className="text-gray-600 hover:text-red-700 hover:bg-red-50"
                  >
                    <X className="w-4 h-4" />
                  </Button>
                </div>
              </div>
            ))}

            {/* Recent Completed Jobs */}
            {completedJobs.slice(0, 5).map((job) => (
              <div
                key={job.id}
                className={cn('p-3 rounded-lg border', getStatusColor(job.status))}
              >
                <div className="flex items-start justify-between">
                  <div className="flex items-start space-x-3 flex-1 min-w-0">
                    {getStatusIcon(job.status)}
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-gray-900 truncate">
                        {job.parameters.prompt}
                      </p>
                      <div className="flex items-center justify-between mt-1">
                        <span className="text-xs text-gray-500">
                          {job.parameters.batchSize} image{job.parameters.batchSize > 1 ? 's' : ''} •
                          Duration: {formatDuration(job.startedAt, job.completedAt)}
                        </span>
                        {job.status === 'completed' && (
                          <span className="text-xs text-green-600 font-medium">
                            {job.results.length} result{job.results.length > 1 ? 's' : ''}
                          </span>
                        )}
                      </div>

                      {job.error && (
                        <p className="text-xs text-red-600 mt-1">{job.error}</p>
                      )}
                    </div>
                  </div>

                  {job.status === 'failed' && (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => onJobRetry(job.id)}
                      className="text-blue-600 hover:text-blue-700 hover:bg-blue-50"
                    >
                      <RotateCcw className="w-4 h-4" />
                    </Button>
                  )}
                </div>
              </div>
            ))}

            {/* Show More Button for Completed Jobs */}
            {completedJobs.length > 5 && (
              <Button
                variant="ghost"
                className="w-full text-gray-600 hover:text-gray-800"
              >
                Show {completedJobs.length - 5} more completed jobs
              </Button>
            )}
          </div>
        )}
      </div>

      {/* Queue Statistics */}
      <div className="border-t border-gray-200 p-4 bg-gray-50">
        <div className="grid grid-cols-3 gap-4 text-center">
          <div>
            <p className="text-xs text-gray-500">Queued</p>
            <p className="text-lg font-semibold text-blue-600">{queuedJobs.length}</p>
          </div>
          <div>
            <p className="text-xs text-gray-500">Processing</p>
            <p className="text-lg font-semibold text-blue-600">{processingJobs.length}</p>
          </div>
          <div>
            <p className="text-xs text-gray-500">Completed</p>
            <p className="text-lg font-semibold text-green-600">{completedJobs.length}</p>
          </div>
        </div>
      </div>
    </div>
  );
};