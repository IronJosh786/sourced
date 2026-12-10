import { config } from './config.ts';

export type ChatMessage = { role: 'system' | 'user' | 'assistant'; content: string };

const OPTIONS = { temperature: 0.1, num_ctx: 8192, num_predict: 700 };

async function ollama(path: string, body: object, signal?: AbortSignal) {
  const response = await fetch(`${config.ollamaUrl}${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
    signal,
  });
  if (!response.ok) throw new Error(`Ollama ${path} failed: ${response.status} ${await response.text()}`);
  return response;
}

export async function embed(texts: string[]): Promise<number[][]> {
  const response = await ollama('/api/embed', { model: config.embedModel, input: texts, truncate: true });
  return ((await response.json()) as { embeddings: number[][] }).embeddings;
}

export const embedDocuments = (texts: string[]) => embed(texts.map((t) => `search_document: ${t}`));

export const embedQuery = async (text: string) => (await embed([`search_query: ${text}`]))[0];

export async function* chatStream(messages: ChatMessage[], signal?: AbortSignal) {
  const response = await ollama('/api/chat', { model: config.chatModel, messages, stream: true, options: OPTIONS }, signal);
  const decoder = new TextDecoder();
  let buffer = '';
  for await (const bytes of response.body!) {
    buffer += decoder.decode(bytes, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop()!;
    for (const line of lines.filter(Boolean)) {
      const part = JSON.parse(line) as { message?: { content: string }; error?: string };
      if (part.error) throw new Error(part.error);
      if (part.message?.content) yield part.message.content;
    }
  }
}

export async function chat(messages: ChatMessage[], signal?: AbortSignal, maxTokens = OPTIONS.num_predict) {
  const options = { ...OPTIONS, num_predict: maxTokens };
  const response = await ollama('/api/chat', { model: config.chatModel, messages, stream: false, options }, signal);
  return ((await response.json()) as { message: { content: string } }).message.content;
}

export async function missingModels() {
  const response = await fetch(`${config.ollamaUrl}/api/tags`);
  const { models } = (await response.json()) as { models: { name: string }[] };
  const installed = models.map((m) => m.name.replace(/:latest$/, ''));
  return [config.chatModel, config.embedModel].filter((m) => !installed.includes(m.replace(/:latest$/, '')));
}
