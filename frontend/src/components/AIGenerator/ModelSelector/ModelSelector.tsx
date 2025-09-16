'use client';

import React, { useState } from 'react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { AIModel } from '@/types/ai-generation';
import {
  ChevronDown,
  Check,
  Download,
  Cpu,
  Cloud,
  HardDrive,
  Wifi,
  WifiOff,
  AlertCircle,
  CheckCircle,
  Loader2,
  Info
} from 'lucide-react';

interface ModelSelectorProps {
  models: AIModel[];
  activeModel: AIModel | null;
  onModelSelect: (model: AIModel) => void;
  className?: string;
}

export const ModelSelector: React.FC<ModelSelectorProps> = ({
  models,
  activeModel,
  onModelSelect,
  className
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [downloadingModels, setDownloadingModels] = useState<Set<string>>(new Set());

  const handleModelSelect = (model: AIModel) => {
    if (model.status === 'available') {
      onModelSelect(model);
      setIsOpen(false);
    }
  };

  const handleDownloadModel = async (model: AIModel) => {
    if (model.status === 'available' || downloadingModels.has(model.id)) {
      return;
    }

    setDownloadingModels(prev => new Set([...prev, model.id]));

    try {
      // Simulate model download
      await new Promise(resolve => setTimeout(resolve, 3000));

      // In real implementation, this would trigger an API call
      console.log(`Downloading model: ${model.name}`);

      // Update model status (this would come from the API in real implementation)
      setDownloadingModels(prev => {
        const next = new Set(prev);
        next.delete(model.id);
        return next;
      });
    } catch (error) {
      console.error('Model download failed:', error);
      setDownloadingModels(prev => {
        const next = new Set(prev);
        next.delete(model.id);
        return next;
      });
    }
  };

  const getStatusIcon = (model: AIModel) => {
    if (downloadingModels.has(model.id)) {
      return <Loader2 className="w-4 h-4 text-blue-500 animate-spin" />;
    }

    switch (model.status) {
      case 'available':
        return <CheckCircle className="w-4 h-4 text-green-500" />;
      case 'downloading':
        return <Download className="w-4 h-4 text-blue-500 animate-pulse" />;
      case 'installing':
        return <Loader2 className="w-4 h-4 text-blue-500 animate-spin" />;
      case 'error':
        return <AlertCircle className="w-4 h-4 text-red-500" />;
      case 'inactive':
        return <Download className="w-4 h-4 text-gray-400" />;
      default:
        return <AlertCircle className="w-4 h-4 text-gray-400" />;
    }
  };

  const getStatusText = (model: AIModel) => {
    if (downloadingModels.has(model.id)) {
      return 'Downloading...';
    }

    switch (model.status) {
      case 'available':
        return 'Ready';
      case 'downloading':
        return `${model.downloadProgress || 0}% downloaded`;
      case 'installing':
        return 'Installing...';
      case 'error':
        return 'Error';
      case 'inactive':
        return 'Not downloaded';
      default:
        return 'Unknown';
    }
  };

  const localModels = models.filter(m => m.isLocal);
  const cloudModels = models.filter(m => !m.isLocal);

  return (
    <div className={cn('relative', className)}>
      {/* Model Selector Button */}
      <Button
        variant="outline"
        onClick={() => setIsOpen(!isOpen)}
        className="flex items-center justify-between min-w-[200px]"
      >
        <div className="flex items-center space-x-2">
          {activeModel ? (
            <>
              {activeModel.isLocal ? (
                <HardDrive className="w-4 h-4 text-blue-600" />
              ) : (
                <Cloud className="w-4 h-4 text-purple-600" />
              )}
              <span className="font-medium">{activeModel.name}</span>
            </>
          ) : (
            <>
              <AlertCircle className="w-4 h-4 text-gray-400" />
              <span className="text-gray-600">Select Model</span>
            </>
          )}
        </div>
        <ChevronDown className={cn(
          'w-4 h-4 transition-transform duration-200',
          isOpen && 'transform rotate-180'
        )} />
      </Button>

      {/* Dropdown Menu */}
      {isOpen && (
        <div className="absolute top-full left-0 right-0 mt-2 bg-white border border-gray-200 rounded-lg shadow-lg z-50 max-h-96 overflow-y-auto">
          {/* Local Models Section */}
          {localModels.length > 0 && (
            <div className="p-2">
              <div className="flex items-center space-x-2 px-3 py-2 text-sm font-medium text-gray-700">
                <HardDrive className="w-4 h-4" />
                <span>Local Models</span>
              </div>

              {localModels.map((model) => (
                <div
                  key={model.id}
                  className={cn(
                    'flex items-center justify-between p-3 rounded-lg cursor-pointer transition-colors',
                    model.status === 'available'
                      ? 'hover:bg-gray-50'
                      : 'opacity-60 cursor-not-allowed',
                    activeModel?.id === model.id && 'bg-blue-50 border border-blue-200'
                  )}
                  onClick={() => handleModelSelect(model)}
                >
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center space-x-3">
                      {getStatusIcon(model)}

                      <div className="flex-1 min-w-0">
                        <div className="flex items-center space-x-2">
                          <h4 className="text-sm font-medium text-gray-900 truncate">
                            {model.name}
                          </h4>
                          {activeModel?.id === model.id && (
                            <Check className="w-4 h-4 text-blue-600" />
                          )}
                        </div>

                        <p className="text-xs text-gray-500 truncate mt-0.5">
                          {model.description}
                        </p>

                        <div className="flex items-center justify-between mt-2">
                          <div className="flex items-center space-x-3 text-xs text-gray-500">
                            <span>
                              Max: {model.capabilities.maxResolution.width}×{model.capabilities.maxResolution.height}
                            </span>
                            <span>v{model.version}</span>
                          </div>

                          <span className={cn(
                            'text-xs font-medium',
                            model.status === 'available' ? 'text-green-600' :
                            model.status === 'error' ? 'text-red-600' :
                            'text-blue-600'
                          )}>
                            {getStatusText(model)}
                          </span>
                        </div>

                        {/* Features */}
                        <div className="flex flex-wrap gap-1 mt-1">
                          {model.capabilities.features.slice(0, 3).map((feature) => (
                            <span
                              key={feature}
                              className="inline-flex items-center px-1.5 py-0.5 rounded text-xs font-medium bg-gray-100 text-gray-700"
                            >
                              {feature}
                            </span>
                          ))}
                          {model.capabilities.features.length > 3 && (
                            <span className="text-xs text-gray-500">
                              +{model.capabilities.features.length - 3} more
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Download Button for Inactive Models */}
                  {model.status === 'inactive' && (
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDownloadModel(model);
                      }}
                      disabled={downloadingModels.has(model.id)}
                      className="text-blue-600 hover:text-blue-700 hover:bg-blue-50"
                    >
                      {downloadingModels.has(model.id) ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Download className="w-4 h-4" />
                      )}
                    </Button>
                  )}
                </div>
              ))}
            </div>
          )}

          {/* Cloud Models Section */}
          {cloudModels.length > 0 && (
            <div className="p-2 border-t border-gray-100">
              <div className="flex items-center space-x-2 px-3 py-2 text-sm font-medium text-gray-700">
                <Cloud className="w-4 h-4" />
                <span>Cloud Models</span>
                <div className="flex items-center space-x-1 text-xs text-gray-500">
                  <Wifi className="w-3 h-3" />
                  <span>Requires internet</span>
                </div>
              </div>

              {cloudModels.map((model) => (
                <div
                  key={model.id}
                  className={cn(
                    'flex items-center justify-between p-3 rounded-lg cursor-pointer transition-colors',
                    model.status === 'available'
                      ? 'hover:bg-gray-50'
                      : 'opacity-60 cursor-not-allowed',
                    activeModel?.id === model.id && 'bg-purple-50 border border-purple-200'
                  )}
                  onClick={() => handleModelSelect(model)}
                >
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center space-x-3">
                      {getStatusIcon(model)}

                      <div className="flex-1 min-w-0">
                        <div className="flex items-center space-x-2">
                          <h4 className="text-sm font-medium text-gray-900 truncate">
                            {model.name}
                          </h4>
                          {activeModel?.id === model.id && (
                            <Check className="w-4 h-4 text-purple-600" />
                          )}
                        </div>

                        <p className="text-xs text-gray-500 truncate mt-0.5">
                          {model.description}
                        </p>

                        <div className="flex items-center justify-between mt-2">
                          <div className="flex items-center space-x-3 text-xs text-gray-500">
                            <span>
                              Max: {model.capabilities.maxResolution.width}×{model.capabilities.maxResolution.height}
                            </span>
                            <span>v{model.version}</span>
                          </div>

                          <span className={cn(
                            'text-xs font-medium',
                            model.status === 'available' ? 'text-green-600' :
                            model.status === 'error' ? 'text-red-600' :
                            'text-purple-600'
                          )}>
                            {getStatusText(model)}
                          </span>
                        </div>

                        {/* Features */}
                        <div className="flex flex-wrap gap-1 mt-1">
                          {model.capabilities.features.slice(0, 3).map((feature) => (
                            <span
                              key={feature}
                              className="inline-flex items-center px-1.5 py-0.5 rounded text-xs font-medium bg-purple-100 text-purple-700"
                            >
                              {feature}
                            </span>
                          ))}
                          {model.capabilities.features.length > 3 && (
                            <span className="text-xs text-gray-500">
                              +{model.capabilities.features.length - 3} more
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Footer Info */}
          <div className="p-3 border-t border-gray-100 bg-gray-50 text-xs text-gray-600">
            <div className="flex items-start space-x-2">
              <Info className="w-3 h-3 mt-0.5 flex-shrink-0" />
              <div>
                <p className="font-medium mb-1">Model Information:</p>
                <ul className="space-y-1">
                  <li>• Local models run on your hardware for privacy and speed</li>
                  <li>• Cloud models offer advanced capabilities but require internet</li>
                  <li>• Download may take several minutes depending on model size</li>
                </ul>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Backdrop */}
      {isOpen && (
        <div
          className="fixed inset-0 z-40"
          onClick={() => setIsOpen(false)}
        />
      )}
    </div>
  );
};