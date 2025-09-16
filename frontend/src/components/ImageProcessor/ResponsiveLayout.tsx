'use client';

import React, { useState } from 'react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import {
  PanelLeftOpen,
  PanelRightOpen,
  X,
  Menu
} from 'lucide-react';

interface ResponsiveLayoutProps {
  uploadPanel: React.ReactNode;
  previewPanel: React.ReactNode;
  controlsPanel: React.ReactNode;
  className?: string;
}

export const ResponsiveLayout: React.FC<ResponsiveLayoutProps> = ({
  uploadPanel,
  previewPanel,
  controlsPanel,
  className
}) => {
  const [leftPanelOpen, setLeftPanelOpen] = useState(true);
  const [rightPanelOpen, setRightPanelOpen] = useState(true);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [activeMobilePanel, setActiveMobilePanel] = useState<'upload' | 'controls' | 'preview'>('preview');

  return (
    <div className={cn('h-full w-full', className)}>
      {/* Desktop Layout */}
      <div className="hidden lg:flex h-full">
        {/* Left Panel - Upload */}
        <div
          className={cn(
            'transition-all duration-300 ease-in-out border-r border-gray-200 bg-white',
            leftPanelOpen ? 'w-80' : 'w-0 overflow-hidden'
          )}
        >
          <div className="h-full p-4 overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-semibold">Upload & Images</h2>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setLeftPanelOpen(false)}
                className="h-8 w-8 p-0"
              >
                <PanelLeftOpen className="w-4 h-4" />
              </Button>
            </div>
            {uploadPanel}
          </div>
        </div>

        {/* Left Panel Toggle (when closed) */}
        {!leftPanelOpen && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setLeftPanelOpen(true)}
            className="absolute left-2 top-2 z-10 h-8 w-8 p-0 bg-white border border-gray-200 hover:bg-gray-50"
          >
            <PanelLeftOpen className="w-4 h-4 rotate-180" />
          </Button>
        )}

        {/* Center Panel - Preview */}
        <div className="flex-1 bg-gray-50 relative">
          <div className="h-full p-4 overflow-y-auto">
            {previewPanel}
          </div>
        </div>

        {/* Right Panel - Controls */}
        <div
          className={cn(
            'transition-all duration-300 ease-in-out border-l border-gray-200 bg-white',
            rightPanelOpen ? 'w-80' : 'w-0 overflow-hidden'
          )}
        >
          <div className="h-full p-4 overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-semibold">Controls & Export</h2>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setRightPanelOpen(false)}
                className="h-8 w-8 p-0"
              >
                <PanelRightOpen className="w-4 h-4" />
              </Button>
            </div>
            {controlsPanel}
          </div>
        </div>

        {/* Right Panel Toggle (when closed) */}
        {!rightPanelOpen && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setRightPanelOpen(true)}
            className="absolute right-2 top-2 z-10 h-8 w-8 p-0 bg-white border border-gray-200 hover:bg-gray-50"
          >
            <PanelRightOpen className="w-4 h-4 rotate-180" />
          </Button>
        )}
      </div>

      {/* Mobile Layout */}
      <div className="lg:hidden h-full flex flex-col">
        {/* Mobile Header */}
        <div className="flex items-center justify-between p-4 border-b border-gray-200 bg-white">
          <h1 className="text-lg font-semibold">Image Processor</h1>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            className="h-8 w-8 p-0"
          >
            {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
          </Button>
        </div>

        {/* Mobile Navigation */}
        {mobileMenuOpen && (
          <div className="bg-white border-b border-gray-200 p-2">
            <div className="flex space-x-1">
              {[
                { key: 'upload' as const, label: 'Upload' },
                { key: 'preview' as const, label: 'Preview' },
                { key: 'controls' as const, label: 'Controls' }
              ].map((tab) => (
                <Button
                  key={tab.key}
                  variant={activeMobilePanel === tab.key ? 'default' : 'ghost'}
                  size="sm"
                  onClick={() => {
                    setActiveMobilePanel(tab.key);
                    setMobileMenuOpen(false);
                  }}
                  className="flex-1"
                >
                  {tab.label}
                </Button>
              ))}
            </div>
          </div>
        )}

        {/* Mobile Content */}
        <div className="flex-1 overflow-hidden">
          <div className="h-full p-4 overflow-y-auto">
            {activeMobilePanel === 'upload' && (
              <div>
                <h2 className="text-lg font-semibold mb-4">Upload & Images</h2>
                {uploadPanel}
              </div>
            )}
            {activeMobilePanel === 'preview' && (
              <div>
                <h2 className="text-lg font-semibold mb-4">Preview</h2>
                {previewPanel}
              </div>
            )}
            {activeMobilePanel === 'controls' && (
              <div>
                <h2 className="text-lg font-semibold mb-4">Controls & Export</h2>
                {controlsPanel}
              </div>
            )}
          </div>
        </div>

        {/* Mobile Tab Indicator */}
        <div className="bg-white border-t border-gray-200 p-2">
          <div className="flex justify-center space-x-2">
            {[
              { key: 'upload' as const, label: 'Upload' },
              { key: 'preview' as const, label: 'Preview' },
              { key: 'controls' as const, label: 'Controls' }
            ].map((tab) => (
              <button
                key={tab.key}
                onClick={() => setActiveMobilePanel(tab.key)}
                className={cn(
                  'h-2 w-8 rounded-full transition-colors',
                  activeMobilePanel === tab.key ? 'bg-blue-500' : 'bg-gray-300'
                )}
                aria-label={`Switch to ${tab.label} panel`}
              />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};