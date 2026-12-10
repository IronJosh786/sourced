import type { Outcome, Source } from './types';

export async function api<T = void>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`/api${path}`, init);
  if (response.status === 401 && !path.startsWith('/auth/')) {
    window.location.href = '/login';
  }
  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as { error?: string } | null;
    throw new Error(body?.error ?? 'Something went wrong. Please try again.');
  }
  return (response.status === 204 || response.status === 202 ? undefined : await response.json()) as T;
}

export const jsonBody = (body: unknown): RequestInit => ({
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify(body),
});

type AskEvents = {
  onStage: (stage: 'searching' | 'answering') => void;
  onSources: (sources: Source[]) => void;
  onToken: (token: string) => void;
  onDone: (outcome: Outcome) => void;
};

export async function ask(question: string, documentId: string | null, events: AskEvents, signal: AbortSignal) {
  const response = await fetch('/api/chat', { ...jsonBody({ question, documentId }), signal });
  if (!response.ok || !response.body) {
    const body = (await response.json().catch(() => null)) as { error?: string } | null;
    return events.onDone({ status: 'error', reason: body?.error ?? 'Something went wrong. Please try again.' });
  }
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = '';
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += value;
    const messages = buffer.split('\n\n');
    buffer = messages.pop()!;
    for (const raw of messages) {
      const event = raw.match(/^event: (.*)$/m)?.[1];
      const data = JSON.parse(raw.match(/^data: (.*)$/m)?.[1] ?? 'null');
      if (event === 'status') events.onStage(data.stage);
      if (event === 'sources') events.onSources(data);
      if (event === 'token') events.onToken(data);
      if (event === 'done') events.onDone(data);
    }
  }
}
