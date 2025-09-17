/**
 * Tests for MaterialSelector component
 */

import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import MaterialSelector from '../MaterialSelector';
import { MATERIAL_PRESETS, LASER_SETUPS } from '@/utils/materialPresets';

// Mock the material manager
jest.mock('@/utils/materialPresets', () => ({
  ...jest.requireActual('@/utils/materialPresets'),
  MaterialPresetManager: jest.fn().mockImplementation(() => ({
    calculateKerfCompensation: jest.fn().mockReturnValue({
      success: true,
      data: 0.075,
    }),
  })),
}));

describe('MaterialSelector', () => {
  const mockOnMaterialChange = jest.fn();
  const mockOnLaserSetupChange = jest.fn();

  beforeEach(() => {
    mockOnMaterialChange.mockClear();
    mockOnLaserSetupChange.mockClear();
  });

  test('renders material selection interface', () => {
    render(
      <MaterialSelector onMaterialChange={mockOnMaterialChange} />
    );

    expect(screen.getByText('Material Selection')).toBeInTheDocument();
    expect(screen.getByText(/Choose material and laser setup/)).toBeInTheDocument();
  });

  test('displays all material presets by default', () => {
    render(
      <MaterialSelector onMaterialChange={mockOnMaterialChange} />
    );

    // Should show all materials
    MATERIAL_PRESETS.forEach(material => {
      expect(screen.getByText(material.name)).toBeInTheDocument();
    });
  });

  test('filters materials by type', async () => {
    const user = userEvent.setup();

    render(
      <MaterialSelector onMaterialChange={mockOnMaterialChange} />
    );

    // Click on wood filter
    const woodButton = screen.getByText(/Wood/);
    await user.click(woodButton);

    // Should only show wood materials
    const woodMaterials = MATERIAL_PRESETS.filter(m => m.type === 'wood');
    const nonWoodMaterials = MATERIAL_PRESETS.filter(m => m.type !== 'wood');

    woodMaterials.forEach(material => {
      expect(screen.getByText(material.name)).toBeInTheDocument();
    });

    // Non-wood materials should not be visible
    nonWoodMaterials.forEach(material => {
      expect(screen.queryByText(material.name)).not.toBeInTheDocument();
    });
  });

  test('handles material selection', async () => {
    const user = userEvent.setup();

    render(
      <MaterialSelector onMaterialChange={mockOnMaterialChange} />
    );

    const firstMaterial = MATERIAL_PRESETS[0];
    const materialCard = screen.getByText(firstMaterial.name).closest('div');

    await user.click(materialCard!);

    expect(mockOnMaterialChange).toHaveBeenCalledWith(firstMaterial);
  });

  test('shows laser setup selector when provided', () => {
    render(
      <MaterialSelector
        onMaterialChange={mockOnMaterialChange}
        onLaserSetupChange={mockOnLaserSetupChange}
      />
    );

    expect(screen.getByText('Laser Setup (Optional)')).toBeInTheDocument();
    expect(screen.getByDisplayValue('Select laser setup...')).toBeInTheDocument();
  });

  test('handles laser setup selection', async () => {
    const user = userEvent.setup();

    render(
      <MaterialSelector
        onMaterialChange={mockOnMaterialChange}
        onLaserSetupChange={mockOnLaserSetupChange}
      />
    );

    const laserSelect = screen.getByDisplayValue('Select laser setup...');
    const firstLaserSetup = LASER_SETUPS[0];

    await user.selectOptions(laserSelect, firstLaserSetup.id);

    expect(mockOnLaserSetupChange).toHaveBeenCalledWith(firstLaserSetup);
  });

  test('displays material warnings when laser setup is incompatible', () => {
    // Mock a material with high power requirements
    const highPowerMaterial = {
      ...MATERIAL_PRESETS[0],
      recommendedPower: 150, // Higher than typical laser power
    };

    const lowPowerLaser = LASER_SETUPS.find(l => l.power <= 40);

    render(
      <MaterialSelector
        selectedMaterialId={highPowerMaterial.id}
        selectedLaserSetupId={lowPowerLaser?.id}
        onMaterialChange={mockOnMaterialChange}
        onLaserSetupChange={mockOnLaserSetupChange}
      />
    );

    // Should show warning about power requirements
    expect(screen.getByText(/⚠️/)).toBeInTheDocument();
  });

  test('shows advanced details when toggled', async () => {
    const user = userEvent.setup();

    render(
      <MaterialSelector onMaterialChange={mockOnMaterialChange} />
    );

    const detailsButton = screen.getByText('Show Details');
    await user.click(detailsButton);

    // Should show physical properties
    expect(screen.getByText('Physical Properties')).toBeInTheDocument();
    expect(screen.getByText('Cutting Profile')).toBeInTheDocument();
  });

  test('filters by requirements when showRecommendations is true', () => {
    const requirements = {
      thickness: { min: 2, max: 4 },
      safety: 'strict' as const,
    };

    render(
      <MaterialSelector
        onMaterialChange={mockOnMaterialChange}
        showRecommendations={true}
        requirements={requirements}
      />
    );

    expect(screen.getByText(/Filtering by Requirements/)).toBeInTheDocument();
    expect(screen.getByText(/Thickness: 2-4mm/)).toBeInTheDocument();
    expect(screen.getByText(/Safety: strict/)).toBeInTheDocument();
  });

  test('displays selected material summary', () => {
    const selectedMaterial = MATERIAL_PRESETS[0];

    render(
      <MaterialSelector
        selectedMaterialId={selectedMaterial.id}
        onMaterialChange={mockOnMaterialChange}
      />
    );

    expect(screen.getByText('Selected Material:')).toBeInTheDocument();
    expect(screen.getByText(selectedMaterial.name)).toBeInTheDocument();
    expect(screen.getByText(`${selectedMaterial.thickness}mm`)).toBeInTheDocument();
  });

  test('shows laser-specific settings when both material and laser are selected', () => {
    const material = MATERIAL_PRESETS.find(m =>
      Object.keys(m.laserSettings).length > 0
    );
    const laserId = Object.keys(material?.laserSettings || {})[0];
    const laser = LASER_SETUPS.find(l => l.id === laserId);

    if (material && laser) {
      render(
        <MaterialSelector
          selectedMaterialId={material.id}
          selectedLaserSetupId={laser.id}
          onMaterialChange={mockOnMaterialChange}
          onLaserSetupChange={mockOnLaserSetupChange}
        />
      );

      expect(screen.getByText(`For ${laser.name}:`)).toBeInTheDocument();
      expect(screen.getByText(/Adjusted kerf:/)).toBeInTheDocument();
    }
  });

  test('handles empty state gracefully', () => {
    // Mock empty presets
    jest.doMock('@/utils/materialPresets', () => ({
      MATERIAL_PRESETS: [],
      LASER_SETUPS: [],
      MaterialPresetManager: jest.fn(),
    }));

    render(
      <MaterialSelector onMaterialChange={mockOnMaterialChange} />
    );

    expect(screen.getByText('No materials found')).toBeInTheDocument();
  });

  test('shows material type badges correctly', () => {
    render(
      <MaterialSelector onMaterialChange={mockOnMaterialChange} />
    );

    // Check that each material type has appropriate styling
    const woodMaterials = MATERIAL_PRESETS.filter(m => m.type === 'wood');
    const acrylicMaterials = MATERIAL_PRESETS.filter(m => m.type === 'acrylic');

    if (woodMaterials.length > 0) {
      expect(screen.getByText('WOOD')).toBeInTheDocument();
    }
    if (acrylicMaterials.length > 0) {
      expect(screen.getByText('ACRYLIC')).toBeInTheDocument();
    }
  });

  test('updates filter counts correctly', () => {
    render(
      <MaterialSelector onMaterialChange={mockOnMaterialChange} />
    );

    const totalCount = MATERIAL_PRESETS.length;
    const woodCount = MATERIAL_PRESETS.filter(m => m.type === 'wood').length;

    expect(screen.getByText(`All (${totalCount})`)).toBeInTheDocument();
    if (woodCount > 0) {
      expect(screen.getByText(`Wood (${woodCount})`)).toBeInTheDocument();
    }
  });

  test('handles material property display correctly', () => {
    const material = MATERIAL_PRESETS[0];

    render(
      <MaterialSelector onMaterialChange={mockOnMaterialChange} />
    );

    const materialCard = screen.getByText(material.name).closest('div');
    expect(materialCard).toHaveTextContent(`${material.thickness}mm thick`);
    expect(materialCard).toHaveTextContent(`Kerf: ${material.kerf}mm`);
    expect(materialCard).toHaveTextContent(material.cuttingProfile.edgeQuality);
    expect(materialCard).toHaveTextContent(`${material.maxCutSpeed} mm/min`);
  });

  test('applies correct styling for selected material', async () => {
    const user = userEvent.setup();

    render(
      <MaterialSelector
        selectedMaterialId={MATERIAL_PRESETS[0].id}
        onMaterialChange={mockOnMaterialChange}
      />
    );

    const selectedCard = screen.getByText(MATERIAL_PRESETS[0].name).closest('div');
    expect(selectedCard).toHaveClass('border-blue-500', 'bg-blue-50');
  });
});

describe('MaterialSelector Accessibility', () => {
  const mockOnMaterialChange = jest.fn();

  test('has proper ARIA labels and roles', () => {
    render(
      <MaterialSelector onMaterialChange={mockOnMaterialChange} />
    );

    // Check for proper heading structure
    expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent('Material Selection');
  });

  test('supports keyboard navigation', async () => {
    const user = userEvent.setup();

    render(
      <MaterialSelector onMaterialChange={mockOnMaterialChange} />
    );

    const firstMaterialCard = screen.getByText(MATERIAL_PRESETS[0].name).closest('div');

    // Should be focusable
    firstMaterialCard?.focus();
    expect(document.activeElement).toBe(firstMaterialCard);

    // Should respond to Enter key
    await user.keyboard('{Enter}');
    expect(mockOnMaterialChange).toHaveBeenCalled();
  });

  test('provides clear visual feedback for interactions', async () => {
    const user = userEvent.setup();

    render(
      <MaterialSelector onMaterialChange={mockOnMaterialChange} />
    );

    const filterButton = screen.getByText(/All \(/);

    // Should have hover states
    await user.hover(filterButton);
    expect(filterButton).toHaveClass('hover:bg-gray-200');
  });
});