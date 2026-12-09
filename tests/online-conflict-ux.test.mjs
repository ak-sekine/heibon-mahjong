import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const waitingRoom = readFileSync('src/online/waiting-room.ts', 'utf8');
const japanese = readFileSync('src/i18n/ja.ts', 'utf8');
const english = readFileSync('src/i18n/en.ts', 'utf8');

test('all game conflict codes have user-facing translations and client mappings', () => {
  for (const code of ['stale_revision', 'stale_decision', 'already_responded']) {
    assert.match(waitingRoom, new RegExp(`'${code}'`));
    assert.match(japanese, new RegExp(`errors\\.socket\\.${code}`));
    assert.match(english, new RegExp(`errors\\.socket\\.${code}`));
  }
});

test('room revision conflicts release the pending action and request the latest room state', () => {
  assert.match(waitingRoom, /this\.pendingAction = null;/);
  assert.match(waitingRoom, /this\.clearPendingActionTimer\(\);/);
  assert.match(waitingRoom, /result\.code === 'revision_conflict'/);
  assert.match(waitingRoom, /this\.socket\?\.send\(JSON\.stringify\(\{ type: 'request-state' \}\)\)/);
});

test('game revision and decision conflicts release pending state and resync', () => {
  assert.match(waitingRoom, /code === 'stale_revision' \|\| code === 'stale_decision'/);
  assert.match(waitingRoom, /this\.pendingGameAction = null;/);
  assert.match(waitingRoom, /this\.clearGameActionStateTimer\(\);/);
  assert.match(waitingRoom, /this\.requestGameState\(code\);/);
});
