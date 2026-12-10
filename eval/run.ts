import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

const BASE = process.env.EVAL_URL ?? 'http://localhost:3000/api';
const DIR = path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'));

type Case = { question: string; expect: string };
type Result = Case & { status: string; answer: string; draft: string; seconds: number; verdict: 'correct' | 'missed' | 'wrong' | 'refused' | 'leaked' };

let cookie = '';

async function call(route: string, init: RequestInit = {}) {
  const headers = new Headers(init.headers);
  if (cookie) headers.set('cookie', cookie);
  const response = await fetch(`${BASE}${route}`, { ...init, headers });
  const setCookie = response.headers.get('set-cookie');
  if (setCookie) cookie = setCookie.split(';')[0];
  return response;
}

const json = (body: unknown): RequestInit => ({ method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });

async function signIn() {
  if (process.env.EVAL_EMAIL && process.env.EVAL_PASSWORD) {
    const response = await call('/auth/login', json({ email: process.env.EVAL_EMAIL, password: process.env.EVAL_PASSWORD }));
    if (!response.ok) throw new Error(`Login failed: ${response.status}`);
    return { fresh: false, password: process.env.EVAL_PASSWORD };
  }
  const password = 'eval-password-123';
  const response = await call('/auth/signup', json({ email: `eval-${Date.now()}@example.com`, password }));
  if (!response.ok) throw new Error(`Signup failed: ${response.status}`);
  return { fresh: true, password };
}

async function uploadDocuments() {
  const docsDir = path.join(DIR, 'docs');
  for (const name of await readdir(docsDir)) {
    const form = new FormData();
    form.append('file', new Blob([await readFile(path.join(docsDir, name))]), name);
    const response = await call('/documents', { method: 'POST', body: form });
    console.log(`Uploaded ${name}: ${response.status}`);
  }
  for (;;) {
    const { documents } = (await (await call('/documents')).json()) as { documents: { title: string; versions: { status: string; progress: string | null }[] }[] };
    const pending = documents.filter((d) => ['queued', 'processing'].includes(d.versions[0].status));
    if (!pending.length) return;
    console.log(`Waiting: ${pending.map((d) => `${d.title} (${d.versions[0].progress ?? 'queued'})`).join(', ')}`);
    await new Promise((resolve) => setTimeout(resolve, 15000));
  }
}

async function ask(question: string) {
  const started = Date.now();
  const text = await (await call('/chat', json({ question }))).text();
  let draft = '';
  let done: { status: string; answer?: string; reason?: string } = { status: 'error' };
  for (const raw of text.split('\n\n').filter(Boolean)) {
    const event = raw.match(/^event: (.*)$/m)?.[1];
    const data = JSON.parse(raw.match(/^data: (.*)$/m)?.[1] ?? 'null');
    if (event === 'token') draft += data;
    if (event === 'done') done = data;
  }
  return { status: done.status, answer: done.answer ?? done.reason ?? '', draft, seconds: Math.round((Date.now() - started) / 1000) };
}

function judge(c: Case, status: string, answer: string): Result['verdict'] {
  const answered = status === 'answered';
  if (c.expect === 'NOT_FOUND') return answered ? 'leaked' : 'refused';
  if (!answered) return 'missed';
  const pattern = c.expect.startsWith('(?i)') ? new RegExp(c.expect.slice(4), 'i') : new RegExp(c.expect);
  return pattern.test(answer) ? 'correct' : 'wrong';
}

const cases = JSON.parse(await readFile(path.join(DIR, 'questions.json'), 'utf8')) as Case[];
const session = await signIn();
if (session.fresh) await uploadDocuments();

const results: Result[] = [];
for (const c of cases) {
  const outcome = await ask(c.question);
  const result = { ...c, ...outcome, verdict: judge(c, outcome.status, outcome.answer) };
  results.push(result);
  console.log(`${result.verdict.padEnd(8)} ${String(result.seconds).padStart(4)}s  ${c.question}`);
}

const count = (v: Result['verdict']) => results.filter((r) => r.verdict === v).length;
const answerable = cases.filter((c) => c.expect !== 'NOT_FOUND').length;
console.log(`\nAnswered correctly: ${count('correct')}/${answerable}`);
console.log(`Refused an answerable question: ${count('missed')}`);
console.log(`Wrong answer shown: ${count('wrong')}`);
console.log(`Unanswerable correctly refused: ${count('refused')}/${cases.length - answerable}`);
console.log(`Unanswerable but answered anyway: ${count('leaked')}`);
console.log(`Median time: ${results.map((r) => r.seconds).sort((a, b) => a - b)[Math.floor(results.length / 2)]}s`);

await mkdir(path.join(DIR, 'results'), { recursive: true });
const file = path.join(DIR, 'results', `${new Date().toISOString().replace(/[:.]/g, '-')}.json`);
await writeFile(file, JSON.stringify(results, null, 2));
console.log(`Details: ${file}`);

if (session.fresh) await call('/auth/account', { ...json({ password: session.password }), method: 'DELETE' });
