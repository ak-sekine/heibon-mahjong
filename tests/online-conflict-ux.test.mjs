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

test('active visible games probe an OPEN socket without blocking actions or readiness', () => {
  assert.match(waitingRoom, /GAME_CONNECTION_PROBE_INTERVAL_MS = 10_000/);
  assert.match(waitingRoom, /GAME_CONNECTION_PROBE_TIMEOUT_MS = 5_000/);
  assert.match(waitingRoom, /!this\.gameActive \|\| this\.gameTerminated \|\| document\.visibilityState === 'hidden'/);
  assert.match(waitingRoom, /this\.pendingAction \|\| this\.pendingGameAction \|\| this\.stateSyncPending \|\| this\.gameStateSyncPending/);
  assert.match(waitingRoom, /socket!\.send\(JSON\.stringify\(\{ type: 'request-game-state' \}\)\)/);
  assert.match(waitingRoom, /game_connection_probe_timeout/);
  assert.match(waitingRoom, /this\.closeSocket\(\);[\s\S]*this\.scheduleReconnect\(\);/);
  assert.doesNotMatch(waitingRoom, /game_connection_probe_sent'[\s\S]{0,300}game-connection-state/);
});

test('probe pending state is cancelled on hide, terminal state, and competing operations', () => {
  assert.match(waitingRoom, /this\.cancelGameConnectionProbe\(\);[\s\S]*document\.visibilityState === 'hidden'/);
  assert.match(waitingRoom, /this\.gameTerminated \|\| message\.type === 'round-ended' \|\| message\.type === 'game-error'[\s\S]*this\.cancelGameConnectionProbe\(\);/);
  assert.match(waitingRoom, /if \(this\.pendingAction \|\| this\.pendingGameAction\) return;\n    this\.cancelGameConnectionProbeForReason\(true\);/);
  assert.match(waitingRoom, /private cancelGameConnectionProbe\(\): void/);
  assert.match(waitingRoom, /private resumeGameConnectionProbe\(\): void/);
  assert.match(waitingRoom, /game_connection_probe_rejected/);
  assert.match(waitingRoom, /ignoreCancelledGameConnectionProbeResponse/);
});
