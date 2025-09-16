'use client';

import React from 'react';
import { BoxTemplate } from '@/types';
import { cn } from '@/lib/utils';

interface TemplateSelectorProps {
  onTemplateSelect: (template: BoxTemplate) => void;
  selectedTemplate?: BoxTemplate | null;
  className?: string;
}

// Default templates based on requirements
const DEFAULT_TEMPLATES: BoxTemplate[] = [
  {
    id: 'basic_box',
    name: 'Basic Box',
    description: 'Simple rectangular box with finger joints',
    category: 'basic',
    thumbnail: '/templates/basic-box.svg',
    defaultDimensions: {
      length: 100,
      width: 80,
      height: 60,
      unit: 'mm',
    },
    defaultMaterial: {
      type: 'wood',
      thickness: 3,
      name: 'Plywood 3mm',
      kerfCompensation: 0.1,
      color: '#D2B48C',
    },
    defaultJoints: {
      type: 'finger',
      margin: 5,
      kerf: 0.1,
    },
    features: ['sturdy', 'beginner-friendly'],
    complexity: 'beginner',
  },
  {
    id: 'hinged_box',
    name: 'Hinged Box',
    description: 'Box with integrated hinged lid',
    category: 'functional',
    thumbnail: '/templates/hinged-box.svg',
    defaultDimensions: {
      length: 120,
      width: 100,
      height: 80,
      unit: 'mm',
    },
    defaultMaterial: {
      type: 'wood',
      thickness: 3,
      name: 'Plywood 3mm',
      kerfCompensation: 0.1,
      color: '#D2B48C',
    },
    defaultJoints: {
      type: 'finger',
      margin: 5,
      kerf: 0.1,
    },
    features: ['lid', 'hinges', 'functional'],
    complexity: 'intermediate',
  },
  {
    id: 'divider_box',
    name: 'Divider Box',
    description: 'Organizer box with configurable dividers',
    category: 'functional',
    thumbnail: '/templates/divider-box.svg',
    defaultDimensions: {
      length: 150,
      width: 100,
      height: 50,
      unit: 'mm',
    },
    defaultMaterial: {
      type: 'wood',
      thickness: 3,
      name: 'Plywood 3mm',
      kerfCompensation: 0.1,
      color: '#D2B48C',
    },
    defaultJoints: {
      type: 'finger',
      margin: 3,
      kerf: 0.1,
    },
    features: ['dividers', 'organization', 'customizable'],
    complexity: 'intermediate',
  },
  {
    id: 'display_case',
    name: 'Display Case',
    description: 'Glass-front display case with removable shelves',
    category: 'decorative',
    thumbnail: '/templates/display-case.svg',
    defaultDimensions: {
      length: 200,
      width: 150,
      height: 250,
      unit: 'mm',
    },
    defaultMaterial: {
      type: 'wood',
      thickness: 6,
      name: 'Plywood 6mm',
      kerfCompensation: 0.15,
      color: '#D2B48C',
    },
    defaultJoints: {
      type: 'dado',
      margin: 10,
      kerf: 0.15,
    },
    features: ['glass-front', 'shelves', 'display'],
    complexity: 'advanced',
  },
  {
    id: 'jewelry_box',
    name: 'Jewelry Box',
    description: 'Multi-compartment jewelry organizer with felt lining',
    category: 'decorative',
    thumbnail: '/templates/jewelry-box.svg',
    defaultDimensions: {
      length: 180,
      width: 120,
      height: 60,
      unit: 'mm',
    },
    defaultMaterial: {
      type: 'wood',
      thickness: 3,
      name: 'Birch Plywood 3mm',
      kerfCompensation: 0.08,
      color: '#F5DEB3',
    },
    defaultJoints: {
      type: 'finger',
      margin: 3,
      kerf: 0.08,
    },
    features: ['compartments', 'lid', 'decorative'],
    complexity: 'advanced',
  },
  {
    id: 'tool_organizer',
    name: 'Tool Organizer',
    description: 'Workshop tool storage with custom slots',
    category: 'functional',
    thumbnail: '/templates/tool-organizer.svg',
    defaultDimensions: {
      length: 300,
      width: 200,
      height: 100,
      unit: 'mm',
    },
    defaultMaterial: {
      type: 'wood',
      thickness: 6,
      name: 'MDF 6mm',
      kerfCompensation: 0.18,
      color: '#DEB887',
    },
    defaultJoints: {
      type: 'dado',
      margin: 8,
      kerf: 0.18,
    },
    features: ['tool-slots', 'organization', 'workshop'],
    complexity: 'intermediate',
  },
];

const CATEGORY_LABELS = {
  basic: 'Basic',
  advanced: 'Advanced',
  decorative: 'Decorative',
  functional: 'Functional',
} as const;

const COMPLEXITY_COLORS = {
  beginner: 'bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-300',
  intermediate: 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900/30 dark:text-yellow-300',
  advanced: 'bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-300',
} as const;

export function TemplateSelector({
  onTemplateSelect,
  selectedTemplate,
  className,
}: TemplateSelectorProps) {
  const [selectedCategory, setSelectedCategory] = React.useState<string>('all');
  const [filteredTemplates, setFilteredTemplates] = React.useState(DEFAULT_TEMPLATES);

  React.useEffect(() => {
    if (selectedCategory === 'all') {
      setFilteredTemplates(DEFAULT_TEMPLATES);
    } else {
      setFilteredTemplates(
        DEFAULT_TEMPLATES.filter(template => template.category === selectedCategory)
      );
    }
  }, [selectedCategory]);

  const categories = ['all', ...Array.from(new Set(DEFAULT_TEMPLATES.map(t => t.category)))];

  return (
    <div className={cn('template-selector', className)}>
      {/* Category Filter */}
      <div className="category-filter flex gap-2 mb-4 overflow-x-auto">
        {categories.map((category) => (
          <button
            key={category}
            onClick={() => setSelectedCategory(category)}
            className={cn(
              'px-3 py-1 text-sm font-medium rounded-md border transition-colors whitespace-nowrap',
              selectedCategory === category
                ? 'bg-blue-100 border-blue-300 text-blue-700 dark:bg-blue-900/30 dark:border-blue-600 dark:text-blue-300'
                : 'bg-white border-gray-300 text-gray-700 hover:bg-gray-50 dark:bg-gray-800 dark:border-gray-600 dark:text-gray-300 dark:hover:bg-gray-700'
            )}
            aria-pressed={selectedCategory === category}
          >
            {category === 'all' ? 'All Templates' : CATEGORY_LABELS[category as keyof typeof CATEGORY_LABELS]}
          </button>
        ))}
      </div>

      {/* Template Grid */}
      <div className="template-grid grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {filteredTemplates.map((template) => (
          <button
            key={template.id}
            onClick={() => onTemplateSelect(template)}
            className={cn(
              'template-card p-4 text-left rounded-lg border transition-all hover:shadow-md',
              selectedTemplate?.id === template.id
                ? 'border-blue-500 bg-blue-50 dark:bg-blue-900/20 dark:border-blue-400'
                : 'border-gray-200 bg-white hover:border-gray-300 dark:bg-gray-800 dark:border-gray-700 dark:hover:border-gray-600'
            )}
            aria-pressed={selectedTemplate?.id === template.id}
          >
            {/* Template Thumbnail Placeholder */}
            <div className="template-thumbnail w-full h-24 bg-gray-100 dark:bg-gray-700 rounded-md mb-3 flex items-center justify-center">
              <span className="text-gray-400 text-sm">
                {template.defaultDimensions.length}×{template.defaultDimensions.width}×{template.defaultDimensions.height}
                {template.defaultDimensions.unit}
              </span>
            </div>

            {/* Template Info */}
            <div className="template-info">
              <div className="flex items-center justify-between mb-2">
                <h3 className="font-medium text-gray-900 dark:text-gray-100">
                  {template.name}
                </h3>
                <span
                  className={cn(
                    'px-2 py-1 text-xs font-medium rounded',
                    COMPLEXITY_COLORS[template.complexity]
                  )}
                >
                  {template.complexity}
                </span>
              </div>

              <p className="text-sm text-gray-600 dark:text-gray-400 mb-3">
                {template.description}
              </p>

              {/* Features */}
              <div className="features flex flex-wrap gap-1 mb-2">
                {template.features.slice(0, 3).map((feature, index) => (
                  <span
                    key={index}
                    className="px-2 py-1 text-xs bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-400 rounded"
                  >
                    {feature}
                  </span>
                ))}
                {template.features.length > 3 && (
                  <span className="px-2 py-1 text-xs bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-400 rounded">
                    +{template.features.length - 3}
                  </span>
                )}
              </div>

              {/* Template Details */}
              <div className="template-details text-xs text-gray-500 dark:text-gray-500 space-y-1">
                <p>
                  Material: {template.defaultMaterial.name} ({template.defaultMaterial.thickness}mm)
                </p>
                <p>
                  Joints: {template.defaultJoints.type} ({template.defaultJoints.margin}mm margin)
                </p>
              </div>
            </div>
          </button>
        ))}
      </div>

      {/* Custom Template Option */}
      <div className="custom-template mt-6 p-4 border-2 border-dashed border-gray-300 dark:border-gray-600 rounded-lg">
        <div className="text-center">
          <h3 className="font-medium text-gray-900 dark:text-gray-100 mb-2">
            Start from Scratch
          </h3>
          <p className="text-sm text-gray-600 dark:text-gray-400 mb-3">
            Create a custom box design with your own dimensions and specifications
          </p>
          <button
            onClick={() => {
              // Create a minimal custom template
              const customTemplate: BoxTemplate = {
                id: 'custom',
                name: 'Custom Design',
                description: 'Custom box design from scratch',
                category: 'basic',
                defaultDimensions: { length: 100, width: 80, height: 60, unit: 'mm' },
                defaultMaterial: {
                  type: 'wood',
                  thickness: 3,
                  name: 'Plywood',
                  kerfCompensation: 0.1,
                  color: '#D2B48C',
                },
                defaultJoints: { type: 'finger', margin: 5, kerf: 0.1 },
                features: ['custom'],
                complexity: 'beginner',
              };
              onTemplateSelect(customTemplate);
            }}
            className="px-4 py-2 text-sm font-medium text-blue-600 bg-blue-50 border border-blue-200 rounded-md hover:bg-blue-100 dark:bg-blue-900/30 dark:border-blue-600 dark:text-blue-300 dark:hover:bg-blue-900/50"
          >
            Start Custom Design
          </button>
        </div>
      </div>
    </div>
  );
}