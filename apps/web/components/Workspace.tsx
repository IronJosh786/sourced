'use client';

import { Loader2, LogOut, Menu, Plus, Trash2, UploadCloud, X } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { api, ask, jsonBody } from '@/lib/api';
import { titleOf } from '@/lib/format';
import type { DocumentItem, Health, Turn, User } from '@/lib/types';
import { Chat } from './Chat';
import { Dialog, buttonStyles } from './Dialog';
import { DocumentList } from './DocumentList';
import { Logo } from './Logo';

const ACCEPT = '.pdf,.docx,.pptx,.xlsx,.txt,.md';
const MAX_MB = 50;

const isPending = (d: DocumentItem) =>
  d.versions.some(
    (v) => v.status === 'queued' || v.status === 'processing' || (v.status === 'ready' && v.summary === null &&Date.now() - Date.parse(v.createdAt) < 30 * 60 * 1000),
  );

export function Workspace({ user }: { user: User }) {
  const [documents, setDocuments] = useState<DocumentItem[] | null>(null);
  const [health, setHealth] = useState<Health | null>(null);
  const [turns, setTurns] = useState<Turn[]>([]);
  const [uploading, setUploading] = useState(0);
  const [notice, setNotice] = useState<string | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [replaceQueue, setReplaceQueue] = useState<{ file: File; document: DocumentItem }[]>([]);
  const replaceCandidate = replaceQueue[0] ?? null;
  const [deleteCandidate, setDeleteCandidate] = useState<DocumentItem | null>(null);
  const [accountDialog, setAccountDialog] = useState(false);
  const [password, setPassword] = useState('');
  const [dialogError, setDialogError] = useState<string | null>(null);
  const [working, setWorking] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const abort = useRef<AbortController | null>(null);

  const refresh = useCallback(async () => {
    const { documents } = await api<{ documents: DocumentItem[] }>('/documents');
    setDocuments(documents);
  }, []);

  useEffect(() => {
    refresh().catch((e) => setNotice((e as Error).message));
  }, [refresh]);

  useEffect(() => {
    if (!documents?.some(isPending)) return;
    const timer = setInterval(() => refresh().catch(() => {}), 2500);
    return () => clearInterval(timer);
  }, [documents, refresh]);

  useEffect(() => {
    if (health?.ready) return;
    const check = () => api<Health>('/health').then(setHealth, () => {});
    check();
    const timer = setInterval(check, 4000);
    return () => clearInterval(timer);
  }, [health?.ready]);

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), 6000);
    return () => clearTimeout(timer);
  }, [notice]);

  async function upload(file: File, replaceDocumentId?: string) {
    if (file.size > MAX_MB * 1024 * 1024) return setNotice(`${file.name} is larger than ${MAX_MB} MB.`);
    const form = new FormData();
    form.append('file', file);
    if (replaceDocumentId) form.append('replaceDocumentId', replaceDocumentId);
    setUploading((n) => n + 1);
    try {
      await api('/documents', { method: 'POST', body: form });
      await refresh();
    } catch (e) {
      setNotice(`${file.name}: ${(e as Error).message}`);
    } finally {
      setUploading((n) => n - 1);
    }
  }

  function handleFiles(files: FileList | File[]) {
    const matches: { file: File; document: DocumentItem }[] = [];
    for (const file of Array.from(files)) {
      const existing = documents?.find((d) => d.title.toLowerCase() === titleOf(file.name));
      if (existing) matches.push({ file, document: existing });
      else upload(file);
    }
    if (matches.length) setReplaceQueue((queue) => [...queue, ...matches]);
  }

  async function confirmDelete() {
    if (!deleteCandidate) return;
    setWorking(true);
    try {
      await api(`/documents/${deleteCandidate.id}`, { method: 'DELETE' });
      const removed = deleteCandidate.id;
      setTurns((all) =>
        all.map((turn) => {
          if (!turn.sources.some((s) => s.documentId === removed)) return turn;
          return {
            ...turn,
            sources: turn.sources.filter((s) => s.documentId !== removed),
            draft: '',
            outcome: { status: 'error', reason: 'This answer was removed because a document it used was deleted.' },
          };
        }),
      );
      setDeleteCandidate(null);
      await refresh();
    } catch (e) {
      setNotice((e as Error).message);
    } finally {
      setWorking(false);
    }
  }

  async function retry(document: DocumentItem) {
    try {
      await api(`/documents/${document.id}/retry`, { method: 'POST' });
      await refresh();
    } catch (e) {
      setNotice((e as Error).message);
    }
  }

  async function signOut() {
    await api('/auth/logout', { method: 'POST' }).catch(() => {});
    window.location.href = '/login';
  }

  async function deleteAccount() {
    setWorking(true);
    setDialogError(null);
    try {
      await api('/auth/account', { ...jsonBody({ password }), method: 'DELETE' });
      window.location.href = '/signup';
    } catch (e) {
      setDialogError((e as Error).message);
      setWorking(false);
    }
  }

  function askQuestion(question: string, documentId: string | null) {
    const id = crypto.randomUUID();
    const scope = documentId ? (documents?.find((d) => d.id === documentId)?.title ?? null) : null;
    const update = (patch: (turn: Turn) => Partial<Turn>) => setTurns((all) => all.map((t) => (t.id === id ? { ...t, ...patch(t) } : t)));
    setTurns((all) => [...all, { id, question, scope, stage: 'searching', draft: '', sources: [] }]);
    abort.current = new AbortController();
    ask(
      question,
      documentId,
      {
        onStage: (stage) => update(() => ({ stage })),
        onSources: (sources) => update(() => ({ sources })),
        onToken: (token) => update((t) => ({ draft: t.draft + token })),
        onDone: (outcome) => update(() => ({ stage: 'done', outcome })),
      },
      abort.current.signal,
    )
      .catch((e) => {
        const reason = (e as Error).name === 'AbortError' ? 'Stopped.' : 'The connection was interrupted. Please try again.';
        update(() => ({ stage: 'done', outcome: { status: 'error', reason } }));
      })
      .finally(() => {
        abort.current = null;
        update((t) => (t.stage === 'done' ? {} : { stage: 'done', outcome: { status: 'error', reason: 'The answer was cut off. Please try again.' } }));
      });
  }

  const busy = turns.some((t) => t.stage !== 'done');

  return (
    <div className="flex h-dvh overflow-hidden">
      {sidebarOpen && <div className="fixed inset-0 z-30 bg-zinc-900/30 md:hidden" onClick={() => setSidebarOpen(false)} />}

      <aside
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node)) setDragging(false);
        }}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          handleFiles(e.dataTransfer.files);
        }}
        className={`fixed inset-y-0 left-0 z-40 flex w-80 flex-col border-r border-zinc-200 bg-zinc-50 transition-transform md:static md:translate-x-0 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex items-center justify-between px-5 pb-4 pt-5">
          <Logo />
          <button onClick={() => setSidebarOpen(false)} className="rounded-md p-1 text-zinc-500 hover:bg-zinc-200 md:hidden" aria-label="Close menu">
            <X className="size-5" />
          </button>
        </div>

        <div className="px-4">
          <button
            onClick={() => fileInput.current?.click()}
            className={`flex w-full items-center justify-center gap-2 rounded-xl border border-dashed px-4 py-4 text-sm font-medium transition ${
              dragging ? 'border-indigo-400 bg-indigo-50 text-indigo-700' : 'border-zinc-300 bg-white text-zinc-700 hover:border-zinc-400 hover:bg-zinc-50'
            }`}
          >
            {uploading ? <Loader2 className="size-4 animate-spin" /> : dragging ? <UploadCloud className="size-4" /> : <Plus className="size-4" />}
            {uploading ? 'Uploading…' : dragging ? 'Drop to upload' : 'Upload documents'}
          </button>
          <input
            ref={fileInput}
            type="file"
            multiple
            hidden
            accept={ACCEPT}
            onChange={(e) => {
              if (e.target.files) handleFiles(e.target.files);
              e.target.value = '';
            }}
          />
        </div>

        <div className="mt-5 flex items-center justify-between px-5">
          <p className="text-xs font-medium uppercase tracking-wide text-zinc-500">Your documents</p>
          {documents && documents.length > 0 && <span className="text-xs text-zinc-400">{documents.length}</span>}
        </div>

        <div className="scrollbar-thin mt-2 min-h-0 flex-1 overflow-y-auto px-2 pb-4">
          {documents === null ? (
            <div className="space-y-2 px-2 pt-1">
              {[0, 1, 2].map((i) => (
                <div key={i} className="h-12 animate-pulse rounded-xl bg-zinc-200/60" />
              ))}
            </div>
          ) : documents.length === 0 ? (
            <p className="px-3 pt-2 text-sm leading-relaxed text-zinc-500">No documents yet. Drag files here or use the button above.</p>
          ) : (
            <DocumentList
              documents={documents}
              onReplace={(document, file) => upload(file, document.id)}
              onDelete={setDeleteCandidate}
              onRetry={retry}
            />
          )}
        </div>

        {notice && (
          <p role="status" className="mx-4 mb-3 rounded-lg bg-zinc-900 px-3 py-2.5 text-xs leading-relaxed text-white shadow-lg">
            {notice}
          </p>
        )}

        <div className="flex items-center gap-2 border-t border-zinc-200 px-4 py-3">
          <span className="grid size-8 shrink-0 place-items-center rounded-full bg-zinc-200 text-xs font-semibold uppercase text-zinc-700">{user.email[0]}</span>
          <span className="min-w-0 flex-1 truncate text-sm text-zinc-700">{user.email}</span>
          <button onClick={signOut} className="rounded-md p-1.5 text-zinc-500 hover:bg-zinc-200 hover:text-zinc-900" title="Sign out" aria-label="Sign out">
            <LogOut className="size-4" />
          </button>
          <button
            onClick={() => {
              setPassword('');
              setDialogError(null);
              setAccountDialog(true);
            }}
            className="rounded-md p-1.5 text-zinc-500 hover:bg-rose-50 hover:text-rose-600"
            title="Delete account"
            aria-label="Delete account"
          >
            <Trash2 className="size-4" />
          </button>
        </div>
      </aside>

      <main className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center gap-3 border-b border-zinc-200 bg-white px-4 py-3 md:hidden">
          <button onClick={() => setSidebarOpen(true)} className="rounded-md p-1 text-zinc-600 hover:bg-zinc-100" aria-label="Open menu">
            <Menu className="size-5" />
          </button>
          <Logo />
        </header>

        {health && !health.ready && (
          <div className="flex items-center justify-center gap-2 border-b border-indigo-100 bg-indigo-50 px-4 py-2 text-center text-xs text-indigo-800">
            <Loader2 className="size-3.5 shrink-0 animate-spin" />
            {!health.models
              ? 'Setting up the AI models. The first start downloads them, which can take several minutes. Uploads will be processed once they’re ready.'
              : 'Starting the document reader. Uploads will be processed in a moment.'}
          </div>
        )}

        <Chat
          turns={turns}
          documents={documents ?? []}
          busy={busy}
          onAsk={askQuestion}
          onStop={() => abort.current?.abort()}
          onUploadClick={() => fileInput.current?.click()}
        />
      </main>

      <Dialog
        key={replaceQueue.length}
        open={!!replaceCandidate}
        title="Is this a new version?"
        onClose={() => setReplaceQueue((queue) => queue.slice(1))}
        actions={
          <>
            <button
              className={buttonStyles.secondary}
              onClick={() => {
                if (replaceCandidate) upload(replaceCandidate.file);
                setReplaceQueue((queue) => queue.slice(1));
              }}
            >
              Keep both
            </button>
            <button
              className={buttonStyles.primary}
              onClick={() => {
                if (replaceCandidate) upload(replaceCandidate.file, replaceCandidate.document.id);
                setReplaceQueue((queue) => queue.slice(1));
              }}
            >
              Replace with new version
            </button>
          </>
        }
      >
        You already have a document called <strong className="text-zinc-900">{replaceCandidate?.document.title}</strong>. If you replace it, answers keep using
        the current version until the new one is ready. Then the old version and everything taken from it is deleted.
      </Dialog>

      <Dialog
        open={!!deleteCandidate}
        title="Delete this document?"
        onClose={() => setDeleteCandidate(null)}
        actions={
          <>
            <button className={buttonStyles.secondary} onClick={() => setDeleteCandidate(null)}>
              Cancel
            </button>
            <button className={buttonStyles.danger} onClick={confirmDelete} disabled={working}>
              {working && <Loader2 className="size-4 animate-spin" />}
              Delete permanently
            </button>
          </>
        }
      >
        <strong className="text-zinc-900">{deleteCandidate?.title}</strong> will be permanently deleted: the file, all its versions and every passage taken from it.
        Answers on this page that used it are removed too. This can’t be undone.
      </Dialog>

      <Dialog
        open={accountDialog}
        title="Delete your account?"
        onClose={() => setAccountDialog(false)}
        actions={
          <>
            <button className={buttonStyles.secondary} onClick={() => setAccountDialog(false)}>
              Cancel
            </button>
            <button className={buttonStyles.danger} onClick={deleteAccount} disabled={working || !password}>
              {working && <Loader2 className="size-4 animate-spin" />}
              Delete account
            </button>
          </>
        }
      >
        <p>Your account, every document and everything taken from them will be permanently deleted. Enter your password to confirm.</p>
        <input
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          autoComplete="current-password"
          className="mt-3 block w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm outline-none focus:border-zinc-900 focus:ring-4 focus:ring-zinc-900/10"
          placeholder="Password"
          aria-label="Password"
        />
        {dialogError && <p className="mt-2 text-sm text-rose-600">{dialogError}</p>}
      </Dialog>
    </div>
  );
}
