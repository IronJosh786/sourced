import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { rm } from 'node:fs/promises';
import path from 'node:path';
import { promisify } from 'node:util';
import { Router, type NextFunction, type Request, type Response } from 'express';
import { config } from './config.ts';
import { pool } from './db.ts';

const scryptAsync = promisify(scrypt) as (password: string, salt: Buffer, keylen: number, options: object) => Promise<Buffer>;
const SCRYPT = { N: 2 ** 15, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };
const SESSION_DAYS = 30;
const COOKIE = 'sid';

declare global {
  namespace Express {
    interface Request {
      userId: string;
    }
  }
}

export async function hashPassword(password: string) {
  const salt = randomBytes(16);
  const hash = await scryptAsync(password, salt, 64, SCRYPT);
  return `scrypt$${salt.toString('base64')}$${hash.toString('base64')}`;
}

export async function verifyPassword(password: string, stored: string) {
  const [, salt, hash] = stored.split('$');
  const expected = Buffer.from(hash, 'base64');
  const actual = await scryptAsync(password, Buffer.from(salt, 'base64'), expected.length, SCRYPT);
  return timingSafeEqual(actual, expected);
}

const dummyHash = hashPassword(randomBytes(16).toString('hex'));

function hashToken(token: string) {
  return createHash('sha256').update(token).digest('hex');
}

function readCookie(req: Request, name: string) {
  for (const part of (req.headers.cookie ?? '').split(';')) {
    const [key, ...value] = part.trim().split('=');
    if (key === name) return decodeURIComponent(value.join('='));
  }
  return undefined;
}

async function startSession(res: Response, userId: string) {
  const token = randomBytes(32).toString('base64url');
  await pool.query(
    `insert into sessions (token_hash, user_id, expires_at) values ($1, $2, now() + make_interval(days => $3))`,
    [hashToken(token), userId, SESSION_DAYS],
  );
  res.cookie(COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: config.secureCookies,
    path: '/',
    maxAge: SESSION_DAYS * 24 * 60 * 60 * 1000,
  });
}

export async function requireUser(req: Request, res: Response, next: NextFunction) {
  const token = readCookie(req, COOKIE);
  if (!token) return res.status(401).json({ error: 'Please sign in.' });
  const { rows } = await pool.query<{ user_id: string }>(
    'select user_id from sessions where token_hash = $1 and expires_at > now()',
    [hashToken(token)],
  );
  if (!rows[0]) return res.status(401).json({ error: 'Your session has expired. Please sign in again.' });
  req.userId = rows[0].user_id;
  next();
}

const attempts = new Map<string, { count: number; resetAt: number }>();

function tooManyAttempts(key: string) {
  const now = Date.now();
  const entry = attempts.get(key);
  if (!entry || entry.resetAt < now) {
    attempts.set(key, { count: 1, resetAt: now + 15 * 60 * 1000 });
    return false;
  }
  entry.count += 1;
  return entry.count > 10;
}

function readCredentials(body: unknown) {
  const { email, password } = (body ?? {}) as { email?: unknown; password?: unknown };
  if (typeof email !== 'string' || typeof password !== 'string') return null;
  return { email: email.trim().toLowerCase(), password };
}

export const authRouter = Router();

authRouter.post('/signup', async (req, res) => {
  const credentials = readCredentials(req.body);
  if (!credentials || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(credentials.email) || credentials.email.length > 254) {
    return res.status(400).json({ error: 'Enter a valid email address.' });
  }
  if (credentials.password.length < 8 || credentials.password.length > 200) {
    return res.status(400).json({ error: 'Use a password of at least 8 characters.' });
  }
  if (tooManyAttempts(`signup:${req.ip}`)) {
    return res.status(429).json({ error: 'Too many attempts. Try again in a few minutes.' });
  }
  const passwordHash = await hashPassword(credentials.password);
  const { rows } = await pool.query<{ id: string }>(
    'insert into users (email, password_hash) values ($1, $2) on conflict (email) do nothing returning id',
    [credentials.email, passwordHash],
  );
  if (!rows[0]) return res.status(409).json({ error: 'An account with this email already exists. Sign in instead.' });
  await startSession(res, rows[0].id);
  res.status(201).json({ user: { id: rows[0].id, email: credentials.email } });
});

authRouter.post('/login', async (req, res) => {
  const credentials = readCredentials(req.body);
  if (!credentials) return res.status(400).json({ error: 'Enter your email and password.' });
  if (tooManyAttempts(`login:${req.ip}:${credentials.email}`)) {
    return res.status(429).json({ error: 'Too many attempts. Try again in a few minutes.' });
  }
  const { rows } = await pool.query<{ id: string; password_hash: string }>(
    'select id, password_hash from users where email = $1',
    [credentials.email],
  );
  const valid = await verifyPassword(credentials.password, rows[0]?.password_hash ?? (await dummyHash));
  if (!rows[0] || !valid) return res.status(401).json({ error: 'Email or password is incorrect.' });
  await startSession(res, rows[0].id);
  res.json({ user: { id: rows[0].id, email: credentials.email } });
});

authRouter.post('/logout', async (req, res) => {
  const token = readCookie(req, COOKIE);
  if (token) await pool.query('delete from sessions where token_hash = $1', [hashToken(token)]);
  res.clearCookie(COOKIE, { path: '/' });
  res.status(204).end();
});

authRouter.get('/me', requireUser, async (req, res) => {
  const { rows } = await pool.query('select id, email from users where id = $1', [req.userId]);
  res.json({ user: rows[0] });
});

authRouter.delete('/account', requireUser, async (req, res) => {
  const { password } = (req.body ?? {}) as { password?: unknown };
  const { rows } = await pool.query<{ password_hash: string }>('select password_hash from users where id = $1', [req.userId]);
  if (typeof password !== 'string' || !rows[0] || !(await verifyPassword(password, rows[0].password_hash))) {
    return res.status(401).json({ error: 'Password is incorrect.' });
  }
  await pool.query('delete from users where id = $1', [req.userId]);
  await rm(path.join(config.uploadDir, req.userId), { recursive: true, force: true });
  res.clearCookie(COOKIE, { path: '/' });
  res.status(204).end();
});
