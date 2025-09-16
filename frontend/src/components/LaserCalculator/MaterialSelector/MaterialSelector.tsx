'use client';

import React, { useState, useMemo } from 'react';
import { Search, Star, Filter, Plus, CheckCircle, AlertTriangle } from 'lucide-react';
import { LaserMaterial, MaterialPreset } from '@/types';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';

interface MaterialSelectorProps {
  materials: LaserMaterial[];
  presets: MaterialPreset[];
  selectedMaterial?: LaserMaterial;
  onMaterialSelect: (material: LaserMaterial) => void;
  onCreateCustomMaterial: () => void;
  className?: string;
}

const MATERIAL_CATEGORIES = [
  { value: 'wood', label: 'Wood', color: '#8B4513', icon: '🌳' },
  { value: 'acrylic', label: 'Acrylic', color: '#E6E6FA', icon: '💎' },
  { value: 'metal', label: 'Metal', color: '#C0C0C0', icon: '⚙️' },
  { value: 'fabric', label: 'Fabric', color: '#DDA0DD', icon: '🧵' },
  { value: 'glass', label: 'Glass', color: '#87CEEB', icon: '🪟' },
  { value: 'leather', label: 'Leather', color: '#D2691E', icon: '🦎' },
  { value: 'other', label: 'Other', color: '#F5F5F5', icon: '📦' },
] as const;

const QUALITY_FILTERS = [
  { value: 'all', label: 'All Materials' },
  { value: 'validated', label: 'Tested Only' },
  { value: 'popular', label: 'Popular' },
  { value: 'favorites', label: 'Favorites' },
] as const;

export function MaterialSelector({
  materials,
  presets,
  selectedMaterial,
  onMaterialSelect,
  onCreateCustomMaterial,
  className,
}: MaterialSelectorProps) {
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<LaserMaterial['category'] | 'all'>('all');
  const [qualityFilter, setQualityFilter] = useState<typeof QUALITY_FILTERS[number]['value']>('all');
  const [showPresets, setShowPresets] = useState(true);
  const [favorites, setFavorites] = useState<string[]>([]);

  const filteredMaterials = useMemo(() => {
    return materials.filter((material) => {
      // Category filter
      if (selectedCategory !== 'all' && material.category !== selectedCategory) {
        return false;
      }

      // Search filter
      if (searchTerm) {
        const searchLower = searchTerm.toLowerCase();
        const matchesName = material.name.toLowerCase().includes(searchLower);
        const matchesType = material.type.toLowerCase().includes(searchLower);
        const matchesCategory = material.category.toLowerCase().includes(searchLower);
        if (!matchesName && !matchesType && !matchesCategory) {
          return false;
        }
      }

      // Quality filter
      switch (qualityFilter) {
        case 'validated':
          return material.validated;
        case 'popular':
          return !material.userAdded;
        case 'favorites':
          return favorites.includes(material.id);
        default:
          return true;
      }
    });
  }, [materials, selectedCategory, searchTerm, qualityFilter, favorites]);

  const filteredPresets = useMemo(() => {
    if (!showPresets) return [];

    return presets.filter((preset) => {
      if (searchTerm) {
        const searchLower = searchTerm.toLowerCase();
        return preset.name.toLowerCase().includes(searchLower) ||
               preset.tags.some(tag => tag.toLowerCase().includes(searchLower));
      }
      return true;
    });
  }, [presets, searchTerm, showPresets]);

  const toggleFavorite = (materialId: string) => {
    setFavorites(prev =>
      prev.includes(materialId)
        ? prev.filter(id => id !== materialId)
        : [...prev, materialId]
    );
  };

  const handlePresetSelect = (preset: MaterialPreset) => {
    onMaterialSelect(preset.material);
  };

  return (
    <div className={cn('material-selector space-y-4', className)}>
      {/* Header */}
      <div className="flex items-center justify-between">
        <h3 className="text-lg font-semibold text-gray-900 dark:text-white">
          Select Material
        </h3>
        <Button
          variant="outline"
          size="sm"
          onClick={onCreateCustomMaterial}
          className="flex items-center gap-2"
        >
          <Plus className="w-4 h-4" />
          Custom Material
        </Button>
      </div>

      {/* Search */}
      <div className="relative">
        <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-4 h-4 text-gray-400" />
        <Input
          type="text"
          placeholder="Search materials and presets..."
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          className="pl-10"
        />
      </div>

      {/* Filters */}
      <div className="space-y-3">
        {/* Category Filters */}
        <div>
          <label className="text-sm font-medium text-gray-700 dark:text-gray-300 mb-2 block">
            Material Category
          </label>
          <div className="flex flex-wrap gap-2">
            <button
              onClick={() => setSelectedCategory('all')}
              className={cn(
                'px-3 py-1.5 text-sm rounded-md border transition-colors flex items-center gap-1.5',
                selectedCategory === 'all'
                  ? 'bg-blue-100 border-blue-300 text-blue-700 dark:bg-blue-900/30 dark:border-blue-600 dark:text-blue-300'
                  : 'bg-white border-gray-300 text-gray-700 hover:bg-gray-50 dark:bg-gray-800 dark:border-gray-600 dark:text-gray-300 dark:hover:bg-gray-700'
              )}
            >
              <Filter className="w-3 h-3" />
              All
            </button>
            {MATERIAL_CATEGORIES.map((category) => (
              <button
                key={category.value}
                onClick={() => setSelectedCategory(category.value)}
                className={cn(
                  'px-3 py-1.5 text-sm rounded-md border transition-colors flex items-center gap-1.5',
                  selectedCategory === category.value
                    ? 'bg-blue-100 border-blue-300 text-blue-700 dark:bg-blue-900/30 dark:border-blue-600 dark:text-blue-300'
                    : 'bg-white border-gray-300 text-gray-700 hover:bg-gray-50 dark:bg-gray-800 dark:border-gray-600 dark:text-gray-300 dark:hover:bg-gray-700'
                )}
              >
                <span className="text-base leading-none">{category.icon}</span>
                {category.label}
              </button>
            ))}
          </div>
        </div>

        {/* Quality Filters */}
        <div className="flex items-center gap-3">
          <label className="text-sm font-medium text-gray-700 dark:text-gray-300">
            Filter:
          </label>
          <div className="flex gap-2">
            {QUALITY_FILTERS.map((filter) => (
              <button
                key={filter.value}
                onClick={() => setQualityFilter(filter.value)}
                className={cn(
                  'px-2 py-1 text-xs rounded border transition-colors',
                  qualityFilter === filter.value
                    ? 'bg-blue-100 border-blue-300 text-blue-700 dark:bg-blue-900/30 dark:border-blue-600 dark:text-blue-300'
                    : 'bg-gray-50 border-gray-200 text-gray-600 hover:bg-gray-100 dark:bg-gray-700 dark:border-gray-600 dark:text-gray-400 dark:hover:bg-gray-600'
                )}
              >
                {filter.label}
              </button>
            ))}
          </div>
        </div>

        {/* Show Presets Toggle */}
        <div className="flex items-center gap-2">
          <input
            type="checkbox"
            id="show-presets"
            checked={showPresets}
            onChange={(e) => setShowPresets(e.target.checked)}
            className="rounded border-gray-300 text-blue-600 focus:ring-blue-500"
          />
          <label htmlFor="show-presets" className="text-sm text-gray-700 dark:text-gray-300">
            Show saved presets
          </label>
        </div>
      </div>

      {/* Results */}
      <div className="space-y-4 max-h-96 overflow-y-auto">
        {/* Presets */}
        {filteredPresets.length > 0 && (
          <div>
            <h4 className="text-sm font-medium text-gray-700 dark:text-gray-300 mb-2 flex items-center gap-2">
              <Star className="w-4 h-4" />
              Saved Presets ({filteredPresets.length})
            </h4>
            <div className="space-y-2">
              {filteredPresets.map((preset) => (
                <div
                  key={preset.id}
                  onClick={() => handlePresetSelect(preset)}
                  className={cn(
                    'p-3 border rounded-lg cursor-pointer transition-colors hover:bg-gray-50 dark:hover:bg-gray-800',
                    selectedMaterial?.id === preset.material.id
                      ? 'border-blue-300 bg-blue-50 dark:border-blue-600 dark:bg-blue-900/20'
                      : 'border-gray-200 dark:border-gray-700'
                  )}
                >
                  <div className="flex items-center justify-between mb-1">
                    <span className="font-medium text-sm">{preset.name}</span>
                    <div className="flex items-center gap-1">
                      {preset.rating && (
                        <div className="flex items-center gap-1">
                          <Star className="w-3 h-3 fill-yellow-400 text-yellow-400" />
                          <span className="text-xs text-gray-500">{preset.rating}</span>
                        </div>
                      )}
                      <Badge variant="secondary" className="text-xs">
                        {preset.defaultThickness}mm
                      </Badge>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 text-xs text-gray-500">
                    <span>{preset.material.name}</span>
                    <span>•</span>
                    <span>{preset.material.category}</span>
                    {preset.tags.length > 0 && (
                      <>
                        <span>•</span>
                        <span>{preset.tags.join(', ')}</span>
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Materials */}
        <div>
          <h4 className="text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
            Materials ({filteredMaterials.length})
          </h4>
          <div className="space-y-2">
            {filteredMaterials.map((material) => {
              const category = MATERIAL_CATEGORIES.find(cat => cat.value === material.category);
              const isFavorite = favorites.includes(material.id);

              return (
                <div
                  key={material.id}
                  onClick={() => onMaterialSelect(material)}
                  className={cn(
                    'p-3 border rounded-lg cursor-pointer transition-colors hover:bg-gray-50 dark:hover:bg-gray-800',
                    selectedMaterial?.id === material.id
                      ? 'border-blue-300 bg-blue-50 dark:border-blue-600 dark:bg-blue-900/20'
                      : 'border-gray-200 dark:border-gray-700'
                  )}
                >
                  <div className="flex items-center justify-between mb-2">
                    <div className="flex items-center gap-2">
                      <div
                        className="w-4 h-4 rounded border border-gray-300"
                        style={{ backgroundColor: material.color || category?.color }}
                      />
                      <span className="font-medium text-sm">{material.name}</span>
                      <div className="flex items-center gap-1">
                        {material.validated && (
                          <CheckCircle className="w-3 h-3 text-green-500" title="Tested and validated" />
                        )}
                        {material.userAdded && (
                          <Badge variant="outline" className="text-xs">Custom</Badge>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleFavorite(material.id);
                        }}
                        className={cn(
                          'p-1 rounded hover:bg-gray-200 dark:hover:bg-gray-700',
                          isFavorite ? 'text-yellow-500' : 'text-gray-400'
                        )}
                      >
                        <Star className={cn('w-3 h-3', isFavorite && 'fill-current')} />
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-4 text-xs">
                    <div>
                      <span className="text-gray-500">Type: </span>
                      <span className="capitalize">{material.type}</span>
                    </div>
                    <div>
                      <span className="text-gray-500">Category: </span>
                      <span className="capitalize">{material.category}</span>
                    </div>
                    <div>
                      <span className="text-gray-500">Thickness: </span>
                      <span>{material.thickness}mm</span>
                    </div>
                    <div>
                      <span className="text-gray-500">Kerf: </span>
                      <span>{material.kerfCompensation}mm</span>
                    </div>
                  </div>

                  {/* Material Properties Preview */}
                  <div className="mt-2 text-xs text-gray-500">
                    Density: {material.properties.density} kg/m³ •
                    Thermal: {material.properties.thermalConductivity} W/mK
                    {material.properties.meltingPoint && (
                      <> • Melting: {material.properties.meltingPoint}°C</>
                    )}
                  </div>

                  {/* Parameter Ranges */}
                  <div className="mt-2 flex gap-4 text-xs">
                    <div className="flex items-center gap-1">
                      <span className="text-gray-500">Cut params:</span>
                      <Badge variant="outline" className="text-xs">
                        {material.cuttingParameters.length} sets
                      </Badge>
                    </div>
                    <div className="flex items-center gap-1">
                      <span className="text-gray-500">Engrave params:</span>
                      <Badge variant="outline" className="text-xs">
                        {material.engravingParameters.length} sets
                      </Badge>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* No Results */}
        {filteredMaterials.length === 0 && filteredPresets.length === 0 && (
          <div className="text-center py-8 text-gray-500">
            <AlertTriangle className="w-8 h-8 mx-auto mb-2" />
            <p>No materials found matching your filters.</p>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setSearchTerm('');
                setSelectedCategory('all');
                setQualityFilter('all');
              }}
              className="mt-2"
            >
              Clear Filters
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}