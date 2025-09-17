import { createSlice, PayloadAction } from '@reduxjs/toolkit';
import type { BoxParams, Dimensions, MaterialProperties, JointSettings, LidConfiguration, Engraving } from '@/types/boxParams';

interface BoxParamsState {
  current: BoxParams | null;
  history: BoxParams[];
  isModified: boolean;
  lastSaved: Date | null;
}

const initialState: BoxParamsState = {
  current: null,
  history: [],
  isModified: false,
  lastSaved: null,
};

const boxParamsSlice = createSlice({
  name: 'boxParams',
  initialState,
  reducers: {
    // Create new box parameters
    createBoxParams: (state, action: PayloadAction<Partial<BoxParams>>) => {
      const newParams: BoxParams = {
        id: crypto.randomUUID(),
        name: action.payload.name || 'New Box Design',
        dimensions: action.payload.dimensions || {
          width: 100,
          height: 100,
          depth: 100,
          unit: 'mm',
        },
        material: action.payload.material || {
          thickness: 3,
          type: 'plywood',
          kerf: 0.1,
        },
        joints: action.payload.joints || {
          type: 'finger',
          fingerWidth: 10,
        },
        lid: action.payload.lid || {
          type: 'removable',
        },
        engravings: action.payload.engravings || [],
        exportFormat: action.payload.exportFormat || 'svg',
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      state.current = newParams;
      state.isModified = true;
    },

    // Load existing box parameters
    loadBoxParams: (state, action: PayloadAction<BoxParams>) => {
      state.current = action.payload;
      state.isModified = false;
    },

    // Update dimensions
    updateDimensions: (state, action: PayloadAction<Partial<Dimensions>>) => {
      if (state.current) {
        state.current.dimensions = { ...state.current.dimensions, ...action.payload };
        state.current.updatedAt = new Date();
        state.isModified = true;
      }
    },

    // Update material properties
    updateMaterial: (state, action: PayloadAction<Partial<MaterialProperties>>) => {
      if (state.current) {
        state.current.material = { ...state.current.material, ...action.payload };
        state.current.updatedAt = new Date();
        state.isModified = true;
      }
    },

    // Update joint settings
    updateJoints: (state, action: PayloadAction<Partial<JointSettings>>) => {
      if (state.current) {
        state.current.joints = { ...state.current.joints, ...action.payload };
        state.current.updatedAt = new Date();
        state.isModified = true;
      }
    },

    // Update lid configuration
    updateLid: (state, action: PayloadAction<Partial<LidConfiguration>>) => {
      if (state.current) {
        state.current.lid = { ...state.current.lid, ...action.payload };
        state.current.updatedAt = new Date();
        state.isModified = true;
      }
    },

    // Add engraving
    addEngraving: (state, action: PayloadAction<Omit<Engraving, 'id'>>) => {
      if (state.current) {
        const newEngraving: Engraving = {
          ...action.payload,
          id: crypto.randomUUID(),
        };
        state.current.engravings.push(newEngraving);
        state.current.updatedAt = new Date();
        state.isModified = true;
      }
    },

    // Update engraving
    updateEngraving: (state, action: PayloadAction<{ id: string; updates: Partial<Engraving> }>) => {
      if (state.current) {
        const { id, updates } = action.payload;
        const index = state.current.engravings.findIndex((e) => e.id === id);
        if (index !== -1) {
          state.current.engravings[index] = { ...state.current.engravings[index], ...updates };
          state.current.updatedAt = new Date();
          state.isModified = true;
        }
      }
    },

    // Remove engraving
    removeEngraving: (state, action: PayloadAction<string>) => {
      if (state.current) {
        state.current.engravings = state.current.engravings.filter(
          (e) => e.id !== action.payload
        );
        state.current.updatedAt = new Date();
        state.isModified = true;
      }
    },

    // Apply AI suggested parameters
    applyAISuggestions: (state, action: PayloadAction<Partial<BoxParams>>) => {
      if (state.current) {
        // Save current state to history before applying AI suggestions
        state.history.push({ ...state.current });

        // Apply suggested changes
        Object.assign(state.current, {
          ...action.payload,
          id: state.current.id, // Preserve ID
          createdAt: state.current.createdAt, // Preserve creation date
          updatedAt: new Date(),
        });

        state.isModified = true;
      }
    },

    // Undo last change
    undoLastChange: (state) => {
      if (state.history.length > 0) {
        const previous = state.history.pop();
        if (previous) {
          state.current = previous;
          state.isModified = true;
        }
      }
    },

    // Save current state
    saveBoxParams: (state) => {
      if (state.current) {
        state.lastSaved = new Date();
        state.isModified = false;
      }
    },

    // Reset to initial state
    resetBoxParams: (state) => {
      state.current = null;
      state.history = [];
      state.isModified = false;
      state.lastSaved = null;
    },

    // Update box name
    updateBoxName: (state, action: PayloadAction<string>) => {
      if (state.current) {
        state.current.name = action.payload;
        state.current.updatedAt = new Date();
        state.isModified = true;
      }
    },

    // Update export format
    updateExportFormat: (state, action: PayloadAction<'svg' | 'dxf' | 'pdf'>) => {
      if (state.current) {
        state.current.exportFormat = action.payload;
        state.current.updatedAt = new Date();
        state.isModified = true;
      }
    },
  },
});

export const {
  createBoxParams,
  loadBoxParams,
  updateDimensions,
  updateMaterial,
  updateJoints,
  updateLid,
  addEngraving,
  updateEngraving,
  removeEngraving,
  applyAISuggestions,
  undoLastChange,
  saveBoxParams,
  resetBoxParams,
  updateBoxName,
  updateExportFormat,
} = boxParamsSlice.actions;

export default boxParamsSlice.reducer;