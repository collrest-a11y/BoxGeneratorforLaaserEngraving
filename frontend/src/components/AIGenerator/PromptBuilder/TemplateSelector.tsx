'use client';

import React, { useState, useMemo } from 'react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { PromptTemplate, PROMPT_CATEGORIES } from '@/types/ai-generation';
import {
  Search,
  Tag,
  Star,
  Zap,
  Image,
  Type,
  Flower,
  Shapes,
  Palette,
  Settings,
  Copy,
  Eye,
  Heart,
  Filter
} from 'lucide-react';

interface TemplateSelectorProps {
  onTemplateSelect: (template: PromptTemplate) => void;
  currentPrompt: string;
  className?: string;
}

export const TemplateSelector: React.FC<TemplateSelectorProps> = ({
  onTemplateSelect,
  currentPrompt,
  className
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [showFavoritesOnly, setShowFavoritesOnly] = useState(false);
  const [previewTemplate, setPreviewTemplate] = useState<PromptTemplate | null>(null);

  const templates: PromptTemplate[] = [
    // Logo Templates
    {
      id: 'simple-logo',
      name: 'Simple Logo',
      category: 'logos',
      description: 'Clean, minimalist logo perfect for laser engraving',
      prompt: 'simple logo design, minimalist, clean lines, geometric shapes, high contrast, monochrome, vector style',
      negativePrompt: 'complex details, gradients, multiple colors, photorealistic, shadows',
      recommendedParameters: { steps: 20, guidance: 8, width: 512, height: 512 },
      tags: ['logo', 'simple', 'business', 'clean'],
      isLaserOptimized: true,
      thumbnail: '/api/placeholder/logo-simple.png'
    },
    {
      id: 'vintage-logo',
      name: 'Vintage Badge',
      category: 'logos',
      description: 'Classic vintage badge style with decorative elements',
      prompt: 'vintage badge logo, ornate borders, classic typography, decorative elements, high contrast, line art style, engraving style',
      negativePrompt: 'modern, gradients, colors, photorealistic, soft edges',
      recommendedParameters: { steps: 25, guidance: 7.5, width: 512, height: 512 },
      tags: ['vintage', 'badge', 'ornate', 'classic'],
      isLaserOptimized: true,
      thumbnail: '/api/placeholder/logo-vintage.png'
    },

    // Pattern Templates
    {
      id: 'geometric-pattern',
      name: 'Geometric Pattern',
      category: 'patterns',
      description: 'Repeating geometric patterns ideal for decorative panels',
      prompt: 'geometric pattern, repeating design, symmetrical, clean lines, high contrast, mathematical precision, tessellation',
      negativePrompt: 'organic shapes, irregular patterns, gradients, colors, realistic textures',
      recommendedParameters: { steps: 30, guidance: 9, width: 512, height: 512 },
      tags: ['geometric', 'pattern', 'repeating', 'symmetrical'],
      isLaserOptimized: true,
      thumbnail: '/api/placeholder/pattern-geometric.png'
    },
    {
      id: 'mandala-pattern',
      name: 'Mandala Design',
      category: 'patterns',
      description: 'Intricate mandala patterns with radial symmetry',
      prompt: 'mandala pattern, radial symmetry, intricate details, sacred geometry, line art, high contrast, circular design',
      negativePrompt: 'asymmetrical, colors, gradients, photorealistic, irregular shapes',
      recommendedParameters: { steps: 35, guidance: 8.5, width: 512, height: 512 },
      tags: ['mandala', 'sacred', 'circular', 'intricate'],
      isLaserOptimized: true,
      thumbnail: '/api/placeholder/pattern-mandala.png'
    },

    // Illustration Templates
    {
      id: 'nature-silhouette',
      name: 'Nature Silhouette',
      category: 'illustrations',
      description: 'Clean nature silhouettes perfect for laser cutting',
      prompt: 'nature silhouette, trees, mountains, wildlife, simple shapes, high contrast, black and white, clean edges',
      negativePrompt: 'detailed textures, colors, gradients, complex backgrounds, photorealistic',
      recommendedParameters: { steps: 25, guidance: 7, width: 683, height: 512 },
      tags: ['nature', 'silhouette', 'trees', 'mountains'],
      isLaserOptimized: true,
      thumbnail: '/api/placeholder/illustration-nature.png'
    },
    {
      id: 'animal-portrait',
      name: 'Animal Portrait',
      category: 'illustrations',
      description: 'Stylized animal portraits with clean lines',
      prompt: 'animal portrait, stylized, line art, high contrast, simple details, geometric style, minimalist approach',
      negativePrompt: 'photorealistic, fur textures, colors, gradients, complex backgrounds',
      recommendedParameters: { steps: 30, guidance: 8, width: 512, height: 683 },
      tags: ['animal', 'portrait', 'stylized', 'geometric'],
      isLaserOptimized: true,
      thumbnail: '/api/placeholder/illustration-animal.png'
    },

    // Text Art Templates
    {
      id: 'decorative-text',
      name: 'Decorative Text',
      category: 'text_art',
      description: 'Ornamental typography with decorative elements',
      prompt: 'decorative typography, ornamental letters, flourishes, elegant font, high contrast, engraving style, vintage typography',
      negativePrompt: 'modern fonts, colors, gradients, 3D effects, drop shadows',
      recommendedParameters: { steps: 25, guidance: 8.5, width: 683, height: 384 },
      tags: ['typography', 'decorative', 'ornamental', 'vintage'],
      isLaserOptimized: true,
      thumbnail: '/api/placeholder/text-decorative.png'
    },

    // Abstract Templates
    {
      id: 'abstract-lines',
      name: 'Abstract Lines',
      category: 'abstract',
      description: 'Flowing abstract line compositions',
      prompt: 'abstract line art, flowing curves, geometric intersections, minimalist design, high contrast, clean composition',
      negativePrompt: 'colors, gradients, complex textures, photorealistic elements, chaos',
      recommendedParameters: { steps: 20, guidance: 7, width: 512, height: 512 },
      tags: ['abstract', 'lines', 'flowing', 'minimalist'],
      isLaserOptimized: true,
      thumbnail: '/api/placeholder/abstract-lines.png'
    }
  ];

  const getCategoryIcon = (category: string) => {
    switch (category) {
      case 'logos': return <Tag className="w-4 h-4" />;
      case 'patterns': return <Shapes className="w-4 h-4" />;
      case 'illustrations': return <Image className="w-4 h-4" />;
      case 'text_art': return <Type className="w-4 h-4" />;
      case 'nature': return <Flower className="w-4 h-4" />;
      case 'abstract': return <Palette className="w-4 h-4" />;
      default: return <Settings className="w-4 h-4" />;
    }
  };

  const filteredTemplates = useMemo(() => {
    return templates.filter(template => {
      // Category filter
      if (selectedCategory !== 'all' && template.category !== selectedCategory) {
        return false;
      }

      // Search filter
      if (searchQuery) {
        const query = searchQuery.toLowerCase();
        const matches =
          template.name.toLowerCase().includes(query) ||
          template.description.toLowerCase().includes(query) ||
          template.tags.some(tag => tag.toLowerCase().includes(query)) ||
          template.prompt.toLowerCase().includes(query);
        if (!matches) return false;
      }

      // Favorites filter (mock - in real app would check user favorites)
      if (showFavoritesOnly) {
        // For demo, mark some templates as favorites
        const favoriteIds = ['simple-logo', 'geometric-pattern', 'nature-silhouette'];
        return favoriteIds.includes(template.id);
      }

      return true;
    });
  }, [templates, selectedCategory, searchQuery, showFavoritesOnly]);

  const handleTemplatePreview = (template: PromptTemplate) => {
    setPreviewTemplate(template);
  };

  const handleTemplateUse = (template: PromptTemplate) => {
    onTemplateSelect(template);
    setPreviewTemplate(null);
  };

  return (
    <div className={cn('space-y-4', className)}>
      {/* Search and Filters */}
      <div className="space-y-3">
        {/* Search */}
        <div className="relative">
          <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 w-4 h-4" />
          <Input
            placeholder="Search templates..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-10"
          />
        </div>

        {/* Category Filter */}
        <div className="flex flex-wrap gap-2">
          <Button
            variant={selectedCategory === 'all' ? 'default' : 'ghost'}
            size="sm"
            onClick={() => setSelectedCategory('all')}
            className="text-xs"
          >
            All Templates
          </Button>
          {PROMPT_CATEGORIES.map((category) => (
            <Button
              key={category}
              variant={selectedCategory === category ? 'default' : 'ghost'}
              size="sm"
              onClick={() => setSelectedCategory(category)}
              className="text-xs"
            >
              {getCategoryIcon(category)}
              <span className="ml-1 capitalize">{category.replace('_', ' ')}</span>
            </Button>
          ))}
        </div>

        {/* Additional Filters */}
        <div className="flex items-center space-x-4 text-sm">
          <label className="flex items-center space-x-2 cursor-pointer">
            <input
              type="checkbox"
              checked={showFavoritesOnly}
              onChange={(e) => setShowFavoritesOnly(e.target.checked)}
              className="rounded border-gray-300"
            />
            <Heart className="w-4 h-4 text-red-500" />
            <span>Favorites only</span>
          </label>

          <div className="flex items-center space-x-2 text-gray-500">
            <Zap className="w-4 h-4" />
            <span>All templates are laser-optimized</span>
          </div>
        </div>
      </div>

      {/* Templates Grid */}
      <div className="space-y-2">
        {filteredTemplates.length === 0 ? (
          <div className="text-center py-8 text-gray-500">
            <Filter className="w-8 h-8 mx-auto mb-2" />
            <p className="text-sm">No templates match your criteria</p>
          </div>
        ) : (
          filteredTemplates.map((template) => (
            <div
              key={template.id}
              className="border border-gray-200 rounded-lg p-4 hover:border-gray-300 transition-colors"
            >
              <div className="flex items-start space-x-3">
                {/* Thumbnail */}
                <div className="w-16 h-16 bg-gray-100 rounded-lg flex-shrink-0 flex items-center justify-center">
                  {template.thumbnail ? (
                    <img
                      src={template.thumbnail}
                      alt={template.name}
                      className="w-full h-full object-cover rounded-lg"
                    />
                  ) : (
                    getCategoryIcon(template.category)
                  )}
                </div>

                {/* Content */}
                <div className="flex-1 min-w-0">
                  <div className="flex items-start justify-between">
                    <div className="flex-1 min-w-0">
                      <h4 className="text-sm font-medium text-gray-900 mb-1">
                        {template.name}
                      </h4>
                      <p className="text-xs text-gray-600 mb-2">
                        {template.description}
                      </p>

                      {/* Tags */}
                      <div className="flex flex-wrap gap-1 mb-2">
                        {template.tags.map((tag) => (
                          <span
                            key={tag}
                            className="inline-flex items-center px-1.5 py-0.5 rounded text-xs font-medium bg-gray-100 text-gray-700"
                          >
                            {tag}
                          </span>
                        ))}
                      </div>

                      {/* Prompt Preview */}
                      <div className="text-xs text-gray-500 mb-2">
                        <span className="font-medium">Prompt:</span>
                        <span className="ml-1 line-clamp-2">
                          {template.prompt.slice(0, 100)}...
                        </span>
                      </div>
                    </div>

                    {/* Actions */}
                    <div className="flex space-x-1 ml-2">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => handleTemplatePreview(template)}
                        className="text-gray-500 hover:text-gray-700"
                      >
                        <Eye className="w-4 h-4" />
                      </Button>
                      <Button
                        size="sm"
                        onClick={() => handleTemplateUse(template)}
                        className="text-xs"
                      >
                        <Copy className="w-3 h-3 mr-1" />
                        Use Template
                      </Button>
                    </div>
                  </div>

                  {/* Optimization Indicator */}
                  {template.isLaserOptimized && (
                    <div className="flex items-center space-x-1 mt-1">
                      <Zap className="w-3 h-3 text-green-500" />
                      <span className="text-xs text-green-600 font-medium">
                        Laser Optimized
                      </span>
                    </div>
                  )}
                </div>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Template Preview Modal */}
      {previewTemplate && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-lg max-w-2xl w-full max-h-[80vh] overflow-y-auto">
            <div className="p-6">
              <div className="flex items-start justify-between mb-4">
                <div>
                  <h3 className="text-lg font-semibold">{previewTemplate.name}</h3>
                  <p className="text-sm text-gray-600">{previewTemplate.description}</p>
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setPreviewTemplate(null)}
                >
                  <X className="w-4 h-4" />
                </Button>
              </div>

              {/* Template Details */}
              <div className="space-y-4">
                <div>
                  <h4 className="text-sm font-medium mb-2">Full Prompt:</h4>
                  <div className="bg-gray-50 p-3 rounded-lg text-sm">
                    {previewTemplate.prompt}
                  </div>
                </div>

                <div>
                  <h4 className="text-sm font-medium mb-2">Negative Prompt:</h4>
                  <div className="bg-gray-50 p-3 rounded-lg text-sm">
                    {previewTemplate.negativePrompt}
                  </div>
                </div>

                <div>
                  <h4 className="text-sm font-medium mb-2">Recommended Settings:</h4>
                  <div className="bg-gray-50 p-3 rounded-lg text-sm space-y-1">
                    <div>Steps: {previewTemplate.recommendedParameters.steps}</div>
                    <div>Guidance: {previewTemplate.recommendedParameters.guidance}</div>
                    <div>Size: {previewTemplate.recommendedParameters.width}×{previewTemplate.recommendedParameters.height}</div>
                  </div>
                </div>

                <div className="flex flex-wrap gap-2">
                  {previewTemplate.tags.map((tag) => (
                    <span
                      key={tag}
                      className="inline-flex items-center px-2 py-1 rounded text-sm font-medium bg-blue-100 text-blue-700"
                    >
                      {tag}
                    </span>
                  ))}
                </div>
              </div>

              <div className="flex space-x-3 mt-6 pt-4 border-t">
                <Button
                  variant="ghost"
                  onClick={() => setPreviewTemplate(null)}
                >
                  Cancel
                </Button>
                <Button
                  onClick={() => handleTemplateUse(previewTemplate)}
                >
                  <Copy className="w-4 h-4 mr-2" />
                  Use This Template
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};