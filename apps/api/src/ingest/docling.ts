import { readFile } from 'node:fs/promises';
import { config } from '../config.ts';
import type { Page } from './chunk.ts';

const PAGE_BREAK = '<!-- page-break -->';
const POLL_MS = 1500;
const TASK_TIMEOUT_MS = 15 * 60 * 1000;

type Task = { task_id: string; task_status: 'pending' | 'started' | 'success' | 'failure'; error_message?: string };

export async function doclingReady() {
  try {
    return (await fetch(`${config.doclingUrl}/health`)).ok;
  } catch {
    return false;
  }
}

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${config.doclingUrl}${path}`, init);
  if (!response.ok) throw new Error(`Docling ${path} failed: ${response.status} ${await response.text()}`);
  return (await response.json()) as T;
}

export async function convert(filePath: string, filename: string, pageRange?: [number, number]): Promise<string[]> {
  const form = new FormData();
  form.append('files', new Blob([await readFile(filePath)]), filename);
  form.append('to_formats', 'md');
  form.append('image_export_mode', 'placeholder');
  form.append('include_images', 'false');
  form.append('do_ocr', 'true');
  form.append('table_mode', 'accurate');
  form.append('abort_on_error', 'true');
  form.append('md_page_break_placeholder', PAGE_BREAK);
  form.append('md_compact_tables', 'true');
  if (pageRange) {
    form.append('page_range', String(pageRange[0]));
    form.append('page_range', String(pageRange[1]));
  }

  let task = await call<Task>('/v1/convert/file/async', { method: 'POST', body: form });
  const deadline = Date.now() + TASK_TIMEOUT_MS;
  while (task.task_status === 'pending' || task.task_status === 'started') {
    if (Date.now() > deadline) throw new Error('Reading the document took too long.');
    await new Promise((resolve) => setTimeout(resolve, POLL_MS));
    task = await call<Task>(`/v1/status/poll/${task.task_id}`);
  }
  if (task.task_status !== 'success') throw new Error(task.error_message ?? 'The document could not be read.');

  const result = await call<{ document: { md_content: string | null }; status: string; errors: { error_message?: string }[] }>(
    `/v1/result/${task.task_id}`,
  );
  if (result.status !== 'success' && result.status !== 'partial_success') {
    throw new Error(result.errors[0]?.error_message ?? 'The document could not be read.');
  }
  return (result.document.md_content ?? '').split(PAGE_BREAK);
}

export function pagesFrom(markdownPages: string[], firstPage: number | null): Page[] {
  return markdownPages.map((markdown, i) => ({ page: firstPage === null ? null : firstPage + i, markdown }));
}
