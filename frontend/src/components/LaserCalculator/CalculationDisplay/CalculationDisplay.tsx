'use client';

import React from 'react';
import {
  Zap,
  Clock,
  Target,
  Activity,
  Layers,
  DollarSign,
  AlertTriangle,
  CheckCircle,
  Loader2,
  TrendingUp,
  BarChart3,
  Timer
} from 'lucide-react';
import { LaserCalculationResult, LaserParameters } from '@/types';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { cn } from '@/lib/utils';

interface CalculationDisplayProps {
  result?: LaserCalculationResult;
  isCalculating: boolean;
  className?: string;
}

export function CalculationDisplay({
  result,
  isCalculating,
  className,
}: CalculationDisplayProps) {
  if (isCalculating) {
    return (
      <div className={cn('calculation-display', className)}>
        <div className="flex items-center justify-center p-8 border-2 border-dashed border-gray-300 dark:border-gray-600 rounded-lg">
          <div className="text-center space-y-3">
            <Loader2 className="w-8 h-8 animate-spin mx-auto text-blue-500" />
            <p className="text-sm text-gray-600 dark:text-gray-400">
              Calculating optimal parameters...
            </p>
          </div>
        </div>
      </div>
    );
  }

  if (!result) {
    return (
      <div className={cn('calculation-display', className)}>
        <div className="flex items-center justify-center p-8 border-2 border-dashed border-gray-300 dark:border-gray-600 rounded-lg">
          <div className="text-center space-y-3">
            <BarChart3 className="w-8 h-8 mx-auto text-gray-400" />
            <p className="text-sm text-gray-600 dark:text-gray-400">
              Select material and parameters to see calculations
            </p>
          </div>
        </div>
      </div>
    );
  }

  const getConfidenceColor = (confidence: number) => {
    if (confidence >= 0.8) return 'text-green-600';
    if (confidence >= 0.6) return 'text-yellow-600';
    return 'text-red-600';
  };

  const getConfidenceLabel = (confidence: number) => {
    if (confidence >= 0.9) return 'Excellent';
    if (confidence >= 0.8) return 'Very Good';
    if (confidence >= 0.7) return 'Good';
    if (confidence >= 0.6) return 'Fair';
    if (confidence >= 0.5) return 'Low';
    return 'Very Low';
  };

  const formatTime = (minutes: number) => {
    if (minutes < 1) {
      return `${Math.round(minutes * 60)}s`;
    } else if (minutes < 60) {
      return `${Math.round(minutes)}m`;
    } else {
      const hours = Math.floor(minutes / 60);
      const mins = Math.round(minutes % 60);
      return `${hours}h ${mins}m`;
    }
  };

  const formatCurrency = (amount: number) => {
    return `$${amount.toFixed(2)}`;
  };

  return (
    <div className={cn('calculation-display space-y-6', className)}>
      {/* Header with Confidence */}
      <div className="flex items-center justify-between">
        <h3 className="text-lg font-semibold text-gray-900 dark:text-white">
          Calculation Results
        </h3>
        <div className="flex items-center gap-2">
          <div className="text-right">
            <div className="text-xs text-gray-500">Confidence</div>
            <div className={cn('text-sm font-medium', getConfidenceColor(result.confidence))}>
              {getConfidenceLabel(result.confidence)} ({(result.confidence * 100).toFixed(0)}%)
            </div>
          </div>
          <div className="w-12 h-12 relative">
            <Progress
              value={result.confidence * 100}
              className="w-full h-2"
            />
            <div className="absolute inset-0 flex items-center justify-center">
              {result.confidence >= 0.8 ? (
                <CheckCircle className="w-6 h-6 text-green-600" />
              ) : result.confidence >= 0.6 ? (
                <TrendingUp className="w-6 h-6 text-yellow-600" />
              ) : (
                <AlertTriangle className="w-6 h-6 text-red-600" />
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Main Parameters Grid */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {/* Power */}
        <div className="bg-white dark:bg-gray-800 p-4 rounded-lg border border-gray-200 dark:border-gray-700">
          <div className="flex items-center gap-3 mb-2">
            <div className="p-2 bg-red-100 dark:bg-red-900/30 rounded-lg">
              <Zap className="w-4 h-4 text-red-600" />
            </div>
            <div>
              <div className="text-xs text-gray-500">Laser Power</div>
              <div className="text-lg font-bold text-gray-900 dark:text-white">
                {result.parameters.power}%
              </div>
            </div>
          </div>
          <div className="w-full bg-gray-200 dark:bg-gray-700 rounded-full h-2">
            <div
              className="bg-red-500 h-2 rounded-full transition-all duration-300"
              style={{ width: `${result.parameters.power}%` }}
            />
          </div>
        </div>

        {/* Speed */}
        <div className="bg-white dark:bg-gray-800 p-4 rounded-lg border border-gray-200 dark:border-gray-700">
          <div className="flex items-center gap-3 mb-2">
            <div className="p-2 bg-blue-100 dark:bg-blue-900/30 rounded-lg">
              <Activity className="w-4 h-4 text-blue-600" />
            </div>
            <div>
              <div className="text-xs text-gray-500">Cut Speed</div>
              <div className="text-lg font-bold text-gray-900 dark:text-white">
                {result.parameters.speed}
              </div>
              <div className="text-xs text-gray-500">mm/min</div>
            </div>
          </div>
        </div>

        {/* Passes */}
        <div className="bg-white dark:bg-gray-800 p-4 rounded-lg border border-gray-200 dark:border-gray-700">
          <div className="flex items-center gap-3 mb-2">
            <div className="p-2 bg-green-100 dark:bg-green-900/30 rounded-lg">
              <Layers className="w-4 h-4 text-green-600" />
            </div>
            <div>
              <div className="text-xs text-gray-500">Passes</div>
              <div className="text-lg font-bold text-gray-900 dark:text-white">
                {result.parameters.passes}
              </div>
              <div className="text-xs text-gray-500">
                {result.parameters.passes === 1 ? 'Single pass' : 'Multi-pass'}
              </div>
            </div>
          </div>
        </div>

        {/* Estimated Time */}
        <div className="bg-white dark:bg-gray-800 p-4 rounded-lg border border-gray-200 dark:border-gray-700">
          <div className="flex items-center gap-3 mb-2">
            <div className="p-2 bg-purple-100 dark:bg-purple-900/30 rounded-lg">
              <Clock className="w-4 h-4 text-purple-600" />
            </div>
            <div>
              <div className="text-xs text-gray-500">Est. Time</div>
              <div className="text-lg font-bold text-gray-900 dark:text-white">
                {formatTime(result.estimatedTime)}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Advanced Parameters */}
      <div className="bg-gray-50 dark:bg-gray-800 p-4 rounded-lg">
        <h4 className="font-medium text-sm mb-3 flex items-center gap-2">
          <Target className="w-4 h-4" />
          Advanced Parameters
        </h4>
        <div className="grid grid-cols-2 md:grid-cols-3 gap-4 text-sm">
          <div>
            <span className="text-gray-500">Kerf Width:</span>
            <span className="ml-2 font-medium">{result.parameters.kerfWidth}mm</span>
          </div>
          <div>
            <span className="text-gray-500">Quality:</span>
            <Badge variant="outline" className="ml-2 capitalize">
              {result.parameters.quality}
            </Badge>
          </div>
          {result.parameters.pulseFrequency && (
            <div>
              <span className="text-gray-500">Pulse Freq:</span>
              <span className="ml-2 font-medium">{result.parameters.pulseFrequency}Hz</span>
            </div>
          )}
          {result.parameters.airAssist !== undefined && (
            <div>
              <span className="text-gray-500">Air Assist:</span>
              <Badge variant={result.parameters.airAssist ? 'default' : 'secondary'} className="ml-2">
                {result.parameters.airAssist ? 'On' : 'Off'}
              </Badge>
            </div>
          )}
        </div>
        {result.parameters.notes && (
          <div className="mt-3 pt-3 border-t border-gray-200 dark:border-gray-700">
            <div className="text-xs text-gray-500 mb-1">Notes:</div>
            <div className="text-sm">{result.parameters.notes}</div>
          </div>
        )}
      </div>

      {/* Cost Estimation (if available) */}
      {result.costEstimate && (
        <div className="bg-green-50 dark:bg-green-900/20 p-4 rounded-lg border border-green-200 dark:border-green-800">
          <h4 className="font-medium text-sm mb-3 flex items-center gap-2 text-green-800 dark:text-green-300">
            <DollarSign className="w-4 h-4" />
            Cost Estimation
          </h4>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
            <div>
              <span className="text-gray-600 dark:text-gray-400">Material:</span>
              <div className="font-medium text-green-800 dark:text-green-300">
                {formatCurrency(result.costEstimate.materialCost)}
              </div>
            </div>
            <div>
              <span className="text-gray-600 dark:text-gray-400">Time:</span>
              <div className="font-medium text-green-800 dark:text-green-300">
                {formatCurrency(result.costEstimate.timeCost)}
              </div>
            </div>
            <div>
              <span className="text-gray-600 dark:text-gray-400">Energy:</span>
              <div className="font-medium text-green-800 dark:text-green-300">
                {formatCurrency(result.costEstimate.energyCost)}
              </div>
            </div>
            <div className="md:border-l md:border-green-200 dark:md:border-green-700 md:pl-4">
              <span className="text-gray-600 dark:text-gray-400">Total:</span>
              <div className="font-bold text-lg text-green-800 dark:text-green-300">
                {formatCurrency(result.costEstimate.total)}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Warnings */}
      {result.warnings.length > 0 && (
        <div className="bg-amber-50 dark:bg-amber-900/20 p-4 rounded-lg border border-amber-200 dark:border-amber-800">
          <h4 className="font-medium text-sm mb-2 flex items-center gap-2 text-amber-800 dark:text-amber-300">
            <AlertTriangle className="w-4 h-4" />
            Warnings
          </h4>
          <ul className="space-y-1">
            {result.warnings.map((warning, index) => (
              <li key={index} className="text-sm text-amber-700 dark:text-amber-300 flex items-start gap-2">
                <span className="text-amber-500 mt-0.5">•</span>
                {warning}
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Recommendations */}
      {result.recommendations.length > 0 && (
        <div className="bg-blue-50 dark:bg-blue-900/20 p-4 rounded-lg border border-blue-200 dark:border-blue-800">
          <h4 className="font-medium text-sm mb-2 flex items-center gap-2 text-blue-800 dark:text-blue-300">
            <CheckCircle className="w-4 h-4" />
            Recommendations
          </h4>
          <ul className="space-y-1">
            {result.recommendations.map((recommendation, index) => (
              <li key={index} className="text-sm text-blue-700 dark:text-blue-300 flex items-start gap-2">
                <span className="text-blue-500 mt-0.5">•</span>
                {recommendation}
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Quick Stats Summary */}
      <div className="grid grid-cols-3 gap-4 pt-4 border-t border-gray-200 dark:border-gray-700">
        <div className="text-center">
          <div className="text-lg font-bold text-gray-900 dark:text-white">
            {(result.confidence * 100).toFixed(0)}%
          </div>
          <div className="text-xs text-gray-500">Accuracy</div>
        </div>
        <div className="text-center">
          <div className="text-lg font-bold text-gray-900 dark:text-white">
            {formatTime(result.estimatedTime)}
          </div>
          <div className="text-xs text-gray-500">Duration</div>
        </div>
        <div className="text-center">
          <div className="text-lg font-bold text-gray-900 dark:text-white">
            {result.parameters.passes}
          </div>
          <div className="text-xs text-gray-500">Pass{result.parameters.passes !== 1 ? 'es' : ''}</div>
        </div>
      </div>
    </div>
  );
}