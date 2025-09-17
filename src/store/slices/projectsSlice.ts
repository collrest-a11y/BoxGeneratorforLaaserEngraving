import { createSlice, createAsyncThunk, PayloadAction } from '@reduxjs/toolkit';
import type {
  Project,
  ProjectMetadata,
  ProjectVersion,
  ProjectSettings,
  ProjectSummary,
  ProjectFilter,
  ProjectSortField,
  ProjectError,
  ProjectExport,
  ProjectImportResult,
} from '@/types/projects';
import type { BoxParams } from '@/types/boxParams';
import type { BoxGeometry } from '@/types/geometry';

interface ProjectsState {
  // Current project
  current: Project | null;
  isLoading: boolean;
  isSaving: boolean;

  // Project library
  library: ProjectSummary[];
  filter: ProjectFilter;
  sortBy: ProjectSortField;
  sortOrder: 'asc' | 'desc';

  // Auto-save
  autoSaveEnabled: boolean;
  lastAutoSave: Date | null;
  autoSaveTimer: number | null;

  // Recent projects
  recent: string[]; // Project IDs

  // Error handling
  error: ProjectError | null;

  // Settings
  defaultSettings: ProjectSettings;
}

const initialState: ProjectsState = {
  current: null,
  isLoading: false,
  isSaving: false,
  library: [],
  filter: {
    searchQuery: '',
    tags: [],
    authors: [],
    favorites: false,
  },
  sortBy: 'lastModified',
  sortOrder: 'desc',
  autoSaveEnabled: true,
  lastAutoSave: null,
  autoSaveTimer: null,
  recent: [],
  error: null,
  defaultSettings: {
    autoSave: true,
    autoSaveInterval: 5,
    backupCount: 10,
    exportFormat: 'json',
    compression: true,
  },
};

/**
 * Async thunks for project operations
 */

// Create a new project
export const createProject = createAsyncThunk(
  'projects/create',
  async (data: {
    name: string;
    description?: string;
    params: BoxParams;
    geometry?: BoxGeometry;
  }, { rejectWithValue }) => {
    try {
      const projectId = crypto.randomUUID();
      const versionId = crypto.randomUUID();
      const now = new Date();

      const metadata: ProjectMetadata = {
        id: projectId,
        name: data.name,
        description: data.description || '',
        tags: [],
        author: {
          name: 'User', // TODO: Get from auth
        },
        version: '1.0.0',
        createdAt: now,
        updatedAt: now,
        estimatedCutTime: data.geometry?.estimatedCutTime || 0,
      };

      const version: ProjectVersion = {
        id: versionId,
        version: '1.0.0',
        params: data.params,
        geometry: data.geometry,
        metadata: {
          changesDescription: 'Initial project creation',
          createdAt: now,
          isMajor: true,
        },
      };

      const project: Project = {
        metadata,
        currentVersion: versionId,
        versions: [version],
        settings: initialState.defaultSettings,
      };

      // Save to localStorage for now
      localStorage.setItem(`project_${projectId}`, JSON.stringify(project));

      return project;
    } catch (error) {
      return rejectWithValue({
        code: 'creation_failed',
        message: `Failed to create project: ${error}`,
        recoverable: true,
        suggestedActions: ['Try again', 'Check available storage space'],
      });
    }
  }
);

// Save current project
export const saveProject = createAsyncThunk(
  'projects/save',
  async (data: {
    params: BoxParams;
    geometry?: BoxGeometry;
    changesDescription?: string;
    isMajor?: boolean;
  }, { getState, rejectWithValue }) => {
    try {
      const state = getState() as { projects: ProjectsState };
      const currentProject = state.projects.current;

      if (!currentProject) {
        throw new Error('No current project to save');
      }

      const now = new Date();
      const versionId = crypto.randomUUID();

      // Increment version number
      const currentVersionParts = currentProject.metadata.version.split('.').map(Number);
      let newVersion: string;

      if (data.isMajor) {
        newVersion = `${currentVersionParts[0] + 1}.0.0`;
      } else {
        newVersion = `${currentVersionParts[0]}.${currentVersionParts[1] + 1}.0`;
      }

      const newProjectVersion: ProjectVersion = {
        id: versionId,
        version: newVersion,
        params: data.params,
        geometry: data.geometry,
        metadata: {
          changesDescription: data.changesDescription || 'Project update',
          createdAt: now,
          parentVersion: currentProject.currentVersion,
          isMajor: data.isMajor || false,
        },
      };

      const updatedProject: Project = {
        ...currentProject,
        metadata: {
          ...currentProject.metadata,
          version: newVersion,
          updatedAt: now,
          estimatedCutTime: data.geometry?.estimatedCutTime || currentProject.metadata.estimatedCutTime,
        },
        currentVersion: versionId,
        versions: [...currentProject.versions, newProjectVersion],
      };

      // Save to localStorage
      localStorage.setItem(`project_${updatedProject.metadata.id}`, JSON.stringify(updatedProject));

      return updatedProject;
    } catch (error) {
      return rejectWithValue({
        code: 'save_failed',
        message: `Failed to save project: ${error}`,
        recoverable: true,
        suggestedActions: ['Try again', 'Check storage permissions'],
      });
    }
  }
);

// Load project from storage
export const loadProject = createAsyncThunk(
  'projects/load',
  async (projectId: string, { rejectWithValue }) => {
    try {
      const projectData = localStorage.getItem(`project_${projectId}`);

      if (!projectData) {
        throw new Error('Project not found');
      }

      const project: Project = JSON.parse(projectData);

      // Update last opened timestamp
      project.metadata.lastOpenedAt = new Date();
      localStorage.setItem(`project_${projectId}`, JSON.stringify(project));

      return project;
    } catch (error) {
      return rejectWithValue({
        code: 'load_failed',
        message: `Failed to load project: ${error}`,
        recoverable: false,
        suggestedActions: ['Check if project exists', 'Try importing from backup'],
      });
    }
  }
);

// Export project
export const exportProject = createAsyncThunk(
  'projects/export',
  async (format: 'json' | 'yaml' = 'json', { getState, rejectWithValue }) => {
    try {
      const state = getState() as { projects: ProjectsState };
      const currentProject = state.projects.current;

      if (!currentProject) {
        throw new Error('No project to export');
      }

      const exportData: ProjectExport = {
        formatVersion: '1.0.0',
        exportedAt: new Date(),
        project: currentProject,
      };

      // Generate checksum
      const jsonString = JSON.stringify(exportData.project);
      exportData.checksum = btoa(jsonString).slice(0, 16);

      if (format === 'json') {
        return {
          data: JSON.stringify(exportData, null, 2),
          filename: `${currentProject.metadata.name}_v${currentProject.metadata.version}.json`,
          mimeType: 'application/json',
        };
      } else {
        // For YAML, we'd need a YAML library
        throw new Error('YAML export not implemented yet');
      }
    } catch (error) {
      return rejectWithValue({
        code: 'export_failed',
        message: `Failed to export project: ${error}`,
        recoverable: true,
        suggestedActions: ['Try different format', 'Check export settings'],
      });
    }
  }
);

// Import project
export const importProject = createAsyncThunk(
  'projects/import',
  async (fileContent: string, { rejectWithValue }) => {
    try {
      const importData: ProjectExport = JSON.parse(fileContent);

      // Basic validation
      if (!importData.project || !importData.project.metadata) {
        throw new Error('Invalid project file format');
      }

      // Generate new ID to avoid conflicts
      const newProjectId = crypto.randomUUID();
      const importedProject: Project = {
        ...importData.project,
        metadata: {
          ...importData.project.metadata,
          id: newProjectId,
        },
      };

      // Save imported project
      localStorage.setItem(`project_${newProjectId}`, JSON.stringify(importedProject));

      const result: ProjectImportResult = {
        success: true,
        project: importedProject,
        warnings: [],
        errors: [],
      };

      return result;
    } catch (error) {
      return rejectWithValue({
        code: 'import_failed',
        message: `Failed to import project: ${error}`,
        recoverable: false,
        suggestedActions: ['Check file format', 'Try different file'],
      });
    }
  }
);

// Load project library
export const loadProjectLibrary = createAsyncThunk(
  'projects/loadLibrary',
  async (_, { rejectWithValue }) => {
    try {
      const projects: ProjectSummary[] = [];

      // Scan localStorage for projects
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key?.startsWith('project_')) {
          const projectData = localStorage.getItem(key);
          if (projectData) {
            try {
              const project: Project = JSON.parse(projectData);
              const summary: ProjectSummary = {
                id: project.metadata.id,
                name: project.metadata.name,
                description: project.metadata.description,
                thumbnail: project.metadata.thumbnail,
                tags: project.metadata.tags,
                author: project.metadata.author.name,
                version: project.metadata.version,
                lastModified: new Date(project.metadata.updatedAt),
                estimatedCutTime: project.metadata.estimatedCutTime,
                isFavorite: false, // TODO: Load from preferences
                storage: {
                  provider: { type: 'local', name: 'Browser Storage', config: {} },
                  path: key,
                },
                syncStatus: { status: 'synced', lastSyncAt: new Date(), pendingChanges: 0 },
              };
              projects.push(summary);
            } catch (e) {
              console.warn(`Failed to parse project ${key}:`, e);
            }
          }
        }
      }

      return projects;
    } catch (error) {
      return rejectWithValue({
        code: 'library_load_failed',
        message: `Failed to load project library: ${error}`,
        recoverable: true,
        suggestedActions: ['Refresh the page', 'Clear browser cache'],
      });
    }
  }
);

const projectsSlice = createSlice({
  name: 'projects',
  initialState,
  reducers: {
    // Set current project
    setCurrentProject: (state, action: PayloadAction<Project | null>) => {
      state.current = action.payload;
      state.error = null;
    },

    // Update project metadata
    updateProjectMetadata: (state, action: PayloadAction<Partial<ProjectMetadata>>) => {
      if (state.current) {
        state.current.metadata = { ...state.current.metadata, ...action.payload };
        state.current.metadata.updatedAt = new Date();
      }
    },

    // Update project settings
    updateProjectSettings: (state, action: PayloadAction<Partial<ProjectSettings>>) => {
      if (state.current) {
        state.current.settings = { ...state.current.settings, ...action.payload };
      }
    },

    // Set project filter
    setProjectFilter: (state, action: PayloadAction<Partial<ProjectFilter>>) => {
      state.filter = { ...state.filter, ...action.payload };
    },

    // Set sort options
    setProjectSort: (state, action: PayloadAction<{ sortBy: ProjectSortField; sortOrder: 'asc' | 'desc' }>) => {
      state.sortBy = action.payload.sortBy;
      state.sortOrder = action.payload.sortOrder;
    },

    // Add to recent projects
    addToRecent: (state, action: PayloadAction<string>) => {
      const projectId = action.payload;
      state.recent = [projectId, ...state.recent.filter(id => id !== projectId)].slice(0, 10);
    },

    // Toggle auto-save
    setAutoSave: (state, action: PayloadAction<boolean>) => {
      state.autoSaveEnabled = action.payload;
    },

    // Update auto-save timestamp
    updateAutoSave: (state) => {
      state.lastAutoSave = new Date();
    },

    // Clear error
    clearError: (state) => {
      state.error = null;
    },

    // Reset projects state
    resetProjects: () => {
      return initialState;
    },
  },
  extraReducers: (builder) => {
    // Create project
    builder
      .addCase(createProject.pending, (state) => {
        state.isSaving = true;
        state.error = null;
      })
      .addCase(createProject.fulfilled, (state, action) => {
        state.isSaving = false;
        state.current = action.payload;
        state.recent = [action.payload.metadata.id, ...state.recent].slice(0, 10);
      })
      .addCase(createProject.rejected, (state, action) => {
        state.isSaving = false;
        state.error = action.payload as ProjectError;
      });

    // Save project
    builder
      .addCase(saveProject.pending, (state) => {
        state.isSaving = true;
        state.error = null;
      })
      .addCase(saveProject.fulfilled, (state, action) => {
        state.isSaving = false;
        state.current = action.payload;
        state.lastAutoSave = new Date();
      })
      .addCase(saveProject.rejected, (state, action) => {
        state.isSaving = false;
        state.error = action.payload as ProjectError;
      });

    // Load project
    builder
      .addCase(loadProject.pending, (state) => {
        state.isLoading = true;
        state.error = null;
      })
      .addCase(loadProject.fulfilled, (state, action) => {
        state.isLoading = false;
        state.current = action.payload;
        state.recent = [action.payload.metadata.id, ...state.recent.filter(id => id !== action.payload.metadata.id)].slice(0, 10);
      })
      .addCase(loadProject.rejected, (state, action) => {
        state.isLoading = false;
        state.error = action.payload as ProjectError;
      });

    // Load library
    builder
      .addCase(loadProjectLibrary.fulfilled, (state, action) => {
        state.library = action.payload;
      })
      .addCase(loadProjectLibrary.rejected, (state, action) => {
        state.error = action.payload as ProjectError;
      });
  },
});

export const {
  setCurrentProject,
  updateProjectMetadata,
  updateProjectSettings,
  setProjectFilter,
  setProjectSort,
  addToRecent,
  setAutoSave,
  updateAutoSave,
  clearError,
  resetProjects,
} = projectsSlice.actions;

export default projectsSlice.reducer;

// Selectors
export const selectCurrentProject = (state: { projects: ProjectsState }) => state.projects.current;
export const selectIsProjectLoading = (state: { projects: ProjectsState }) => state.projects.isLoading;
export const selectIsProjectSaving = (state: { projects: ProjectsState }) => state.projects.isSaving;
export const selectProjectLibrary = (state: { projects: ProjectsState }) => state.projects.library;
export const selectProjectError = (state: { projects: ProjectsState }) => state.projects.error;
export const selectRecentProjects = (state: { projects: ProjectsState }) => state.projects.recent;