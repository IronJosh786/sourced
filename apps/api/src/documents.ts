import { mkdir, open, rename, rm, unlink } from 'node:fs/promises';
import path from 'node:path';
import { Router } from 'express';
import multer from 'multer';
import { config } from './config.ts';
import { asUser } from './db.ts';
import { storagePath } from './storage.ts';

const TYPES: Record<string, { mime: string; magic?: string }> = {
  '.pdf': { mime: 'application/pdf', magic: '%PDF' },
  '.docx': { mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', magic: 'PK' },
  '.pptx': { mime: 'application/vnd.openxmlformats-officedocument.presentationml.presentation', magic: 'PK' },
  '.xlsx': { mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', magic: 'PK' },
  '.txt': { mime: 'text/plain' },
  '.md': { mime: 'text/markdown' },
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const upload = multer({
  dest: path.join(config.uploadDir, 'incoming'),
  limits: { fileSize: config.maxUploadBytes, files: 1 },
});

async function sniff(filePath: string, expected: { magic?: string }) {
  const handle = await open(filePath, 'r');
  try {
    const { buffer, bytesRead } = await handle.read(Buffer.alloc(4096), 0, 4096, 0);
    const head = buffer.subarray(0, bytesRead);
    if (!bytesRead) return false;
    return expected.magic ? head.toString('latin1').startsWith(expected.magic) : !head.includes(0);
  } finally {
    await handle.close();
  }
}

export const documentsRouter = Router();

documentsRouter.get('/', async (req, res) => {
  const documents = await asUser(req.userId, async (db) => {
    const { rows } = await db.query(
      `select d.id, d.title, d.created_at as "createdAt", d.updated_at as "updatedAt",
         json_agg(json_build_object(
           'id', v.id, 'version', v.version, 'status', v.status, 'progress', v.progress, 'error', v.error,
           'pageCount', v.page_count, 'filename', v.filename, 'sizeBytes', v.size_bytes, 'mimeType', v.mime_type,
           'summary', v.summary, 'warning', v.warning, 'createdAt', v.created_at
         ) order by v.version desc) as versions
       from documents d join document_versions v on v.document_id = d.id
       group by d.id
       order by d.updated_at desc`,
    );
    return rows;
  });
  res.json({ documents });
});

documentsRouter.post('/', (req, res, next) => {
  upload.single('file')(req, res, (error: unknown) => {
    if (error instanceof multer.MulterError && error.code === 'LIMIT_FILE_SIZE') {
      return res.status(413).json({ error: `Files can be up to ${config.maxUploadBytes / 1024 / 1024} MB.` });
    }
    if (error) return next(error);
    next();
  });
}, async (req, res) => {
  const file = req.file;
  if (!file) return res.status(400).json({ error: 'Choose a file to upload.' });
  const filename = Buffer.from(file.originalname, 'latin1').toString('utf8');
  const extension = path.extname(filename).toLowerCase();
  const type = TYPES[extension];
  if (!type || !(await sniff(file.path, type))) {
    await unlink(file.path).catch(() => {});
    return res.status(415).json({ error: 'Upload a PDF, Word, PowerPoint, Excel, text or Markdown file.' });
  }

  const replaceId = typeof req.body?.replaceDocumentId === 'string' ? req.body.replaceDocumentId : null;
  if (replaceId && !UUID.test(replaceId)) {
    await unlink(file.path).catch(() => {});
    return res.status(400).json({ error: 'Unknown document.' });
  }

  try {
    const created = await asUser(req.userId, async (db) => {
      let documentId = replaceId;
      if (documentId) {
        const { rowCount } = await db.query('select 1 from documents where id = $1 for update', [documentId]);
        if (!rowCount) return null;
      } else {
        const title = path.basename(filename, path.extname(filename)).slice(0, 200) || 'Untitled';
        documentId = (await db.query('insert into documents (user_id, title) values ($1, $2) returning id', [req.userId, title])).rows[0].id;
      }
      const { rows } = await db.query<{ id: string; version: number }>(
        `insert into document_versions (document_id, user_id, version, filename, mime_type, size_bytes)
         values ($1, $2, (select coalesce(max(version), 0) + 1 from document_versions where document_id = $1), $3, $4, $5)
         returning id, version`,
        [documentId, req.userId, filename, type.mime, file.size],
      );
      await db.query('insert into jobs (version_id, user_id) values ($1, $2)', [rows[0].id, req.userId]);
      await mkdir(path.dirname(storagePath(req.userId, rows[0].id)), { recursive: true });
      await rename(file.path, storagePath(req.userId, rows[0].id));
      return { documentId, versionId: rows[0].id, version: rows[0].version };
    });
    if (!created) return res.status(404).json({ error: 'That document no longer exists.' });
    res.status(201).json(created);
  } finally {
    await unlink(file.path).catch(() => {});
  }
});

documentsRouter.post('/:id/retry', async (req, res) => {
  if (!UUID.test(req.params.id)) return res.status(404).json({ error: 'Document not found.' });
  const retried = await asUser(req.userId, async (db) => {
    const { rows } = await db.query<{ id: string }>(
      `update document_versions set status = 'queued', error = null
       where id = (select id from document_versions where document_id = $1 order by version desc limit 1) and status = 'failed'
       returning id`,
      [req.params.id],
    );
    if (rows[0]) await db.query('insert into jobs (version_id, user_id) values ($1, $2)', [rows[0].id, req.userId]);
    return Boolean(rows[0]);
  });
  if (!retried) return res.status(409).json({ error: 'Only a failed upload can be retried.' });
  res.status(202).end();
});

documentsRouter.delete('/:id', async (req, res) => {
  if (!UUID.test(req.params.id)) return res.status(404).json({ error: 'Document not found.' });
  const versionIds = await asUser(req.userId, async (db) => {
    const { rows } = await db.query<{ id: string }>('select id from document_versions where document_id = $1', [req.params.id]);
    const { rowCount } = await db.query('delete from documents where id = $1', [req.params.id]);
    return rowCount ? rows.map((r) => r.id) : null;
  });
  if (!versionIds) return res.status(404).json({ error: 'Document not found.' });
  await Promise.all(versionIds.map((id) => rm(storagePath(req.userId, id), { force: true })));
  res.status(204).end();
});

export const filesRouter = Router();

filesRouter.get('/:versionId', async (req, res) => {
  if (!UUID.test(req.params.versionId)) return res.status(404).json({ error: 'File not found.' });
  const version = await asUser(req.userId, async (db) => {
    const { rows } = await db.query<{ filename: string; mime_type: string }>(
      'select filename, mime_type from document_versions where id = $1',
      [req.params.versionId],
    );
    return rows[0];
  });
  if (!version) return res.status(404).json({ error: 'File not found.' });
  const disposition = version.mime_type === 'application/pdf' ? 'inline' : 'attachment';
  res.setHeader('Content-Disposition', `${disposition}; filename*=UTF-8''${encodeURIComponent(version.filename)}`);
  res.setHeader('Content-Type', version.mime_type);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'private, no-store');
  res.sendFile(path.resolve(storagePath(req.userId, req.params.versionId)));
});
