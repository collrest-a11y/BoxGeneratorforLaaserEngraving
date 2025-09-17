import type { BoxParams } from './boxParams';
import type { BoxGeometry } from './geometry';

/**
 * Project management types for save/load functionality
 */

export interface ProjectMetadata {
  id: string;
  name: string;
  description: string;
  tags: string[];
  author: {
    name: string;
    email?: string;
  };
  version: string;
  createdAt: Date;
  updatedAt: Date;
  lastOpenedAt?: Date;
  thumbnail?: string; // Base64 or URL
  estimatedCutTime: number; // minutes
  materialCost?: number; // estimated cost in USD
}

export interface ProjectVersion {
  id: string;
  version: string;
  params: BoxParams;
  geometry?: BoxGeometry;
  metadata: {
    changesDescription: string;
    createdAt: Date;
    parentVersion?: string;
    isMajor: boolean; // major vs minor version
  };
}

export interface Project {
  metadata: ProjectMetadata;
  currentVersion: string;
  versions: ProjectVersion[];
  settings: ProjectSettings;
}

export interface ProjectSettings {
  autoSave: boolean;
  autoSaveInterval: number; // minutes
  backupCount: number;
  exportFormat: 'json' | 'yaml';
  compression: boolean;
}

export interface ProjectExport {
  formatVersion: string;
  exportedAt: Date;
  project: Project;
  checksum?: string;
}

export interface ProjectImportResult {
  success: boolean;
  project?: Project;
  warnings: string[];
  errors: string[];
  migrationRequired?: boolean;
  fromVersion?: string;
}

/**
 * Storage and synchronization types
 */

export interface StorageProvider {
  type: 'local' | 'cloud' | 'github' | 'custom';
  name: string;
  config: Record<string, any>;
}

export interface ProjectStorage {
  provider: StorageProvider;
  path: string;
  lastSyncAt?: Date;
  conflictResolution: 'local' | 'remote' | 'manual';
}

export interface SyncStatus {
  status: 'synced' | 'pending' | 'conflict' | 'error';
  lastSyncAt: Date | null;
  pendingChanges: number;
  error?: string;
}

/**
 * Project library management
 */

export interface ProjectLibrary {
  projects: ProjectSummary[];
  filter: ProjectFilter;
  sortBy: ProjectSortField;
  sortOrder: 'asc' | 'desc';
  groupBy?: 'date' | 'author' | 'tags' | 'none';
}

export interface ProjectSummary {
  id: string;
  name: string;
  description: string;
  thumbnail?: string;
  tags: string[];
  author: string;
  version: string;
  lastModified: Date;
  estimatedCutTime: number;
  isFavorite: boolean;
  storage: ProjectStorage;
  syncStatus: SyncStatus;
}

export interface ProjectFilter {
  searchQuery: string;
  tags: string[];
  authors: string[];
  dateRange?: {
    start: Date;
    end: Date;
  };
  cutTimeRange?: {
    min: number;
    max: number;
  };
  favorites: boolean;
  syncStatus?: SyncStatus['status'][];
}

export type ProjectSortField =
  | 'name'
  | 'lastModified'
  | 'created'
  | 'version'
  | 'cutTime'
  | 'author';

/**
 * Collaboration and sharing
 */

export interface ProjectShare {
  id: string;
  projectId: string;
  shareType: 'view' | 'edit' | 'public';
  expiresAt?: Date;
  password?: string;
  allowDownload: boolean;
  accessCount: number;
  createdAt: Date;
}

export interface ProjectCollaborator {
  userId: string;
  name: string;
  email: string;
  role: 'viewer' | 'editor' | 'owner';
  joinedAt: Date;
  lastActiveAt: Date;
}

/**
 * Backup and recovery
 */

export interface BackupEntry {
  id: string;
  projectId: string;
  version: string;
  createdAt: Date;
  size: number; // bytes
  compression: boolean;
  checksum: string;
  metadata: {
    reason: 'manual' | 'auto' | 'version' | 'migration';
    description?: string;
  };
}

export interface RecoveryOption {
  backupId: string;
  projectName: string;
  version: string;
  createdAt: Date;
  description: string;
  canRecover: boolean;
  warnings: string[];
}

/**
 * Migration and compatibility
 */

export interface MigrationPath {
  fromVersion: string;
  toVersion: string;
  steps: MigrationStep[];
  breakingChanges: string[];
  warnings: string[];
}

export interface MigrationStep {
  id: string;
  name: string;
  description: string;
  transform: (data: any) => any;
  validate: (data: any) => { success: boolean; errors: string[] };
}

/**
 * Error handling
 */

export interface ProjectError {
  code: string;
  message: string;
  details?: Record<string, any>;
  recoverable: boolean;
  suggestedActions: string[];
}

export type ProjectErrorCode =
  | 'project_not_found'
  | 'invalid_format'
  | 'version_conflict'
  | 'storage_error'
  | 'permission_denied'
  | 'quota_exceeded'
  | 'network_error'
  | 'corruption_detected'
  | 'migration_failed';