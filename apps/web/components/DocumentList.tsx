'use client';

import { AlertTriangle, ChevronDown, ExternalLink, FileText, Loader2, RefreshCw, Trash2, Upload } from 'lucide-react';
import { useRef, useState } from 'react';
import { currentVersion, fileSize, fileUrl, relativeTime } from '@/lib/format';
import type { DocumentItem } from '@/lib/types';

type Props = {
  documents: DocumentItem[];
  onReplace: (document: DocumentItem, file: File) => void;
  onDelete: (document: DocumentItem) => void;
  onRetry: (document: DocumentItem) => void;
};

function StatusBadge({ document }: { document: DocumentItem }) {
  const latest = document.versions[0];
  const current = currentVersion(document);
  if (latest.status === 'queued' || latest.status === 'processing') {
    return (
      <span className="inline-flex min-w-0 items-center gap-1.5 text-xs text-indigo-700">
        <Loader2 className="size-3 shrink-0 animate-spin" />
        <span className="truncate">{latest.status === 'queued' ? 'Waiting to start' : (latest.progress ?? 'Processing')}</span>
      </span>
    );
  }
  if (latest.status === 'failed') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs text-rose-700">
        <AlertTriangle className="size-3" />
        {current ? `v${latest.version} failed · using v${current.version}` : 'Could not be read'}
      </span>
    );
  }
  return (
    <span className="text-xs text-zinc-500">
      {[latest.version > 1 && `v${latest.version}`, latest.pageCount && `${latest.pageCount} pages`, relativeTime(document.updatedAt)]
        .filter(Boolean)
        .join(' · ')}
    </span>
  );
}

function DocumentRow({ document, onReplace, onDelete, onRetry }: { document: DocumentItem } & Omit<Props, 'documents'>) {
  const [open, setOpen] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const latest = document.versions[0];
  const current = currentVersion(document);
  const pending = latest.status === 'queued' || latest.status === 'processing';

  return (
    <li className={`rounded-xl transition ${open ? 'bg-white shadow-sm ring-1 ring-zinc-200' : 'hover:bg-zinc-100'}`}>
      <button onClick={() => setOpen(!open)} className="flex w-full items-start gap-3 px-3 py-2.5 text-left" aria-expanded={open}>
        <span
          className={`mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg ${
            latest.status === 'failed' && !current ? 'bg-rose-50 text-rose-600' : 'bg-zinc-100 text-zinc-600'
          }`}
        >
          <FileText className="size-4" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-medium text-zinc-900">{document.title}</span>
          <span className="mt-0.5 flex min-w-0">
            <StatusBadge document={document} />
          </span>
        </span>
        <ChevronDown className={`mt-2 size-4 shrink-0 text-zinc-400 transition ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && (
        <div className="space-y-3 px-3 pb-3 text-sm">
          {current?.summary ? (
            <p className="line-clamp-6 leading-relaxed text-zinc-600">{current.summary}</p>
          ) : current?.summary === null ? (
            <p className="flex items-center gap-2 text-zinc-400">
              <Loader2 className="size-3.5 animate-spin" /> Writing a short summary…
            </p>
          ) : null}

          {current?.warning && (
            <p className="flex gap-2 rounded-lg bg-amber-50 p-2.5 text-xs leading-relaxed text-amber-800 ring-1 ring-amber-200">
              <AlertTriangle className="mt-0.5 size-3.5 shrink-0" />
              {current.warning}
            </p>
          )}

          {pending && current && (
            <p className="rounded-lg bg-indigo-50 p-2.5 text-xs leading-relaxed text-indigo-800 ring-1 ring-indigo-200">
              Version {latest.version} is being processed. Answers use version {current.version} until it’s ready, then version{' '}
              {current.version} is deleted.
            </p>
          )}

          {latest.status === 'failed' && (
            <div className="rounded-lg bg-rose-50 p-2.5 text-xs leading-relaxed text-rose-800 ring-1 ring-rose-200">
              <p>{latest.error ?? 'This file could not be read.'}</p>
              <button onClick={() => onRetry(document)} className="mt-2 inline-flex items-center gap-1.5 font-medium hover:underline">
                <RefreshCw className="size-3" /> Try again
              </button>
            </div>
          )}

          <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-xs text-zinc-500">
            <dt>File</dt>
            <dd className="truncate text-zinc-700">{(current ?? latest).filename}</dd>
            <dt>Version</dt>
            <dd className="text-zinc-700">
              {(current ?? latest).version} · {fileSize((current ?? latest).sizeBytes)}
            </dd>
            <dt>Added</dt>
            <dd className="text-zinc-700">{relativeTime((current ?? latest).createdAt)}</dd>
          </dl>

          <div className="flex flex-wrap gap-1.5 pt-1">
            {current && (
              <a
                href={fileUrl({ versionId: current.id, mimeType: current.mimeType, pageStart: null })}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 rounded-md px-2 py-1.5 text-xs font-medium text-zinc-700 ring-1 ring-zinc-200 hover:bg-zinc-50"
              >
                <ExternalLink className="size-3.5" /> Open
              </a>
            )}
            <button
              onClick={() => input.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-md px-2 py-1.5 text-xs font-medium text-zinc-700 ring-1 ring-zinc-200 hover:bg-zinc-50"
            >
              <Upload className="size-3.5" /> New version
            </button>
            <button
              onClick={() => onDelete(document)}
              className="ml-auto inline-flex items-center gap-1.5 rounded-md px-2 py-1.5 text-xs font-medium text-rose-600 hover:bg-rose-50"
            >
              <Trash2 className="size-3.5" /> Delete
            </button>
            <input
              ref={input}
              type="file"
              hidden
              accept=".pdf,.docx,.pptx,.xlsx,.txt,.md"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) onReplace(document, file);
                e.target.value = '';
              }}
            />
          </div>
        </div>
      )}
    </li>
  );
}

export function DocumentList(props: Props) {
  return (
    <ul className="space-y-1">
      {props.documents.map((document) => (
        <DocumentRow key={document.id} document={document} {...props} />
      ))}
    </ul>
  );
}
