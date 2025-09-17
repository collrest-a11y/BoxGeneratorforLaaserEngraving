import React from 'react';
import Select from '../controls/Select';
import NumberInput from '../controls/NumberInput';
import Button from '../controls/Button';

interface TemplateFiltersProps {
  searchQuery: string;
  onSearchQueryChange: (query: string) => void;
  selectedCategory: string;
  onCategoryChange: (category: string) => void;
  categories: Array<{ value: string; label: string }>;
  selectedDifficulty: string;
  onDifficultyChange: (difficulty: string) => void;
  difficulties: Array<{ value: string; label: string }>;
  selectedMaterial: string;
  onMaterialChange: (material: string) => void;
  materials: Array<{ value: string; label: string }>;
  maxCutTime: number;
  onMaxCutTimeChange: (time: number) => void;
  selectedTags: string[];
  onTagToggle: (tag: string) => void;
  popularTags: string[];
  onClearFilters: () => void;
}

export const TemplateFilters: React.FC<TemplateFiltersProps> = ({
  searchQuery,
  onSearchQueryChange,
  selectedCategory,
  onCategoryChange,
  categories,
  selectedDifficulty,
  onDifficultyChange,
  difficulties,
  selectedMaterial,
  onMaterialChange,
  materials,
  maxCutTime,
  onMaxCutTimeChange,
  selectedTags,
  onTagToggle,
  popularTags,
  onClearFilters,
}) => {
  const hasActiveFilters = searchQuery ||
    selectedCategory !== 'all' ||
    selectedDifficulty !== 'all' ||
    selectedMaterial !== 'all' ||
    maxCutTime < 180 ||
    selectedTags.length > 0;

  return (
    <div className="template-filters">
      <div className="filters-header">
        <h3>Filter Templates</h3>
        {hasActiveFilters && (
          <Button
            variant="secondary"
            size="sm"
            onClick={onClearFilters}
          >
            Clear All Filters
          </Button>
        )}
      </div>

      <div className="filters-content">
        {/* Search */}
        <div className="filter-section">
          <div className="search-input">
            <input
              type="text"
              placeholder="Search templates..."
              value={searchQuery}
              onChange={(e) => onSearchQueryChange(e.target.value)}
              className="search-field"
              aria-label="Search templates"
            />
            <span className="search-icon" aria-hidden="true">🔍</span>
          </div>
        </div>

        {/* Primary Filters */}
        <div className="filter-section">
          <div className="filter-grid">
            <Select
              id="filter-category"
              label="Category"
              value={selectedCategory}
              options={categories}
              onChange={onCategoryChange}
            />

            <Select
              id="filter-difficulty"
              label="Difficulty"
              value={selectedDifficulty}
              options={difficulties}
              onChange={onDifficultyChange}
            />

            <Select
              id="filter-material"
              label="Material"
              value={selectedMaterial}
              options={materials}
              onChange={onMaterialChange}
            />

            <NumberInput
              id="filter-cut-time"
              label="Max Cut Time"
              value={maxCutTime}
              onChange={onMaxCutTimeChange}
              min={5}
              max={300}
              step={5}
              unit="min"
              precision={0}
              helpText="Maximum estimated cutting time"
            />
          </div>
        </div>

        {/* Popular Tags */}
        <div className="filter-section">
          <h4 className="filter-section-title">Popular Tags</h4>
          <div className="tag-filters">
            {popularTags.slice(0, 12).map((tag) => (
              <button
                key={tag}
                type="button"
                className={`tag-filter ${selectedTags.includes(tag) ? 'active' : ''}`}
                onClick={() => onTagToggle(tag)}
                aria-pressed={selectedTags.includes(tag)}
              >
                {tag}
              </button>
            ))}
          </div>
        </div>

        {/* Advanced Filters Toggle */}
        <details className="advanced-filters">
          <summary className="advanced-filters-toggle">
            Advanced Filters
          </summary>

          <div className="advanced-filters-content">
            <div className="filter-section">
              <h4 className="filter-section-title">Features</h4>
              <div className="checkbox-grid">
                {[
                  'Living hinge',
                  'Removable lid',
                  'Finger joints',
                  'Tab joints',
                  'Engraved text',
                  'Compartments',
                  'Stackable',
                  'Modular',
                ].map((feature) => (
                  <label key={feature} className="checkbox-label">
                    <input
                      type="checkbox"
                      checked={selectedTags.includes(feature.toLowerCase())}
                      onChange={() => onTagToggle(feature.toLowerCase())}
                    />
                    <span className="checkbox-text">{feature}</span>
                  </label>
                ))}
              </div>
            </div>
          </div>
        </details>

        {/* Active Filters Summary */}
        {hasActiveFilters && (
          <div className="active-filters">
            <h4 className="active-filters-title">Active Filters:</h4>
            <div className="active-filter-chips">
              {searchQuery && (
                <div className="filter-chip">
                  <span>Search: "{searchQuery}"</span>
                  <button
                    type="button"
                    onClick={() => onSearchQueryChange('')}
                    aria-label="Clear search"
                  >
                    ×
                  </button>
                </div>
              )}

              {selectedCategory !== 'all' && (
                <div className="filter-chip">
                  <span>Category: {categories.find(c => c.value === selectedCategory)?.label}</span>
                  <button
                    type="button"
                    onClick={() => onCategoryChange('all')}
                    aria-label="Clear category filter"
                  >
                    ×
                  </button>
                </div>
              )}

              {selectedDifficulty !== 'all' && (
                <div className="filter-chip">
                  <span>Difficulty: {difficulties.find(d => d.value === selectedDifficulty)?.label}</span>
                  <button
                    type="button"
                    onClick={() => onDifficultyChange('all')}
                    aria-label="Clear difficulty filter"
                  >
                    ×
                  </button>
                </div>
              )}

              {selectedMaterial !== 'all' && (
                <div className="filter-chip">
                  <span>Material: {materials.find(m => m.value === selectedMaterial)?.label}</span>
                  <button
                    type="button"
                    onClick={() => onMaterialChange('all')}
                    aria-label="Clear material filter"
                  >
                    ×
                  </button>
                </div>
              )}

              {maxCutTime < 180 && (
                <div className="filter-chip">
                  <span>Cut Time ≤ {maxCutTime}min</span>
                  <button
                    type="button"
                    onClick={() => onMaxCutTimeChange(180)}
                    aria-label="Clear cut time filter"
                  >
                    ×
                  </button>
                </div>
              )}

              {selectedTags.map((tag) => (
                <div key={tag} className="filter-chip">
                  <span>Tag: {tag}</span>
                  <button
                    type="button"
                    onClick={() => onTagToggle(tag)}
                    aria-label={`Remove ${tag} tag filter`}
                  >
                    ×
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default TemplateFilters;