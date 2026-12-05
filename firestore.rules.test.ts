import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const rulesContent = fs.readFileSync(new URL('./firestore.rules', import.meta.url), 'utf8');

test('firestore.rules includes global default-deny catch-all and rules_version 2', () => {
  assert.match(rulesContent, /rules_version\s*=\s*'2'/);
  assert.match(rulesContent, /match \/\{document=\*\*\}\s*\{\s*allow read, write: if false;/);
});

test('firestore.rules enforces verified primary admin and scoped password admin', () => {
  assert.match(rulesContent, /request\.auth\.token\.email_verified\s*==\s*true/);
  assert.match(rulesContent, /azkasaluran@gmail\.com/);
  assert.match(rulesContent, /sign_in_provider\s*==\s*'password'/);
  assert.match(rulesContent, /bracket-admin@turnamen12besar\.local/);
});

test('firestore.rules validates 2-match L vs L and immutable one-time adminLock', () => {
  assert.match(rulesContent, /data\.llWinners\.size\(\)\s*==\s*2/);
  assert.match(rulesContent, /s\.ll\.size\(\)\s*==\s*2/);
  assert.match(rulesContent, /match \/config\/\{configId\}/);
  assert.match(rulesContent, /!exists\(\/databases\/\$\(database\)\/documents\/config\/adminLock\)/);
  assert.match(rulesContent, /allow update:\s*if false;/);
  assert.match(rulesContent, /allow delete:\s*if false;/);
});

test('firestore.rules secures matchStreams and enforces Master Gate on WebRTC peers', () => {
  assert.match(rulesContent, /match \/matchStreams\/\{matchKey\}/);
  assert.match(rulesContent, /isValidMatchStream\(incoming\(\), matchKey\)/);
  assert.match(rulesContent, /data\.previewImage\.matches\('\^\(\|data:image\/\(jpeg\|webp\|png\);base64,\[A-Za-z0-9\+\/=\]\+\)\$'\)/);
  assert.match(rulesContent, /data\.qualityLabel in \['1080p 60fps', '720p 60fps', '720p 30fps'\]/);
  assert.match(rulesContent, /match \/peers\/\{viewerId\}/);
  assert.match(rulesContent, /get\(\/databases\/\$\(database\)\/documents\/matchStreams\/\$\(matchKey\)\)\.data\.isLive == true/);
  assert.match(rulesContent, /allow list:\s*if isAdmin\(\);/);
});

test('firestore.rules blocks collection listing on /brackets and enforces strict schema keys', () => {
  assert.match(rulesContent, /allow list:\s*if false;/);
  assert.match(rulesContent, /data\.keys\(\)\.hasAll\(/);
  assert.match(rulesContent, /data\.keys\(\)\.hasOnly\(/);
  assert.match(rulesContent, /affectedKeys\(\)\.hasOnly\(/);
  assert.match(rulesContent, /data\.discordUrl\.matches\('\^\(\|https\?:\/\/\.\+\)\$'\)/);
});
