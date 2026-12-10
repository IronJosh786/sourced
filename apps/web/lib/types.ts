export type User = { id: string; email: string };

export type VersionStatus = 'queued' | 'processing' | 'ready' | 'failed';

export type Version = {
  id: string;
  version: number;
  status: VersionStatus;
  progress: string | null;
  error: string | null;
  pageCount: number | null;
  filename: string;
  sizeBytes: number;
  mimeType: string;
  summary: string | null;
  warning: string | null;
  createdAt: string;
};

export type DocumentItem = {
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
  versions: Version[];
};

export type Source = {
  n: number;
  chunkId: string;
  documentId: string;
  versionId: string;
  title: string;
  version: number;
  mimeType: string;
  pageStart: number | null;
  pageEnd: number | null;
  heading: string | null;
  content: string;
};

export type Outcome =
  | { status: 'answered'; answer: string; cited: number[] }
  | { status: 'not_found' }
  | { status: 'no_documents' }
  | { status: 'unverified'; reason: string }
  | { status: 'error'; reason: string };

export type Turn = {
  id: string;
  question: string;
  scope: string | null;
  stage: 'searching' | 'answering' | 'done';
  draft: string;
  sources: Source[];
  outcome?: Outcome;
};

export type Health = { database: boolean; models: boolean; docling: boolean; ready: boolean };
