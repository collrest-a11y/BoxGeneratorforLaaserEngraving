'use client';

import React, { useState, useCallback, useMemo } from 'react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { GeneratedImage } from '@/types/ai-generation';
import {
  Grid,
  List,
  Grid3X3,
  Heart,
  Download,
  Eye,
  Share2,
  Trash2,
  Search,
  Filter,
  Star,
  Tag,
  Calendar,
  Zap,
  AlertTriangle
} from 'lucide-react';

interface ResultGalleryProps {
  images: GeneratedImage[];
  selectedImages: string[];
  onImageSelect: (imageIds: string[]) => void;
  onImageFavorite: (imageId: string) => void;
  view: 'grid' | 'list' | 'masonry';
  filterBy: {
    model?: string;
    category?: string;
    dateRange?: { start: Date; end: Date };
    favoriteOnly: boolean;
  };
  onFilterChange: (filters: Partial<typeof filterBy>) => void;
  onViewChange: (view: typeof view) => void;
  className?: string;
}

export const ResultGallery: React.FC<ResultGalleryProps> = ({
  images,
  selectedImages,
  onImageSelect,
  onImageFavorite,
  view,
  filterBy,
  onFilterChange,
  onViewChange,
  className
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [showFilters, setShowFilters] = useState(false);
  const [selectedImageDetails, setSelectedImageDetails] = useState<string | null>(null);

  const filteredImages = useMemo(() => {
    return images.filter(image => {
      // Text search
      if (searchQuery) {
        const query = searchQuery.toLowerCase();
        const matches =
          image.parameters.prompt.toLowerCase().includes(query) ||
          image.tags.some(tag => tag.toLowerCase().includes(query));
        if (!matches) return false;
      }

      // Favorite filter
      if (filterBy.favoriteOnly && !image.isFavorite) return false;

      // Model filter
      if (filterBy.model && image.parameters.model !== filterBy.model) return false;

      // Date range filter
      if (filterBy.dateRange) {
        const imageDate = new Date(image.generatedAt);
        if (imageDate < filterBy.dateRange.start || imageDate > filterBy.dateRange.end) {
          return false;
        }
      }

      return true;
    });
  }, [images, searchQuery, filterBy]);

  const handleImageClick = useCallback((imageId: string, isMultiSelect: boolean = false) => {
    if (isMultiSelect) {
      const newSelection = selectedImages.includes(imageId)
        ? selectedImages.filter(id => id !== imageId)
        : [...selectedImages, imageId];
      onImageSelect(newSelection);
    } else {
      onImageSelect([imageId]);
      setSelectedImageDetails(imageId);
    }
  }, [selectedImages, onImageSelect]);

  const handleSelectAll = useCallback(() => {
    const allFilteredIds = filteredImages.map(img => img.id);
    onImageSelect(allFilteredIds);
  }, [filteredImages, onImageSelect]);

  const handleClearSelection = useCallback(() => {
    onImageSelect([]);
  }, [onImageSelect]);

  const handleDownload = useCallback(async (image: GeneratedImage) => {
    try {
      const response = await fetch(image.url);
      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `ai-generated-${image.id}.png`;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);
    } catch (error) {
      console.error('Download failed:', error);
    }
  }, []);

  const formatTimestamp = (date: Date) => {
    const now = new Date();
    const diff = Math.floor((now.getTime() - date.getTime()) / 1000);

    if (diff < 60) return 'Just now';
    if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
    if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
    return date.toLocaleDateString();
  };

  const ImageCard = ({ image }: { image: GeneratedImage }) => {
    const isSelected = selectedImages.includes(image.id);
    const compatibilityColor = image.laserCompatibility
      ? image.laserCompatibility.score > 0.8 ? 'text-green-500'
      : image.laserCompatibility.score > 0.5 ? 'text-yellow-500'
      : 'text-red-500'
      : 'text-gray-400';

    return (
      <div
        className={cn(
          'relative group cursor-pointer rounded-lg overflow-hidden bg-white border-2 transition-all duration-200',
          isSelected ? 'border-blue-500 ring-2 ring-blue-200' : 'border-gray-200 hover:border-gray-300',
          view === 'list' && 'flex space-x-4 p-4'
        )}
        onClick={(e) => handleImageClick(image.id, e.ctrlKey || e.metaKey)}
      >
        {view === 'grid' || view === 'masonry' ? (
          <>
            {/* Image */}
            <div className="relative aspect-square">
              <img
                src={image.thumbnailUrl || image.url}
                alt={`Generated image: ${image.parameters.prompt.slice(0, 50)}...`}
                className="w-full h-full object-cover"
                loading="lazy"
              />

              {/* Overlay Controls */}
              <div className="absolute inset-0 bg-black bg-opacity-0 group-hover:bg-opacity-40 transition-all duration-200 flex items-center justify-center">
                <div className="opacity-0 group-hover:opacity-100 transition-opacity duration-200 flex space-x-2">
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={(e) => {
                      e.stopPropagation();
                      setSelectedImageDetails(image.id);
                    }}
                  >
                    <Eye className="w-4 h-4" />
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleDownload(image);
                    }}
                  >
                    <Download className="w-4 h-4" />
                  </Button>
                </div>
              </div>

              {/* Top-right indicators */}
              <div className="absolute top-2 right-2 flex space-x-1">
                {image.isFavorite && (
                  <div className="bg-red-500 text-white p-1 rounded-full">
                    <Heart className="w-3 h-3 fill-current" />
                  </div>
                )}
                {image.laserCompatibility && (
                  <div className={cn('bg-white p-1 rounded-full', compatibilityColor)}>
                    <Zap className="w-3 h-3" />
                  </div>
                )}
              </div>
            </div>

            {/* Image Info */}
            <div className="p-3">
              <p className="text-sm text-gray-900 font-medium line-clamp-2 mb-1">
                {image.parameters.prompt.slice(0, 80)}...
              </p>
              <div className="flex items-center justify-between text-xs text-gray-500 mb-2">
                <span>{image.parameters.width}×{image.parameters.height}</span>
                <span>{formatTimestamp(image.generatedAt)}</span>
              </div>

              {image.laserCompatibility && (
                <div className="flex items-center space-x-2">
                  <div className="flex items-center space-x-1">
                    <Zap className={cn('w-3 h-3', compatibilityColor)} />
                    <span className={cn('text-xs font-medium', compatibilityColor)}>
                      {Math.round(image.laserCompatibility.score * 100)}% laser ready
                    </span>
                  </div>
                </div>
              )}
            </div>
          </>
        ) : (
          // List view
          <>
            <div className="w-24 h-24 flex-shrink-0 rounded-lg overflow-hidden">
              <img
                src={image.thumbnailUrl || image.url}
                alt={`Generated image: ${image.parameters.prompt.slice(0, 50)}...`}
                className="w-full h-full object-cover"
              />
            </div>

            <div className="flex-1 min-w-0">
              <div className="flex items-start justify-between">
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-gray-900 truncate mb-1">
                    {image.parameters.prompt}
                  </p>
                  <div className="flex items-center space-x-4 text-xs text-gray-500 mb-2">
                    <span>{image.parameters.width}×{image.parameters.height}</span>
                    <span>Steps: {image.parameters.steps}</span>
                    <span>Guidance: {image.parameters.guidance}</span>
                    <span>Seed: {image.seed}</span>
                  </div>

                  {image.laserCompatibility && (
                    <div className="flex items-center space-x-2 mb-1">
                      <Zap className={cn('w-3 h-3', compatibilityColor)} />
                      <span className={cn('text-xs font-medium', compatibilityColor)}>
                        {Math.round(image.laserCompatibility.score * 100)}% laser compatibility
                      </span>
                      {image.laserCompatibility.issues.length > 0 && (
                        <AlertTriangle className="w-3 h-3 text-yellow-500" />
                      )}
                    </div>
                  )}

                  <div className="text-xs text-gray-500">
                    Generated {formatTimestamp(image.generatedAt)}
                  </div>
                </div>

                <div className="flex items-center space-x-2 ml-4">
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={(e) => {
                      e.stopPropagation();
                      onImageFavorite(image.id);
                    }}
                    className={image.isFavorite ? 'text-red-500' : 'text-gray-400'}
                  >
                    <Heart className={cn('w-4 h-4', image.isFavorite && 'fill-current')} />
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleDownload(image);
                    }}
                  >
                    <Download className="w-4 h-4" />
                  </Button>
                </div>
              </div>
            </div>
          </>
        )}

        {/* Selection indicator */}
        {isSelected && (
          <div className="absolute top-2 left-2 bg-blue-500 text-white p-1 rounded-full">
            <div className="w-3 h-3 bg-white rounded-full" />
          </div>
        )}
      </div>
    );
  };

  return (
    <div className={cn('bg-white flex flex-col h-full', className)}>
      {/* Header */}
      <div className="p-4 border-b border-gray-200">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h3 className="text-lg font-medium text-gray-900">Generated Images</h3>
            <p className="text-sm text-gray-600">
              {filteredImages.length} of {images.length} images
              {selectedImages.length > 0 && ` • ${selectedImages.length} selected`}
            </p>
          </div>

          <div className="flex items-center space-x-2">
            {/* View Controls */}
            <div className="flex border border-gray-300 rounded-lg">
              <Button
                variant={view === 'grid' ? 'default' : 'ghost'}
                size="sm"
                onClick={() => onViewChange('grid')}
                className="rounded-r-none"
              >
                <Grid className="w-4 h-4" />
              </Button>
              <Button
                variant={view === 'masonry' ? 'default' : 'ghost'}
                size="sm"
                onClick={() => onViewChange('masonry')}
                className="rounded-none border-x-0"
              >
                <Grid3X3 className="w-4 h-4" />
              </Button>
              <Button
                variant={view === 'list' ? 'default' : 'ghost'}
                size="sm"
                onClick={() => onViewChange('list')}
                className="rounded-l-none"
              >
                <List className="w-4 h-4" />
              </Button>
            </div>

            <Button
              variant="ghost"
              size="sm"
              onClick={() => setShowFilters(!showFilters)}
            >
              <Filter className="w-4 h-4" />
            </Button>
          </div>
        </div>

        {/* Search Bar */}
        <div className="relative">
          <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 w-4 h-4" />
          <Input
            placeholder="Search prompts, tags..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-10"
          />
        </div>

        {/* Filters */}
        {showFilters && (
          <div className="mt-4 p-4 bg-gray-50 rounded-lg space-y-3">
            <div className="flex items-center space-x-4">
              <label className="flex items-center space-x-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={filterBy.favoriteOnly}
                  onChange={(e) => onFilterChange({ favoriteOnly: e.target.checked })}
                  className="rounded border-gray-300"
                />
                <Star className="w-4 h-4 text-yellow-500" />
                <span className="text-sm">Favorites only</span>
              </label>
            </div>
          </div>
        )}

        {/* Selection Actions */}
        {selectedImages.length > 0 && (
          <div className="mt-4 flex items-center justify-between p-3 bg-blue-50 border border-blue-200 rounded-lg">
            <span className="text-sm text-blue-800">
              {selectedImages.length} image{selectedImages.length > 1 ? 's' : ''} selected
            </span>
            <div className="flex items-center space-x-2">
              <Button size="sm" variant="ghost" onClick={handleClearSelection}>
                Clear
              </Button>
              <Button size="sm" onClick={handleSelectAll}>
                Select All
              </Button>
              <Button size="sm">
                <Download className="w-4 h-4 mr-2" />
                Download Selected
              </Button>
            </div>
          </div>
        )}
      </div>

      {/* Gallery */}
      <div className="flex-1 overflow-y-auto p-4">
        {filteredImages.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full text-gray-500">
            <Grid className="w-12 h-12 mb-4" />
            <h3 className="text-lg font-medium mb-2">No images yet</h3>
            <p className="text-sm text-center max-w-md">
              {images.length === 0
                ? "Start generating images to build your gallery"
                : "No images match your current filters"
              }
            </p>
          </div>
        ) : (
          <div className={cn(
            view === 'grid' && 'grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4',
            view === 'masonry' && 'columns-2 md:columns-3 lg:columns-4 gap-4',
            view === 'list' && 'space-y-4'
          )}>
            {filteredImages.map((image) => (
              <div
                key={image.id}
                className={view === 'masonry' ? 'break-inside-avoid mb-4' : ''}
              >
                <ImageCard image={image} />
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};