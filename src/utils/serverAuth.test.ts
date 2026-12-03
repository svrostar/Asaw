import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import {
  hashPassword,
  resolveSafeDataFile,
  signAdminToken,
  validateAdminPasswordFormat,
  verifyAdminToken,
  verifyEnvPasscode,
  verifyStoredPassword,
} from './serverAuth';

test('password format validation rejects empty/short passwords and trims valid input', () => {
  assert.equal(validateAdminPasswordFormat('').ok, false);
  assert.equal(validateAdminPasswordFormat('123').ok, false);
  const okRes = validateAdminPasswordFormat(' svro201 ');
  assert.equal(okRes.ok, true);
  if (okRes.ok) {
    assert.equal(okRes.password, 'svro201');
  }
});

test('scrypt password hashing and verification work securely', () => {
  const stored = hashPassword('svro201');
  assert.equal(verifyStoredPassword('svro201', stored), true);
  assert.equal(verifyStoredPassword('wrongpass', stored), false);
  assert.equal(verifyStoredPassword('svro201', null), false);
});

test('env passcode constant-time comparison validates exact passcode', () => {
  assert.equal(verifyEnvPasscode('svro201', 'svro201'), true);
  assert.equal(verifyEnvPasscode('svro202', 'svro201'), false);
  assert.equal(verifyEnvPasscode('svro201', ''), false);
});

test('admin HMAC bearer tokens verify valid signatures and reject tampered or expired tokens', () => {
  const secret = 'test-signing-secret-32bytes';
  const token = signAdminToken(secret, 60_000);
  assert.equal(verifyAdminToken(token, secret), true);
  assert.equal(verifyAdminToken(token, 'different-secret'), false);
  assert.equal(verifyAdminToken(`${token}x`, secret), false);

  const expired = signAdminToken(secret, -1000);
  assert.equal(verifyAdminToken(expired, secret), false);
});

test('resolveSafeDataFile enforces base directory confinement', () => {
  const base = path.resolve(process.cwd(), 'data');
  const safe = resolveSafeDataFile(base, 'bracket.json');
  assert.equal(safe.startsWith(base + path.sep), true);
  assert.throws(() => resolveSafeDataFile(base, '../.env'));
});
