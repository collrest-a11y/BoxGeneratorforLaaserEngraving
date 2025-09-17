import React, { useState, useRef } from 'react';
import Button from '../controls/Button';
import type { BoxTemplate } from '@/types/templates';

interface TemplateCardProps {
  template: BoxTemplate;
  isFavorite: boolean;
  onApply: () => void;
  onToggleFavorite: () => void;
  viewMode: 'grid' | 'list';
  compact?: boolean;
  draggable?: boolean;
}

export const TemplateCard: React.FC<TemplateCardProps> = ({
  template,
  isFavorite,
  onApply,
  onToggleFavorite,
  viewMode,
  compact = false,
  draggable = true,
}) => {
  const [isDragging, setIsDragging] = useState(false);
  const dragRef = useRef<HTMLDivElement>(null);

  // Drag and drop handlers
  const handleDragStart = (event: React.DragEvent) => {
    if (!draggable) return;

    setIsDragging(true);

    // Set drag data
    event.dataTransfer.setData('application/json', JSON.stringify({
      type: 'template',
      template,
    }));

    // Set drag image
    if (dragRef.current) {
      event.dataTransfer.setDragImage(dragRef.current, 10, 10);
    }

    // Set allowed effects
    event.dataTransfer.effectAllowed = 'copy';
  };

  const handleDragEnd = () => {
    setIsDragging(false);
  };

  // Get difficulty color
  const getDifficultyColor = (difficulty: BoxTemplate['difficulty']) => {
    switch (difficulty) {
      case 'beginner': return 'green';
      case 'intermediate': return 'orange';
      case 'advanced': return 'red';
      default: return 'gray';
    }
  };

  // Get category icon
  const getCategoryIcon = (category: BoxTemplate['category']) => {
    switch (category) {
      case 'basic': return '📦';
      case 'storage': return '🗃️';
      case 'decorative': return '🎨';
      case 'functional': return '🔧';
      case 'modular': return '🧩';
      case 'specialized': return '⚙️';
      case 'community': return '👥';
      default: return '📦';
    }
  };

  // Format cut time
  const formatCutTime = (minutes: number) => {
    if (minutes < 60) {
      return `${minutes}min`;
    }
    const hours = Math.floor(minutes / 60);
    const remainingMinutes = minutes % 60;
    return remainingMinutes > 0 ? `${hours}h ${remainingMinutes}min` : `${hours}h`;
  };

  const baseClasses = [
    'template-card',
    `template-card--${viewMode}`,
    compact ? 'template-card--compact' : '',
    isDragging ? 'template-card--dragging' : '',
    draggable ? 'template-card--draggable' : '',
  ].filter(Boolean).join(' ');

  return (
    <div
      ref={dragRef}
      className={baseClasses}
      draggable={draggable}
      onDragStart={handleDragStart}
      onDragEnd={handleDragEnd}
      role="article"
      aria-labelledby={`template-${template.id}-title`}
      aria-describedby={`template-${template.id}-description`}
    >
      {/* Template Thumbnail/Preview */}
      <div className="template-card__preview">
        {template.thumbnail ? (
          <img
            src={template.thumbnail}
            alt={`Preview of ${template.name}`}
            className="template-preview-image"
          />
        ) : (
          <div className="template-preview-placeholder">
            <span className="template-category-icon" aria-hidden="true">
              {getCategoryIcon(template.category)}
            </span>
            <div className="template-dimensions">
              {template.params.dimensions && (
                <span>
                  {template.params.dimensions.width} ×{' '}
                  {template.params.dimensions.height} ×{' '}
                  {template.params.dimensions.depth}{' '}
                  {template.params.dimensions.unit}
                </span>
              )}
            </div>
          </div>
        )}

        {/* Favorite Button */}
        <button
          className={`template-card__favorite ${isFavorite ? 'active' : ''}`}
          onClick={(e) => {
            e.stopPropagation();
            onToggleFavorite();
          }}
          aria-label={isFavorite ? 'Remove from favorites' : 'Add to favorites'}
        >
          {isFavorite ? '★' : '☆'}
        </button>

        {/* Difficulty Badge */}
        <div
          className={`template-card__difficulty template-card__difficulty--${template.difficulty}`}
          style={{ color: getDifficultyColor(template.difficulty) }}
        >
          {template.difficulty}
        </div>
      </div>

      {/* Template Content */}
      <div className="template-card__content">
        <div className="template-card__header">
          <h3 id={`template-${template.id}-title`} className="template-card__title">
            {template.name}
          </h3>

          <div className="template-card__meta">
            <span className="template-card__category">
              {template.category.replace('_', ' ')}
            </span>
            <span className="template-card__cut-time">
              {formatCutTime(template.estimatedCutTime)}
            </span>
          </div>
        </div>

        {!compact && (
          <p id={`template-${template.id}-description`} className="template-card__description">
            {template.description}
          </p>
        )}

        {/* Features */}
        {!compact && template.features.length > 0 && (
          <div className="template-card__features">
            <h4 className="features-title">Features:</h4>
            <ul className="features-list">
              {template.features.slice(0, 3).map((feature, index) => (
                <li key={index} className="feature-item">
                  {feature}
                </li>
              ))}
              {template.features.length > 3 && (
                <li className="feature-item feature-item--more">
                  +{template.features.length - 3} more
                </li>
              )}
            </ul>
          </div>
        )}

        {/* Tags */}
        {viewMode === 'list' && template.tags.length > 0 && (
          <div className="template-card__tags">
            {template.tags.slice(0, 4).map((tag) => (
              <span key={tag} className="template-tag">
                {tag}
              </span>
            ))}
            {template.tags.length > 4 && (
              <span className="template-tag template-tag--more">
                +{template.tags.length - 4}
              </span>
            )}
          </div>
        )}

        {/* Materials */}
        {!compact && template.materials.length > 0 && (
          <div className="template-card__materials">
            <span className="materials-label">Materials:</span>
            <span className="materials-list">
              {template.materials.slice(0, 2).join(', ')}
              {template.materials.length > 2 && ` +${template.materials.length - 2} more`}
            </span>
          </div>
        )}

        {/* Actions */}
        <div className="template-card__actions">
          <Button
            variant="primary"
            size={compact ? 'sm' : 'md'}
            onClick={onApply}
            fullWidth={viewMode === 'list'}
          >
            Apply Template
          </Button>

          {viewMode === 'list' && (
            <Button
              variant="secondary"
              size="md"
              onClick={() => {
                // Open template details modal
                console.log('View details for', template.name);
              }}
            >
              View Details
            </Button>
          )}
        </div>
      </div>

      {/* Drag hint */}
      {draggable && !compact && (
        <div className="template-card__drag-hint" aria-hidden="true">
          <span className="drag-icon">⋮⋮</span>
          <span className="drag-text">Drag to apply</span>
        </div>
      )}
    </div>
  );
};

export default TemplateCard;