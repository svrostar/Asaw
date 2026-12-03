import crypto from 'node:crypto';
import path from 'node:path';

export interface StoredPasswordHash {
  salt: string;
  hash: string;
}

export interface TokenPayload {
  role: 'admin';
  exp: number;
  nonce: string;
}

export function validateAdminPasswordFormat(
  rawPassword: unknown
): { ok: true; password: string } | { ok: false; error: string } {
  if (typeof rawPassword !== 'string') {
    return { ok: false, error: 'Password wajib diisi.' };
  }
  const password = rawPassword.trim();
  if (!password) {
    return { ok: false, error: 'Password wajib diisi.' };
  }
  if (password.length < 4) {
    return { ok: false, error: 'Password minimal 4 karakter.' };
  }
  if (password.length > 128) {
    return { ok: false, error: 'Password maksimal 128 karakter.' };
  }
  return { ok: true, password };
}

export function hashPassword(password: string): StoredPasswordHash {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return { salt, hash };
}

export function verifyStoredPassword(password: string, stored: StoredPasswordHash | null): boolean {
  if (!stored || !stored.salt || !stored.hash) return false;
  try {
    const expectedBuf = Buffer.from(stored.hash, 'hex');
    const derivedBuf = crypto.scryptSync(password, stored.salt, 64);
    if (expectedBuf.length !== derivedBuf.length) return false;
    return crypto.timingSafeEqual(expectedBuf, derivedBuf);
  } catch {
    return false;
  }
}

export function verifyEnvPasscode(password: string, expectedEnvPasscode: string): boolean {
  const expected = expectedEnvPasscode.trim();
  if (!expected) return false;
  const candidateDigest = crypto.createHash('sha256').update(password).digest();
  const expectedDigest = crypto.createHash('sha256').update(expected).digest();
  return crypto.timingSafeEqual(candidateDigest, expectedDigest);
}

export function signAdminToken(secret: string, ttlMs = 12 * 60 * 60 * 1000): string {
  const payload: TokenPayload = {
    role: 'admin',
    exp: Date.now() + ttlMs,
    nonce: crypto.randomBytes(8).toString('hex'),
  };
  const body = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', secret).update(body).digest('base64url');
  return `${body}.${sig}`;
}

export function verifyAdminToken(token: string | null | undefined, secret: string): boolean {
  if (!token || typeof token !== 'string') return false;
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [body, sig] = parts;
  if (!body || !sig) return false;

  const expectedSig = crypto.createHmac('sha256', secret).update(body).digest('base64url');
  const sigBuf = Buffer.from(sig, 'utf8');
  const expectedBuf = Buffer.from(expectedSig, 'utf8');
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return false;
  }

  try {
    const parsed = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as Partial<TokenPayload>;
    return parsed.role === 'admin' && typeof parsed.exp === 'number' && parsed.exp > Date.now();
  } catch {
    return false;
  }
}

export function resolveSafeDataFile(baseDir: string, fileName: string): string {
  const normalizedBase = path.resolve(baseDir);
  const resolved = path.resolve(normalizedBase, fileName);
  if (!resolved.startsWith(normalizedBase + path.sep)) {
    throw new Error('Invalid data file path');
  }
  return resolved;
}
