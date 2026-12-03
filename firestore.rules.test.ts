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
  assert.match(rulesContent, /admin@bracket-turnamen\.local/);
});

test('firestore.rules blocks collection listing on /brackets and enforces strict schema keys', () => {
  assert.match(rulesContent, /allow list:\s*if false;/);
  assert.match(rulesContent, /data\.keys\(\)\.hasAll\(/);
  assert.match(rulesContent, /data\.keys\(\)\.hasOnly\(/);
  assert.match(rulesContent, /affectedKeys\(\)\.hasOnly\(/);
  assert.match(rulesContent, /data\.discordUrl\.matches\('\^\(\|https\?:\/\/\.\+\)\$'\)/);
});
