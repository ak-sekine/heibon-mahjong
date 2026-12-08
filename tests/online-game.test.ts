import assert from 'node:assert/strict';
import { test } from 'node:test';
import { getCallOptions } from '../src/game/calls.ts';
import { discardTileForOnline } from '../src/game/discard.ts';
import { getKanOptions } from '../src/game/kan.ts';
import { getRiichiDiscardOptions } from '../src/game/riichi.ts';
import { canDeclareTsumo, declareTsumo } from '../src/game/tsumo.ts';
import { declareRon, getRonCandidates, markRonPassed } from '../src/game/ron.ts';
import { startMatch, settleRound } from '../src/game/match.ts';
import { fixedRon, fixedRound } from './match-fixture.ts';
import { tileKindKey } from '../src/model/tile.ts';
import type { GameState, PlayerId, PlayerState } from '../src/model/game.ts';
import { isForbiddenDiscard } from '../src/game/melds.ts';
import { ankanGame } from './kan-fixture.ts';
import { callStart } from './calls-fixture.ts';
import { cpuMadeProgress } from './cpu-progress.ts';
import { riichiStart } from './riichi-fixture.ts';
import { childKyuushuGame, parentOpeningKanGame, parentKyuushuGame } from './step13-10-fixture.ts';
import { tsumoGame } from './tsumo-fixture.ts';
import { cpuRiichiStart } from './cpu-riichi-fixture.ts';
import {
  applyOnlineGameAction,
  advanceOnlineCpu,
  startOnlineGame,
  startNextOnlineRound,
  readyForNextOnlineRound,
  transferOnlineSeatToCpu,
  timeoutOnlineDecision,
  hydrateOnlineGame,
  OnlineGameRuleError,
} from '../src/online/game-engine.ts';
import {
  createPlayerGameView,
  type OnlineGameSession,
  type OnlineSeatIdentity,
  type PlayerDecisionWindow,
} from '../src/online/game-view.ts';
import { ronGame, ronStart } from './ron-fixture.ts';
import { renderOnlineWinSummary } from '../src/online/result-content.ts';
import { scoreTierDisplayName } from '../src/rendering/yakuman-display-name.ts';
import { createOnlineActionPanelState } from '../src/online/action-panel-state.ts';
import { DEFAULT_GAME_RULES } from '../src/model/rules.ts';
import { ordinaryTile, redFive } from '../src/model/tile.ts';
import { sortPublicHandForDisplay } from '../src/online/public-hand-order.ts';

const allTiles = (game: GameState) => [
  ...game.liveWall,
  ...game.deadWall,
  ...game.players.flatMap(player => [
    ...player.hand,
    ...(player.drawnTile ? [player.drawnTile] : []),
    ...player.river,
    ...(player.melds ?? []).flatMap(meld => meld.tiles),
  ]),
];

test('Issue 56: online revealed hands use one display order without mutating the public view', () => {
  const mixed = [
    { id: 'pin-4', tile: ordinaryTile({ category: 'suited', suit: 'pin', rank: 4 }) },
    { id: 'man-5-red', tile: redFive('man') },
    { id: 'man-5', tile: ordinaryTile({ category: 'suited', suit: 'man', rank: 5 }) },
    { id: 'honor-east', tile: ordinaryTile({ category: 'honor', honor: 'east' }) },
    { id: 'man-2', tile: ordinaryTile({ category: 'suited', suit: 'man', rank: 2 }) },
    { id: 'pin-4-copy', tile: ordinaryTile({ category: 'suited', suit: 'pin', rank: 4 }) },
  ] as const;
  const original = mixed.map(tile => tile.id);
  const sorted = sortPublicHandForDisplay(mixed);
  assert.deepEqual(sorted.map(tile => tile.id), ['man-2', 'man-5', 'man-5-red', 'pin-4', 'pin-4-copy', 'honor-east']);
  assert.deepEqual(sortPublicHandForDisplay(mixed, { reverse: true }).map(tile => tile.id),
    ['honor-east', 'pin-4-copy', 'pin-4', 'man-5-red', 'man-5', 'man-2']);
  assert.deepEqual(mixed.map(tile => tile.id), original);
  assert.equal(new Set(sorted.map(tile => tile.id)).size, mixed.length);
});

const orderedRandom = () => 0.999999;
function permutationRandom([pickFour, pickThree, pickTwo]: readonly [number, number, number]): () => number {
  const picks = [pickFour, pickThree, pickTwo];
  const sizes = [4, 3, 2];
  let index = 0;
  return () => index < 3 ? (picks[index] + 0.25) / sizes[index++] : 0.999999;
}

function identities(humanSeats: readonly number[]): OnlineGameSession['identities'] {
  return [0, 1, 2, 3].map(seat => ({
    seat: seat as PlayerId,
    name: seat === 0 ? 'Host' : `Player ${seat}`,
    control: humanSeats.includes(seat) ? 'human' as const : 'cpu' as const,
    connected: humanSeats.includes(seat),
  })) as unknown as OnlineGameSession['identities'];
}

function sessionForGame(
  source: GameState,
  humanSeats: readonly number[],
  gameRevision = 1,
  decision: PlayerDecisionWindow | null = null,
): OnlineGameSession {
  const seats = identities(humanSeats);
  const players = source.players.map((player, seat) => ({
    ...player,
    control: seats[seat as PlayerId].control,
  })) as [PlayerState, PlayerState, PlayerState, PlayerState];
  const game = { ...source, players };
  const match = startMatch(game, game.rules ?? 'tonpu');
  return {
    schemaVersion: 1,
    gameRevision,
    match,
    status: match.status,
    identities: seats,
    hostSeat: 0,
    decision,
    declarations: [],
  };
}

function ronDecision(seats: readonly PlayerId[], baseGameRevision: number, openedAt = 1000): PlayerDecisionWindow {
  return {
    windowId: 'a'.repeat(24),
    type: 'ron',
    openedAt,
    expiresAt: openedAt + 30_000,
    baseGameRevision,
    requiredSeats: seats,
    responses: Object.fromEntries(seats.map(seat => [seat, 'pending'])) as Record<PlayerId, 'pending'>,
  };
}

test('online game start fills four seats with secure-wall inventory and 25,000 points', () => {
  for (let humanCount = 1; humanCount <= 4; humanCount++) {
    const session = startOnlineGame(identities([0, 1, 2, 3].slice(0, humanCount)), 0, orderedRandom);
    const game = session.match.game;
    const tiles = allTiles(game);
    assert.equal(session.gameRevision, 1);
    assert.deepEqual(session.declarations, []);
    assert.deepEqual(session.match.points, [25_000, 25_000, 25_000, 25_000]);
    assert.equal(session.match.roundNumber, 1);
    assert.equal(game.dealerId, 0);
    assert.equal(tiles.length, 136);
    assert.equal(new Set(tiles.map(tile => tile.id)).size, 136);
    const counts = new Map<string, number>();
    for (const tile of tiles) counts.set(tileKindKey(tile.tile), (counts.get(tileKindKey(tile.tile)) ?? 0) + 1);
    assert.equal(counts.size, 34);
    assert.ok([...counts.values()].every(count => count === 4));
    assert.deepEqual(game.players.map(player => player.control), [0, 1, 2, 3].map(seat => seat < humanCount ? 'human' : 'cpu'));
    assert.deepEqual(session.identities.map(identity => identity.participantSeat), [0, 1, 2, 3]);
    assert.ok(game.players.every(player => player.hand.length === 13));
    assert.ok(game.players[0].drawnTile);
  }
});

test('online match snapshot and public rules view use the host rules instead of local defaults', () => {
  const selected = { ...DEFAULT_GAME_RULES, matchFormat: 'tonnan' as const, redDora: false, uraDora: false, ippatsu: false, kanDora: false };
  const session = startOnlineGame(identities([0, 1]), 0, orderedRandom, selected);
  assert.deepEqual(session.match.rules, selected);
  assert.deepEqual(session.match.game.rules, selected);
  assert.equal(session.match.game.liveWall.filter(tile => tile.tile.isRed).length +
    session.match.game.deadWall.filter(tile => tile.tile.isRed).length +
    session.match.game.players.flatMap(player => [...player.hand, ...(player.drawnTile ? [player.drawnTile] : [])]).filter(tile => tile.tile.isRed).length, 0);
  const view = createPlayerGameView(session, 0, 'ABC234', new Set());
  assert.deepEqual(view.rules, selected);
  assert.equal(view.format, 'tonnan');
});

test('online start draws all 24 participant orders once and preserves host, reconnect, takeover, and next-round seats', () => {
  const orders = new Set<string>();
  for (let a = 0; a < 4; a++) for (let b = 0; b < 3; b++) for (let c = 0; c < 2; c++) {
    const random = permutationRandom([a, b, c]);
    for (let humanCount = 1; humanCount <= 4; humanCount++) {
      const participantSeats = [0, 1, 2, 3].slice(0, humanCount);
      const session = startOnlineGame(identities(participantSeats), 0, permutationRandom([a, b, c]));
      const assignment = session.identities.map(identity => identity.participantSeat);
      assert.deepEqual(assignment, startOnlineGame(identities(participantSeats), 0, permutationRandom([a, b, c])).identities
        .map(identity => identity.participantSeat));
      assert.equal(new Set(assignment).size, 4);
      assert.deepEqual(session.match.game.players.map(player => player.control), session.identities.map(identity => identity.control));
      assert.equal(session.match.game.dealerId, 0);
      assert.equal(session.identities.filter(identity => identity.control === 'human').length, humanCount);
      const host = session.identities.find(identity => identity.participantSeat === 0)!;
      const guest = session.identities.find(identity => identity.participantSeat === 1);
      assert.equal(createPlayerGameView(session, host.seat, 'A2CDEF', new Set([0, 1, 2, 3])).self.isHost, true);
      if (guest) assert.equal(createPlayerGameView(session, guest.seat, 'A2CDEF', new Set([0, 1, 2, 3])).self.isHost, false);
      orders.add(assignment.join(','));

      const persisted = hydrateOnlineGame(JSON.stringify(session))!;
      assert.equal(persisted.identities.find(identity => identity.participantSeat === 0)?.seat, host.seat);
      const endedMatch = settleRound({ ...persisted.match, game: fixedRound(0, []) });
      const ended = { ...persisted, match: endedMatch, status: endedMatch.status };
      const next = startNextOnlineRound(ended, orderedRandom);
      assert.deepEqual(next.identities, persisted.identities);
      assert.equal(next.match.game.players[host.seat].control, 'human');
      const takeover = transferOnlineSeatToCpu(next, 0, 1);
      assert.equal(takeover.identities.find(identity => identity.participantSeat === 0)?.seat, host.seat);
      assert.equal(takeover.match.game.players[host.seat].control, 'cpu');
      assert.equal(takeover.hostSeat, 1);
      const takeoverCpuNames = takeover.identities.filter(identity => identity.control === 'cpu')
        .sort((first, second) => (first.participantSeat ?? first.seat) - (second.participantSeat ?? second.seat))
        .map(identity => identity.name);
      assert.deepEqual(takeoverCpuNames,
        Array.from({ length: 5 - humanCount }, (_, index) => `CPU${index + 1}`));
    }
  }
  assert.equal(orders.size, 24);
});

test('every player view allowlists only that viewer hand, with no wall or CPU decision internals', () => {
  const base = startOnlineGame(identities([0, 1]), 0, orderedRandom);
  const players = [...base.match.game.players] as [PlayerState, PlayerState, PlayerState, PlayerState];
  for (const seat of [0, 1, 2, 3] as const) {
    const old = players[seat].hand[0];
    const sentinel = {
      ...old,
      id: `SECRET_PHYSICAL_TILE_ID_SEAT_${seat}`,
      tile: { ...old.tile, secretKind: `SECRET_TILE_KIND_SEAT_${seat}` },
    } as unknown as typeof old;
    players[seat] = { ...players[seat], hand: [sentinel, ...players[seat].hand.slice(1)] };
  }
  const session = { ...base, match: { ...base.match, game: { ...base.match.game, players } } };

  for (const viewer of [0, 1, 2, 3] as const) {
    const view = createPlayerGameView(session, viewer, 'A2CDEF', new Set([0, 1]));
    const wire = JSON.stringify({ type: 'game-state', view });
    assert.deepEqual(view.declarations, []);
    assert.equal(view.pendingDiscard, null);
    assert.equal(view.self.seat, viewer);
    assert.equal(view.seats[viewer].hand?.length, 13);
    assert.equal('drawnTile' in view.seats[viewer], true);
    assert.equal(Boolean(view.seats[viewer].drawnTile), viewer === 0);
    assert.equal('liveWall' in view, false);
    assert.equal('deadWall' in view, false);
    assert.equal('match' in view, false);
    assert.equal('cpuDecision' in view, false);
    assert.equal('waitingTileKinds' in view, false);
    assert.equal('callOptions' in view.seats[0], false);
    for (const seat of view.seats) {
      if (seat.seat === viewer) continue;
      assert.equal('hand' in seat, false);
      assert.equal('drawnTile' in seat, false);
      assert.equal('riichiOptions' in seat, false);
      assert.equal('ronCandidates' in seat, false);
    }
    for (const seat of [0, 1, 2, 3] as const) {
      const privateToViewer = viewer === seat;
      assert.equal(wire.includes(`SECRET_PHYSICAL_TILE_ID_SEAT_${seat}`), privateToViewer,
        `seat ${seat}'s physical tile ID crossed viewer ${viewer}'s view boundary`);
      assert.equal(wire.includes(`SECRET_TILE_KIND_SEAT_${seat}`), privateToViewer,
        `seat ${seat}'s tile kind crossed viewer ${viewer}'s view boundary`);
    }
  }
});

test('online views keep the exact pending discard highlighted for every viewer until the decision window closes', () => {
  const game = ronGame(3, [0, 2]);
  const ron = ronDecision([0, 2], 30);
  const pendingRon = sessionForGame(game, [0, 2], 30, ron);
  const target = game.players[3].river.at(-1)!;

  for (const viewer of [0, 1, 2, 3] as const) {
    const view = createPlayerGameView(pendingRon, viewer, 'A2CDEF', new Set([0, 2]));
    assert.deepEqual(view.pendingDiscard, { seat: 3, riverIndex: 0 });
    assert.equal(view.seats[3].river[view.pendingDiscard!.riverIndex].id, target.id);
  }

  const oneAnswered = {
    ...pendingRon,
    decision: { ...ron, responses: { ...ron.responses, 0: 'yes' as const } },
  };
  assert.deepEqual(createPlayerGameView(oneAnswered, 1, 'A2CDEF', new Set([0, 2])).pendingDiscard,
    { seat: 3, riverIndex: 0 }, 'a viewer who is not responding still sees the shared decision target');

  const callGame = { ...game, phase: 'awaiting-call' as const };
  const call: PlayerDecisionWindow = {
    ...ron,
    type: 'call',
    responses: { 0: 'pending', 2: 'pending' },
  };
  const pendingCall = sessionForGame(callGame, [0, 2], 31, call);
  assert.deepEqual(createPlayerGameView(pendingCall, 1, 'A2CDEF', new Set([0, 2])).pendingDiscard,
    { seat: 3, riverIndex: 0 });

  const closedWindow = { ...pendingRon, decision: null };
  assert.equal(createPlayerGameView(closedWindow, 1, 'A2CDEF', new Set([0, 2])).pendingDiscard, null);
});

test('online round results include only the public scoring and winning-hand details', () => {
  const game = declareTsumo(tsumoGame(), 0);
  const session = sessionForGame(game, [0]);
  const view = createPlayerGameView(session, 1, 'A2CDEF', new Set([0]));
  const result = view.result;
  assert.ok(result);
  assert.equal(result.reason, 'tsumo');
  assert.equal(result.winners.length, 1);
  const winner = result.winners[0];
  const details = game.winResult;
  assert.ok(details && details.winMethod === 'tsumo');
  assert.equal(winner.winnerId, details.winnerId);
  assert.equal(winner.totalPoints, details.totalPoints);
  assert.equal(winner.yakuHan, details.yakuHan);
  assert.equal(winner.han, details.totalHanIncludingDora);
  assert.equal(winner.fu, details.fu);
  assert.equal(winner.rawFu, details.rawFu);
  assert.equal(winner.scoreTier, details.scoreTier);
  assert.deepEqual(winner.doraCounts, {
    normal: details.doraCount,
    ura: details.uraDoraCount,
    red: details.redDoraCount,
  });
  assert.equal(view.seats[winner.winnerId].revealedHand?.some(tile => tile.id === winner.winningTile.id), true);
  assert.equal('liveWall' in view, false);
  assert.equal('deadWall' in view, false);
  assert.equal('analysis' in winner, false);
  assert.equal('candidate' in winner, false);
});

test('online ron and tsumo summaries use Japanese yaku names and omit round and payment details', () => {
  class Node {
    textContent = '';
    className = '';
    hidden = true;
    children: Node[] = [];
    append(...children: Node[]) { this.children.push(...children); }
  }
  const original = globalThis.document;
  globalThis.document = { createElement: () => new Node() } as unknown as Document;
  try {
    const scenarios = [
      { method: 'tsumo', game: declareTsumo(tsumoGame(), 0) },
      { method: 'ron', game: declareRon(ronGame(1, [0]), 0) },
    ] as const;
    for (const { method, game } of scenarios) {
      const session = sessionForGame(game, [0]);
      const view = createPlayerGameView(session, 1, 'A2CDEF', new Set([0]));
      const winner = view.result!.winners[0];
      const resultName = 'CPU1';
      const resultView = { ...view, seats: view.seats.map(seat => seat.seat === winner.winnerId
        ? { ...seat, control: 'cpu' as const, name: 'CPU identity name' } : seat) };
      const summary = new Node();
      assert.equal(renderOnlineWinSummary(summary as unknown as HTMLElement, resultView), true);
      assert.equal(summary.hidden, false);
      assert.equal(summary.children.length, 1);
      const section = summary.children[0];
      assert.equal(section.children.length, 2);
      const resultLine = section.children[0];
      assert.equal(resultLine.className, 'round-summary-winner');
      const tierName = scoreTierDisplayName(winner.scoreTier, winner.yakumanCount);
      const scoreLabel = winner.yakumanCount > 0 || winner.scoreTier === 'kazoe-yakuman' ? tierName
        : winner.scoreTier === 'normal' ? `${winner.han}翻${winner.fu === null ? '' : ` ${winner.fu}符`}`
          : `${winner.han}翻 ${tierName}`;
      assert.equal(resultLine.children.map(node => node.textContent).join(''),
        `${resultName} ${method === 'tsumo' ? 'ツモ' : 'ロン'}・${scoreLabel}・${winner.totalPoints.toLocaleString('ja-JP')}点`);
      const yakuLine = section.children[1];
      assert.equal(yakuLine.className, 'round-summary-yaku');
      const yaku = winner.yaku.map(yaku => ({
        riichi: '立直', 'menzen-tsumo': '門前清自摸和', pinfu: '平和', tanyao: '断么九',
        'yakuhai-white': '役牌：白', 'yakuhai-green': '役牌：發', 'yakuhai-red': '役牌：中',
      } as Record<string, string>)[yaku.id] ?? yaku.id).join('・');
      const doraCount = winner.doraCounts.normal + winner.doraCounts.ura + winner.doraCounts.red;
      assert.equal(yakuLine.textContent, `${yaku}${doraCount > 0 ? `・ドラ${doraCount}` : ''}`);
      assert.ok(!section.children.some(node => /東\d局|本場|支払|点数：|増減/.test(node.textContent)));
      assert.ok(yakuLine.textContent !== winner.yaku.map(yaku => yaku.id).join('・'));
    }
  } finally { globalThis.document = original; }
});

test('online action status uses the stable name stored for a shuffled CPU seat', () => {
  const session = startOnlineGame(identities([0]), 0, orderedRandom);
  const view = createPlayerGameView(session, 0, 'A2CDEF', new Set([0]));
  const cpu = view.seats.find(seat => seat.control === 'cpu' && seat.seat === 3)!;
  const name = 'Participant CPU name';
  const renamed = {
    ...view,
    turnPlayerId: cpu.seat,
    seats: view.seats.map(seat => seat.seat === cpu.seat ? { ...seat, name } : seat),
  };
  const panel = createOnlineActionPanelState(renamed, null, false, false, false, null);
  assert.equal(panel.actionStatus, `${name}の手番です。`);
});

test('an exhaustive draw never exposes another human hand without a declaration', () => {
  const base = startOnlineGame(identities([0, 1]), 0, orderedRandom);
  const players = [...base.match.game.players] as [PlayerState, PlayerState, PlayerState, PlayerState];
  for (const seat of [1, 2] as const) {
    const old = players[seat].hand[0];
    players[seat] = {
      ...players[seat],
      hand: [{
        ...old,
        id: `DRAW_SECRET_PHYSICAL_TILE_ID_SEAT_${seat}`,
        tile: { ...old.tile, secretKind: `DRAW_SECRET_TILE_KIND_SEAT_${seat}` },
      } as unknown as typeof old, ...players[seat].hand.slice(1)],
    };
  }
  const settlement = {
    reason: 'draw', roundNumber: 1, dealerId: 0, honba: 0,
    before: [25_000, 25_000, 25_000, 25_000], payments: [], deposits: null,
    tenpai: [false, true, true, false], deltas: [0, 0, 0, 0],
    after: [25_000, 25_000, 25_000, 25_000],
    next: { roundNumber: 2, dealerId: 1, honba: 1 }, matchEnded: false,
  } as const;
  const session: OnlineGameSession = {
    ...base,
    status: 'round-ended',
    match: {
      ...base.match,
      status: 'round-ended',
      lastSettlement: settlement,
      game: { ...base.match.game, players, phase: 'wall-exhausted' },
    },
  };

  for (const viewer of [0, 1, 2, 3] as const) {
    const wire = JSON.stringify(createPlayerGameView(session, viewer, 'DRAW01', new Set([0, 1])));
    assert.equal(wire.includes('DRAW_SECRET_PHYSICAL_TILE_ID_SEAT_1'), viewer === 1,
      `human seat 1's undeclared tenpai hand leaked to viewer ${viewer}`);
    assert.equal(wire.includes('DRAW_SECRET_TILE_KIND_SEAT_1'), viewer === 1,
      `human seat 1's undeclared tenpai tile kind leaked to viewer ${viewer}`);
    assert.equal(wire.includes('DRAW_SECRET_PHYSICAL_TILE_ID_SEAT_2'), true,
      'the existing CPU tenpai hand reveal was not preserved');
  }
});

test('server action reducer rejects wrong turns, opponent tile IDs, and stale revisions without mutation', () => {
  const session = startOnlineGame(identities([0, 1, 2, 3]), 0, orderedRandom);
  const connected = new Set<PlayerId>([0, 1, 2, 3]);
  const otherHandId = session.match.game.players[1].hand[0].id;
  const snapshot = structuredClone(session);

  assert.throws(() => applyOnlineGameAction(session, 1, {
    type: 'discard', requestId: 'wrong-turn', expectedGameRevision: 1, tileId: session.match.game.players[1].hand[0].id,
  }, connected), error => error instanceof OnlineGameRuleError && error.code === 'not_your_turn');
  assert.throws(() => applyOnlineGameAction(session, 0, {
    type: 'discard', requestId: 'other-hand', expectedGameRevision: 1, tileId: otherHandId,
  }, connected), RangeError);
  assert.deepEqual(session, snapshot);

  const legal = session.match.game.players[0].hand[0].id;
  const accepted = applyOnlineGameAction(session, 0, {
    type: 'discard', requestId: 'legal-discard', expectedGameRevision: 1, tileId: legal,
  }, connected, 10_000);
  assert.equal(accepted.gameRevision, 2);
  assert.equal(accepted.match.game.players[0].river.at(-1)?.id, legal);
  assert.throws(() => applyOnlineGameAction(accepted, 0, {
    type: 'discard', requestId: 'old-revision', expectedGameRevision: 1, tileId: legal,
  }, connected), error => error instanceof OnlineGameRuleError && error.code === 'stale_revision');
});

test('online action reducer validates riichi, tsumo, kan, kyuushu, and starts the next round', async () => {
  const connected = new Set<PlayerId>([0]);
  const riichiGame = riichiStart();
  const riichiSession = sessionForGame(riichiGame, [0]);
  const riichiOption = getRiichiDiscardOptions(riichiGame, 0, 25_000)[0];
  assert.ok(riichiOption);
  const riichi = applyOnlineGameAction(riichiSession, 0, {
    type: 'declare-riichi', requestId: 'online-riichi', expectedGameRevision: 1, tileId: riichiOption.tileId,
  }, connected, 1000);
  assert.equal(riichi.match.points[0], 24_000);
  assert.equal(riichi.match.depositSticks, 1);
  assert.ok(riichi.match.game.players[0].riichi);
  assert.equal(riichi.match.game.pendingRiichi, null);
  assert.deepEqual(riichi.declarations, [{ id: 1, roundNumber: 1, dealerId: 0, honba: 0, seat: 0, kind: 'riichi', occurredAt: 1000 }]);
  for (const viewer of [0, 1, 2, 3] as const) {
    assert.deepEqual(createPlayerGameView(riichi, viewer, 'A2CDEF', new Set([0])).declarations, riichi.declarations);
  }

  const kanGame = ankanGame();
  const kanSession = sessionForGame(kanGame, [0]);
  const kanOption = getKanOptions(kanGame, 0)[0];
  assert.ok(kanOption);
  const kan = applyOnlineGameAction(kanSession, 0, {
    type: 'declare-kan', requestId: 'online-kan', expectedGameRevision: 1, optionId: kanOption.id,
  }, connected, 2000);
  assert.equal(kan.match.game.kanCount, 1);
  assert.equal(kan.match.game.players[0].drawnTileSource, 'rinshan');
  assert.equal(kan.match.game.players[0].melds?.[0].type, 'ankan');
  assert.deepEqual(kan.declarations, [{ id: 1, roundNumber: 1, dealerId: 0, honba: 0, seat: 0, kind: 'kan', occurredAt: 2000 }]);

  const kyuushuGame = parentKyuushuGame(9);
  const kyuushu = applyOnlineGameAction(sessionForGame(kyuushuGame, [0]), 0, {
    type: 'declare-kyuushu-kyuuhai', requestId: 'online-kyuushu', expectedGameRevision: 1,
  }, connected, 3000);
  assert.equal(kyuushu.status, 'round-ended');
  assert.equal(kyuushu.match.lastSettlement?.reason, 'kyuushu-kyuuhai');
  assert.equal(kyuushu.match.game.abortiveDrawPlayerId, 0);
  const concealedBefore = createPlayerGameView(sessionForGame(kyuushuGame, [0]), 1, 'A2CDEF', new Set([0]));
  assert.equal(concealedBefore.seats[0].revealedHand, undefined);
  const declarerTileIds = [...kyuushuGame.players[0].hand, kyuushuGame.players[0].drawnTile!].map(tile => tile.id);
  assert.ok(declarerTileIds.every(id => !JSON.stringify(concealedBefore).includes(id)));
  for (const viewer of [0, 1, 2, 3] as const) {
    const publicView = createPlayerGameView(kyuushu, viewer, 'A2CDEF', new Set([0]));
    assert.equal(publicView.result?.abortiveDrawPlayerId, 0);
    assert.deepEqual(publicView.seats[0].revealedHand?.map(tile => tile.id).sort(),
      [...kyuushuGame.players[0].hand, kyuushuGame.players[0].drawnTile!].map(tile => tile.id).sort());
    assert.equal(publicView.seats[0].revealedHand?.length, 14);
    assert.deepEqual(publicView.seats.slice(1).map(seat => seat.revealedHand), [undefined, undefined, undefined]);
  }
  const restoredKyuushu = hydrateOnlineGame(JSON.stringify(kyuushu));
  assert.ok(restoredKyuushu);
  assert.deepEqual(createPlayerGameView(restoredKyuushu, 3, 'A2CDEF', new Set()).seats[0].revealedHand?.map(tile => tile.id).sort(),
    declarerTileIds.sort());
  const nextKyuushu = startNextOnlineRound(kyuushu, () => 0.25);
  assert.equal(createPlayerGameView(nextKyuushu, 1, 'A2CDEF', connected).seats[0].revealedHand, undefined);
  const cpuKyuushu = await advanceOnlineCpu(sessionForGame(childKyuushuGame(9), [0]), 3500);
  assert.equal(cpuKyuushu.match.game.abortiveDrawPlayerId, 1);
  assert.equal(createPlayerGameView(cpuKyuushu, 2, 'A2CDEF', connected).seats[1].revealedHand?.length, 14);

  const tsumoGameState = tsumoGame();
  assert.equal(canDeclareTsumo(tsumoGameState, 0), true);
  const tsumo = applyOnlineGameAction(sessionForGame(tsumoGameState, [0]), 0, {
    type: 'declare-tsumo', requestId: 'online-tsumo', expectedGameRevision: 1,
  }, connected, 4000);
  assert.equal(tsumo.status, 'round-ended');
  assert.equal(tsumo.match.lastSettlement?.reason, 'tsumo');
  const next = startNextOnlineRound(tsumo, () => 0.25);
  assert.equal(next.status, 'playing');
  assert.equal(next.match.roundNumber, tsumo.match.lastSettlement?.next?.roundNumber);
  assert.equal(next.gameRevision, tsumo.gameRevision + 1);
  assert.deepEqual(next.match.points, tsumo.match.points);
});

test('online dealer opening kan options come from server legality and forged choices are rejected', () => {
  const game = parentOpeningKanGame(true);
  const options = getKanOptions(game, 0);
  assert.equal(options.length, 2);
  const session = sessionForGame(game, [0]);
  const snapshot = structuredClone(session);
  const view = createPlayerGameView(session, 0, 'A2CDEF', new Set([0]));
  assert.deepEqual(view.self.kanOptions.map(option => option.id), options.map(option => option.id));
  const panel = createOnlineActionPanelState(view, null, false, false, false, null);
  assert.equal(panel.buttons['kan-toggle'].visible, true);
  assert.equal(panel.buttons.discard.visible, true);
  assert.equal(panel.kanGroup.options.length, 2);

  assert.throws(() => applyOnlineGameAction(session, 0, {
    type: 'declare-kan', requestId: 'forged-opening-kan', expectedGameRevision: 1, optionId: 'ankan:forged',
  }, new Set<PlayerId>([0]), 4000), RangeError);
  assert.deepEqual(session, snapshot);

  const accepted = applyOnlineGameAction(session, 0, {
    type: 'declare-kan', requestId: 'legal-opening-kan', expectedGameRevision: 1, optionId: options[1].id,
  }, new Set<PlayerId>([0]), 5000);
  assert.equal(accepted.match.game.kanCount, 1);
  assert.equal(accepted.match.game.players[0].melds?.[0].type, 'ankan');
  assert.equal(accepted.match.game.players[0].drawnTileSource, 'rinshan');
});

test('CPU progress survives a discard called for pon', async () => {
  // The complete 136-tile wall is dealt with fixed hands and draws: seat 1
  // declares riichi by discarding east, and seat 2 has an east pair.
  const game = callStart(0, {
    1: ['123m', '456p', '789s', '22p', '46m'],
    2: ['11z', '123p', '456s', '789m', '34s'],
  }, 'white', ['east']);
  const initial = sessionForGame(game, [0, 3], 10);
  const afterHuman = applyOnlineGameAction(initial, 0, {
    type: 'discard', requestId: 'pon-progress-human', expectedGameRevision: 10,
    tileId: game.players[0].drawnTile!.id,
  }, new Set<PlayerId>([0, 3]), 1000);
  assert.equal(afterHuman.gameRevision, 11);
  assert.equal(afterHuman.match.game.phase, 'awaiting-draw');
  assert.equal(afterHuman.match.game.turnPlayerId, 1);
  assert.equal(cpuMadeProgress(initial, afterHuman), false);
  assert.equal(cpuMadeProgress(afterHuman, afterHuman), false);

  const drawn = await advanceOnlineCpu(afterHuman, 1001);
  assert.equal(drawn.gameRevision, 12);
  assert.equal(drawn.match.game.phase, 'awaiting-discard');
  assert.equal(drawn.match.game.turnPlayerId, 1);
  const called = await advanceOnlineCpu(drawn, 1002);
  const cpuDiscard = called.match.game.players[1].discardHistory!;
  const pon = called.match.game.players[2].melds?.[0];
  assert.equal(called.gameRevision, 13);
  assert.equal(cpuDiscard.length, 1);
  assert.equal(tileKindKey(cpuDiscard[0].tile), 'east');
  assert.equal(pon?.type, 'pon');
  assert.equal(pon?.fromPlayerId, 1);
  assert.equal(pon?.calledTileId, cpuDiscard[0].id);
  assert.equal(called.match.game.players[1].river.length, 0);
  assert.equal(called.match.game.phase, 'awaiting-discard');
  assert.equal(called.match.game.turnPlayerId, 2);
  assert.equal(cpuMadeProgress(afterHuman, called), true);

  const afterPonDiscard = await advanceOnlineCpu(called, 1003);
  assert.equal(afterPonDiscard.gameRevision, 14);
  assert.equal(afterPonDiscard.match.game.players[2].discardHistory?.length, 1);
  assert.equal(afterPonDiscard.match.game.phase, 'awaiting-draw');
  assert.equal(afterPonDiscard.match.game.turnPlayerId, 3);
  const humanTurn = await advanceOnlineCpu(afterPonDiscard, 1004);
  assert.equal(humanTurn.gameRevision, 15);
  assert.equal(humanTurn.status, 'playing');
  assert.equal(humanTurn.decision, null);
  assert.equal(humanTurn.match.game.phase, 'awaiting-discard');
  assert.equal(humanTurn.match.game.turnPlayerId, 3);
  assert.equal(humanTurn.match.game.players[3].control, 'human');
  assert.equal(cpuMadeProgress(afterHuman, humanTurn), true);
});

test('online CPU riichi settles before the next draw and advances the revision', async () => {
  const groups = ['123m', '456p', '789s', '22p', '46m'];
  const base = sessionForGame(cpuRiichiStart(2, [], 'north', groups), [0]);
  const game = base.match.game;
  const declarationTileId = getRiichiDiscardOptions(game, 2, 25_000)[0].tileId;
  const discarded = discardTileForOnline(game, 2, declarationTileId);
  const pendingGame = {
    ...discarded,
    phase: 'awaiting-draw' as const,
    turnPlayerId: 3 as PlayerId,
    ronWindow: null,
    pendingRiichi: { playerId: 2 as PlayerId, declarationTileId, doubleRiichi: false },
  };
  const pendingMatch = { ...base.match, game: pendingGame };
  const pending = { ...base, gameRevision: 5, match: pendingMatch, status: 'playing' as const };
  const settled = await advanceOnlineCpu(pending, 6000);

  assert.equal(settled.gameRevision, pending.gameRevision + 1);
  assert.equal(settled.match.game.pendingRiichi, null);
  assert.equal(settled.match.game.players[2].riichi?.declarationTileId, declarationTileId);
  assert.equal(settled.match.points[2], 24_000);
  assert.equal(settled.match.depositSticks, 1);
  assert.equal(settled.match.points.reduce((sum, points) => sum + points, 0) + settled.match.depositSticks * 1000, 100_000);
  const nextCpuTurn = await advanceOnlineCpu(settled, 6001);
  assert.ok(nextCpuTurn.gameRevision > settled.gameRevision);
});

test('online Worker applies the configured beginner policy while standard retains legal narrow-wait riichi', async () => {
  const makeSession = (cpuDifficulty: 'beginner' | 'standard') => {
    const source = cpuRiichiStart(1, [], 'north', ['123m', '123p', '123s', '22z', '45m']);
    const game = { ...source, rules: { ...DEFAULT_GAME_RULES, cpuDifficulty } };
    return sessionForGame(game, [0]);
  };
  const standard = await advanceOnlineCpu(makeSession('standard'), 7100, 20);
  const beginner = await advanceOnlineCpu(makeSession('beginner'), 7200, 20);
  assert.equal(standard.match.game.players[1].riichi?.declarationTileId, 'north-3');
  assert.equal(beginner.match.game.pendingRiichi, null);
  assert.equal(beginner.match.game.players[1].discardHistory?.length, 1);
  assert.ok(beginner.match.game.players[1].river.some(tile => tile.id === beginner.match.game.players[1].discardHistory![0].id));
});

test('all ron candidates are collected, multiple ron resolves together, and only a passer becomes furiten', () => {
  const game = ronGame(1, [0, 2]);
  const connected = new Set<PlayerId>([0, 2]);
  const opened = ronDecision([0, 2], 9);
  const session = sessionForGame(game, [0, 2], 9, opened);
  const ron0 = applyOnlineGameAction(session, 0, {
    type: 'declare-ron', requestId: 'ron-seat-0', expectedGameRevision: 9, windowId: opened.windowId,
  }, connected, 20_000);
  assert.equal(ron0.status, 'playing');
  assert.equal(ron0.match.game.phase, 'awaiting-ron');
  assert.deepEqual(ron0.decision?.responses, { 0: 'yes', 2: 'pending' });
  assert.throws(() => applyOnlineGameAction(ron0, 0, {
    type: 'pass-ron', requestId: 'double-answer', expectedGameRevision: 9, windowId: opened.windowId,
  }, connected, 20_000), error => error instanceof OnlineGameRuleError && error.code === 'already_responded');
  const bothRon = applyOnlineGameAction(ron0, 2, {
    type: 'declare-ron', requestId: 'ron-seat-2', expectedGameRevision: 9, windowId: opened.windowId,
  }, connected, 20_001);
  assert.equal(bothRon.status, 'round-ended');
  assert.deepEqual(bothRon.match.game.winResult?.winMethod === 'ron'
    ? bothRon.match.game.winResult.winners.map(winner => winner.winnerId).sort() : [], [0, 2]);
  assert.deepEqual(bothRon.declarations.map(event => [event.seat, event.kind]).sort((a, b) => a[0] - b[0]), [[0, 'ron'], [2, 'ron']]);
  assert.ok(bothRon.declarations.every(event => event.occurredAt === 20_001));
  assert.equal(bothRon.match.lastSettlement?.reason, 'ron');
  assert.equal(bothRon.match.points.reduce((sum, points) => sum + points, 0) + bothRon.match.depositSticks * 1000, 100_000);

  const passSession = sessionForGame(game, [0, 2], 12, ronDecision([0, 2], 12));
  const passThenRon = applyOnlineGameAction(passSession, 0, {
    type: 'pass-ron', requestId: 'pass-seat-0', expectedGameRevision: 12, windowId: opened.windowId,
  }, connected, 20_000);
  const oneRon = applyOnlineGameAction(passThenRon, 2, {
    type: 'declare-ron', requestId: 'ron-only-seat-2', expectedGameRevision: 12, windowId: opened.windowId,
  }, connected, 20_001);
  assert.deepEqual(oneRon.match.game.winResult?.winMethod === 'ron'
    ? oneRon.match.game.winResult.winners.map(winner => winner.winnerId) : [], [2]);
  assert.deepEqual(oneRon.declarations.map(event => [event.seat, event.kind]), [[2, 'ron']]);
  assert.equal(oneRon.match.game.players[0].temporaryFuriten, true);
  assert.equal(oneRon.match.game.players[2].temporaryFuriten, false);
});

test('Issue #38: Worker recomputes Renhou and fixed mangan from its confirmed room rules', () => {
  const rules = { ...DEFAULT_GAME_RULES, renhou: 'mangan' as const };
  const start = { ...ronStart(1, [0], [['123m', '456m', '789p', '456s', '2p']], 'pin-2', false, 'pin-1'), rules };
  const game = discardTileForOnline(start, 1, start.players[1].drawnTile!.id);
  const decision = ronDecision([0], 1);
  const waiting = sessionForGame(game, [0], 1, decision);
  const forged = { type: 'declare-ron', requestId: 'issue38-renhou', expectedGameRevision: 1,
    windowId: decision.windowId, yakuHan: 99, totalPoints: 999_999 } as unknown as Parameters<typeof applyOnlineGameAction>[2];
  const ended = applyOnlineGameAction(waiting, 0, forged, new Set<PlayerId>([0]), 2000);
  assert.equal(ended.status, 'round-ended');
  assert.equal(ended.match.lastSettlement?.reason, 'ron');
  const view = createPlayerGameView(ended, 0, 'ABC234', new Set([0]));
  const winner = view.result!.winners[0];
  assert.equal(winner.totalPoints, 8000);
  assert.equal(winner.scoreTier, 'mangan');
  assert.equal(winner.han, 0);
  assert.deepEqual(winner.yaku.map(yaku => [yaku.id, yaku.han]), [['renhou', 0]]);
  assert.deepEqual(view.rules, rules);
});

test('Issue #38: mixed human/CPU Renhou candidates survive pass and timeout decisions', () => {
  const rules = { ...DEFAULT_GAME_RULES, renhou: 'mangan' as const };
  const hands = [
    ['123m', '456m', '789p', '456s', '2p'],
    ['123m', '456m', '789s', '34p', '22s'],
  ];
  const start = { ...ronStart(1, [0, 2], hands, 'pin-2', false, 'pin-7'), rules };
  const game = discardTileForOnline(start, 1, start.players[1].drawnTile!.id);
  assert.deepEqual(getRonCandidates(game).map(candidate => [candidate.winnerId, candidate.candidate.yaku[0].id]), [[2, 'renhou'], [0, 'renhou']]);

  const opened = ronDecision([0], 21);
  const waiting = sessionForGame(game, [0], 21, opened);
  const passed = applyOnlineGameAction(waiting, 0, {
    type: 'pass-ron', requestId: 'issue38-pass-human', expectedGameRevision: 21, windowId: opened.windowId,
  }, new Set<PlayerId>([0]), 2000);
  assert.equal(passed.status, 'round-ended');
  assert.deepEqual(passed.match.game.winResult?.winMethod === 'ron'
    ? passed.match.game.winResult.winners.map(winner => winner.winnerId) : [], [2]);
  assert.equal(passed.match.game.players[0].temporaryFuriten, true);
  assert.deepEqual(passed.match.game.winResult?.winMethod === 'ron'
    ? passed.match.game.winResult.winners[0].candidate.yaku.map(yaku => yaku.id) : [], ['renhou']);

  const timeoutWindow = ronDecision([0], 22);
  const timed = timeoutOnlineDecision(sessionForGame(game, [0], 22, timeoutWindow), timeoutWindow.expiresAt);
  assert.equal(timed.status, 'round-ended');
  assert.deepEqual(timed.match.game.winResult?.winMethod === 'ron'
    ? timed.match.game.winResult.winners.map(winner => winner.winnerId) : [], [2]);

  const humanWindow = ronDecision([0, 2], 23);
  const twoHumans = sessionForGame(game, [0, 2], 23, humanWindow);
  const first = applyOnlineGameAction(twoHumans, 0, {
    type: 'declare-ron', requestId: 'issue38-reconnect-first', expectedGameRevision: 23, windowId: humanWindow.windowId,
  }, new Set<PlayerId>([0, 2]), 3000);
  const restored = hydrateOnlineGame(JSON.stringify(first));
  assert.ok(restored);
  assert.equal(restored.match.game.rules?.renhou, 'mangan');
  const both = applyOnlineGameAction(restored, 2, {
    type: 'declare-ron', requestId: 'issue38-reconnect-second', expectedGameRevision: 23, windowId: humanWindow.windowId,
  }, new Set<PlayerId>([0, 2]), 3001);
  assert.deepEqual(both.match.game.winResult?.winMethod === 'ron'
    ? both.match.game.winResult.winners.map(winner => winner.winnerId).sort() : [], [0, 2]);
  assert.ok(both.match.game.winResult?.winMethod === 'ron' && both.match.game.winResult.winners.every(winner =>
    winner.candidate.yaku.some(yaku => yaku.id === 'renhou') && winner.totalPoints === 8000));
});

test('JSON recovery preserves pending answers and settled multi-ron scoring', () => {
  const game = ronGame(1, [0, 2]);
  const window = ronDecision([0, 2], 44);
  const connected = new Set<PlayerId>([0, 2]);
  const waiting = sessionForGame(game, [0, 2], 44, window);
  const partial = applyOnlineGameAction(waiting, 0, {
    type: 'declare-ron', requestId: 'persist-first-ron', expectedGameRevision: 44, windowId: window.windowId,
  }, connected, 10_000);
  const restoredWindow = hydrateOnlineGame(JSON.stringify(partial));
  assert.deepEqual(restoredWindow?.decision, partial.decision);
  assert.equal(restoredWindow?.match.game.ronWindow?.tileId, game.ronWindow?.tileId);
  const ended = applyOnlineGameAction(restoredWindow!, 2, {
    type: 'declare-ron', requestId: 'persist-second-ron', expectedGameRevision: 44, windowId: window.windowId,
  }, connected, 10_001);
  const restoredResult = hydrateOnlineGame(JSON.stringify(ended));
  assert.equal(restoredResult?.status, 'round-ended');
  assert.deepEqual(restoredResult?.declarations, ended.declarations);
  assert.deepEqual(restoredResult?.match.game.winResult?.winMethod === 'ron'
    ? restoredResult.match.game.winResult.winners.map(winner => ({
      winnerId: winner.winnerId,
      winningTileId: winner.winningTileId,
      totalPoints: winner.totalPoints,
      yaku: winner.candidate.yaku,
      doraCounts: { normal: winner.doraCount, ura: winner.uraDoraCount, red: winner.redDoraCount },
      payments: winner.payments,
    })) : [], ended.match.game.winResult?.winMethod === 'ron'
      ? ended.match.game.winResult.winners.map(winner => ({
        winnerId: winner.winnerId,
        winningTileId: winner.winningTileId,
        totalPoints: winner.totalPoints,
        yaku: winner.candidate.yaku,
        doraCounts: { normal: winner.doraCount, ura: winner.uraDoraCount, red: winner.redDoraCount },
        payments: winner.payments,
      })) : []);
  assert.deepEqual(restoredResult?.match.lastSettlement, ended.match.lastSettlement);
});

test('ron timeout treats each unanswered candidate as a pass and is idempotent', () => {
  const game = ronGame(1, [0, 2]);
  const opened = ronDecision([0, 2], 20, 1000);
  const session = sessionForGame(game, [0, 2], 20, opened);
  assert.equal(timeoutOnlineDecision(session, 30_999), session);
  assert.throws(() => applyOnlineGameAction(session, 0, {
    type: 'pass-ron', requestId: 'late-ron-pass', expectedGameRevision: 20, windowId: opened.windowId,
  }, new Set<PlayerId>([0, 2]), 31_000), error => error instanceof OnlineGameRuleError && error.code === 'stale_decision');
  const expired = timeoutOnlineDecision(session, 31_000);
  assert.equal(expired.status, 'playing');
  assert.equal(expired.match.game.players[0].temporaryFuriten, true);
  assert.equal(expired.match.game.players[2].temporaryFuriten, true);
  assert.equal(timeoutOnlineDecision(expired, 40_000), expired);
});

test('simultaneous chi and pon decisions wait for both humans and apply pon priority', () => {
  let game = ronStart(3, [0]);
  game = discardTileForOnline(game, 3, game.players[3].drawnTile!.id);
  game = markRonPassed(game, 0);
  const extraPonTiles = game.liveWall.filter(tile => tileKindKey(tile.tile) === 'sou-5').slice(0, 2);
  assert.equal(extraPonTiles.length, 2);
  const players = [...game.players] as [PlayerState, PlayerState, PlayerState, PlayerState];
  const replaced = players[2].hand.slice(0, 2);
  players[2] = { ...players[2], hand: [...players[2].hand.slice(2), ...extraPonTiles] };
  game = {
    ...game,
    phase: 'awaiting-call',
    players,
    liveWall: [...game.liveWall.filter(tile => !extraPonTiles.some(extra => extra.id === tile.id)), ...replaced],
  };
  const chi = getCallOptions(game, 0)[0];
  const pon = getCallOptions(game, 2).find(option => option.type === 'pon');
  assert.equal(chi?.type, 'chi');
  assert.equal(pon?.type, 'pon');

  const decision: PlayerDecisionWindow = {
    windowId: 'b'.repeat(24), type: 'call', openedAt: 1000, expiresAt: 31_000,
    baseGameRevision: 30, requiredSeats: [0, 2], responses: { 0: 'pending', 2: 'pending' },
  };
  const session = sessionForGame(game, [0, 2], 30, decision);
  const connected = new Set<PlayerId>([0, 2]);
  const first = applyOnlineGameAction(session, 0, {
    type: 'declare-call', requestId: 'chi-first', expectedGameRevision: 30, windowId: decision.windowId, optionId: chi.id,
  }, connected, 2000);
  assert.equal(first.match.game.phase, 'awaiting-call');
  assert.deepEqual(first.declarations, [], 'an unanswered call window is not a completed declaration');
  const resolved = applyOnlineGameAction(first, 2, {
    type: 'declare-call', requestId: 'pon-second', expectedGameRevision: 30, windowId: decision.windowId, optionId: pon!.id,
  }, connected, 2001);
  assert.equal(resolved.match.game.phase, 'awaiting-discard');
  assert.equal(resolved.match.game.turnPlayerId, 2);
  assert.equal(resolved.match.game.players[2].melds?.at(-1)?.type, 'pon');
  assert.deepEqual(resolved.declarations.map(event => [event.seat, event.kind]), [[2, 'pon']]);

  const chiOnlyDecision: PlayerDecisionWindow = {
    ...decision,
    type: 'call',
    requiredSeats: [0],
    responses: { 0: 'pending' },
  };
  const chiOnlySession = sessionForGame(game, [0], 30, chiOnlyDecision);
  const resolvedChi = applyOnlineGameAction(chiOnlySession, 0, {
    type: 'declare-call', requestId: 'chi-only', expectedGameRevision: 30,
    windowId: chiOnlyDecision.windowId, optionId: chi.id,
  }, new Set<PlayerId>([0]), 2002);
  assert.deepEqual(resolvedChi.declarations.map(event => [event.seat, event.kind]), [[0, 'chi']]);
});

test('CPU takeover preserves the seat state and advances the game revision once', () => {
  const initial = sessionForGame(riichiStart(), [0, 1], 18);
  const option = getRiichiDiscardOptions(initial.match.game, 0, initial.match.points[0])[0];
  assert.ok(option);
  const riichi = applyOnlineGameAction(initial, 0, {
    type: 'declare-riichi', requestId: 'leave-riichi', expectedGameRevision: 18, tileId: option.tileId,
  }, new Set<PlayerId>([0, 1]), 1000);
  const before = structuredClone(riichi);
  const transferred = transferOnlineSeatToCpu(riichi, 0, 1, 2000);

  assert.equal(transferred.status, 'playing');
  assert.equal(transferred.gameRevision, before.gameRevision + 1);
  assert.equal(transferred.hostSeat, 1);
  assert.deepEqual(transferred.match.points, before.match.points);
  assert.deepEqual(transferred.match.game.liveWall, before.match.game.liveWall);
  assert.deepEqual(transferred.match.game.deadWall, before.match.game.deadWall);
  assert.deepEqual(transferred.match.game.players.map((player, seat) => ({
    ...player,
    control: before.match.game.players[seat].control,
  })), before.match.game.players);
  assert.equal(transferred.match.game.players[0].control, 'cpu');
  assert.equal(transferred.identities[0].control, 'cpu');
  assert.equal(transferred.identities[0].name, 'CPU1');
  assert.deepEqual(transferred.identities.filter(identity => identity.control === 'cpu').map(identity => identity.name), ['CPU1', 'CPU2', 'CPU3']);
  assert.deepEqual(transferred.identities[1], before.identities[1]);
});

test('leaving a pending ron window transfers only that answer and keeps other human answers valid', () => {
  const game = ronGame(1, [0, 2]);
  const decision = ronDecision([0, 2], 30);
  const waiting = sessionForGame(game, [0, 2], 30, decision);
  const transferred = transferOnlineSeatToCpu(waiting, 0, 2, 2000);

  assert.equal(transferred.gameRevision, 31);
  assert.deepEqual(transferred.decision?.requiredSeats, [2]);
  assert.deepEqual(transferred.decision?.responses, { 2: 'pending' });
  assert.throws(() => applyOnlineGameAction(transferred, 0, {
    type: 'declare-ron', requestId: 'old-seat-ron', expectedGameRevision: 30, windowId: decision.windowId,
  }, new Set<PlayerId>([2]), 2001), error => error instanceof OnlineGameRuleError && error.code === 'unauthorized');

  const completed = applyOnlineGameAction(transferred, 2, {
    type: 'declare-ron', requestId: 'remaining-seat-ron', expectedGameRevision: 30, windowId: decision.windowId,
  }, new Set<PlayerId>([2]), 2002);
  assert.equal(completed.status, 'round-ended');
  assert.deepEqual(completed.match.game.winResult?.winMethod === 'ron'
    ? completed.match.game.winResult.winners.map(winner => winner.winnerId).sort() : [], [0, 2]);
});

test('leaving a pending call window lets the CPU use the existing call policy immediately', () => {
  const initial = callStart();
  const discarded = discardTileForOnline(initial, 3, initial.players[3].drawnTile!.id);
  const game = { ...discarded, phase: 'awaiting-call' as const };
  assert.ok(getCallOptions(game, 0).length > 0);
  const decision: PlayerDecisionWindow = {
    windowId: 'c'.repeat(24), type: 'call', openedAt: 1000, expiresAt: 31_000,
    baseGameRevision: 30, requiredSeats: [0], responses: { 0: 'pending' },
  };
  const waiting = sessionForGame(game, [0, 1], 30, decision);
  const transferred = transferOnlineSeatToCpu(waiting, 0, 1, 2000);

  assert.equal(transferred.decision, null);
  assert.equal(transferred.match.game.phase, 'awaiting-discard');
  assert.equal(transferred.match.game.turnPlayerId, 0);
  assert.equal(transferred.match.game.players[0].control, 'cpu');
  assert.equal(transferred.match.game.players[0].melds?.at(-1)?.type, 'pon');
});

test('a deterministic human-plus-CPU online match settles through East 4', { timeout: 120_000 }, async () => {
  let seed = 0x14_0101;
  const random = () => {
    seed = (Math.imul(seed, 1_664_525) + 1_013_904_223) >>> 0;
    return seed / 0x1_0000_0000;
  };
  let session = startOnlineGame(identities([0]), 0, random);
  const connected = new Set<PlayerId>([0]);
  let operations = 0;
  while (session.status !== 'match-ended' && operations < 3000) {
    if (session.status === 'round-ended') {
      session = startNextOnlineRound(session, random);
      continue;
    }
    if (session.decision) {
      const decision = session.decision;
      const action = decision.type === 'ron' ? 'pass-ron' : 'pass-call';
      session = applyOnlineGameAction(session, 0, {
        type: action, requestId: `east-match-${operations}`,
        expectedGameRevision: decision.baseGameRevision, windowId: decision.windowId,
      }, connected, operations);
      operations++;
      continue;
    }
    const game = session.match.game;
    if (game.phase === 'awaiting-discard' && game.players[game.turnPlayerId].control === 'human') {
      const player = game.players[0];
      const candidates = [...player.hand, ...(player.drawnTile ? [player.drawnTile] : [])]
        .filter(tile => !isForbiddenDiscard(player, tile.id));
      const tileId = player.riichi ? player.drawnTile?.id : candidates[0]?.id;
      assert.ok(tileId, 'the human seat did not have a legal discard');
      session = applyOnlineGameAction(session, 0, {
        type: 'discard', requestId: `east-match-${operations}`,
        expectedGameRevision: session.gameRevision, tileId,
      }, connected, operations);
      operations++;
      continue;
    }
    const next = await advanceOnlineCpu(session, operations);
    assert.notEqual(next, session, `automatic game made no progress at ${session.match.roundNumber}局`);
    session = next;
    operations++;
  }
  assert.equal(session.status, 'match-ended', 'the deterministic East game did not finish');
  assert.equal(session.match.roundNumber, 4);
  assert.equal(session.match.lastSettlement?.matchEnded, true);
  assert.equal(session.match.points.reduce((sum, points) => sum + points, 0) + session.match.depositSticks * 1000, 100_000);
  assert.ok(operations < 3000);
});

test('legacy readiness restores conservatively and match end never advances', () => {
  const active = sessionForGame(tsumoGame(undefined, true), [0, 1], 30);
  const ended = applyOnlineGameAction(active, 0, { type: 'declare-tsumo', requestId: 'end', expectedGameRevision: 30 }, new Set<PlayerId>([0, 1]));
  const { roundReady, ...legacy } = ended;
  const restored = hydrateOnlineGame(JSON.stringify(legacy))!;
  assert.deepEqual(restored.roundReady, { baseGameRevision: ended.gameRevision, seats: [] });
  assert.throws(() => readyForNextOnlineRound(restored, 2, ended.gameRevision), /unauthorized/);
  const finalMatch = settleRound({ ...active.match, game: fixedRon(3, [0], 2), roundNumber: 4, dealerId: 3 });
  assert.equal(finalMatch.status, 'match-ended');
  assert.throws(() => readyForNextOnlineRound({ ...restored, match: finalMatch, status: 'match-ended' }, 0, ended.gameRevision), /round_not_ended/);
  const ready = readyForNextOnlineRound(restored, 1, restored.gameRevision);
  assert.equal(ready.match, restored.match);
  assert.equal(createPlayerGameView(ready, 0, 'ABCDEF', new Set()).self.nextRoundReady, false);
  assert.equal(createPlayerGameView(ready, 1, 'ABCDEF', new Set()).self.nextRoundReady, true);
});

test('online discard lists and reducer agree after chi and pon, including restored red tiles', () => {
  const cases = [
    { called: 'pin-3', pair: '45', rest: '36', forbidden: ['pin-3', 'pin-6'], type: 'chi' },
    { called: 'pin-6', pair: '45', rest: '36', forbidden: ['pin-3', 'pin-6'], type: 'chi' },
    { called: 'pin-4', pair: '35', rest: '47', forbidden: ['pin-4'], type: 'chi' },
    { called: 'pin-5', pair: '55', rest: '07', forbidden: ['pin-5'], type: 'pon' },
  ] as const;
  for (const { called, pair, rest, forbidden, type } of cases) {
    const initial = callStart(3, { 0: [pair + rest + 'p', '123m', '789s', '112z'] }, called);
    const discarded = discardTileForOnline(initial, 3, initial.players[3].drawnTile!.id);
    const game = { ...discarded, phase: 'awaiting-call' as const };
    const option = getCallOptions(game, 0).find(item =>
      item.type === type && (type !== 'pon' || item.tiles.every(tile => !tile.tile.isRed)) && item.forbiddenKinds.length === forbidden.length &&
      forbidden.every(kind => item.forbiddenKinds.some(actual => actual === kind)));
    assert.ok(option, called);
    const decision: PlayerDecisionWindow = {
      windowId: 'd'.repeat(24), type: 'call', openedAt: 1000, expiresAt: 31_000,
      baseGameRevision: 41, requiredSeats: [0], responses: { 0: 'pending' },
    };
    const connected = new Set<PlayerId>([0, 2]);
    const afterCall = applyOnlineGameAction(sessionForGame(game, [0, 2], 41, decision), 0, {
      type: 'declare-call', requestId: 'call', expectedGameRevision: 41,
      windowId: decision.windowId, optionId: option.id,
    }, connected, 2000);
    const restored = hydrateOnlineGame(JSON.stringify(afterCall));
    assert.ok(restored);
    const hand = restored.match.game.players[0].hand;
    const blocked = hand.filter(tile => forbidden.some(kind => kind === tileKindKey(tile.tile)));
    assert.equal(blocked.length, forbidden.length === 2 ? 2 : 1);
    if (type === 'pon') assert.equal(blocked[0].tile.isRed, true);
    const allowed = hand.filter(tile => !blocked.includes(tile));
    for (const session of [afterCall, restored]) {
      const view = createPlayerGameView(session, 0, 'ROOM', connected);
      assert.deepEqual(view.self.discardableTileIds, allowed.map(tile => tile.id), called);
      assert.deepEqual(view.self.kuikaeForbiddenTileIds, blocked.map(tile => tile.id));
      assert.equal(createPlayerGameView(session, 2, 'ROOM', connected).self.kuikaeForbiddenTileIds, undefined);
      for (const tile of blocked) {
        const panel = createOnlineActionPanelState(view, tile.id, false, false, false, null);
        assert.equal(panel.buttons.discard.enabled, false);
        assert.equal(panel.actionStatus, '喰い替え禁止のため、この牌は打牌できません。');
        const legacy = { ...view, self: { ...view.self, kuikaeForbiddenTileIds: undefined } };
        assert.equal(createOnlineActionPanelState(legacy, tile.id, false, false, false, null).actionStatus, '打牌する牌を選択してください。');
        assert.equal(createOnlineActionPanelState(view, tile.id, false, false, false, null, '再接続中').actionStatus, '再接続中');
      }
      assert.equal(createOnlineActionPanelState(view, allowed[0].id, false, false, false, null).buttons.discard.enabled, true);
      assert.deepEqual(createPlayerGameView(session, 2, 'ROOM', connected).self.discardableTileIds, []);
    }
    const before = JSON.stringify(restored);
    const revision = restored.gameRevision;
    for (const tile of blocked) {
      assert.throws(() => applyOnlineGameAction(restored, 0, {
        type: 'discard', requestId: 'forbidden', expectedGameRevision: revision, tileId: tile.id,
      }, connected, 2001), { name: 'RangeError', message: 'Kuikae is forbidden' });
      assert.equal(JSON.stringify(restored), before);
    }
    const advanced = applyOnlineGameAction(restored, 0, {
      type: 'discard', requestId: 'allowed', expectedGameRevision: revision, tileId: allowed[0].id,
    }, connected, 2002);
    assert.equal(advanced.gameRevision, revision + 1);
    for (const seat of connected) {
      const view = createPlayerGameView(advanced, seat, 'ROOM', connected);
      assert.equal(view.gameRevision, revision + 1);
      assert.equal(view.seats[0].river.at(-1)?.id, allowed[0].id);
    }
  }
});
