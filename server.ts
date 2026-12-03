import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';
import express, { type NextFunction, type Request, type Response } from 'express';
import { createServer as createViteServer } from 'vite';
import {
  createInitialBracketState,
  normalizeBracketData,
  type BracketData,
} from './src/utils/bracketRules.ts';
import {
  hashPassword,
  resolveSafeDataFile,
  signAdminToken,
  validateAdminPasswordFormat,
  verifyAdminToken,
  verifyEnvPasscode,
  verifyStoredPassword,
  type StoredPasswordHash,
} from './src/utils/serverAuth.ts';

dotenv.config();

const PORT = Number(process.env.PORT) || 3000;
const DATA_DIR = path.resolve(process.cwd(), 'data');
const BRACKET_FILE = resolveSafeDataFile(DATA_DIR, 'bracket.json');
const AUTH_FILE = resolveSafeDataFile(DATA_DIR, 'auth.json');
const SESSION_SECRET = process.env.SESSION_SECRET?.trim() || crypto.randomBytes(32).toString('hex');

interface BracketStore {
  bracket: BracketData;
  updatedAt: string;
}

interface RateBucket {
  count: number;
  resetAt: number;
}

const loginFailures = new Map<string, RateBucket>();
const sseClients = new Set<Response>();

function ensureDataDir(): void {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

function writeJsonAtomic(filePath: string, payload: unknown): void {
  ensureDataDir();
  const tmpPath = `${filePath}.${crypto.randomBytes(6).toString('hex')}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(payload, null, 2), 'utf8');
  fs.renameSync(tmpPath, filePath);
}

function readBracketStore(): BracketStore {
  try {
    if (fs.existsSync(BRACKET_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(BRACKET_FILE, 'utf8')) as Partial<BracketStore>;
      if (parsed && parsed.bracket) {
        return {
          bracket: normalizeBracketData(parsed.bracket),
          updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : new Date().toISOString(),
        };
      }
    }
  } catch (err) {
    console.error('Failed to read bracket store, falling back to default:', err);
  }
  return {
    bracket: createInitialBracketState(),
    updatedAt: new Date().toISOString(),
  };
}

function readStoredPasswordHash(): StoredPasswordHash | null {
  try {
    if (!fs.existsSync(AUTH_FILE)) return null;
    const parsed = JSON.parse(fs.readFileSync(AUTH_FILE, 'utf8')) as Partial<StoredPasswordHash>;
    if (typeof parsed.salt === 'string' && typeof parsed.hash === 'string') {
      return { salt: parsed.salt, hash: parsed.hash };
    }
  } catch {
    // ignore corrupt auth file
  }
  return null;
}

function getEnvPasscode(): string {
  return process.env.ADMIN_PASSCODE?.trim() || '';
}

function getAuthStatus(): 'configured' | 'needs_setup' {
  if (getEnvPasscode()) return 'configured';
  if (readStoredPasswordHash()) return 'configured';
  return 'needs_setup';
}

function extractBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  return header.slice('Bearer '.length).trim();
}

function requireAdmin(req: Request, res: Response, next: NextFunction): void {
  const token = extractBearerToken(req);
  if (!verifyAdminToken(token, SESSION_SECRET)) {
    res.status(401).json({ error: 'Sesi admin tidak valid atau sudah berakhir. Silakan masuk ulang.' });
    return;
  }
  next();
}

function getClientKey(req: Request): string {
  return req.ip || req.socket.remoteAddress || 'unknown';
}

function isRateLimited(key: string): boolean {
  const now = Date.now();
  const entry = loginFailures.get(key);
  if (!entry || entry.resetAt <= now) {
    if (entry) loginFailures.delete(key);
    return false;
  }
  return entry.count >= 15;
}

function recordLoginFailure(key: string): void {
  const now = Date.now();
  const entry = loginFailures.get(key);
  if (!entry || entry.resetAt <= now) {
    loginFailures.set(key, { count: 1, resetAt: now + 5 * 60 * 1000 });
  } else {
    entry.count += 1;
  }
}

function clearLoginFailures(key: string): void {
  loginFailures.delete(key);
}

function broadcastBracket(store: BracketStore): void {
  const payload = JSON.stringify({
    bracket: store.bracket,
    updatedAt: store.updatedAt,
    authStatus: getAuthStatus(),
  });
  for (const client of sseClients) {
    try {
      client.write(`data: ${payload}\n\n`);
    } catch {
      sseClients.delete(client);
    }
  }
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '64kb' }));

  let currentStore = readBracketStore();
  if (!fs.existsSync(BRACKET_FILE)) {
    writeJsonAtomic(BRACKET_FILE, currentStore);
  }

  app.get('/api/bracket', (_req, res) => {
    res.json({
      bracket: currentStore.bracket,
      updatedAt: currentStore.updatedAt,
      authStatus: getAuthStatus(),
    });
  });

  app.get('/api/bracket/stream', (req, res) => {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    const initialPayload = JSON.stringify({
      bracket: currentStore.bracket,
      updatedAt: currentStore.updatedAt,
      authStatus: getAuthStatus(),
    });
    res.write(`data: ${initialPayload}\n\n`);

    sseClients.add(res);
    const heartbeat = setInterval(() => {
      try {
        res.write(': keepalive\n\n');
      } catch {
        clearInterval(heartbeat);
        sseClients.delete(res);
      }
    }, 25_000);

    req.on('close', () => {
      clearInterval(heartbeat);
      sseClients.delete(res);
    });
  });

  app.post('/api/admin/setup', (req, res) => {
    if (getAuthStatus() === 'configured') {
      res.status(409).json({
        error: 'Password admin sudah terkunci. Silakan masuk menggunakan password tersebut.',
      });
      return;
    }

    const validation = validateAdminPasswordFormat(req.body?.password);
    if (!validation.ok) {
      res.status(400).json({ error: validation.error });
      return;
    }

    const hashed = hashPassword(validation.password);
    writeJsonAtomic(AUTH_FILE, hashed);

    const token = signAdminToken(SESSION_SECRET);
    broadcastBracket(currentStore);
    res.status(201).json({
      token,
      authStatus: 'configured',
    });
  });

  app.post('/api/admin/login', (req, res) => {
    const clientKey = getClientKey(req);
    if (isRateLimited(clientKey)) {
      res.status(429).json({
        error: 'Terlalu banyak percobaan password salah. Tunggu sebentar lalu coba lagi.',
      });
      return;
    }

    if (getAuthStatus() === 'needs_setup') {
      res.status(409).json({
        error: 'Password admin belum dikunci. Silakan buat password admin terlebih dahulu.',
        authStatus: 'needs_setup',
      });
      return;
    }

    const validation = validateAdminPasswordFormat(req.body?.password);
    if (!validation.ok) {
      res.status(400).json({ error: validation.error });
      return;
    }

    const envPasscode = getEnvPasscode();
    const isValid = envPasscode
      ? verifyEnvPasscode(validation.password, envPasscode)
      : verifyStoredPassword(validation.password, readStoredPasswordHash());

    if (!isValid) {
      recordLoginFailure(clientKey);
      res.status(401).json({ error: 'Password salah. Silakan coba lagi.' });
      return;
    }

    clearLoginFailures(clientKey);
    const token = signAdminToken(SESSION_SECRET);
    res.json({
      token,
      authStatus: 'configured',
    });
  });

  app.put('/api/bracket', requireAdmin, (req, res) => {
    const rawBracket = req.body?.bracket ?? req.body;
    if (!rawBracket || typeof rawBracket !== 'object' || Array.isArray(rawBracket)) {
      res.status(400).json({ error: 'Data bracket tidak valid.' });
      return;
    }

    const nextBracket = normalizeBracketData(rawBracket);
    currentStore = {
      bracket: nextBracket,
      updatedAt: new Date().toISOString(),
    };
    writeJsonAtomic(BRACKET_FILE, currentStore);
    broadcastBracket(currentStore);

    res.json({
      bracket: currentStore.bracket,
      updatedAt: currentStore.updatedAt,
      authStatus: getAuthStatus(),
    });
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
