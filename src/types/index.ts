// Core data model interfaces for the project management application

// Export constants
export * from './constants';

// Config interface for storing project paths and application settings in the user's home directory
export interface Config {
  projects: {
    path: string;
  }[];
  settings?: {
    fontFamily?: 'Roboto Mono' | 'Courier New';
  };
}

export type SourceLocationType = 'local' | 's3';

export interface BaseSourceFolder {
  id: string;
  type: SourceLocationType;
  tableName: string;
  addedDate: Date;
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
  id: string;           // Unique identifier
  name: string;         // User-provided name
  workingDirectory: string;  // Full path to working directory
  sourceFolders: SourceFolder[];  // Array of source data folder paths
  createdDate: Date;
  lastModified: Date;
  scanStatus?: ScanStatus | undefined;  // Current scan status and progress
}

export interface ColumnSchema {
  columnName: string;
  dataType: 'TEXT' | 'INTEGER' | 'REAL';
  nullable: boolean;
}

export interface View {
  id: string;           // Unique identifier
  projectId: string;    // Parent project ID
  name: string;         // User-provided name
  createdDate: Date;
  lastModified: Date;
  lastQuery?: QueryModel | undefined;    // Last applied query (optional)
  tableSchema: ColumnSchema[];  // Schema of the data table
}

export interface ScanError {
  file: string;
  error: string;
}

export interface ScanColumn {
  name: string;
  type: 'TEXT' | 'INTEGER' | 'REAL';
  nullable: boolean;
  sampleValues: any[];  // Sample values for type inference
}

export interface ScanResults {
  viewId: string;       // Target view ID
  totalFiles: number;   // Total JSON files found
  processedFiles: number; // Successfully processed files
  totalRecords: number; // Total records inserted
  columns: ScanColumn[];  // Discovered column schema
  errors: ScanError[];  // Processing errors
  scanDate: Date;
}

export type QueryOperator = 'equals' | 'contains' | 'greater' | 'less' | 'like';

export interface QueryFilter {
  column: string;       // Column name to filter on
  operator: QueryOperator;  // Filter operator
  value: any;          // Filter value
  dataType: 'TEXT' | 'INTEGER' | 'REAL';  // Data type for proper SQL generation
}

export interface QueryModel {
  viewId: string;       // Target view ID
  filters: QueryFilter[];
  sortBy?: string;      // Column name to sort by
  sortDirection?: 'ASC' | 'DESC';  // Sort direction
  limit?: number;       // Result limit for pagination
  offset?: number;      // Result offset for pagination
}

export interface QueryResult {
  data: any[];          // Query result rows
  totalCount: number;   // Total count without pagination
  columns: string[];    // Column names in result
}

// IPC Event types for communication between main and renderer processes
export interface IPCEvents {
  // Main → Renderer Events
  'projects-loaded': Project[];
  'project-created': Project;
  'project-deleted': string; // projectId
  'source-folder-added': { projectId: string; folder: SourceFolder };
  'source-folder-removed': { projectId: string; folderId: string };
  'view-created': View;
  'view-deleted': { projectId: string; viewId: string };
  'data-scanned': ScanResults;
  'query-results': QueryResult;
  'scan-progress': { current: number; total: number; message: string };
  'error': { message: string; details?: any };

  // Renderer → Main Events
  'load-projects': void;
  'create-project': { name: string; workingDirectory: string };
  'delete-project': string; // projectId
  'add-source-folder': { projectId: string; source: AddSourceFolderRequest };
  'remove-source-folder': { projectId: string; folderId: string };
  'create-view': { projectId: string; viewName: string };
  'delete-view': { projectId: string; viewId: string };
  'scan-data': { projectId: string; viewId: string };
  'execute-query': { projectId: string; query: QueryModel };
  'open-folder': string; // folderPath
}
