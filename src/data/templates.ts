import type { BoxTemplate } from '@/types/templates';

/**
 * Predefined box templates for common use cases
 */

export const defaultTemplates: BoxTemplate[] = [
  {
    id: 'basic-box-small',
    name: 'Basic Storage Box (Small)',
    description: 'Simple rectangular box perfect for small items and beginners',
    category: 'basic',
    tags: ['beginner', 'storage', 'simple'],
    difficulty: 'beginner',
    estimatedCutTime: 15,
    params: {
      name: 'Basic Storage Box',
      dimensions: {
        width: 100,
        height: 80,
        depth: 60,
        unit: 'mm',
      },
      material: {
        thickness: 3,
        type: 'plywood',
        kerf: 0.15,
      },
      joints: {
        type: 'finger',
        fingerWidth: 8,
      },
      lid: {
        type: 'removable',
      },
      engravings: [],
      exportFormat: 'svg',
    },
    features: ['Removable lid', 'Finger joints', 'Simple assembly'],
    materials: ['plywood', 'mdf', 'acrylic'],
    version: '1.0',
    createdAt: new Date('2024-01-01'),
    updatedAt: new Date('2024-01-01'),
  },

  {
    id: 'jewelry-box',
    name: 'Jewelry Box with Compartments',
    description: 'Elegant box with multiple compartments for jewelry storage',
    category: 'decorative',
    tags: ['jewelry', 'compartments', 'elegant'],
    difficulty: 'intermediate',
    estimatedCutTime: 45,
    params: {
      name: 'Jewelry Box',
      dimensions: {
        width: 150,
        height: 40,
        depth: 100,
        unit: 'mm',
      },
      material: {
        thickness: 3,
        type: 'plywood',
        kerf: 0.15,
      },
      joints: {
        type: 'finger',
        fingerWidth: 6,
      },
      lid: {
        type: 'hinged',
        hingeType: 'living',
      },
      engravings: [
        {
          id: 'lid-decoration',
          text: 'My Jewelry',
          position: { x: 75, y: 20 },
          size: { width: 60, height: 8 },
          face: 'top',
          depth: 0.5,
        },
      ],
      exportFormat: 'svg',
    },
    features: ['Living hinge lid', 'Engraved text', 'Low profile'],
    materials: ['plywood', 'mdf'],
    version: '1.0',
    createdAt: new Date('2024-01-01'),
    updatedAt: new Date('2024-01-01'),
  },

  {
    id: 'desk-organizer',
    name: 'Desk Organizer',
    description: 'Multi-compartment organizer for pens, papers, and office supplies',
    category: 'functional',
    tags: ['office', 'organizer', 'compartments'],
    difficulty: 'intermediate',
    estimatedCutTime: 60,
    params: {
      name: 'Desk Organizer',
      dimensions: {
        width: 200,
        height: 100,
        depth: 120,
        unit: 'mm',
      },
      material: {
        thickness: 4,
        type: 'mdf',
        kerf: 0.2,
      },
      joints: {
        type: 'finger',
        fingerWidth: 12,
      },
      lid: {
        type: 'none',
      },
      engravings: [],
      exportFormat: 'svg',
    },
    features: ['Open top design', 'Strong construction', 'Multiple sizes'],
    materials: ['mdf', 'plywood'],
    version: '1.0',
    createdAt: new Date('2024-01-01'),
    updatedAt: new Date('2024-01-01'),
  },

  {
    id: 'gift-box-medium',
    name: 'Gift Box (Medium)',
    description: 'Attractive gift box with secure closure',
    category: 'decorative',
    tags: ['gift', 'presentation', 'decorative'],
    difficulty: 'beginner',
    estimatedCutTime: 25,
    params: {
      name: 'Gift Box',
      dimensions: {
        width: 120,
        height: 120,
        depth: 80,
        unit: 'mm',
      },
      material: {
        thickness: 3,
        type: 'cardboard',
        kerf: 0.05,
      },
      joints: {
        type: 'tab',
        tabWidth: 15,
        tabHeight: 2.4,
      },
      lid: {
        type: 'removable',
        lockMechanism: 'friction',
      },
      engravings: [],
      exportFormat: 'svg',
    },
    features: ['Tab joints', 'Friction fit lid', 'Easy assembly'],
    materials: ['cardboard', 'thin plywood'],
    version: '1.0',
    createdAt: new Date('2024-01-01'),
    updatedAt: new Date('2024-01-01'),
  },

  {
    id: 'tool-box',
    name: 'Tool Box with Handle',
    description: 'Sturdy tool box with carrying handle and secure lid',
    category: 'functional',
    tags: ['tools', 'portable', 'heavy-duty'],
    difficulty: 'advanced',
    estimatedCutTime: 90,
    params: {
      name: 'Tool Box',
      dimensions: {
        width: 300,
        height: 150,
        depth: 200,
        unit: 'mm',
      },
      material: {
        thickness: 6,
        type: 'plywood',
        kerf: 0.2,
      },
      joints: {
        type: 'finger',
        fingerWidth: 18,
      },
      lid: {
        type: 'hinged',
        hingeType: 'separate',
        lockMechanism: 'latch',
      },
      engravings: [],
      exportFormat: 'svg',
    },
    features: ['Heavy duty construction', 'Carrying handle', 'Latch closure'],
    materials: ['plywood'],
    version: '1.0',
    createdAt: new Date('2024-01-01'),
    updatedAt: new Date('2024-01-01'),
  },

  {
    id: 'modular-storage',
    name: 'Modular Storage Unit',
    description: 'Stackable storage boxes that can be combined into larger systems',
    category: 'modular',
    tags: ['modular', 'stackable', 'system'],
    difficulty: 'intermediate',
    estimatedCutTime: 35,
    params: {
      name: 'Modular Storage Unit',
      dimensions: {
        width: 150,
        height: 75,
        depth: 150,
        unit: 'mm',
      },
      material: {
        thickness: 4,
        type: 'plywood',
        kerf: 0.15,
      },
      joints: {
        type: 'finger',
        fingerWidth: 10,
      },
      lid: {
        type: 'removable',
      },
      engravings: [],
      exportFormat: 'svg',
    },
    features: ['Stackable design', 'Uniform dimensions', 'Modular system'],
    materials: ['plywood', 'mdf'],
    version: '1.0',
    createdAt: new Date('2024-01-01'),
    updatedAt: new Date('2024-01-01'),
  },

  {
    id: 'wine-box',
    name: 'Wine Bottle Box',
    description: 'Elegant box designed to hold wine bottles safely',
    category: 'specialized',
    tags: ['wine', 'bottle', 'gift', 'protective'],
    difficulty: 'intermediate',
    estimatedCutTime: 50,
    params: {
      name: 'Wine Bottle Box',
      dimensions: {
        width: 90,
        height: 320,
        depth: 90,
        unit: 'mm',
      },
      material: {
        thickness: 4,
        type: 'plywood',
        kerf: 0.15,
      },
      joints: {
        type: 'finger',
        fingerWidth: 8,
      },
      lid: {
        type: 'sliding',
      },
      engravings: [
        {
          id: 'wine-label',
          text: 'Fine Wine',
          position: { x: 45, y: 160 },
          size: { width: 40, height: 12 },
          face: 'front',
          depth: 0.5,
        },
      ],
      exportFormat: 'svg',
    },
    features: ['Bottle-sized cavity', 'Sliding lid', 'Protective design'],
    materials: ['plywood', 'mdf'],
    version: '1.0',
    createdAt: new Date('2024-01-01'),
    updatedAt: new Date('2024-01-01'),
  },

  {
    id: 'business-card-holder',
    name: 'Business Card Holder',
    description: 'Compact holder for business cards with angled display',
    category: 'functional',
    tags: ['business', 'cards', 'display', 'compact'],
    difficulty: 'beginner',
    estimatedCutTime: 20,
    params: {
      name: 'Business Card Holder',
      dimensions: {
        width: 100,
        height: 30,
        depth: 60,
        unit: 'mm',
      },
      material: {
        thickness: 3,
        type: 'acrylic',
        kerf: 0.1,
      },
      joints: {
        type: 'tab',
        tabWidth: 8,
        tabHeight: 2.4,
      },
      lid: {
        type: 'none',
      },
      engravings: [],
      exportFormat: 'svg',
    },
    features: ['Angled display', 'Compact size', 'Professional look'],
    materials: ['acrylic', 'thin plywood'],
    version: '1.0',
    createdAt: new Date('2024-01-01'),
    updatedAt: new Date('2024-01-01'),
  },

  {
    id: 'puzzle-box',
    name: 'Puzzle Box',
    description: 'Secret compartment box with sliding panel mechanism',
    category: 'specialized',
    tags: ['puzzle', 'secret', 'mechanism', 'challenge'],
    difficulty: 'advanced',
    estimatedCutTime: 120,
    params: {
      name: 'Puzzle Box',
      dimensions: {
        width: 100,
        height: 60,
        depth: 100,
        unit: 'mm',
      },
      material: {
        thickness: 3,
        type: 'plywood',
        kerf: 0.15,
      },
      joints: {
        type: 'finger',
        fingerWidth: 6,
      },
      lid: {
        type: 'none', // Secret opening mechanism
      },
      engravings: [
        {
          id: 'puzzle-pattern',
          text: '?',
          position: { x: 50, y: 30 },
          size: { width: 20, height: 20 },
          face: 'top',
          depth: 0.3,
        },
      ],
      exportFormat: 'svg',
    },
    features: ['Secret compartment', 'Sliding mechanism', 'Brain teaser'],
    materials: ['plywood'],
    version: '1.0',
    createdAt: new Date('2024-01-01'),
    updatedAt: new Date('2024-01-01'),
  },

  {
    id: 'arduino-case',
    name: 'Arduino Project Case',
    description: 'Protective case for Arduino boards with ventilation',
    category: 'specialized',
    tags: ['electronics', 'arduino', 'protective', 'ventilation'],
    difficulty: 'intermediate',
    estimatedCutTime: 40,
    params: {
      name: 'Arduino Case',
      dimensions: {
        width: 70,
        height: 25,
        depth: 55,
        unit: 'mm',
      },
      material: {
        thickness: 3,
        type: 'acrylic',
        kerf: 0.1,
      },
      joints: {
        type: 'tab',
        tabWidth: 6,
        tabHeight: 2.4,
      },
      lid: {
        type: 'removable',
      },
      engravings: [],
      exportFormat: 'svg',
    },
    features: ['Electronics protection', 'Ventilation holes', 'Precise fit'],
    materials: ['acrylic', 'thin plywood'],
    version: '1.0',
    createdAt: new Date('2024-01-01'),
    updatedAt: new Date('2024-01-01'),
  },
];

/**
 * Template filtering and search utilities
 */

export const filterTemplates = (
  templates: BoxTemplate[],
  filter: Partial<{
    category: string;
    difficulty: string;
    material: string;
    maxCutTime: number;
    searchQuery: string;
    tags: string[];
  }>
): BoxTemplate[] => {
  return templates.filter((template) => {
    // Category filter
    if (filter.category && template.category !== filter.category) {
      return false;
    }

    // Difficulty filter
    if (filter.difficulty && template.difficulty !== filter.difficulty) {
      return false;
    }

    // Material filter
    if (filter.material && !template.materials.includes(filter.material)) {
      return false;
    }

    // Cut time filter
    if (filter.maxCutTime && template.estimatedCutTime > filter.maxCutTime) {
      return false;
    }

    // Search query filter
    if (filter.searchQuery) {
      const query = filter.searchQuery.toLowerCase();
      const searchText = [
        template.name,
        template.description,
        ...template.tags,
        ...template.features,
      ].join(' ').toLowerCase();

      if (!searchText.includes(query)) {
        return false;
      }
    }

    // Tags filter
    if (filter.tags && filter.tags.length > 0) {
      const hasMatchingTag = filter.tags.some(tag =>
        template.tags.includes(tag)
      );
      if (!hasMatchingTag) {
        return false;
      }
    }

    return true;
  });
};

export const getTemplatesByCategory = (templates: BoxTemplate[]) => {
  return templates.reduce((acc, template) => {
    if (!acc[template.category]) {
      acc[template.category] = [];
    }
    acc[template.category].push(template);
    return acc;
  }, {} as Record<string, BoxTemplate[]>);
};

export const getPopularTags = (templates: BoxTemplate[]): string[] => {
  const tagCounts = new Map<string, number>();

  templates.forEach(template => {
    template.tags.forEach(tag => {
      tagCounts.set(tag, (tagCounts.get(tag) || 0) + 1);
    });
  });

  return Array.from(tagCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .map(([tag]) => tag)
    .slice(0, 20); // Top 20 tags
};