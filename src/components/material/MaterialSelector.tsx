/**
 * Material selection component with comprehensive preset management
 * Integrates with material database and kerf compensation system
 */

import React, { useState, useEffect, useMemo } from 'react';
import {
  MaterialPresetManager,
  type MaterialPreset,
  type LaserSetup,
  MATERIAL_PRESETS,
  LASER_SETUPS,
} from '@/utils/materialPresets';
import { MaterialCalculations } from '@/utils/materialCalculations';

interface MaterialSelectorProps {
  selectedMaterialId?: string;
  selectedLaserSetupId?: string;
  onMaterialChange: (material: MaterialPreset) => void;
  onLaserSetupChange?: (setup: LaserSetup | null) => void;
  showAdvanced?: boolean;
  showRecommendations?: boolean;
  requirements?: {
    thickness?: { min: number; max: number };
    strength?: 'low' | 'medium' | 'high';
    appearance?: 'functional' | 'presentation' | 'prototype';
    budget?: 'low' | 'medium' | 'high';
    safety?: 'minimal' | 'standard' | 'strict';
  };
}

interface MaterialCardProps {
  material: MaterialPreset;
  isSelected: boolean;
  onSelect: () => void;
  showDetails?: boolean;
  laserSetup?: LaserSetup | null;
}

const MaterialCard: React.FC<MaterialCardProps> = ({
  material,
  isSelected,
  onSelect,
  showDetails = false,
  laserSetup,
}) => {
  const materialManager = new MaterialPresetManager();

  const kerfResult = materialManager.calculateKerfCompensation(
    material.id,
    laserSetup?.id,
    laserSetup && material.laserSettings[laserSetup.id]
      ? material.laserSettings[laserSetup.id]
      : undefined
  );

  const warnings = materialManager['getPresetWarnings'](material, laserSetup);

  return (
    <div
      className={`
        relative p-4 border-2 rounded-lg cursor-pointer transition-all duration-200
        ${isSelected
          ? 'border-blue-500 bg-blue-50 shadow-md'
          : 'border-gray-200 hover:border-gray-300 hover:shadow-sm'
        }
      `}
      onClick={onSelect}
    >
      {/* Material Type Badge */}
      <div className="absolute top-2 right-2">
        <span className={`
          px-2 py-1 text-xs font-medium rounded
          ${material.type === 'wood' ? 'bg-amber-100 text-amber-800' :
            material.type === 'acrylic' ? 'bg-blue-100 text-blue-800' :
            material.type === 'cardboard' ? 'bg-orange-100 text-orange-800' :
            'bg-gray-100 text-gray-800'
          }
        `}>
          {material.type.toUpperCase()}
        </span>
      </div>

      {/* Basic Info */}
      <div className="mb-3">
        <h3 className="text-lg font-semibold text-gray-900 mb-1">
          {material.name}
        </h3>
        <p className="text-sm text-gray-600 mb-2">
          {material.description}
        </p>
        <div className="flex items-center gap-4 text-sm">
          <span className="font-medium">
            {material.thickness}mm thick
          </span>
          <span className="text-gray-500">
            Kerf: {material.kerf}mm
          </span>
        </div>
      </div>

      {/* Properties Grid */}
      <div className="grid grid-cols-2 gap-2 mb-3 text-xs">
        <div className="flex justify-between">
          <span className="text-gray-500">Edge Quality:</span>
          <span className={`font-medium ${
            material.cuttingProfile.edgeQuality === 'excellent' ? 'text-green-600' :
            material.cuttingProfile.edgeQuality === 'good' ? 'text-blue-600' :
            material.cuttingProfile.edgeQuality === 'fair' ? 'text-yellow-600' :
            'text-red-600'
          }`}>
            {material.cuttingProfile.edgeQuality}
          </span>
        </div>
        <div className="flex justify-between">
          <span className="text-gray-500">Safety:</span>
          <span className={`font-medium ${
            material.cuttingProfile.toxicity === 'none' ? 'text-green-600' :
            material.cuttingProfile.toxicity === 'low' ? 'text-blue-600' :
            material.cuttingProfile.toxicity === 'medium' ? 'text-yellow-600' :
            'text-red-600'
          }`}>
            {material.cuttingProfile.toxicity}
          </span>
        </div>
        <div className="flex justify-between">
          <span className="text-gray-500">Speed:</span>
          <span className="font-medium">
            {material.maxCutSpeed} mm/min
          </span>
        </div>
        <div className="flex justify-between">
          <span className="text-gray-500">Power:</span>
          <span className="font-medium">
            {material.recommendedPower}%
          </span>
        </div>
      </div>

      {/* Laser-Specific Info */}
      {laserSetup && material.laserSettings[laserSetup.id] && (
        <div className="border-t pt-2 mb-2">
          <div className="text-xs text-gray-600 mb-1">
            For {laserSetup.name}:
          </div>
          <div className="grid grid-cols-3 gap-2 text-xs">
            <div>
              <span className="text-gray-500">Power:</span>
              <span className="ml-1 font-medium">
                {material.laserSettings[laserSetup.id].power}%
              </span>
            </div>
            <div>
              <span className="text-gray-500">Speed:</span>
              <span className="ml-1 font-medium">
                {material.laserSettings[laserSetup.id].speed}
              </span>
            </div>
            <div>
              <span className="text-gray-500">Passes:</span>
              <span className="ml-1 font-medium">
                {material.laserSettings[laserSetup.id].passes}
              </span>
            </div>
          </div>
          {kerfResult.success && (
            <div className="mt-1 text-xs text-blue-600">
              Adjusted kerf: {kerfResult.data?.toFixed(3)}mm
            </div>
          )}
        </div>
      )}

      {/* Warnings */}
      {warnings.length > 0 && (
        <div className="border-t pt-2">
          <div className="flex items-start gap-2">
            <div className="w-4 h-4 text-yellow-500 flex-shrink-0 mt-0.5">
              ⚠️
            </div>
            <div className="text-xs text-yellow-700">
              <div className="font-medium mb-1">Warnings:</div>
              <ul className="space-y-0.5">
                {warnings.map((warning, index) => (
                  <li key={index}>• {warning}</li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      )}

      {/* Advanced Details */}
      {showDetails && (
        <div className="border-t pt-3 mt-3 space-y-2">
          <div className="grid grid-cols-2 gap-4 text-xs">
            <div>
              <h4 className="font-medium text-gray-700 mb-1">Physical Properties</h4>
              <div className="space-y-1">
                <div className="flex justify-between">
                  <span>Density:</span>
                  <span>{material.density} g/cm³</span>
                </div>
                <div className="flex justify-between">
                  <span>Min Feature:</span>
                  <span>{material.minFeatureSize}mm</span>
                </div>
                {material.thermalProperties.meltingPoint && (
                  <div className="flex justify-between">
                    <span>Melting Point:</span>
                    <span>{material.thermalProperties.meltingPoint}°C</span>
                  </div>
                )}
                {material.thermalProperties.flashPoint && (
                  <div className="flex justify-between">
                    <span>Flash Point:</span>
                    <span>{material.thermalProperties.flashPoint}°C</span>
                  </div>
                )}
              </div>
            </div>
            <div>
              <h4 className="font-medium text-gray-700 mb-1">Cutting Profile</h4>
              <div className="space-y-1">
                <div className="flex justify-between">
                  <span>Haze:</span>
                  <span>{material.cuttingProfile.hazeProduction}</span>
                </div>
                <div className="flex justify-between">
                  <span>Flammability:</span>
                  <span>{material.cuttingProfile.flamability}</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

const LaserSetupSelector: React.FC<{
  selectedSetupId?: string;
  onSetupChange: (setup: LaserSetup | null) => void;
}> = ({ selectedSetupId, onSetupChange }) => {
  return (
    <div className="space-y-2">
      <label className="block text-sm font-medium text-gray-700">
        Laser Setup (Optional)
      </label>
      <select
        value={selectedSetupId || ''}
        onChange={(e) => {
          const setup = e.target.value
            ? LASER_SETUPS.find(s => s.id === e.target.value) || null
            : null;
          onSetupChange(setup);
        }}
        className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
      >
        <option value="">Select laser setup...</option>
        {LASER_SETUPS.map(setup => (
          <option key={setup.id} value={setup.id}>
            {setup.name} ({setup.power}W, {setup.bedSize.width}×{setup.bedSize.height}mm)
          </option>
        ))}
      </select>
    </div>
  );
};

export const MaterialSelector: React.FC<MaterialSelectorProps> = ({
  selectedMaterialId,
  selectedLaserSetupId,
  onMaterialChange,
  onLaserSetupChange,
  showAdvanced = false,
  showRecommendations = false,
  requirements,
}) => {
  const [materialManager] = useState(() => new MaterialPresetManager());
  const [selectedType, setSelectedType] = useState<string>('all');
  const [showDetails, setShowDetails] = useState(false);

  const selectedLaserSetup = useMemo(() => {
    return selectedLaserSetupId
      ? LASER_SETUPS.find(s => s.id === selectedLaserSetupId) || null
      : null;
  }, [selectedLaserSetupId]);

  const filteredMaterials = useMemo(() => {
    let materials = MATERIAL_PRESETS;

    // Filter by type
    if (selectedType !== 'all') {
      materials = materials.filter(m => m.type === selectedType);
    }

    // Apply requirements-based recommendations
    if (showRecommendations && requirements) {
      materials = materialManager.getRecommendations(requirements);
    }

    return materials;
  }, [selectedType, showRecommendations, requirements, materialManager]);

  const materialTypes = useMemo(() => {
    const types = new Set(MATERIAL_PRESETS.map(m => m.type));
    return Array.from(types);
  }, []);

  const selectedMaterial = useMemo(() => {
    return selectedMaterialId
      ? MATERIAL_PRESETS.find(m => m.id === selectedMaterialId)
      : null;
  }, [selectedMaterialId]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-semibold text-gray-900">
            Material Selection
          </h2>
          <p className="text-sm text-gray-600 mt-1">
            Choose material and laser setup for optimal kerf compensation
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setShowDetails(!showDetails)}
            className="px-3 py-1 text-sm border border-gray-300 rounded hover:bg-gray-50"
          >
            {showDetails ? 'Hide' : 'Show'} Details
          </button>
        </div>
      </div>

      {/* Laser Setup Selection */}
      {onLaserSetupChange && (
        <LaserSetupSelector
          selectedSetupId={selectedLaserSetupId}
          onSetupChange={onLaserSetupChange}
        />
      )}

      {/* Material Type Filter */}
      <div className="flex items-center gap-2 flex-wrap">
        <span className="text-sm font-medium text-gray-700">Filter by type:</span>
        <button
          onClick={() => setSelectedType('all')}
          className={`px-3 py-1 text-sm rounded transition-colors ${
            selectedType === 'all'
              ? 'bg-blue-100 text-blue-800 border border-blue-300'
              : 'bg-gray-100 text-gray-700 border border-gray-300 hover:bg-gray-200'
          }`}
        >
          All ({MATERIAL_PRESETS.length})
        </button>
        {materialTypes.map(type => {
          const count = MATERIAL_PRESETS.filter(m => m.type === type).length;
          return (
            <button
              key={type}
              onClick={() => setSelectedType(type)}
              className={`px-3 py-1 text-sm rounded transition-colors ${
                selectedType === type
                  ? 'bg-blue-100 text-blue-800 border border-blue-300'
                  : 'bg-gray-100 text-gray-700 border border-gray-300 hover:bg-gray-200'
              }`}
            >
              {type.charAt(0).toUpperCase() + type.slice(1)} ({count})
            </button>
          );
        })}
      </div>

      {/* Requirements Summary */}
      {showRecommendations && requirements && (
        <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
          <h3 className="text-sm font-medium text-blue-900 mb-2">
            Filtering by Requirements:
          </h3>
          <div className="grid grid-cols-2 gap-2 text-sm text-blue-800">
            {requirements.thickness && (
              <div>
                Thickness: {requirements.thickness.min}-{requirements.thickness.max}mm
              </div>
            )}
            {requirements.strength && (
              <div>Strength: {requirements.strength}</div>
            )}
            {requirements.appearance && (
              <div>Appearance: {requirements.appearance}</div>
            )}
            {requirements.budget && (
              <div>Budget: {requirements.budget}</div>
            )}
            {requirements.safety && (
              <div>Safety: {requirements.safety}</div>
            )}
          </div>
        </div>
      )}

      {/* Material Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {filteredMaterials.map(material => (
          <MaterialCard
            key={material.id}
            material={material}
            isSelected={material.id === selectedMaterialId}
            onSelect={() => onMaterialChange(material)}
            showDetails={showDetails}
            laserSetup={selectedLaserSetup}
          />
        ))}
      </div>

      {/* No Results */}
      {filteredMaterials.length === 0 && (
        <div className="text-center py-8 text-gray-500">
          <div className="text-lg mb-2">No materials found</div>
          <div className="text-sm">
            Try adjusting your filters or requirements
          </div>
        </div>
      )}

      {/* Selected Material Summary */}
      {selectedMaterial && (
        <div className="bg-green-50 border border-green-200 rounded-lg p-4">
          <h3 className="text-sm font-medium text-green-900 mb-2">
            Selected Material:
          </h3>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
            <div>
              <span className="text-green-700 font-medium">Name:</span>
              <div className="text-green-800">{selectedMaterial.name}</div>
            </div>
            <div>
              <span className="text-green-700 font-medium">Thickness:</span>
              <div className="text-green-800">{selectedMaterial.thickness}mm</div>
            </div>
            <div>
              <span className="text-green-700 font-medium">Kerf:</span>
              <div className="text-green-800">{selectedMaterial.kerf}mm</div>
            </div>
            <div>
              <span className="text-green-700 font-medium">Compensation:</span>
              <div className="text-green-800">{selectedMaterial.exportSettings.kerfCompensation}</div>
            </div>
          </div>
          {selectedLaserSetup && selectedMaterial.laserSettings[selectedLaserSetup.id] && (
            <div className="mt-3 pt-3 border-t border-green-200">
              <span className="text-green-700 font-medium text-sm">
                Optimized for {selectedLaserSetup.name}:
              </span>
              <div className="grid grid-cols-3 gap-4 mt-1 text-sm">
                <div className="text-green-800">
                  Power: {selectedMaterial.laserSettings[selectedLaserSetup.id].power}%
                </div>
                <div className="text-green-800">
                  Speed: {selectedMaterial.laserSettings[selectedLaserSetup.id].speed} mm/min
                </div>
                <div className="text-green-800">
                  Passes: {selectedMaterial.laserSettings[selectedLaserSetup.id].passes}
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default MaterialSelector;