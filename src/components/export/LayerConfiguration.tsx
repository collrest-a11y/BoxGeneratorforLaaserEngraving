/**
 * Layer configuration component for laser cutting operations
 */

import React from 'react';
import type { ExportLayer } from '@/utils/exportEngine';
import { LASER_SOFTWARE_PROFILES } from '@/utils/layerManager';
import { NumberInput } from '@/components/ui/controls/NumberInput';
import { Button } from '@/components/ui/controls/Button';

interface LayerConfigurationProps {
  layers: ExportLayer[];
  onLayersChange: (layers: ExportLayer[]) => void;
  softwareProfileId: string;
}

export const LayerConfiguration: React.FC<LayerConfigurationProps> = ({
  layers,
  onLayersChange,
  softwareProfileId,
}) => {
  const softwareProfile = LASER_SOFTWARE_PROFILES.find(p => p.id === softwareProfileId);

  /**
   * Update a specific layer
   */
  const updateLayer = (index: number, updates: Partial<ExportLayer>) => {
    const newLayers = [...layers];
    newLayers[index] = { ...newLayers[index], ...updates };
    onLayersChange(newLayers);
  };

  /**
   * Add a new layer
   */
  const addLayer = () => {
    const newLayer: ExportLayer = {
      name: `Layer ${layers.length + 1}`,
      type: 'cut',
      color: '#FF0000',
      strokeWidth: 0.1,
      power: 80,
      speed: 800,
      passes: 1,
      priority: layers.length + 1,
      enabled: true,
    };
    onLayersChange([...layers, newLayer]);
  };

  /**
   * Remove a layer
   */
  const removeLayer = (index: number) => {
    const newLayers = layers.filter((_, i) => i !== index);
    onLayersChange(newLayers);
  };

  /**
   * Reorder layers
   */
  const moveLayer = (index: number, direction: 'up' | 'down') => {
    const newLayers = [...layers];
    const targetIndex = direction === 'up' ? index - 1 : index + 1;

    if (targetIndex >= 0 && targetIndex < newLayers.length) {
      [newLayers[index], newLayers[targetIndex]] = [newLayers[targetIndex], newLayers[index]];
      onLayersChange(newLayers);
    }
  };

  /**
   * Get color picker suggestions based on layer type
   */
  const getColorSuggestions = (type: ExportLayer['type']) => {
    const suggestions = {
      cut: ['#FF0000', '#990000', '#CC0000'],
      score: ['#00FF00', '#009900', '#00CC00'],
      engrave: ['#0000FF', '#000099', '#0000CC'],
      guide: ['#888888', '#CCCCCC', '#666666'],
    };
    return suggestions[type] || suggestions.cut;
  };

  return (
    <div className="layer-configuration">
      <div className="layer-configuration__header">
        <h4>Layer Configuration</h4>
        <p>Configure cutting operations and laser settings for each layer.</p>
        {softwareProfile && (
          <div className="software-limits">
            Using {layers.length} of {softwareProfile.maxLayers} maximum layers for {softwareProfile.name}
          </div>
        )}
      </div>

      <div className="layer-configuration__content">
        {layers.length === 0 ? (
          <div className="no-layers">
            <p>No layers configured. Add a layer to get started.</p>
            <Button onClick={addLayer} variant="primary" size="small">
              Add First Layer
            </Button>
          </div>
        ) : (
          <div className="layers-list">
            {layers.map((layer, index) => (
              <div key={`${layer.name}-${index}`} className={`layer-item ${!layer.enabled ? 'disabled' : ''}`}>
                <div className="layer-item__header">
                  <div className="layer-item__controls">
                    <button
                      type="button"
                      className="layer-toggle"
                      onClick={() => updateLayer(index, { enabled: !layer.enabled })}
                      aria-label={`Toggle ${layer.name}`}
                    >
                      <input
                        type="checkbox"
                        checked={layer.enabled}
                        readOnly
                      />
                    </button>

                    <div className="layer-reorder">
                      <button
                        type="button"
                        onClick={() => moveLayer(index, 'up')}
                        disabled={index === 0}
                        className="reorder-btn"
                        aria-label="Move up"
                      >
                        ↑
                      </button>
                      <button
                        type="button"
                        onClick={() => moveLayer(index, 'down')}
                        disabled={index === layers.length - 1}
                        className="reorder-btn"
                        aria-label="Move down"
                      >
                        ↓
                      </button>
                    </div>
                  </div>

                  <div className="layer-item__info">
                    <input
                      type="text"
                      className="layer-name"
                      value={layer.name}
                      onChange={(e) => updateLayer(index, { name: e.target.value })}
                      placeholder="Layer name"
                    />
                    <div className="layer-type">
                      <select
                        value={layer.type}
                        onChange={(e) => updateLayer(index, { type: e.target.value as ExportLayer['type'] })}
                        className="layer-type-select"
                      >
                        <option value="cut">Cut</option>
                        <option value="score">Score</option>
                        <option value="engrave">Engrave</option>
                        <option value="guide">Guide</option>
                      </select>
                    </div>
                  </div>

                  <div className="layer-item__actions">
                    <button
                      type="button"
                      onClick={() => removeLayer(index)}
                      className="remove-layer"
                      aria-label={`Remove ${layer.name}`}
                    >
                      ×
                    </button>
                  </div>
                </div>

                <div className="layer-item__settings">
                  <div className="settings-row">
                    {/* Color */}
                    <div className="setting-group">
                      <label>Color</label>
                      <div className="color-input-group">
                        <input
                          type="color"
                          value={layer.color}
                          onChange={(e) => updateLayer(index, { color: e.target.value })}
                          className="color-picker"
                        />
                        <div className="color-suggestions">
                          {getColorSuggestions(layer.type).map(color => (
                            <button
                              key={color}
                              type="button"
                              className="color-suggestion"
                              style={{ backgroundColor: color }}
                              onClick={() => updateLayer(index, { color })}
                              aria-label={`Use color ${color}`}
                            />
                          ))}
                        </div>
                      </div>
                    </div>

                    {/* Stroke Width */}
                    <div className="setting-group">
                      <label>Line Width</label>
                      <NumberInput
                        value={layer.strokeWidth}
                        onChange={(value) => updateLayer(index, { strokeWidth: value })}
                        min={0.01}
                        max={2}
                        step={0.01}
                        unit="mm"
                      />
                    </div>

                    {/* Priority */}
                    <div className="setting-group">
                      <label>Priority</label>
                      <NumberInput
                        value={layer.priority}
                        onChange={(value) => updateLayer(index, { priority: value })}
                        min={1}
                        max={10}
                        step={1}
                      />
                      <div className="setting-help">Lower = cut first</div>
                    </div>
                  </div>

                  {/* Laser Settings */}
                  {softwareProfile?.supportsPowerSettings || softwareProfile?.supportsSpeedSettings ? (
                    <div className="settings-row">
                      {softwareProfile.supportsPowerSettings && (
                        <div className="setting-group">
                          <label>Power</label>
                          <NumberInput
                            value={layer.power || 80}
                            onChange={(value) => updateLayer(index, { power: value })}
                            min={0}
                            max={100}
                            step={1}
                            unit="%"
                          />
                        </div>
                      )}

                      {softwareProfile.supportsSpeedSettings && (
                        <div className="setting-group">
                          <label>Speed</label>
                          <NumberInput
                            value={layer.speed || 800}
                            onChange={(value) => updateLayer(index, { speed: value })}
                            min={10}
                            max={5000}
                            step={10}
                            unit="mm/min"
                          />
                        </div>
                      )}

                      <div className="setting-group">
                        <label>Passes</label>
                        <NumberInput
                          value={layer.passes || 1}
                          onChange={(value) => updateLayer(index, { passes: value })}
                          min={1}
                          max={10}
                          step={1}
                        />
                      </div>
                    </div>
                  ) : (
                    <div className="laser-settings-disabled">
                      <p>Laser settings not supported by {softwareProfile?.name || 'selected software'}</p>
                    </div>
                  )}

                  {/* Layer Description */}
                  <div className="layer-description">
                    {layer.type === 'cut' && 'Cuts completely through the material'}
                    {layer.type === 'score' && 'Partial cut that doesn\'t go all the way through'}
                    {layer.type === 'engrave' && 'Surface marking or shallow engraving'}
                    {layer.type === 'guide' && 'Reference lines that are not cut (usually disabled for cutting)'}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        <div className="layer-configuration__actions">
          <Button
            onClick={addLayer}
            variant="secondary"
            size="medium"
            disabled={softwareProfile ? layers.length >= softwareProfile.maxLayers : false}
          >
            Add Layer
          </Button>

          {softwareProfile && layers.length >= softwareProfile.maxLayers && (
            <div className="layer-limit-warning">
              Maximum layers reached for {softwareProfile.name} ({softwareProfile.maxLayers} layers)
            </div>
          )}
        </div>

        {/* Layer Order Information */}
        <div className="layer-order-info">
          <h5>Cutting Order</h5>
          <p>
            Layers are processed in priority order (lowest number first).
            Typical order: Engrave → Score → Cut
          </p>
          <div className="cutting-order-preview">
            {layers
              .filter(layer => layer.enabled)
              .sort((a, b) => a.priority - b.priority)
              .map((layer, index) => (
                <div key={layer.name} className="order-item">
                  <span className="order-number">{index + 1}</span>
                  <span className="order-name">{layer.name}</span>
                  <span className="order-type">({layer.type})</span>
                </div>
              ))}
          </div>
        </div>

        {/* Software-specific Notes */}
        {softwareProfile && (
          <div className="software-notes">
            <h5>{softwareProfile.name} Notes</h5>
            <ul>
              {!softwareProfile.supportsCustomColors && (
                <li>Custom colors will be converted to software defaults</li>
              )}
              {!softwareProfile.supportsLineTypes && (
                <li>Line styles (dashed/dotted) are not supported</li>
              )}
              {softwareProfile.features.variablePower && (
                <li>Variable power engraving is supported</li>
              )}
              {softwareProfile.optimizations.optimizeOrder && (
                <li>Path optimization will be applied for faster cutting</li>
              )}
            </ul>
          </div>
        )}
      </div>
    </div>
  );
};