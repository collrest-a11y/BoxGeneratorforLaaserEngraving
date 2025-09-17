import React, { useState, useMemo, useCallback } from 'react';
import { useAppSelector, useAppDispatch } from '@/store/hooks';
import { loadBoxParams, applyAISuggestions } from '@/store/slices/boxParamsSlice';
import { addNotification } from '@/store/slices/uiSlice';
import { defaultTemplates, filterTemplates, getTemplatesByCategory, getPopularTags } from '@/data/templates';
import TemplateCard from './TemplateCard';
import TemplateFilters from './TemplateFilters';
import Button from '../controls/Button';
import Select from '../controls/Select';
import type { BoxTemplate } from '@/types/templates';

interface TemplateLibraryProps {
  className?: string;
  onTemplateSelect?: (template: BoxTemplate) => void;
  compact?: boolean;
}

export const TemplateLibrary: React.FC<TemplateLibraryProps> = ({
  className = '',
  onTemplateSelect,
  compact = false,
}) => {
  const dispatch = useAppDispatch();
  const { current: boxParams } = useAppSelector(state => state.boxParams);

  // Local state for filtering and selection
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [selectedDifficulty, setSelectedDifficulty] = useState<string>('all');
  const [selectedMaterial, setSelectedMaterial] = useState<string>('all');
  const [maxCutTime, setMaxCutTime] = useState<number>(180); // 3 hours
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [sortBy, setSortBy] = useState<'name' | 'difficulty' | 'cutTime' | 'category'>('category');

  // Favorites stored in localStorage for now
  const [favorites, setFavorites] = useState<string[]>(() => {
    try {
      const stored = localStorage.getItem('template-favorites');
      return stored ? JSON.parse(stored) : [];
    } catch {
      return [];
    }
  });

  // Filter templates based on current filters
  const filteredTemplates = useMemo(() => {
    let filtered = filterTemplates(defaultTemplates, {
      category: selectedCategory === 'all' ? undefined : selectedCategory,
      difficulty: selectedDifficulty === 'all' ? undefined : selectedDifficulty,
      material: selectedMaterial === 'all' ? undefined : selectedMaterial,
      maxCutTime,
      searchQuery: searchQuery.trim() || undefined,
      tags: selectedTags,
    });

    // Sort templates
    filtered.sort((a, b) => {
      switch (sortBy) {
        case 'name':
          return a.name.localeCompare(b.name);
        case 'difficulty':
          const difficultyOrder = { beginner: 0, intermediate: 1, advanced: 2 };
          return difficultyOrder[a.difficulty] - difficultyOrder[b.difficulty];
        case 'cutTime':
          return a.estimatedCutTime - b.estimatedCutTime;
        case 'category':
          return a.category.localeCompare(b.category);
        default:
          return 0;
      }
    });

    return filtered;
  }, [searchQuery, selectedCategory, selectedDifficulty, selectedMaterial, maxCutTime, selectedTags, sortBy]);

  // Group templates by category for display
  const templatesByCategory = useMemo(() => {
    return getTemplatesByCategory(filteredTemplates);
  }, [filteredTemplates]);

  // Get available filter options
  const categories = useMemo(() => {
    const cats = new Set(defaultTemplates.map(t => t.category));
    return [
      { value: 'all', label: 'All Categories' },
      ...Array.from(cats).map(cat => ({
        value: cat,
        label: cat.charAt(0).toUpperCase() + cat.slice(1).replace('_', ' ')
      }))
    ];
  }, []);

  const difficulties = [
    { value: 'all', label: 'All Difficulties' },
    { value: 'beginner', label: 'Beginner' },
    { value: 'intermediate', label: 'Intermediate' },
    { value: 'advanced', label: 'Advanced' },
  ];

  const materials = useMemo(() => {
    const mats = new Set(defaultTemplates.flatMap(t => t.materials));
    return [
      { value: 'all', label: 'All Materials' },
      ...Array.from(mats).map(mat => ({ value: mat, label: mat.charAt(0).toUpperCase() + mat.slice(1) }))
    ];
  }, []);

  const popularTags = useMemo(() => getPopularTags(defaultTemplates), []);

  // Handle template application
  const handleApplyTemplate = useCallback((template: BoxTemplate) => {
    if (!template.params) return;

    try {
      // If we have an existing design, merge carefully
      if (boxParams) {
        dispatch(applyAISuggestions(template.params));
        dispatch(addNotification({
          type: 'success',
          title: 'Template Applied',
          message: `Applied template "${template.name}" to current design`,
          autoHide: true,
        }));
      } else {
        // Create new design from template
        const fullParams = {
          ...template.params,
          id: crypto.randomUUID(),
          name: template.name,
          createdAt: new Date(),
          updatedAt: new Date(),
        };
        dispatch(loadBoxParams(fullParams));
        dispatch(addNotification({
          type: 'success',
          title: 'Template Loaded',
          message: `Created new design from template "${template.name}"`,
          autoHide: true,
        }));
      }

      onTemplateSelect?.(template);
    } catch (error) {
      dispatch(addNotification({
        type: 'error',
        title: 'Template Error',
        message: `Failed to apply template: ${error}`,
        autoHide: true,
      }));
    }
  }, [dispatch, boxParams, onTemplateSelect]);

  // Handle favorites
  const toggleFavorite = useCallback((templateId: string) => {
    const newFavorites = favorites.includes(templateId)
      ? favorites.filter(id => id !== templateId)
      : [...favorites, templateId];

    setFavorites(newFavorites);
    localStorage.setItem('template-favorites', JSON.stringify(newFavorites));
  }, [favorites]);

  // Handle tag selection
  const toggleTag = useCallback((tag: string) => {
    setSelectedTags(prev =>
      prev.includes(tag)
        ? prev.filter(t => t !== tag)
        : [...prev, tag]
    );
  }, []);

  // Clear all filters
  const clearFilters = useCallback(() => {
    setSearchQuery('');
    setSelectedCategory('all');
    setSelectedDifficulty('all');
    setSelectedMaterial('all');
    setMaxCutTime(180);
    setSelectedTags([]);
  }, []);

  return (
    <div className={`template-library ${className} ${compact ? 'compact' : ''}`}>
      <div className="template-library__header">
        <div className="header-main">
          <h2>Template Library</h2>
          <div className="header-stats">
            {filteredTemplates.length} of {defaultTemplates.length} templates
          </div>
        </div>

        <div className="header-actions">
          <div className="view-controls">
            <Button
              variant={viewMode === 'grid' ? 'primary' : 'secondary'}
              size="sm"
              onClick={() => setViewMode('grid')}
              aria-label="Grid view"
            >
              ⊞
            </Button>
            <Button
              variant={viewMode === 'list' ? 'primary' : 'secondary'}
              size="sm"
              onClick={() => setViewMode('list')}
              aria-label="List view"
            >
              ☰
            </Button>
          </div>

          <Select
            id="sort-by"
            label=""
            value={sortBy}
            options={[
              { value: 'category', label: 'Sort by Category' },
              { value: 'name', label: 'Sort by Name' },
              { value: 'difficulty', label: 'Sort by Difficulty' },
              { value: 'cutTime', label: 'Sort by Cut Time' },
            ]}
            onChange={(value) => setSortBy(value as any)}
          />
        </div>
      </div>

      {!compact && (
        <TemplateFilters
          searchQuery={searchQuery}
          onSearchQueryChange={setSearchQuery}
          selectedCategory={selectedCategory}
          onCategoryChange={setSelectedCategory}
          categories={categories}
          selectedDifficulty={selectedDifficulty}
          onDifficultyChange={setSelectedDifficulty}
          difficulties={difficulties}
          selectedMaterial={selectedMaterial}
          onMaterialChange={setSelectedMaterial}
          materials={materials}
          maxCutTime={maxCutTime}
          onMaxCutTimeChange={setMaxCutTime}
          selectedTags={selectedTags}
          onTagToggle={toggleTag}
          popularTags={popularTags}
          onClearFilters={clearFilters}
        />
      )}

      <div className="template-library__content">
        {filteredTemplates.length === 0 ? (
          <div className="no-templates">
            <div className="no-templates__icon">📦</div>
            <h3>No templates found</h3>
            <p>Try adjusting your filters or search terms</p>
            {(searchQuery || selectedCategory !== 'all' || selectedTags.length > 0) && (
              <Button variant="secondary" onClick={clearFilters}>
                Clear Filters
              </Button>
            )}
          </div>
        ) : (
          <div className={`templates-container templates-container--${viewMode}`}>
            {viewMode === 'grid' && sortBy === 'category' ? (
              // Group by category in grid mode
              Object.entries(templatesByCategory).map(([category, templates]) => (
                <div key={category} className="template-category">
                  <h3 className="category-title">
                    {category.charAt(0).toUpperCase() + category.slice(1).replace('_', ' ')}
                  </h3>
                  <div className="template-grid">
                    {templates.map((template) => (
                      <TemplateCard
                        key={template.id}
                        template={template}
                        isFavorite={favorites.includes(template.id)}
                        onApply={() => handleApplyTemplate(template)}
                        onToggleFavorite={() => toggleFavorite(template.id)}
                        viewMode={viewMode}
                        compact={compact}
                      />
                    ))}
                  </div>
                </div>
              ))
            ) : (
              // Flat list for other sort modes or list view
              <div className={viewMode === 'grid' ? 'template-grid' : 'template-list'}>
                {filteredTemplates.map((template) => (
                  <TemplateCard
                    key={template.id}
                    template={template}
                    isFavorite={favorites.includes(template.id)}
                    onApply={() => handleApplyTemplate(template)}
                    onToggleFavorite={() => toggleFavorite(template.id)}
                    viewMode={viewMode}
                    compact={compact}
                  />
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export default TemplateLibrary;