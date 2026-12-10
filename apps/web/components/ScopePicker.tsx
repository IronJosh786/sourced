'use client';

import { Check, ChevronDown, FileText, Files } from 'lucide-react';
import { Fragment, useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';

type Option = { id: string; title: string };

export function ScopePicker({
  value,
  options,
  onChange,
  disabled,
}: {
  value: string;
  options: Option[];
  onChange: (id: string) => void;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const listId = useId();
  const items: Option[] = [{ id: '', title: 'All documents' }, ...options];
  const selected = items.find((o) => o.id === value) ?? items[0];

  useEffect(() => {
    if (!open) return;
    list.current?.querySelector<HTMLElement>('[aria-selected="true"]')?.focus();
    const close = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', close);
    return () => document.removeEventListener('pointerdown', close);
  }, [open]);

  function choose(id: string) {
    onChange(id);
    setOpen(false);
    button.current?.focus();
  }

  function onListKeyDown(e: KeyboardEvent<HTMLUListElement>) {
    const elements = [...(list.current?.querySelectorAll<HTMLElement>('[role="option"]') ?? [])];
    const index = elements.indexOf(document.activeElement as HTMLElement);
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      elements[(index + (e.key === 'ArrowDown' ? 1 : -1) + elements.length) % elements.length]?.focus();
    } else if (e.key === 'Home' || e.key === 'End') {
      e.preventDefault();
      elements[e.key === 'Home' ? 0 : elements.length - 1]?.focus();
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      if (index >= 0) choose(items[index].id);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      setOpen(false);
      button.current?.focus();
    } else if (e.key === 'Tab') {
      setOpen(false);
    }
  }

  return (
    <div ref={root} className="relative min-w-0">
      <button
        ref={button}
        type="button"
        disabled={disabled}
        onClick={() => setOpen((o) => !o)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
            e.preventDefault();
            setOpen(true);
          }
        }}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-label={`Search in: ${selected.title}`}
        className="flex max-w-full items-center gap-1.5 rounded-lg bg-zinc-100 py-1.5 pl-2 pr-1.5 text-xs font-medium text-zinc-700 outline-none transition hover:bg-zinc-200 focus-visible:ring-2 focus-visible:ring-zinc-900/20 disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:bg-zinc-100"
      >
        {value ? <FileText className="size-3.5 shrink-0 text-zinc-500" /> : <Files className="size-3.5 shrink-0 text-zinc-500" />}
        <span className="truncate">{selected.title}</span>
        <ChevronDown className={`size-3.5 shrink-0 text-zinc-400 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && (
        <ul
          ref={list}
          id={listId}
          role="listbox"
          aria-label="Documents to search"
          onKeyDown={onListKeyDown}
          className="scrollbar-thin absolute bottom-full left-0 z-20 mb-2 max-h-72 w-72 max-w-[calc(100vw-3rem)] overflow-y-auto rounded-xl bg-white p-1 shadow-lg shadow-zinc-900/10 ring-1 ring-zinc-200"
        >
          <li role="presentation" className="px-2.5 pb-1 pt-1.5 text-[11px] font-medium uppercase tracking-wide text-zinc-400">
            Search in
          </li>
          {items.map((item, i) => {
            const active = item.id === selected.id;
            return (
              <Fragment key={item.id || 'all'}>
                <li
                  role="option"
                  aria-selected={active}
                  tabIndex={-1}
                  onClick={() => choose(item.id)}
                  className={`flex cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm outline-none transition hover:bg-zinc-100 focus:bg-zinc-100 ${
                    active ? 'font-medium text-zinc-900' : 'text-zinc-600'
                  }`}
                >
                  {item.id ? <FileText className="size-4 shrink-0 text-zinc-400" /> : <Files className="size-4 shrink-0 text-zinc-400" />}
                  <span className="min-w-0 flex-1 truncate">{item.title}</span>
                  {active && <Check className="size-4 shrink-0 text-indigo-600" />}
                </li>
                {i === 0 && items.length > 1 && <li role="separator" className="mx-2 my-1 h-px bg-zinc-100" />}
              </Fragment>
            );
          })}
        </ul>
      )}
    </div>
  );
}
