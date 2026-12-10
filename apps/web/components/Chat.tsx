'use client';

import { ArrowUp, FileSearch, Quote, ShieldCheck, Square } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { currentVersion } from '@/lib/format';
import type { DocumentItem, Turn } from '@/lib/types';
import { AnswerView } from './AnswerView';

type Props = {
  turns: Turn[];
  documents: DocumentItem[];
  busy: boolean;
  onAsk: (question: string, documentId: string | null) => void;
  onStop: () => void;
  onUploadClick: () => void;
};

const EXAMPLES = ['What is the notice period for termination?', 'Summarise the key figures in the latest report.', 'Who is responsible for approving expenses?'];

function EmptyState({ hasDocuments, hasReady, onUploadClick, onPick }: {
  hasDocuments: boolean;
  hasReady: boolean;
  onUploadClick: () => void;
  onPick: (q: string) => void;
}) {
  if (!hasDocuments) {
    return (
      <div className="mx-auto flex max-w-md flex-col items-center py-16 text-center">
        <span className="grid size-14 place-items-center rounded-2xl bg-white shadow-sm ring-1 ring-zinc-200">
          <FileSearch className="size-6 text-zinc-700" />
        </span>
        <h2 className="mt-6 text-xl font-semibold tracking-tight">Start by uploading a document</h2>
        <p className="mt-2 text-sm leading-relaxed text-zinc-500">
          Contracts, policies, manuals or reports — PDF, Word, PowerPoint, Excel or text, up to 50 MB. Long PDFs with tables are fine.
        </p>
        <button onClick={onUploadClick} className="mt-6 rounded-lg bg-zinc-900 px-4 py-2.5 text-sm font-medium text-white shadow-sm hover:bg-zinc-800">
          Upload a document
        </button>
      </div>
    );
  }
  return (
    <div className="mx-auto max-w-xl py-12 text-center">
      <h2 className="text-2xl font-semibold tracking-tight">Ask anything about your documents</h2>
      <p className="mt-2 text-sm text-zinc-500">
        {hasReady ? 'Answers come only from your files, with every claim linked to its page.' : 'Your documents are being read. You can ask as soon as one is ready.'}
      </p>
      <div className="mt-8 grid gap-3 text-left sm:grid-cols-2">
        <div className="rounded-xl bg-white p-4 ring-1 ring-zinc-200">
          <Quote className="size-4 text-indigo-600" />
          <p className="mt-2 text-sm font-medium">Cited, page by page</p>
          <p className="mt-1 text-xs leading-relaxed text-zinc-500">Click any number in an answer to read the exact passage.</p>
        </div>
        <div className="rounded-xl bg-white p-4 ring-1 ring-zinc-200">
          <ShieldCheck className="size-4 text-emerald-600" />
          <p className="mt-2 text-sm font-medium">No answer beats a wrong one</p>
          <p className="mt-1 text-xs leading-relaxed text-zinc-500">If the documents don’t say it, you’ll be told instead of getting a guess.</p>
        </div>
      </div>
      {hasReady && (
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          {EXAMPLES.map((q) => (
            <button key={q} onClick={() => onPick(q)} className="rounded-full bg-white px-3 py-1.5 text-xs text-zinc-600 ring-1 ring-zinc-200 hover:bg-zinc-50 hover:text-zinc-900">
              {q}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export function Chat({ turns, documents, busy, onAsk, onStop, onUploadClick }: Props) {
  const [question, setQuestion] = useState('');
  const [scope, setScope] = useState<string>('');
  const textarea = useRef<HTMLTextAreaElement>(null);
  const bottom = useRef<HTMLDivElement>(null);
  const ready = documents.filter((d) => currentVersion(d));
  const lastTurn = turns.at(-1);

  useEffect(() => {
    bottom.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [turns.length, lastTurn?.stage, lastTurn?.sources.length]);

  useEffect(() => {
    if (scope && !ready.some((d) => d.id === scope)) setScope('');
  }, [ready, scope]);

  useEffect(() => {
    const el = textarea.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 200)}px`;
  }, [question]);

  function submit() {
    const text = question.trim();
    if (!text || busy) return;
    onAsk(text, scope || null);
    setQuestion('');
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="scrollbar-thin min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto w-full max-w-3xl space-y-8 px-4 py-8 sm:px-6">
          {turns.length === 0 ? (
            <EmptyState hasDocuments={documents.length > 0} hasReady={ready.length > 0} onUploadClick={onUploadClick} onPick={setQuestion} />
          ) : (
            turns.map((turn) => <AnswerView key={turn.id} turn={turn} />)
          )}
          <div ref={bottom} />
        </div>
      </div>

      <div className="border-t border-zinc-200 bg-zinc-50/90 px-4 pb-4 pt-3 backdrop-blur sm:px-6">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
          className="mx-auto max-w-3xl rounded-2xl bg-white p-2 shadow-sm ring-1 ring-zinc-200 focus-within:ring-2 focus-within:ring-zinc-900/20"
        >
          <textarea
            ref={textarea}
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                submit();
              }
            }}
            rows={1}
            maxLength={1000}
            placeholder={ready.length ? 'Ask a question about your documents…' : 'Upload a document to start asking questions'}
            disabled={!ready.length}
            className="block w-full resize-none bg-transparent px-2 py-2 text-[15px] outline-none placeholder:text-zinc-400 disabled:cursor-not-allowed"
            aria-label="Your question"
          />
          <div className="flex items-center justify-between gap-2 px-1 pt-1">
            <select
              value={scope}
              onChange={(e) => setScope(e.target.value)}
              disabled={!ready.length}
              className="max-w-[60%] truncate rounded-lg bg-zinc-100 px-2.5 py-1.5 text-xs font-medium text-zinc-700 outline-none hover:bg-zinc-200"
              aria-label="Documents to search"
            >
              <option value="">All documents</option>
              {ready.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.title}
                </option>
              ))}
            </select>
            {busy ? (
              <button type="button" onClick={onStop} className="grid size-9 place-items-center rounded-xl bg-zinc-900 text-white hover:bg-zinc-700" aria-label="Stop">
                <Square className="size-3.5 fill-current" />
              </button>
            ) : (
              <button
                type="submit"
                disabled={!question.trim() || !ready.length}
                className="grid size-9 place-items-center rounded-xl bg-zinc-900 text-white transition hover:bg-zinc-700 disabled:bg-zinc-200 disabled:text-zinc-400"
                aria-label="Ask"
              >
                <ArrowUp className="size-4" />
              </button>
            )}
          </div>
        </form>
        <p className="mx-auto mt-2 max-w-3xl text-center text-[11px] text-zinc-400">
          Answers come only from your documents. Conversations aren’t saved — refreshing the page clears them.
        </p>
      </div>
    </div>
  );
}
