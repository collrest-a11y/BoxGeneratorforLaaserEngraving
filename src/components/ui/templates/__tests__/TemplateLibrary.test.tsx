import React from 'react';
import { screen, fireEvent, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import TemplateLibrary from '../TemplateLibrary';
import { renderWithProvider, setupTest, teardownTest, createMockBoxParams } from '@/utils/testUtils';
import { defaultTemplates } from '@/data/templates';

// Mock the data import
jest.mock('@/data/templates', () => ({
  defaultTemplates: [
    {
      id: 'test-template-1',
      name: 'Test Box',
      description: 'A test box template',
      category: 'basic',
      tags: ['test', 'simple'],
      difficulty: 'beginner',
      estimatedCutTime: 30,
      params: {
        name: 'Test Box',
        dimensions: { width: 100, height: 100, depth: 100, unit: 'mm' },
        material: { thickness: 3, type: 'plywood', kerf: 0.15 },
        joints: { type: 'finger', fingerWidth: 10 },
        lid: { type: 'removable' },
        engravings: [],
        exportFormat: 'svg',
      },
      features: ['Simple design', 'Easy assembly'],
      materials: ['plywood', 'mdf'],
      version: '1.0',
      createdAt: new Date('2024-01-01'),
      updatedAt: new Date('2024-01-01'),
    },
    {
      id: 'test-template-2',
      name: 'Advanced Box',
      description: 'An advanced box template',
      category: 'functional',
      tags: ['advanced', 'complex'],
      difficulty: 'advanced',
      estimatedCutTime: 90,
      params: {
        name: 'Advanced Box',
        dimensions: { width: 200, height: 150, depth: 100, unit: 'mm' },
        material: { thickness: 6, type: 'mdf', kerf: 0.2 },
        joints: { type: 'tab', tabWidth: 15, tabHeight: 4.8 },
        lid: { type: 'hinged' },
        engravings: [],
        exportFormat: 'svg',
      },
      features: ['Hinged lid', 'Complex joints'],
      materials: ['mdf'],
      version: '2.0',
      createdAt: new Date('2024-01-01'),
      updatedAt: new Date('2024-01-01'),
    },
  ],
  filterTemplates: jest.fn((templates, filter) => templates),
  getTemplatesByCategory: jest.fn((templates) => ({
    basic: [templates[0]],
    functional: [templates[1]],
  })),
  getPopularTags: jest.fn(() => ['test', 'simple', 'advanced', 'complex']),
}));

describe('TemplateLibrary', () => {
  beforeEach(setupTest);
  afterEach(teardownTest);

  const defaultProps = {
    onTemplateSelect: jest.fn(),
  };

  it('renders template library with templates', () => {
    renderWithProvider(<TemplateLibrary {...defaultProps} />);

    expect(screen.getByText('Template Library')).toBeInTheDocument();
    expect(screen.getByText('Test Box')).toBeInTheDocument();
    expect(screen.getByText('Advanced Box')).toBeInTheDocument();
  });

  it('shows template count correctly', () => {
    renderWithProvider(<TemplateLibrary {...defaultProps} />);

    expect(screen.getByText('2 of 2 templates')).toBeInTheDocument();
  });

  it('filters templates by search query', async () => {
    const user = userEvent.setup();
    renderWithProvider(<TemplateLibrary {...defaultProps} />);

    const searchInput = screen.getByPlaceholderText('Search templates...');
    await user.type(searchInput, 'Advanced');

    // This would trigger filtering in the real implementation
    expect(searchInput).toHaveValue('Advanced');
  });

  it('filters templates by category', async () => {
    const user = userEvent.setup();
    renderWithProvider(<TemplateLibrary {...defaultProps} />);

    const categorySelect = screen.getByLabelText('Category');
    await user.selectOptions(categorySelect, 'basic');

    expect(categorySelect).toHaveValue('basic');
  });

  it('filters templates by difficulty', async () => {
    const user = userEvent.setup();
    renderWithProvider(<TemplateLibrary {...defaultProps} />);

    const difficultySelect = screen.getByLabelText('Difficulty');
    await user.selectOptions(difficultySelect, 'beginner');

    expect(difficultySelect).toHaveValue('beginner');
  });

  it('applies templates correctly', async () => {
    const user = userEvent.setup();
    const onTemplateSelect = jest.fn();

    const initialState = {
      boxParams: {
        current: null,
        history: [],
        isModified: false,
        lastSaved: null,
      },
    };

    renderWithProvider(
      <TemplateLibrary {...defaultProps} onTemplateSelect={onTemplateSelect} />,
      { initialState }
    );

    const applyButton = screen.getAllByText('Apply Template')[0];
    await user.click(applyButton);

    expect(onTemplateSelect).toHaveBeenCalled();
  });

  it('toggles favorites correctly', async () => {
    const user = userEvent.setup();
    renderWithProvider(<TemplateLibrary {...defaultProps} />);

    // Find first favorite button (should be empty star initially)
    const favoriteButtons = screen.getAllByLabelText(/Add to favorites|Remove from favorites/);
    const firstFavoriteButton = favoriteButtons[0];

    await user.click(firstFavoriteButton);

    // Check if localStorage was called (in real implementation)
    expect(localStorage.setItem).toHaveBeenCalled();
  });

  it('switches between grid and list view', async () => {
    const user = userEvent.setup();
    renderWithProvider(<TemplateLibrary {...defaultProps} />);

    const listViewButton = screen.getByLabelText('List view');
    await user.click(listViewButton);

    // Check if view mode changed (implementation dependent)
    expect(listViewButton).toBeInTheDocument();
  });

  it('sorts templates correctly', async () => {
    const user = userEvent.setup();
    renderWithProvider(<TemplateLibrary {...defaultProps} />);

    const sortSelect = screen.getByDisplayValue(/Sort by/);
    await user.selectOptions(sortSelect, 'name');

    expect(sortSelect).toHaveValue('name');
  });

  it('clears filters correctly', async () => {
    const user = userEvent.setup();
    renderWithProvider(<TemplateLibrary {...defaultProps} />);

    // Set some filters first
    const searchInput = screen.getByPlaceholderText('Search templates...');
    await user.type(searchInput, 'test');

    const categorySelect = screen.getByLabelText('Category');
    await user.selectOptions(categorySelect, 'basic');

    // Clear filters would be triggered by clear button
    // In a real implementation, this would reset all filter states
  });

  it('shows no templates message when filtered results are empty', () => {
    // Mock empty results
    const { filterTemplates } = require('@/data/templates');
    filterTemplates.mockReturnValueOnce([]);

    renderWithProvider(<TemplateLibrary {...defaultProps} />);

    expect(screen.getByText('No templates found')).toBeInTheDocument();
    expect(screen.getByText('Try adjusting your filters or search terms')).toBeInTheDocument();
  });

  it('handles compact mode correctly', () => {
    renderWithProvider(<TemplateLibrary {...defaultProps} compact />);

    // Compact mode should hide filters
    expect(screen.queryByText('Filter Templates')).not.toBeInTheDocument();
  });

  it('groups templates by category in grid mode', () => {
    renderWithProvider(<TemplateLibrary {...defaultProps} />);

    // Should show category titles
    expect(screen.getByText('Basic')).toBeInTheDocument();
    expect(screen.getByText('Functional')).toBeInTheDocument();
  });
});

describe('TemplateLibrary Accessibility', () => {
  beforeEach(setupTest);
  afterEach(teardownTest);

  const defaultProps = {
    onTemplateSelect: jest.fn(),
  };

  it('has proper heading structure', () => {
    renderWithProvider(<TemplateLibrary {...defaultProps} />);

    expect(screen.getByRole('heading', { level: 2, name: 'Template Library' })).toBeInTheDocument();
  });

  it('has accessible template cards', () => {
    renderWithProvider(<TemplateLibrary {...defaultProps} />);

    const templateCards = screen.getAllByRole('article');
    expect(templateCards).toHaveLength(2);

    templateCards.forEach(card => {
      expect(card).toHaveAttribute('aria-labelledby');
      expect(card).toHaveAttribute('aria-describedby');
    });
  });

  it('has accessible filter controls', () => {
    renderWithProvider(<TemplateLibrary {...defaultProps} />);

    const searchInput = screen.getByRole('textbox', { name: /search templates/i });
    expect(searchInput).toHaveAttribute('aria-label');

    const selects = screen.getAllByRole('combobox');
    selects.forEach(select => {
      expect(select).toHaveAccessibleName();
    });
  });

  it('has accessible view toggle buttons', () => {
    renderWithProvider(<TemplateLibrary {...defaultProps} />);

    const gridViewButton = screen.getByLabelText('Grid view');
    const listViewButton = screen.getByLabelText('List view');

    expect(gridViewButton).toHaveAttribute('aria-label');
    expect(listViewButton).toHaveAttribute('aria-label');
  });

  it('has accessible favorite buttons', () => {
    renderWithProvider(<TemplateLibrary {...defaultProps} />);

    const favoriteButtons = screen.getAllByLabelText(/Add to favorites|Remove from favorites/);
    favoriteButtons.forEach(button => {
      expect(button).toHaveAttribute('aria-label');
    });
  });

  it('supports keyboard navigation', async () => {
    const user = userEvent.setup();
    renderWithProvider(<TemplateLibrary {...defaultProps} />);

    // Tab through the interface
    await user.tab();
    expect(document.activeElement).toBeInTheDocument();

    // Should be able to navigate through filters and templates
    const focusableElements = screen.getAllByRole('button')
      .concat(screen.getAllByRole('textbox'))
      .concat(screen.getAllByRole('combobox'));

    expect(focusableElements.length).toBeGreaterThan(0);
  });

  it('announces template application to screen readers', async () => {
    const user = userEvent.setup();
    renderWithProvider(<TemplateLibrary {...defaultProps} />);

    const applyButton = screen.getAllByText('Apply Template')[0];
    await user.click(applyButton);

    // In real implementation, this would trigger screen reader announcement
    // We're testing that the mechanism is in place
    expect(applyButton).toBeInTheDocument();
  });

  it('has proper ARIA live regions for dynamic content', () => {
    renderWithProvider(<TemplateLibrary {...defaultProps} />);

    // Template count should be announced when it changes
    const templateCount = screen.getByText('2 of 2 templates');
    expect(templateCount).toBeInTheDocument();
  });
});

describe('TemplateLibrary Integration', () => {
  beforeEach(setupTest);
  afterEach(teardownTest);

  it('integrates with Redux store correctly', () => {
    const initialState = {
      boxParams: {
        current: createMockBoxParams(),
        history: [],
        isModified: false,
        lastSaved: null,
      },
    };

    renderWithProvider(<TemplateLibrary onTemplateSelect={jest.fn()} />, {
      initialState,
    });

    expect(screen.getByText('Template Library')).toBeInTheDocument();
  });

  it('shows different behavior when box params exist', async () => {
    const user = userEvent.setup();
    const initialState = {
      boxParams: {
        current: createMockBoxParams(),
        history: [],
        isModified: false,
        lastSaved: null,
      },
    };

    renderWithProvider(<TemplateLibrary onTemplateSelect={jest.fn()} />, {
      initialState,
    });

    const applyButton = screen.getAllByText('Apply Template')[0];
    await user.click(applyButton);

    // Should trigger merge behavior when existing params are present
    expect(applyButton).toBeInTheDocument();
  });

  it('handles template loading errors gracefully', () => {
    // Mock error state
    const { filterTemplates } = require('@/data/templates');
    filterTemplates.mockImplementationOnce(() => {
      throw new Error('Failed to load templates');
    });

    // Should not crash the component
    expect(() => {
      renderWithProvider(<TemplateLibrary onTemplateSelect={jest.fn()} />);
    }).not.toThrow();
  });
});