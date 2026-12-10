import type { DocumentItem, Source } from './types';

export function pageLabel(source: Pick<Source, 'pageStart' | 'pageEnd'>) {
  if (!source.pageStart) return null;
  if (source.pageEnd && source.pageEnd !== source.pageStart) return `pp. ${source.pageStart}–${source.pageEnd}`;
  return `p. ${source.pageStart}`;
}

export function fileSize(bytes: number) {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

export function relativeTime(iso: string) {
  const seconds = (Date.now() - new Date(iso).getTime()) / 1000;
  if (seconds < 60) return 'just now';
  if (seconds < 3600) return `${Math.floor(seconds / 60)} min ago`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)} h ago`;
  return new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
}

export function fileUrl(source: Pick<Source, 'versionId' | 'pageStart' | 'mimeType'>) {
  const page = source.mimeType === 'application/pdf' && source.pageStart ? `#page=${source.pageStart}` : '';
  return `/api/files/${source.versionId}${page}`;
}

export function currentVersion(document: DocumentItem) {
  return document.versions.find((v) => v.status === 'ready');
}

export function titleOf(filename: string) {
  return filename.replace(/\.[^.]+$/, '').trim().toLowerCase();
}
