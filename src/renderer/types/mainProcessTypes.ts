// Export types for the Main Process API

export interface ProjectSummary {
  id: string;
  name: string;
  lastOpened: Date;
}

export interface ScanStatus {
  isScanning: boolean;  // Whether a scan is currently in progress
  progress?: {          // Current progress of the scan (if in progress)
    current: number;
    total: number;
    message: string;
  } | undefined;
  lastScanResult?: {    // Results of the last completed scan
    processedFiles: number;
    extractedObjects: number;
    completedDate: Date;
  } | undefined;
}

export interface Project {
  id: string;
  name: string;
  path: string;
  workingDirectory: string;
  sourceFolders: SourceFolder[];
  created: Date;
  lastOpened: Date;
  scanStatus?: ScanStatus;  // Current scan status and progress
}

export type SourceLocationType = 'local' | 's3';

export interface BaseSourceFolder {
  id: string;
  type: SourceLocationType;
  tableName: string;
  path: string;
}

export interface LocalSourceFolder extends BaseSourceFolder {
  type: 'local';
  path: string;
}

export interface S3SourceFolder extends BaseSourceFolder {
  type: 's3';
  bucket: string;
  prefix?: string;
  region: string;
  profile?: string;
}

export type SourceFolder = LocalSourceFolder | S3SourceFolder;

export interface AddLocalSourceFolderRequest {
  type: 'local';
  path: string;
  tableName: string;
}

export interface AddS3SourceFolderRequest {
  type: 's3';
  bucket: string;
  prefix?: string;
  region: string;
  profile?: string;
  tableName: string;
}

export type AddSourceFolderRequest = AddLocalSourceFolderRequest | AddS3SourceFolderRequest;

export interface View {
  id: string;
  name: string;
  projectId: string;
  created: Date;
}

export interface ScanProgress {
  projectId?: string;
  current: number;
  total: number;
  message: string;
}

export interface ScanResults {
  viewId: string;
  processedFiles: number;
  totalRecords: number;
  columns: ColumnDefinition[];
}

export interface ColumnDefinition {
  name: string;
  type: string;
  path: string;
}

export interface QueryModel {
  viewId: string;
  columns: string[];
  filters: FilterCondition[];
  sort: SortDefinition[];
  limit?: number;
  offset?: number;
}

export interface FilterCondition {
  column: string;
  operator: string;
  value: any;
}

export interface SortDefinition {
  column: string;
  direction: 'asc' | 'desc';
}

export interface QueryResult {
  data: any[];
  totalCount: number;
  columns: ColumnDefinition[];
}

export interface MainProcessAPI {
  // Font settings
  getFontFamily: () => Promise<'Roboto Mono' | 'Courier New'>;
  setFontFamily: (fontFamily: 'Roboto Mono' | 'Courier New') => void;
  onFontFamilyUpdated: (callback: (fontFamily: 'Roboto Mono' | 'Courier New') => void) => void;

  // Project operations
  loadProjects: () => void;
  onProjectsLoaded: (callback: (projects: Project[]) => void) => void;
  getProject: (projectId: string) => Promise<Project>;
  createProject: (name: string, workingDirectory: string) => void;
  onProjectCreated: (callback: (project: Project) => void) => void;
  deleteProject: (projectId: string) => void;
  onProjectDeleted: (callback: (projectId: string) => void) => void;
  selectFolder: (callback: (selectedPath: string | null) => void) => void;

  // Source folder operations
  addSourceFolder: (projectId: string, source: AddSourceFolderRequest) => void;
  onSourceFolderAdded: (callback: (data: { projectId: string, folder: SourceFolder }) => void) => void;
  removeSourceFolder: (projectId: string, folderId: string) => void;
  onSourceFolderRemoved: (callback: (data: { projectId: string, folderId: string }) => void) => void;
  openFolder: (folderPath: string) => void;
  scanSourceDirectories: (projectId: string) => void;
  onScanStarted: (callback: (data: { projectId: string, message: string }) => void) => void;
  onScanProgress: (callback: (progress: { projectId: string, current: number, total: number, message: string }) => void) => void;
  onScanComplete: (callback: (result: { projectId: string, processedFiles: number, extractedObjects: number }) => void) => void;

  // View operations
  createView: (projectId: string, viewName: string) => void;
  onViewCreated: (callback: (view: View) => void) => void;
  deleteView: (projectId: string, viewId: string) => void;
  onViewDeleted: (callback: (data: { projectId: string, viewId: string }) => void) => void;
  getViews: (projectId: string) => void;
  onViewsLoaded: (callback: (views: View[]) => void) => void;

  // Data operations
  scanData: (projectId: string, viewId: string) => void;
  onDataScanProgress: (callback: (progress: ScanProgress) => void) => void;
  onDataScanned: (callback: (results: ScanResults) => void) => void;
  executeQuery: (projectId: string, query: QueryModel) => void;
  onQueryResults: (callback: (results: QueryResult) => void) => void;
  executeSqlQuery: (projectId: string, sql: string, params?: any[], page?: number, pageSize?: number) => void;
  onSqlQueryResults: (callback: (results: any) => void) => void;
  getViewSchema: (projectId: string, viewId: string) => void;
  onViewSchemaLoaded: (callback: (data: { projectId: string, viewId: string, schema: ColumnDefinition[] }) => void) => void;
  checkViewData: (projectId: string, viewId: string) => void;
  onViewDataStatus: (callback: (data: { projectId: string, viewId: string, hasData: boolean }) => void) => void;

  // Error handling
  onError: (callback: (error: { message: string, details?: string }) => void) => void;

  // Remove event listeners
  removeAllListeners: (channel: string) => void;
}
