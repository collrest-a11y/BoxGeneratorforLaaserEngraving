import React, { useState, useCallback, useEffect } from 'react';
import { useAppSelector, useAppDispatch } from '@/store/hooks';
import {
  createProject,
  saveProject,
  loadProject,
  exportProject,
  importProject,
  loadProjectLibrary,
  setCurrentProject,
  updateProjectMetadata,
  addToRecent,
  selectCurrentProject,
  selectIsProjectLoading,
  selectIsProjectSaving,
  selectProjectLibrary,
  selectProjectError,
} from '@/store/slices/projectsSlice';
import { addNotification } from '@/store/slices/uiSlice';
import { addHistoryEntry } from '@/store/slices/historySlice';
import Button from '../controls/Button';
import Select from '../controls/Select';
import type { Project } from '@/types/projects';

interface ProjectManagerProps {
  className?: string;
  compact?: boolean;
}

export const ProjectManager: React.FC<ProjectManagerProps> = ({
  className = '',
  compact = false,
}) => {
  const dispatch = useAppDispatch();

  // Redux state
  const currentProject = useAppSelector(selectCurrentProject);
  const boxParams = useAppSelector(state => state.boxParams.current);
  const geometry = useAppSelector(state => state.geometry.current);
  const isLoading = useAppSelector(selectIsProjectLoading);
  const isSaving = useAppSelector(selectIsProjectSaving);
  const projectLibrary = useAppSelector(selectProjectLibrary);
  const projectError = useAppSelector(selectProjectError);

  // Local state
  const [showNewProjectDialog, setShowNewProjectDialog] = useState(false);
  const [showSaveDialog, setShowSaveDialog] = useState(false);
  const [newProjectName, setNewProjectName] = useState('');
  const [newProjectDescription, setNewProjectDescription] = useState('');
  const [saveDescription, setSaveDescription] = useState('');
  const [isMajorVersion, setIsMajorVersion] = useState(false);

  // Load project library on mount
  useEffect(() => {
    dispatch(loadProjectLibrary());
  }, [dispatch]);

  // Handle creating new project
  const handleCreateProject = useCallback(async () => {
    if (!newProjectName.trim() || !boxParams) {
      return;
    }

    try {
      await dispatch(createProject({
        name: newProjectName.trim(),
        description: newProjectDescription.trim(),
        params: boxParams,
        geometry: geometry || undefined,
      })).unwrap();

      // Add to history
      dispatch(addHistoryEntry({
        params: boxParams,
        action: `Created project "${newProjectName}"`,
        actionType: 'create',
      }));

      dispatch(addNotification({
        type: 'success',
        title: 'Project Created',
        message: `Successfully created project "${newProjectName}"`,
        autoHide: true,
      }));

      setShowNewProjectDialog(false);
      setNewProjectName('');
      setNewProjectDescription('');
    } catch (error) {
      dispatch(addNotification({
        type: 'error',
        title: 'Failed to Create Project',
        message: String(error),
        autoHide: false,
      }));
    }
  }, [dispatch, newProjectName, newProjectDescription, boxParams, geometry]);

  // Handle saving current project
  const handleSaveProject = useCallback(async () => {
    if (!currentProject || !boxParams) {
      return;
    }

    try {
      await dispatch(saveProject({
        params: boxParams,
        geometry: geometry || undefined,
        changesDescription: saveDescription.trim() || 'Updated project',
        isMajor: isMajorVersion,
      })).unwrap();

      // Add to history
      dispatch(addHistoryEntry({
        params: boxParams,
        action: `Saved project v${currentProject.metadata.version}`,
        actionType: 'update',
      }));

      dispatch(addNotification({
        type: 'success',
        title: 'Project Saved',
        message: `Successfully saved project "${currentProject.metadata.name}"`,
        autoHide: true,
      }));

      setShowSaveDialog(false);
      setSaveDescription('');
      setIsMajorVersion(false);
    } catch (error) {
      dispatch(addNotification({
        type: 'error',
        title: 'Failed to Save Project',
        message: String(error),
        autoHide: false,
      }));
    }
  }, [dispatch, currentProject, boxParams, geometry, saveDescription, isMajorVersion]);

  // Handle loading project
  const handleLoadProject = useCallback(async (projectId: string) => {
    try {
      const project = await dispatch(loadProject(projectId)).unwrap();

      dispatch(addToRecent(projectId));

      dispatch(addNotification({
        type: 'success',
        title: 'Project Loaded',
        message: `Successfully loaded project "${project.metadata.name}"`,
        autoHide: true,
      }));
    } catch (error) {
      dispatch(addNotification({
        type: 'error',
        title: 'Failed to Load Project',
        message: String(error),
        autoHide: false,
      }));
    }
  }, [dispatch]);

  // Handle export
  const handleExportProject = useCallback(async () => {
    if (!currentProject) return;

    try {
      const result = await dispatch(exportProject('json')).unwrap();

      // Create download
      const blob = new Blob([result.data], { type: result.mimeType });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = result.filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);

      dispatch(addNotification({
        type: 'success',
        title: 'Project Exported',
        message: `Exported as ${result.filename}`,
        autoHide: true,
      }));
    } catch (error) {
      dispatch(addNotification({
        type: 'error',
        title: 'Export Failed',
        message: String(error),
        autoHide: false,
      }));
    }
  }, [dispatch, currentProject]);

  // Handle import
  const handleImportProject = useCallback(() => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json';

    input.onchange = async (event) => {
      const file = (event.target as HTMLInputElement).files?.[0];
      if (!file) return;

      try {
        const content = await file.text();
        const result = await dispatch(importProject(content)).unwrap();

        if (result.success && result.project) {
          dispatch(addNotification({
            type: 'success',
            title: 'Project Imported',
            message: `Successfully imported "${result.project.metadata.name}"`,
            autoHide: true,
          }));

          // Reload library
          dispatch(loadProjectLibrary());
        }
      } catch (error) {
        dispatch(addNotification({
          type: 'error',
          title: 'Import Failed',
          message: String(error),
          autoHide: false,
        }));
      }
    };

    input.click();
  }, [dispatch]);

  // Quick save (Ctrl+S)
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.ctrlKey && event.key === 's') {
        event.preventDefault();
        if (currentProject && boxParams) {
          handleSaveProject();
        } else if (boxParams) {
          setShowNewProjectDialog(true);
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [currentProject, boxParams, handleSaveProject]);

  return (
    <div className={`project-manager ${className} ${compact ? 'compact' : ''}`}>
      <div className="project-manager__header">
        <h3>Project Management</h3>

        {currentProject && (
          <div className="current-project-info">
            <span className="project-name">{currentProject.metadata.name}</span>
            <span className="project-version">v{currentProject.metadata.version}</span>
            {isSaving && <span className="saving-indicator">💾</span>}
          </div>
        )}
      </div>

      <div className="project-manager__content">
        {/* Quick Actions */}
        <div className="quick-actions">
          <Button
            variant="primary"
            size={compact ? 'sm' : 'md'}
            onClick={() => setShowNewProjectDialog(true)}
            disabled={!boxParams}
            leftIcon="✨"
          >
            New Project
          </Button>

          <Button
            variant="secondary"
            size={compact ? 'sm' : 'md'}
            onClick={() => setShowSaveDialog(true)}
            disabled={!currentProject || !boxParams || isSaving}
            loading={isSaving}
            leftIcon="💾"
          >
            Save
          </Button>

          <Button
            variant="tertiary"
            size={compact ? 'sm' : 'md'}
            onClick={handleExportProject}
            disabled={!currentProject}
            leftIcon="📤"
          >
            Export
          </Button>

          <Button
            variant="tertiary"
            size={compact ? 'sm' : 'md'}
            onClick={handleImportProject}
            leftIcon="📥"
          >
            Import
          </Button>
        </div>

        {/* Recent Projects */}
        {!compact && projectLibrary.length > 0 && (
          <div className="recent-projects">
            <h4>Recent Projects</h4>
            <div className="project-list">
              {projectLibrary.slice(0, 5).map((project) => (
                <div key={project.id} className="project-item">
                  <button
                    type="button"
                    className="project-button"
                    onClick={() => handleLoadProject(project.id)}
                    disabled={isLoading}
                  >
                    <div className="project-info">
                      <span className="project-item-name">{project.name}</span>
                      <span className="project-meta">
                        v{project.version} • {project.lastModified.toLocaleDateString()}
                      </span>
                    </div>
                    {project.thumbnail && (
                      <img src={project.thumbnail} alt="" className="project-thumbnail" />
                    )}
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Error Display */}
        {projectError && (
          <div className="project-error" role="alert">
            <h4>Error</h4>
            <p>{projectError.message}</p>
            {projectError.suggestedActions.length > 0 && (
              <div className="error-actions">
                <strong>Suggested actions:</strong>
                <ul>
                  {projectError.suggestedActions.map((action, index) => (
                    <li key={index}>{action}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </div>

      {/* New Project Dialog */}
      {showNewProjectDialog && (
        <div className="modal-overlay" onClick={() => setShowNewProjectDialog(false)}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>Create New Project</h3>
              <button
                type="button"
                className="modal-close"
                onClick={() => setShowNewProjectDialog(false)}
              >
                ×
              </button>
            </div>

            <div className="modal-body">
              <div className="form-field">
                <label htmlFor="project-name">Project Name</label>
                <input
                  id="project-name"
                  type="text"
                  value={newProjectName}
                  onChange={(e) => setNewProjectName(e.target.value)}
                  placeholder="Enter project name..."
                  autoFocus
                />
              </div>

              <div className="form-field">
                <label htmlFor="project-description">Description (optional)</label>
                <textarea
                  id="project-description"
                  value={newProjectDescription}
                  onChange={(e) => setNewProjectDescription(e.target.value)}
                  placeholder="Describe your project..."
                  rows={3}
                />
              </div>
            </div>

            <div className="modal-footer">
              <Button
                variant="secondary"
                onClick={() => setShowNewProjectDialog(false)}
              >
                Cancel
              </Button>
              <Button
                variant="primary"
                onClick={handleCreateProject}
                disabled={!newProjectName.trim()}
              >
                Create Project
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Save Dialog */}
      {showSaveDialog && (
        <div className="modal-overlay" onClick={() => setShowSaveDialog(false)}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>Save Project</h3>
              <button
                type="button"
                className="modal-close"
                onClick={() => setShowSaveDialog(false)}
              >
                ×
              </button>
            </div>

            <div className="modal-body">
              <div className="form-field">
                <label htmlFor="save-description">What changed?</label>
                <textarea
                  id="save-description"
                  value={saveDescription}
                  onChange={(e) => setSaveDescription(e.target.value)}
                  placeholder="Describe the changes made..."
                  rows={3}
                  autoFocus
                />
              </div>

              <div className="form-field">
                <label className="checkbox-label">
                  <input
                    type="checkbox"
                    checked={isMajorVersion}
                    onChange={(e) => setIsMajorVersion(e.target.checked)}
                  />
                  <span>Major version (significant changes)</span>
                </label>
              </div>

              {currentProject && (
                <div className="version-info">
                  <p>
                    Current version: <strong>v{currentProject.metadata.version}</strong>
                  </p>
                  <p>
                    New version will be: <strong>
                      v{isMajorVersion
                        ? `${parseInt(currentProject.metadata.version.split('.')[0]) + 1}.0.0`
                        : currentProject.metadata.version.replace(/(\d+)\.(\d+)\.(\d+)/, (_, major, minor, patch) =>
                            `${major}.${parseInt(minor) + 1}.0`)
                      }
                    </strong>
                  </p>
                </div>
              )}
            </div>

            <div className="modal-footer">
              <Button
                variant="secondary"
                onClick={() => setShowSaveDialog(false)}
              >
                Cancel
              </Button>
              <Button
                variant="primary"
                onClick={handleSaveProject}
                loading={isSaving}
              >
                Save Project
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default ProjectManager;