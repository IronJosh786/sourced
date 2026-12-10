'use client';

import { RefreshCw } from 'lucide-react';
import { Logo } from '@/components/Logo';

export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <main className="grid min-h-dvh place-items-center px-6">
      <div className="max-w-sm text-center">
        <div className="flex justify-center">
          <Logo />
        </div>
        <h1 className="mt-8 text-xl font-semibold">Sourced is still starting up</h1>
        <p className="mt-2 text-sm text-zinc-500">The server isn’t answering yet. This usually takes a few seconds after launch.</p>
        <button
          onClick={reset}
          className="mt-6 inline-flex items-center gap-2 rounded-lg bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-800"
        >
          <RefreshCw className="size-4" />
          Try again
        </button>
      </div>
    </main>
  );
}
