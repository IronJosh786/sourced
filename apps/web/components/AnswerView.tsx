'use client';

import { AlertTriangle, ChevronDown, CircleSlash, ExternalLink, Loader2, SearchX, ShieldCheck } from 'lucide-react';
import { Fragment, useState } from 'react';
import { fileUrl, pageLabel } from '@/lib/format';
import type { Source, Turn } from '@/lib/types';
import { Passage } from './Passage';

function Inline({ text, onCite }: { text: string; onCite: (n: number) => void }) {
  return (
    <>
      {text.split(/(\[\d+\]|\*\*[^*]+\*\*)/g).map((part, i) => {
        const cite = part.match(/^\[(\d+)\]$/);
        if (cite) {
          return (
            <button
              key={i}
              onClick={() => onCite(Number(cite[1]))}
              className="mx-0.5 inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-md bg-indigo-50 px-1 align-[2px] text-[11px] font-semibold leading-none text-indigo-700 ring-1 ring-indigo-200 transition hover:bg-indigo-100"
              aria-label={`Show source ${cite[1]}`}
            >
              {cite[1]}
            </button>
          );
        }
        if (part.startsWith('**') && part.endsWith('**')) return <strong key={i}>{part.slice(2, -2)}</strong>;
        return <Fragment key={i}>{part}</Fragment>;
      })}
    </>
  );
}

function RichText({ text, onCite }: { text: string; onCite: (n: number) => void }) {
  const blocks: { list: boolean; lines: string[] }[] = [];
  for (const line of text.split('\n').map((l) => l.trim()).filter(Boolean)) {
    const list = /^([-*•]|\d+[.)])\s+/.test(line);
    const content = line.replace(/^([-*•]|\d+[.)])\s+/, '');
    const last = blocks.at(-1);
    if (last && last.list && list) last.lines.push(content);
    else blocks.push({ list, lines: [content] });
  }
  return (
    <div className="space-y-3 text-[15px] leading-7 text-zinc-800">
      {blocks.map((block, i) =>
        block.list ? (
          <ul key={i} className="list-disc space-y-1 pl-5 marker:text-zinc-400">
            {block.lines.map((line, j) => (
              <li key={j}>
                <Inline text={line} onCite={onCite} />
              </li>
            ))}
          </ul>
        ) : (
          <p key={i}>
            <Inline text={block.lines[0]} onCite={onCite} />
          </p>
        ),
      )}
    </div>
  );
}

function SourceCard({ source, expanded, onToggle, dim }: { source: Source; expanded: boolean; onToggle: () => void; dim?: boolean }) {
  const page = pageLabel(source);
  return (
    <li id={`source-${source.chunkId}`} className={`rounded-xl bg-white ring-1 transition ${expanded ? 'ring-indigo-300 shadow-sm' : 'ring-zinc-200'}`}>
      <button onClick={onToggle} className="flex w-full items-center gap-3 px-3 py-2.5 text-left" aria-expanded={expanded}>
        <span
          className={`grid size-6 shrink-0 place-items-center rounded-md text-xs font-semibold ${
            dim ? 'bg-zinc-100 text-zinc-500' : 'bg-indigo-50 text-indigo-700 ring-1 ring-indigo-200'
          }`}
        >
          {source.n}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-medium text-zinc-900">{source.title}</span>
          <span className="block truncate text-xs text-zinc-500">
            {[page, source.heading, source.version > 1 && `version ${source.version}`].filter(Boolean).join(' · ')}
          </span>
        </span>
        <ChevronDown className={`size-4 shrink-0 text-zinc-400 transition ${expanded ? 'rotate-180' : ''}`} />
      </button>
      {expanded && (
        <div className="border-t border-zinc-100 px-3 py-3">
          <Passage content={source.content} />
          <a
            href={fileUrl(source)}
            target="_blank"
            rel="noreferrer"
            className="mt-3 inline-flex items-center gap-1.5 text-xs font-medium text-indigo-700 hover:underline"
          >
            <ExternalLink className="size-3.5" />
            {source.mimeType === 'application/pdf' && page ? `Open document at ${page}` : 'Open document'}
          </a>
        </div>
      )}
    </li>
  );
}

function Sources({ sources, cited, expanded, setExpanded, label }: {
  sources: Source[];
  cited: number[];
  expanded: Set<number>;
  setExpanded: (next: Set<number>) => void;
  label: string;
}) {
  const [showOthers, setShowOthers] = useState(false);
  const primary = cited.length ? sources.filter((s) => cited.includes(s.n)) : sources;
  const others = cited.length ? sources.filter((s) => !cited.includes(s.n)) : [];
  const toggle = (n: number) => {
    const next = new Set(expanded);
    if (next.has(n)) next.delete(n);
    else next.add(n);
    setExpanded(next);
  };
  return (
    <div className="mt-5">
      <p className="mb-2 text-xs font-medium uppercase tracking-wide text-zinc-500">{label}</p>
      <ul className="space-y-2">
        {primary.map((s) => (
          <SourceCard key={s.chunkId} source={s} expanded={expanded.has(s.n)} onToggle={() => toggle(s.n)} />
        ))}
      </ul>
      {others.length > 0 && (
        <div className="mt-2">
          <button onClick={() => setShowOthers(!showOthers)} className="text-xs font-medium text-zinc-500 hover:text-zinc-800">
            {showOthers ? 'Hide' : 'Show'} {others.length} other passage{others.length > 1 ? 's' : ''} that were searched
          </button>
          {showOthers && (
            <ul className="mt-2 space-y-2">
              {others.map((s) => (
                <SourceCard key={s.chunkId} source={s} dim expanded={expanded.has(s.n)} onToggle={() => toggle(s.n)} />
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}

function Notice({ tone, icon: Icon, title, children }: {
  tone: 'amber' | 'rose' | 'zinc';
  icon: typeof AlertTriangle;
  title: string;
  children?: React.ReactNode;
}) {
  const tones = {
    amber: 'bg-amber-50 text-amber-900 ring-amber-200',
    rose: 'bg-rose-50 text-rose-900 ring-rose-200',
    zinc: 'bg-zinc-50 text-zinc-800 ring-zinc-200',
  };
  return (
    <div className={`flex gap-3 rounded-xl p-4 ring-1 ${tones[tone]}`}>
      <Icon className="mt-0.5 size-5 shrink-0" />
      <div className="text-sm leading-relaxed">
        <p className="font-semibold">{title}</p>
        {children && <div className="mt-1 opacity-90">{children}</div>}
      </div>
    </div>
  );
}

export function AnswerView({ turn }: { turn: Turn }) {
  const [expanded, setExpanded] = useState<Set<number>>(new Set());
  const outcome = turn.outcome;

  const cite = (n: number) => {
    setExpanded(new Set(expanded).add(n));
    const source = turn.sources.find((s) => s.n === n);
    if (source) requestAnimationFrame(() => document.getElementById(`source-${source.chunkId}`)?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }));
  };

  return (
    <article className="space-y-4">
      <div className="flex justify-end">
        <div className="max-w-[85%] rounded-2xl rounded-br-md bg-zinc-900 px-4 py-2.5 text-[15px] leading-relaxed text-white">
          {turn.question}
          {turn.scope && <p className="mt-1 text-xs text-zinc-400">in {turn.scope}</p>}
        </div>
      </div>

      <div className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-zinc-200">
        {turn.stage !== 'done' && (
          <div>
            <p className="flex items-center gap-2 text-sm text-zinc-500">
              <Loader2 className="size-4 animate-spin" />
              {turn.stage === 'searching' ? 'Searching your documents…' : 'Writing an answer from the passages below…'}
            </p>
            {turn.draft && !/^\s*NOT_?F?O?U?N?D?/i.test(turn.draft) && (
              <div className="mt-3 opacity-60">
                <RichText text={turn.draft} onCite={cite} />
              </div>
            )}
            {turn.sources.length > 0 && <Sources sources={turn.sources} cited={[]} expanded={expanded} setExpanded={setExpanded} label="Reading" />}
          </div>
        )}

        {outcome?.status === 'answered' && (
          <>
            <RichText text={outcome.answer} onCite={cite} />
            <p className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700 ring-1 ring-emerald-200">
              <ShieldCheck className="size-3.5" />
              Checked against {outcome.cited.length} cited passage{outcome.cited.length > 1 ? 's' : ''}
            </p>
            <Sources sources={turn.sources} cited={outcome.cited} expanded={expanded} setExpanded={setExpanded} label="Sources" />
          </>
        )}

        {outcome?.status === 'not_found' && (
          <>
            <Notice tone="amber" icon={SearchX} title="I couldn’t find this in your documents.">
              Rather than guess, I’m not answering. Try different wording, or check that the right document is uploaded and ready.
            </Notice>
            {turn.sources.length > 0 && (
              <Sources sources={turn.sources} cited={[]} expanded={expanded} setExpanded={setExpanded} label="Closest passages I found" />
            )}
          </>
        )}

        {outcome?.status === 'unverified' && (
          <>
            <Notice tone="rose" icon={AlertTriangle} title="I couldn’t verify an answer, so I’m not showing one.">
              {outcome.reason} These are the most relevant passages, so you can check them yourself.
            </Notice>
            <Sources sources={turn.sources} cited={[]} expanded={expanded} setExpanded={setExpanded} label="Relevant passages" />
          </>
        )}

        {outcome?.status === 'no_documents' && (
          <Notice tone="zinc" icon={CircleSlash} title="There’s nothing to search yet.">
            Upload a document and wait until it shows as ready, then ask again.
          </Notice>
        )}

        {outcome?.status === 'error' && <Notice tone="rose" icon={AlertTriangle} title={outcome.reason} />}
      </div>
    </article>
  );
}
