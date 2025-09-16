'use client';

import React, { useState, useEffect } from 'react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import {
  PanelLeft,
  PanelRight,
  LayoutGrid,
  Maximize2,
  Minimize2
} from 'lucide-react';

interface ResponsiveLayoutProps {
  promptPanel: React.ReactNode;
  galleryPanel: React.ReactNode;
  queuePanel: React.ReactNode;
  className?: string;
}

type LayoutMode = 'desktop' | 'tablet' | 'mobile';
type PanelVisibility = {
  prompt: boolean;
  gallery: boolean;
  queue: boolean;
};

export const ResponsiveLayout: React.FC<ResponsiveLayoutProps> = ({
  promptPanel,
  galleryPanel,
  queuePanel,
  className
}) => {
  const [layoutMode, setLayoutMode] = useState<LayoutMode>('desktop');
  const [panelVisibility, setPanelVisibility] = useState<PanelVisibility>({
    prompt: true,
    gallery: true,
    queue: true
  });
  const [isFullscreen, setIsFullscreen] = useState(false);

  // Detect screen size and adjust layout
  useEffect(() => {
    const checkScreenSize = () => {
      const width = window.innerWidth;
      if (width >= 1280) {
        setLayoutMode('desktop');
        setPanelVisibility({ prompt: true, gallery: true, queue: true });
      } else if (width >= 768) {
        setLayoutMode('tablet');
        setPanelVisibility({ prompt: true, gallery: true, queue: false });
      } else {
        setLayoutMode('mobile');
        setPanelVisibility({ prompt: true, gallery: false, queue: false });
      }
    };

    checkScreenSize();
    window.addEventListener('resize', checkScreenSize);
    return () => window.removeEventListener('resize', checkScreenSize);
  }, []);

  const togglePanel = (panel: keyof PanelVisibility) => {
    setPanelVisibility(prev => ({ ...prev, [panel]: !prev[panel] }));
  };

  const toggleFullscreen = () => {
    setIsFullscreen(!isFullscreen);
  };

  const getLayoutClasses = () => {
    const visiblePanels = Object.values(panelVisibility).filter(Boolean).length;

    if (layoutMode === 'mobile') {
      return 'flex flex-col h-full';
    }

    if (layoutMode === 'tablet') {
      return visiblePanels === 2
        ? 'grid grid-cols-2 h-full'
        : 'flex flex-col h-full';
    }

    // Desktop layout
    if (visiblePanels === 3) {
      return 'grid grid-cols-12 h-full';
    } else if (visiblePanels === 2) {
      return 'grid grid-cols-2 h-full';
    } else {
      return 'flex h-full';
    }
  };

  const getPanelClasses = (panel: keyof PanelVisibility) => {
    const visiblePanels = Object.values(panelVisibility).filter(Boolean).length;

    if (layoutMode === 'desktop' && visiblePanels === 3) {
      switch (panel) {
        case 'prompt':
          return 'col-span-4';
        case 'gallery':
          return 'col-span-5';
        case 'queue':
          return 'col-span-3';
        default:
          return '';
      }
    }

    return 'flex-1';
  };

  return (
    <div className={cn('relative h-full overflow-hidden', className)}>
      {/* Layout Controls */}
      <div className="absolute top-4 right-4 z-50 flex items-center space-x-2">
        {layoutMode !== 'desktop' && (
          <div className="bg-white border border-gray-200 rounded-lg shadow-sm p-1 flex space-x-1">
            <Button
              variant={panelVisibility.prompt ? 'default' : 'ghost'}
              size="sm"
              onClick={() => togglePanel('prompt')}
              className="text-xs"
            >
              <PanelLeft className="w-3 h-3 mr-1" />
              Prompt
            </Button>
            <Button
              variant={panelVisibility.gallery ? 'default' : 'ghost'}
              size="sm"
              onClick={() => togglePanel('gallery')}
              className="text-xs"
            >
              <LayoutGrid className="w-3 h-3 mr-1" />
              Gallery
            </Button>
            <Button
              variant={panelVisibility.queue ? 'default' : 'ghost'}
              size="sm"
              onClick={() => togglePanel('queue')}
              className="text-xs"
            >
              <PanelRight className="w-3 h-3 mr-1" />
              Queue
            </Button>
          </div>
        )}

        <Button
          variant="ghost"
          size="sm"
          onClick={toggleFullscreen}
          className="bg-white border border-gray-200 shadow-sm"
        >
          {isFullscreen ? (
            <Minimize2 className="w-4 h-4" />
          ) : (
            <Maximize2 className="w-4 h-4" />
          )}
        </Button>
      </div>

      {/* Main Layout */}
      <div className={cn(
        getLayoutClasses(),
        isFullscreen && 'fixed inset-0 z-40 bg-white'
      )}>
        {/* Prompt Panel */}
        {panelVisibility.prompt && (
          <div className={cn(
            'relative',
            getPanelClasses('prompt'),
            layoutMode === 'mobile' && 'border-b border-gray-200',
            layoutMode !== 'mobile' && 'border-r border-gray-200'
          )}>
            <div className="absolute inset-0 overflow-hidden">
              {promptPanel}
            </div>

            {/* Mobile Panel Header */}
            {layoutMode === 'mobile' && (
              <div className="absolute top-0 left-0 right-0 bg-white border-b border-gray-200 p-2 z-10">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-medium text-gray-900">AI Prompt Builder</h3>
                  <div className="flex space-x-1">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => togglePanel('gallery')}
                      className="text-xs"
                    >
                      Gallery
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => togglePanel('queue')}
                      className="text-xs"
                    >
                      Queue
                    </Button>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Gallery Panel */}
        {panelVisibility.gallery && (
          <div className={cn(
            'relative',
            getPanelClasses('gallery'),
            layoutMode === 'mobile' && 'border-b border-gray-200',
            (layoutMode === 'tablet' || (layoutMode === 'desktop' && panelVisibility.queue)) && 'border-r border-gray-200'
          )}>
            <div className="absolute inset-0 overflow-hidden">
              {galleryPanel}
            </div>

            {/* Mobile Panel Header */}
            {layoutMode === 'mobile' && (
              <div className="absolute top-0 left-0 right-0 bg-white border-b border-gray-200 p-2 z-10">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-medium text-gray-900">Generated Images</h3>
                  <div className="flex space-x-1">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => togglePanel('prompt')}
                      className="text-xs"
                    >
                      Prompt
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => togglePanel('queue')}
                      className="text-xs"
                    >
                      Queue
                    </Button>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Queue Panel */}
        {panelVisibility.queue && (
          <div className={cn(
            'relative',
            getPanelClasses('queue')
          )}>
            <div className="absolute inset-0 overflow-hidden">
              {queuePanel}
            </div>

            {/* Mobile Panel Header */}
            {layoutMode === 'mobile' && (
              <div className="absolute top-0 left-0 right-0 bg-white border-b border-gray-200 p-2 z-10">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-medium text-gray-900">Generation Queue</h3>
                  <div className="flex space-x-1">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => togglePanel('prompt')}
                      className="text-xs"
                    >
                      Prompt
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => togglePanel('gallery')}
                      className="text-xs"
                    >
                      Gallery
                    </Button>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Layout Indicator */}
      <div className="absolute bottom-4 left-4 z-50 text-xs text-gray-500 bg-white bg-opacity-75 px-2 py-1 rounded">
        {layoutMode} • {Object.values(panelVisibility).filter(Boolean).length} panels
      </div>

      {/* Responsive Breakpoint Indicators (Dev Mode) */}
      {process.env.NODE_ENV === 'development' && (
        <div className="fixed bottom-0 left-0 right-0 bg-black bg-opacity-80 text-white text-xs p-2 z-50">
          <div className="max-w-7xl mx-auto flex items-center justify-between">
            <div className="flex space-x-4">
              <span className={cn('px-2 py-1 rounded', layoutMode === 'mobile' && 'bg-red-600')}>
                Mobile (&lt;768px)
              </span>
              <span className={cn('px-2 py-1 rounded', layoutMode === 'tablet' && 'bg-yellow-600')}>
                Tablet (768px-1279px)
              </span>
              <span className={cn('px-2 py-1 rounded', layoutMode === 'desktop' && 'bg-green-600')}>
                Desktop (≥1280px)
              </span>
            </div>
            <span>
              {window.innerWidth}px × {window.innerHeight}px
            </span>
          </div>
        </div>
      )}

      {/* Fullscreen Overlay */}
      {isFullscreen && (
        <div
          className="fixed inset-0 bg-black bg-opacity-50 z-30"
          onClick={toggleFullscreen}
        />
      )}
    </div>
  );
};