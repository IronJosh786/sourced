'use client';

import { useEffect, useRef } from 'react';

type Props = {
  open: boolean;
  title: string;
  onClose: () => void;
  children: React.ReactNode;
  actions: React.ReactNode;
};

export function Dialog({ open, title, onClose, children, actions }: Props) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(e) => e.target === ref.current && onClose()}
      className="m-auto w-[calc(100%-2rem)] max-w-md rounded-2xl bg-white p-0 shadow-2xl ring-1 ring-zinc-900/10"
    >
      <div className="p-6">
        <h2 className="text-lg font-semibold tracking-tight">{title}</h2>
        <div className="mt-2 text-sm leading-relaxed text-zinc-600">{children}</div>
      </div>
      <div className="flex flex-wrap justify-end gap-2 border-t border-zinc-100 bg-zinc-50/80 px-6 py-4">{actions}</div>
    </dialog>
  );
}

const BUTTON = 'inline-flex items-center justify-center gap-2 rounded-lg px-3.5 py-2 text-sm font-medium transition disabled:opacity-60';

export const buttonStyles = {
  primary: `${BUTTON} bg-zinc-900 text-white hover:bg-zinc-800`,
  secondary: `${BUTTON} bg-white text-zinc-700 ring-1 ring-zinc-300 hover:bg-zinc-50`,
  danger: `${BUTTON} bg-rose-600 text-white hover:bg-rose-500`,
};
