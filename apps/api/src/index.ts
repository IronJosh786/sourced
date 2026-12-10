import express, { type NextFunction, type Request, type Response } from 'express';
import { authRouter, requireUser } from './auth.ts';
import { chatRouter } from './chat/route.ts';
import { config } from './config.ts';
import { migrate, pool } from './db.ts';
import { documentsRouter, filesRouter } from './documents.ts';
import { doclingReady } from './ingest/docling.ts';
import { startWorker } from './ingest/worker.ts';
import { missingModels } from './llm.ts';

const app = express();
app.set('trust proxy', 1);
app.disable('x-powered-by');
app.use(express.json({ limit: '100kb' }));

app.get('/health', async (_req, res) => {
  const [database, missing, docling] = await Promise.all([
    pool.query('select 1').then(() => true, () => false),
    missingModels().catch(() => null),
    doclingReady(),
  ]);
  const models = missing !== null && missing.length === 0;
  res.status(database ? 200 : 503).json({ database, models, docling, ready: database && models && docling });
});

app.use('/auth', authRouter);
app.use('/documents', requireUser, documentsRouter);
app.use('/files', requireUser, filesRouter);
app.use('/chat', requireUser, chatRouter);

app.use((_req, res) => {
  res.status(404).json({ error: 'Not found.' });
});

app.use((error: unknown, _req: Request, res: Response, _next: NextFunction) => {
  const status = (error as { status?: number }).status;
  if (status && status >= 400 && status < 500) return res.status(status).json({ error: 'The request could not be read.' });
  console.error('Request failed:', error instanceof Error ? error.message : error);
  if (res.headersSent) return res.end();
  res.status(500).json({ error: 'Something went wrong. Please try again.' });
});

await migrate();
app.listen(config.port, () => console.log(`API listening on :${config.port}`));
startWorker().catch((error) => {
  console.error('Worker stopped:', error);
  process.exit(1);
});
