import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ALL_MATCH_KEYS,
  buildDisplayMediaConstraints,
  createSafeSignalId,
  getActiveLiveMatchKeys,
  getMatchPreviewMode,
  getMatchSlotsByKey,
  isValidMatchKey,
  MAX_ICE_CANDIDATES,
  normalizeMatchStream,
  normalizeQualityLabel,
  sanitizeIceCandidates,
  sanitizePreviewImage,
  shouldAutoConnectViewer,
  STREAM_QUALITY_PRESETS,
} from './streamSignaling';

test('ALL_MATCH_KEYS covers all 14 tournament matches including 2 L vs L brackets', () => {
  assert.equal(ALL_MATCH_KEYS.length, 14);
  assert.equal(isValidMatchKey('r12-0'), true);
  assert.equal(isValidMatchKey('ll-0'), true);
  assert.equal(isValidMatchKey('ll-1'), true);
  assert.equal(isValidMatchKey('final-0'), true);
  assert.equal(isValidMatchKey('unknown-9'), false);
});

test('1080p60 preset builds 1920x1080 60fps constraints and bitrate', () => {
  const c = buildDisplayMediaConstraints('1080p60', true);
  const v = c.video as MediaTrackConstraints;
  assert.deepEqual(v.width, { ideal: 1920, max: 1920 });
  assert.deepEqual(v.height, { ideal: 1080, max: 1080 });
  assert.deepEqual(v.frameRate, { ideal: 60, max: 60 });
  assert.equal(c.audio, true);
  assert.equal(STREAM_QUALITY_PRESETS['1080p60'].maxBitrate, 8_000_000);
  assert.equal(normalizeQualityLabel('invalid'), '1080p 60fps');
  assert.equal(normalizeQualityLabel('720p 60fps'), '720p 60fps');
});

test('createSafeSignalId returns Firestore-safe alphanumeric hyphenated IDs', () => {
  const id = createSafeSignalId('viewer');
  assert.match(id, /^[a-zA-Z0-9_-]{10,128}$/);
});

test('sanitizePreviewImage accepts valid bounded base64 image URLs and rejects unsafe schemes', () => {
  const valid = 'data:image/jpeg;base64,/9j/4AAQSkZJRg==';
  assert.equal(sanitizePreviewImage(valid), valid);
  assert.equal(sanitizePreviewImage('javascript:alert(1)'), '');
  assert.equal(sanitizePreviewImage('https://evil.test/x.jpg'), '');
  assert.equal(sanitizePreviewImage('data:image/svg+xml;base64,PHN2Zz4='), '');
});

test('sanitizeIceCandidates bounds candidate list size and string lengths', () => {
  const oversized = Array.from({ length: 45 }, (_, i) => `candidate-${i}`);
  const clean = sanitizeIceCandidates([...oversized, 123, 'x'.repeat(2000)]);
  assert.equal(clean.length, MAX_ICE_CANDIDATES);
});

test('normalizeMatchStream clears previewImage when stream is offline and preserves qualityLabel', () => {
  const offline = normalizeMatchStream('r12-0', {
    isLive: false,
    sessionId: 'sess-1',
    previewImage: 'data:image/jpeg;base64,/9j/4AAQ',
    qualityLabel: '1080p 60fps',
    hostUid: 'uid-1',
  });
  assert.equal(offline.isLive, false);
  assert.equal(offline.previewImage, '');
  assert.equal(offline.qualityLabel, '1080p 60fps');

  const live = normalizeMatchStream('r12-0', {
    isLive: true,
    sessionId: 'sess-1',
    previewImage: 'data:image/jpeg;base64,/9j/4AAQ',
    qualityLabel: '720p 60fps',
    hostUid: 'uid-1',
  });
  assert.equal(live.isLive, true);
  assert.equal(live.previewImage, 'data:image/jpeg;base64,/9j/4AAQ');
  assert.equal(live.qualityLabel, '720p 60fps');
});

test('getMatchPreviewMode hides preview for non-admin when offline and shows live for all when live', () => {
  assert.equal(getMatchPreviewMode(false, false), 'hidden');
  assert.equal(getMatchPreviewMode(false, true), 'admin_share');
  assert.equal(getMatchPreviewMode(true, false), 'live');
  assert.equal(getMatchPreviewMode(true, true), 'live');
});

test('shouldAutoConnectViewer connects only for remote live streams with valid sessionId', () => {
  const live = normalizeMatchStream('r12-0', { isLive: true, sessionId: 'live-123' });
  const offline = normalizeMatchStream('r12-0', { isLive: false, sessionId: 'live-123' });
  const missingSess = normalizeMatchStream('r12-0', { isLive: true, sessionId: '' });

  assert.equal(shouldAutoConnectViewer(live, false), true);
  assert.equal(shouldAutoConnectViewer(live, true), false);
  assert.equal(shouldAutoConnectViewer(offline, false), false);
  assert.equal(shouldAutoConnectViewer(missingSess, false), false);
  assert.equal(shouldAutoConnectViewer(undefined, false), false);
});

test('getMatchSlotsByKey and getActiveLiveMatchKeys return ordered live dock descriptors and empty when none live', () => {
  assert.deepEqual(getMatchSlotsByKey('r12-2'), {
    matchKey: 'r12-2',
    stage: 'r12',
    index: 2,
    slots: [5, 6],
  });
  assert.deepEqual(getMatchSlotsByKey('ll-1'), {
    matchKey: 'll-1',
    stage: 'll',
    index: 1,
    slots: [2, 3],
  });
  assert.equal(getMatchSlotsByKey('bad-key'), null);

  assert.deepEqual(getActiveLiveMatchKeys({}, {}), []);

  const streams = {
    'final-0': normalizeMatchStream('final-0', { isLive: true, sessionId: 's2' }),
    'r12-0': normalizeMatchStream('r12-0', { isLive: false, sessionId: '' }),
    'll-0': normalizeMatchStream('ll-0', { isLive: true, sessionId: 's1' }),
  };
  const active = getActiveLiveMatchKeys(streams, {});
  assert.deepEqual(
    active.map((a) => a.matchKey),
    ['ll-0', 'final-0']
  );
});
