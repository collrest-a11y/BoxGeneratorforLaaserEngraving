'use client';

import React, { useState } from 'react';
import {
  Save,
  Folder,
  Star,
  Trash2,
  Edit,
  Share,
  Download,
  Upload,
  Plus,
  Search,
  Filter,
  MoreVertical,
  Copy,
  Heart,
  Eye,
  Clock
} from 'lucide-react';
import { MaterialPreset, LaserMaterial, LaserCalculationResult } from '@/types';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';

interface PresetManagerProps {
  presets: MaterialPreset[];
  selectedMaterial?: LaserMaterial;
  currentCalculation?: LaserCalculationResult;
  thickness: number;
  onSavePreset: (preset: Omit<MaterialPreset, 'id' | 'createdAt' | 'updatedAt'>) => void;
  onLoadPreset: (preset: MaterialPreset) => void;
  onDeletePreset: (presetId: string) => void;
  onUpdatePreset: (preset: MaterialPreset) => void;
  onFavoriteToggle: (presetId: string) => void;
  className?: string;
}

const PRESET_CATEGORIES = [
  { value: 'all', label: 'All Presets' },
  { value: 'my-presets', label: 'My Presets' },
  { value: 'favorites', label: 'Favorites' },
  { value: 'public', label: 'Community' },
  { value: 'recent', label: 'Recently Used' },
];

export function PresetManager({
  presets,
  selectedMaterial,
  currentCalculation,
  thickness,
  onSavePreset,
  onLoadPreset,
  onDeletePreset,
  onUpdatePreset,
  onFavoriteToggle,
  className,
}: PresetManagerProps) {
  const [showSaveForm, setShowSaveForm] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [editingPreset, setEditingPreset] = useState<MaterialPreset | null>(null);

  // Save form state
  const [saveForm, setSaveForm] = useState({
    name: '',
    description: '',
    tags: '',
    public: false,
  });

  const resetSaveForm = () => {
    setSaveForm({
      name: '',
      description: '',
      tags: '',
      public: false,
    });
  };

  const handleSavePreset = () => {
    if (!selectedMaterial || !saveForm.name.trim()) return;

    const newPreset = {
      name: saveForm.name.trim(),
      description: saveForm.description.trim() || undefined,
      material: selectedMaterial,
      defaultThickness: thickness,
      tags: saveForm.tags.split(',').map(tag => tag.trim()).filter(Boolean),
      createdBy: 'current-user', // Replace with actual user ID
      public: saveForm.public,
      usageCount: 0,
    };

    onSavePreset(newPreset);
    setShowSaveForm(false);
    resetSaveForm();
  };

  const handleUpdatePreset = () => {
    if (!editingPreset) return;

    const updatedPreset = {
      ...editingPreset,
      name: saveForm.name.trim(),
      description: saveForm.description.trim() || undefined,
      tags: saveForm.tags.split(',').map(tag => tag.trim()).filter(Boolean),
      public: saveForm.public,
      updatedAt: new Date().toISOString(),
    };

    onUpdatePreset(updatedPreset);
    setEditingPreset(null);
    resetSaveForm();
  };

  const startEditing = (preset: MaterialPreset) => {
    setEditingPreset(preset);
    setSaveForm({
      name: preset.name,
      description: preset.description || '',
      tags: preset.tags.join(', '),
      public: preset.public,
    });
    setShowSaveForm(true);
  };

  const filteredPresets = presets.filter(preset => {
    // Search filter
    if (searchTerm) {
      const searchLower = searchTerm.toLowerCase();
      const matchesName = preset.name.toLowerCase().includes(searchLower);
      const matchesTags = preset.tags.some(tag => tag.toLowerCase().includes(searchLower));
      const matchesMaterial = preset.material.name.toLowerCase().includes(searchLower);
      if (!matchesName && !matchesTags && !matchesMaterial) {
        return false;
      }
    }

    // Category filter
    switch (selectedCategory) {
      case 'my-presets':
        return preset.createdBy === 'current-user';
      case 'favorites':
        return preset.rating && preset.rating >= 4;
      case 'public':
        return preset.public;
      case 'recent':
        return preset.usageCount > 0;
      default:
        return true;
    }
  });

  const canSavePreset = selectedMaterial && currentCalculation;

  return (
    <div className={cn('preset-manager space-y-4', className)}>
      {/* Header */}
      <div className="flex items-center justify-between">
        <h3 className="text-lg font-semibold text-gray-900 dark:text-white flex items-center gap-2">
          <Folder className="w-5 h-5" />
          Material Presets
        </h3>
        <div className="flex gap-2">
          <Button
            variant="outline"
            size="sm"
            disabled={!canSavePreset}
            onClick={() => {
              setEditingPreset(null);
              resetSaveForm();
              setShowSaveForm(true);
            }}
            className="flex items-center gap-2"
          >
            <Save className="w-4 h-4" />
            Save Current
          </Button>
        </div>
      </div>

      {/* Save/Edit Form */}
      {showSaveForm && (
        <div className="bg-blue-50 dark:bg-blue-900/20 p-4 rounded-lg border border-blue-200 dark:border-blue-800">
          <h4 className="font-medium text-sm mb-3 text-blue-800 dark:text-blue-300">
            {editingPreset ? 'Edit Preset' : 'Save New Preset'}
          </h4>
          <div className="space-y-3">
            <div>
              <Label htmlFor="preset-name" className="text-sm">Preset Name</Label>
              <Input
                id="preset-name"
                type="text"
                value={saveForm.name}
                onChange={(e) => setSaveForm(prev => ({ ...prev, name: e.target.value }))}
                placeholder="e.g., Plywood 3mm Standard Cut"
                className="mt-1"
              />
            </div>
            <div>
              <Label htmlFor="preset-description" className="text-sm">Description (optional)</Label>
              <Textarea
                id="preset-description"
                value={saveForm.description}
                onChange={(e) => setSaveForm(prev => ({ ...prev, description: e.target.value }))}
                placeholder="Brief description of when to use this preset..."
                rows={2}
                className="mt-1"
              />
            </div>
            <div>
              <Label htmlFor="preset-tags" className="text-sm">Tags (comma-separated)</Label>
              <Input
                id="preset-tags"
                type="text"
                value={saveForm.tags}
                onChange={(e) => setSaveForm(prev => ({ ...prev, tags: e.target.value }))}
                placeholder="e.g., wood, thin, precision"
                className="mt-1"
              />
            </div>
            <div className="flex items-center gap-2">
              <input
                type="checkbox"
                id="preset-public"
                checked={saveForm.public}
                onChange={(e) => setSaveForm(prev => ({ ...prev, public: e.target.checked }))}
                className="rounded border-gray-300 text-blue-600 focus:ring-blue-500"
              />
              <label htmlFor="preset-public" className="text-sm text-gray-700 dark:text-gray-300">
                Share with community
              </label>
            </div>
            <div className="flex gap-2 pt-2">
              <Button
                size="sm"
                onClick={editingPreset ? handleUpdatePreset : handleSavePreset}
                disabled={!saveForm.name.trim()}
              >
                {editingPreset ? 'Update Preset' : 'Save Preset'}
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  setShowSaveForm(false);
                  setEditingPreset(null);
                  resetSaveForm();
                }}
              >
                Cancel
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Search and Filters */}
      <div className="space-y-3">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-4 h-4 text-gray-400" />
          <Input
            type="text"
            placeholder="Search presets..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="pl-10"
          />
        </div>
        <div className="flex gap-2 overflow-x-auto pb-2">
          {PRESET_CATEGORIES.map((category) => (
            <button
              key={category.value}
              onClick={() => setSelectedCategory(category.value)}
              className={cn(
                'px-3 py-1.5 text-sm rounded-md border transition-colors whitespace-nowrap',
                selectedCategory === category.value
                  ? 'bg-blue-100 border-blue-300 text-blue-700 dark:bg-blue-900/30 dark:border-blue-600 dark:text-blue-300'
                  : 'bg-white border-gray-300 text-gray-700 hover:bg-gray-50 dark:bg-gray-800 dark:border-gray-600 dark:text-gray-300 dark:hover:bg-gray-700'
              )}
            >
              {category.label}
            </button>
          ))}
        </div>
      </div>

      {/* Presets List */}
      <div className="space-y-3 max-h-96 overflow-y-auto">
        {filteredPresets.length === 0 ? (
          <div className="text-center py-8 text-gray-500">
            <Folder className="w-8 h-8 mx-auto mb-2" />
            <p>No presets found.</p>
            {canSavePreset && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => setShowSaveForm(true)}
                className="mt-2"
              >
                Save your first preset
              </Button>
            )}
          </div>
        ) : (
          <div className="grid gap-3">
            {filteredPresets.map((preset) => (
              <div
                key={preset.id}
                className="bg-white dark:bg-gray-800 p-4 rounded-lg border border-gray-200 dark:border-gray-700 hover:shadow-md transition-shadow"
              >
                <div className="flex items-start justify-between mb-3">
                  <div className="flex-1">
                    <div className="flex items-center gap-2 mb-1">
                      <h4 className="font-medium text-sm">{preset.name}</h4>
                      <div className="flex items-center gap-1">
                        {preset.public && (
                          <Badge variant="outline" className="text-xs">Public</Badge>
                        )}
                        {preset.rating && (
                          <div className="flex items-center gap-1">
                            <Star className="w-3 h-3 fill-yellow-400 text-yellow-400" />
                            <span className="text-xs text-gray-500">{preset.rating}</span>
                          </div>
                        )}
                      </div>
                    </div>
                    {preset.description && (
                      <p className="text-xs text-gray-600 dark:text-gray-400 mb-2">
                        {preset.description}
                      </p>
                    )}
                    <div className="flex items-center gap-3 text-xs text-gray-500">
                      <span>{preset.material.name}</span>
                      <span>•</span>
                      <span>{preset.defaultThickness}mm</span>
                      <span>•</span>
                      <span className="flex items-center gap-1">
                        <Eye className="w-3 h-3" />
                        {preset.usageCount}
                      </span>
                    </div>
                    {preset.tags.length > 0 && (
                      <div className="flex flex-wrap gap-1 mt-2">
                        {preset.tags.map((tag, index) => (
                          <Badge key={index} variant="secondary" className="text-xs">
                            {tag}
                          </Badge>
                        ))}
                      </div>
                    )}
                  </div>
                  <div className="flex items-center gap-1 ml-3">
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => onFavoriteToggle(preset.id)}
                      className="p-1 h-auto"
                    >
                      <Heart
                        className={cn(
                          'w-4 h-4',
                          preset.rating && preset.rating >= 4
                            ? 'fill-red-500 text-red-500'
                            : 'text-gray-400'
                        )}
                      />
                    </Button>
                    <div className="relative group">
                      <Button
                        size="sm"
                        variant="ghost"
                        className="p-1 h-auto"
                      >
                        <MoreVertical className="w-4 h-4" />
                      </Button>
                      <div className="absolute right-0 top-8 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg shadow-lg opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all duration-200 z-10">
                        <div className="p-1 space-y-1 min-w-32">
                          <button
                            onClick={() => onLoadPreset(preset)}
                            className="w-full flex items-center gap-2 px-2 py-1 text-sm text-left hover:bg-gray-100 dark:hover:bg-gray-700 rounded"
                          >
                            <Download className="w-3 h-3" />
                            Load
                          </button>
                          <button
                            onClick={() => startEditing(preset)}
                            className="w-full flex items-center gap-2 px-2 py-1 text-sm text-left hover:bg-gray-100 dark:hover:bg-gray-700 rounded"
                          >
                            <Edit className="w-3 h-3" />
                            Edit
                          </button>
                          <button
                            onClick={() => {/* Copy preset logic */}}
                            className="w-full flex items-center gap-2 px-2 py-1 text-sm text-left hover:bg-gray-100 dark:hover:bg-gray-700 rounded"
                          >
                            <Copy className="w-3 h-3" />
                            Duplicate
                          </button>
                          <div className="border-t border-gray-200 dark:border-gray-600 my-1" />
                          <button
                            onClick={() => onDeletePreset(preset.id)}
                            className="w-full flex items-center gap-2 px-2 py-1 text-sm text-left hover:bg-red-100 dark:hover:bg-red-900/30 rounded text-red-600"
                          >
                            <Trash2 className="w-3 h-3" />
                            Delete
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Material Preview */}
                <div className="bg-gray-50 dark:bg-gray-700 p-3 rounded-md">
                  <div className="grid grid-cols-2 gap-4 text-xs">
                    <div>
                      <span className="text-gray-500">Material:</span>
                      <div className="flex items-center gap-2 mt-1">
                        <div
                          className="w-3 h-3 rounded border border-gray-300"
                          style={{ backgroundColor: preset.material.color }}
                        />
                        <span className="font-medium">{preset.material.type}</span>
                      </div>
                    </div>
                    <div>
                      <span className="text-gray-500">Category:</span>
                      <span className="block mt-1 font-medium capitalize">
                        {preset.material.category}
                      </span>
                    </div>
                    <div>
                      <span className="text-gray-500">Thickness:</span>
                      <span className="block mt-1 font-medium">
                        {preset.defaultThickness}mm
                      </span>
                    </div>
                    <div>
                      <span className="text-gray-500">Kerf:</span>
                      <span className="block mt-1 font-medium">
                        {preset.material.kerfCompensation}mm
                      </span>
                    </div>
                  </div>
                </div>

                {/* Quick Load Button */}
                <Button
                  size="sm"
                  onClick={() => onLoadPreset(preset)}
                  className="w-full mt-3"
                  variant="outline"
                >
                  <Download className="w-4 h-4 mr-2" />
                  Load Preset
                </Button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Import/Export Actions */}
      <div className="border-t border-gray-200 dark:border-gray-700 pt-4">
        <div className="flex gap-2">
          <Button variant="outline" size="sm" className="flex items-center gap-2">
            <Upload className="w-4 h-4" />
            Import Presets
          </Button>
          <Button variant="outline" size="sm" className="flex items-center gap-2">
            <Download className="w-4 h-4" />
            Export All
          </Button>
          <Button variant="outline" size="sm" className="flex items-center gap-2">
            <Share className="w-4 h-4" />
            Share Collection
          </Button>
        </div>
      </div>
    </div>
  );
}