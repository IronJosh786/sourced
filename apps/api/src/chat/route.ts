import { Router, type Response } from 'express';
import { asUser } from '../db.ts';
import { chatStream, embedQuery } from '../llm.ts';
import { asQuestion } from '../priority.ts';
import { buildMessages, checkAnswer } from './answer.ts';
import { retrieve, type Source } from './retrieval.ts';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const inFlight = new Set<string>();

function send(res: Response, event: string, data: unknown) {
  res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
}

const publicSource = ({ similarity: _s, ...source }: Source, i: number) => ({ n: i + 1, ...source });

export const chatRouter = Router();

chatRouter.post('/', async (req, res) => {
  const { question, documentId } = (req.body ?? {}) as { question?: unknown; documentId?: unknown };
  if (typeof question !== 'string' || !question.trim() || question.length > 1000) {
    return res.status(400).json({ error: 'Ask a question of up to 1000 characters.' });
  }
  if (documentId !== undefined && documentId !== null && (typeof documentId !== 'string' || !UUID.test(documentId))) {
    return res.status(400).json({ error: 'Unknown document.' });
  }
  if (inFlight.has(req.userId)) {
    return res.status(429).json({ error: 'Your previous question is still being answered.' });
  }

  inFlight.add(req.userId);
  const abort = new AbortController();
  res.on('close', () => abort.abort());
  res.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache, no-transform',
    Connection: 'keep-alive',
    'X-Accel-Buffering': 'no',
  });

  try {
    await asQuestion(async () => {
      send(res, 'status', { stage: 'searching' });
      const embedding = await embedQuery(question.trim());
      const result = await asUser(req.userId, async (db) => {
        const { rowCount } = await db.query(`select 1 from document_versions where status = 'ready' limit 1`);
        return rowCount ? retrieve(db, question.trim(), embedding, (documentId as string | undefined) ?? null) : null;
      });

      if (!result) return send(res, 'done', { status: 'no_documents' });
      if (!result.confident || !result.sources.length) {
        send(res, 'sources', result.sources.slice(0, 3).map(publicSource));
        return send(res, 'done', { status: 'not_found' });
      }

      send(res, 'sources', result.sources.map(publicSource));
      send(res, 'status', { stage: 'answering' });
      let answer = '';
      for await (const token of chatStream(buildMessages(question.trim(), result.sources), abort.signal)) {
        answer += token;
        send(res, 'token', token);
      }
      send(res, 'done', checkAnswer(answer, result.sources, question));
    });
  } catch (error) {
    if (!abort.signal.aborted) {
      console.error('Chat failed:', error instanceof Error ? error.message : error);
      send(res, 'done', { status: 'error', reason: 'Something went wrong while answering. Please try again.' });
    }
  } finally {
    inFlight.delete(req.userId);
    res.end();
  }
});
