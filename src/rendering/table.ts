import { formatNumber, getLocale } from '../i18n/index.ts';
import { t } from '../i18n/index.ts';
import { fuEntryLabel } from '../rendering/fu-label.ts';
import { renderMelds } from './melds.ts';
import { uraDoraIndicators } from '../game/dora.ts';
import { ordinaryTile } from '../model/tile.ts';
import type { FuEntry } from '../analysis/fu.ts';
import type { ScoreTier } from '../analysis/score.ts';
import type { GameState, PlayerId, PlayerState, PhysicalTile, SeatWind, TsumoResult, RonCandidate } from '../model/game.ts';
import { HONORS, SUITS, type Tile } from '../model/tile.ts';
import { createTileElement, tileLabel, wrapRiverTileFace } from './tile-svg.ts';
import { canDiscard } from '../game/discard.ts';
import { exposedDoraIndicators } from '../game/dora.ts';
import { renderDoraIndicators, createResultDoraRow } from './dora.ts';
import { applyRiverLayout, applyRiverTilePlacement, calculateRiverLayout, riverPositionFor } from './river-layout.ts';
import type { RoundSettlement } from '../model/match.ts';
import { renderSeatLabel, renderWallCount } from './shared-table-components.ts';
import { renderRoundWinSummary } from './round-win-summary.ts';
import { yakuDisplayName } from './yaku-names.ts';
import { yakumanMultiplierName, winTotalLabel } from './yakuman-display-name.ts';
import { pendingDiscardTarget } from './pending-discard.ts';
import { riichiRiverReference } from './riichi-river-reference.ts';
import { sortPublicHandForDisplay } from './public-hand-order.ts';
export { yakuDisplayName } from './yaku-names.ts';

const windName = (wind: SeatWind): string => t(`wind.${wind}`);
const defaultSeatNames = () => [t('player.self'), 'CPU1', 'CPU2', 'CPU3'] as const;

function tileOrder(tile: Tile): number {
  return tile.category === 'suited' ? SUITS.indexOf(tile.suit) * 9 + tile.rank - 1 : 27 + HONORS.indexOf(tile.honor);
}

function renderSelf(player: PlayerState, enabled: boolean, winningTile?: PhysicalTile): void {
  const hand = document.querySelector<HTMLUListElement>('#player-hand')!;
  const items = [...player.hand, ...(winningTile ? [winningTile] : [])].sort((a, b) => tileOrder(a.tile) - tileOrder(b.tile) || a.id.localeCompare(b.id)).map((physical: PhysicalTile) => {
    const item = document.createElement('li');
    item.dataset.tileId = physical.id;
    if (physical.id === winningTile?.id) item.className = 'winning-tile';
    item.append(tileButton(physical, enabled && !player.riichi));
    return item;
  });
  if (player.drawnTile && !winningTile) {
    const item = document.createElement('li');
    item.className = 'drawn-tile';
    item.dataset.tileId = player.drawnTile.id;
    item.append(tileButton(player.drawnTile, enabled));
    items.push(item);
  }
  hand.replaceChildren(...items);
  hand.dataset.hasDrawn = String(player.drawnTile !== null && !winningTile);
}

function tileButton(physical: PhysicalTile, enabled: boolean): HTMLButtonElement {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'tile-choice ui-button ui-button--a';
  button.dataset.tileId = physical.id;
  button.disabled = !enabled;
  button.setAttribute('aria-label', tileLabel(physical.tile));
  button.setAttribute('aria-pressed', 'false');
  const svg = createTileElement(physical.tile);
  svg.setAttribute('aria-hidden', 'true');
  button.append(svg);
  return button;
}

export function renderTable(game: GameState, points?: readonly number[], settlement: RoundSettlement | null = null,
  viewerSeat: PlayerId = 0, seatNames: readonly string[] = defaultSeatNames()): void {
  const pendingDiscard = pendingDiscardTarget(game);
  // Validate every river before touching the current DOM. A malformed
  // declaration reference must leave the prior frame intact and be reported by
  // the caller, rather than rendering a half-updated table.
  const riverLayouts = new Map(game.players.map(player => {
    if (player.riichi && !player.riichi.declarationTileId) {
      throw new RangeError(`Riichi declaration tile reference is missing for player ${player.id}`);
    }
    const declaration = riichiRiverReference(
      player.id, player.river, player.riichi?.declarationTileId,
      game.players.flatMap(owner => (owner.melds ?? []).map(meld => ({
        ownerSeat: owner.id, type: meld.type, calledTileId: meld.calledTileId, fromPlayerId: meld.fromPlayerId, tiles: meld.tiles,
      }))), player.discardHistory,
    );
    if (declaration.state === 'inconsistent') {
      throw new RangeError(`Riichi declaration tile is missing from player ${player.id}'s river`);
    }
    return [player.id, calculateRiverLayout(riverPositionFor(viewerSeat, player.id), player.river.length, declaration.index)] as const;
  }));
  renderWinResult(game, settlement, seatNames);
  renderRoundSummary(game, settlement, seatNames);
  const winningResults = game.winResult
    ? game.winResult.winMethod === 'ron' ? game.winResult.winners : [game.winResult]
    : [];
  const winnersById = new Map(winningResults.map(result => [result.winnerId, result]));
  const revealUra = game.rules?.uraDora !== false && game.phase === 'won' && (game.winResult?.winMethod === 'ron'
    ? game.winResult.winners.some(winner => Boolean(game.players[winner.winnerId].riichi))
    : Boolean(game.winResult && game.players[game.winResult.winnerId].riichi));
  renderDoraIndicators(document.querySelector<HTMLElement>('#dora-indicators')!, exposedDoraIndicators(game, game.rules), revealUra ? uraDoraIndicators(game, game.rules) : []);
  for (const player of game.players) {
    const id: PlayerId = player.id;
    const winningResult = winnersById.get(id);
    const publicRonTileCount = player.control === 'cpu' && winningResult?.winMethod === 'ron' ? 1 : 0;
    const count = player.hand.length + Number(player.drawnTile !== null) + publicRonTileCount;
    const displayId = (id - viewerSeat + 4) % 4;
    const label = document.querySelector<HTMLElement>(`#label-${displayId}`)!;
    const section = document.querySelector<HTMLElement>(`.seat[data-player-id="${displayId}"]`);
    if (section) section.setAttribute('aria-label', t('accessibility.playerSeat', { name: seatNames[id] }));
    renderSeatLabel(label, {
      name: seatNames[id],
      wind: player.wind,
      points: points?.[id] ?? 25000,
      isDealer: game.dealerId === id,
      isSelf: id === viewerSeat,
      isActive: game.phase !== 'wall-exhausted' && game.phase !== 'won' && game.turnPlayerId === id,
      displayOrder: displayId,
      isRiichi: Boolean(player.riichi),
      isConnected: true,
    });
    if (id === viewerSeat) {
      renderSelf(player, canDiscard(game, viewerSeat), winningResult ? winningPhysicalTile(game, winningResult) : undefined);
      if (settlement?.reason === 'kyuushu-kyuuhai' && game.abortiveDrawPlayerId === id) {
        renderRevealedOwnHand(document.querySelector<HTMLUListElement>('#player-hand')!, player);
      }
    }
    else {
      const backHand = document.querySelector<HTMLElement>(`.concealed-hand[data-player-id="${displayId}"]`);
      if (backHand) {
        if (settlement?.reason === 'kyuushu-kyuuhai' && game.abortiveDrawPlayerId === id) {
          renderPublicCpuDrawHand(backHand, player, seatNames);
        } else if (winningResult && player.control === 'cpu') renderPublicCpuHand(
          backHand, game, winningResult, seatNames,
          displayId === 2 && winningResult.winMethod === 'ron',
        );
        else if (player.control === 'cpu' && settlement?.reason === 'draw' && settlement.tenpai?.[id]) {
          renderPublicCpuDrawHand(backHand, player, seatNames, displayId === 2);
        } else {
          backHand.setAttribute('aria-label', t('accessibility.hiddenHand', { name: seatNames[id], count }));
          backHand.replaceChildren(...Array.from({length:count},()=>{
            const back=document.createElement('span'); back.className='tile-back';
            back.setAttribute('aria-hidden','true'); return back;
          }));
        }
      }
    }
    const melds = document.querySelector<HTMLElement>(`.open-melds[data-player-id="${displayId}"]`);
    if (melds) renderMelds(melds, player, game, seatNames);
    const river = document.querySelector<HTMLElement>(`.river[data-player-id="${displayId}"]`)!;
    river.setAttribute('aria-label', t('accessibility.river', { name: seatNames[id] }));
    const layout = riverLayouts.get(id)!;
    applyRiverLayout(river, layout);
    river.replaceChildren(...player.river.map((physical, index) => {
      const position = layout.placements[index];
      const item = document.createElement('div');
      item.className = pendingDiscard?.seat === id && pendingDiscard.riverIndex === index
        ? 'river-tile pending-discard-target' : 'river-tile';
      item.dataset.playerId = String(id);
      item.dataset.tileId = physical.id;
      item.dataset.riichiDeclaration = String(player.riichi?.declarationTileId === physical.id);
      applyRiverTilePlacement(item, position);
      const tile = createTileElement(physical.tile);
      if (item.dataset.riichiDeclaration === 'true') {
        const description = t('accessibility.riichiTile', { tile: tileLabel(physical.tile) });
        tile.setAttribute('aria-label', description);
        tile.querySelector('title')!.textContent = description;
      }
      item.append(wrapRiverTileFace(tile));
      return item;
    }));
  }
  renderWallCount(document.querySelector<HTMLElement>('#wall-count')!, {
    liveWallCount: game.liveWall.length,
    deadWallCount: game.deadWall.length,
  });
}

/** Tile selection rendering never changes GameState or rebuilds focused tile buttons. */
export function renderSelection(game: GameState, selectedTileId: string | null, progressing = false, viewerSeat: PlayerId = 0): void {
  for (const button of Array.from(document.querySelectorAll<HTMLButtonElement>('#player-hand button'))) {
    button.setAttribute('aria-pressed', String(button.dataset.tileId === selectedTileId));
    button.disabled = progressing || !canDiscard(game, viewerSeat) || Boolean(game.players[viewerSeat].riichi && button.dataset.tileId !== game.players[viewerSeat].drawnTile?.id);
  }
}

function renderRoundSummary(game: GameState, settlement: RoundSettlement | null, seatNames: readonly string[]): void {
  const summary = document.querySelector<HTMLElement>('#round-result-summary');
  if (!summary) return;
  summary.replaceChildren();
  const text = (tag: string, textContent: string, className?: string) => {
    const node = Object.assign(document.createElement(tag), { textContent });
    if (className) node.className = className;
    return node;
  };
  if ((settlement?.reason === 'ron' || settlement?.reason === 'tsumo') && game.phase === 'won' && game.winResult) {
    summary.hidden = false;
    const winners = game.winResult.winMethod === 'ron' ? game.winResult.winners : [game.winResult];
    for (const result of winners) {
      const player = game.players[result.winnerId];
      const settledPayments = settlement?.payments.filter(payment => payment.recipientId === result.winnerId) ?? [];
      const depositPoints = settlement?.deposits?.recipientId === result.winnerId ? settlement.deposits.points : 0;
      const receivedPoints = result.yakumanCount > 0 && settledPayments.length
        ? settledPayments.reduce((sum, payment) => sum + payment.points, 0) + depositPoints
        : result.totalPoints;
      renderRoundWinSummary(summary, [{
        winnerName: seatNames[player.id],
        method: result.winMethod,
        han: result.totalHanIncludingDora,
        fu: result.fu,
        scoreTier: result.scoreTier,
        yakumanCount: result.yakumanCount,
        points: receivedPoints,
        yaku: result.candidate.yaku.map(entry => ({ id: entry.id, yakuman: entry.yakuman })),
        doraCounts: { normal: result.doraCount, ura: result.uraDoraCount, red: result.redDoraCount },
      }]);
    }
    return;
  }
  if (settlement?.reason === 'draw' && settlement.tenpai) {
    summary.hidden = false;
    const ready = settlement.tenpai.flatMap((isTenpai, id) => isTenpai ? [seatNames[id]] : []);
    summary.append(text('p', t('result.draw.heading', { wind: settlement.roundWind === 'south' ? t('wind.south') : t('wind.east'), round: settlement.roundNumber, honba: settlement.honba }), 'round-summary-winner'));
    summary.append(text('p', t('result.tenpai.list', { names: ready.length === 0 ? t('result.none') : ready.join(t('format.listSeparator')) }), 'round-summary-tenpai'));
    return;
  }
  if (settlement?.reason === 'nagashi-mangan') {
    summary.hidden = false;
    const winners = settlement.nagashiManganWinners ?? [];
    summary.append(text('p', t('result.title.nagashi'), 'round-summary-winner'));
    summary.append(text('p', t('result.summary.winners', { names: winners.map(id => seatNames[id]).join(t('result.summary.separator')) }), 'round-summary-tenpai'));
    summary.append(text('p', t('result.summary.honbaDeposit', { honba: settlement.honba, deposit: settlement.deposits ? t('result.summary.depositWinner', { points: formatNumber(settlement.deposits.points), name: seatNames[settlement.deposits.recipientId] }) : t('result.deposit.none') }), 'round-summary-payments'));
    for (const payment of settlement.payments) {
      summary.append(text('p', t('result.summary.manganPayment', { payer: seatNames[payment.payerId], recipient: seatNames[payment.recipientId], points: formatNumber(payment.points), base: payment.basePoints, honba: payment.honbaPoints }), 'round-summary-payments'));
    }
    summary.append(text('p', winners.includes(settlement.dealerId) ? t('result.nagashi.dealerContinues') : t('result.nagashi.dealerChanges'), 'round-summary-next'));
    return;
  }
  const abortiveLabels = {
    'four-kans': t('result.abortive.fourKans'),
    'kyuushu-kyuuhai': t('result.abortive.kyuushu'),
    'four-winds': t('result.abortive.fourWinds'),
    'four-riichi': t('result.abortive.fourRiichi'),
    'triple-ron': t('result.abortive.tripleRon'),
  } as const;
  if (settlement && settlement.reason in abortiveLabels) {
    summary.hidden = false;
    summary.append(text('p', abortiveLabels[settlement.reason as keyof typeof abortiveLabels], 'round-summary-winner'));
    return;
  }
  summary.hidden = true;
}

function winningPhysicalTile(game: GameState, result: TsumoResult | RonCandidate): PhysicalTile {
  if (result.winMethod === 'tsumo') {
    const tile = game.players[result.winnerId].drawnTile;
    if (tile?.id === result.winningTileId) return tile;
  } else if (game.winResult?.winMethod === 'ron') {
    if (game.winResult.winningTile?.id === result.winningTileId) return game.winResult.winningTile;
    const tile = game.players[result.discarderId].river.find(candidate => candidate.id === result.winningTileId);
    if (tile) return tile;
  }
  throw new RangeError('Missing physical winning tile');
}

/** Sort a display-only copy; ron remains in the river and tsumo in drawnTile. */
function sortedWinningTiles(game: GameState, result: TsumoResult | RonCandidate, reverse = false): PhysicalTile[] {
  return sortPublicHandForDisplay(
    [...game.players[result.winnerId].hand, winningPhysicalTile(game, result)],
    { redTieBreak: false, reverse },
  );
}

function renderPublicCpuHand(container: HTMLElement, game: GameState, result: TsumoResult | RonCandidate, seatNames: readonly string[], reverse = false): void {
  const player = game.players[result.winnerId];
  renderRevealedCpuHand(container, player, sortedWinningTiles(game, result, reverse), seatNames, result.winningTileId);
}

function renderPublicCpuDrawHand(container: HTMLElement, player: PlayerState, seatNames: readonly string[], reverse = false): void {
  const tiles = sortPublicHandForDisplay(
    [...player.hand, ...(player.drawnTile ? [player.drawnTile] : [])], { reverse });
  renderRevealedCpuHand(container, player, tiles, seatNames);
}

function renderRevealedOwnHand(container: HTMLUListElement, player: PlayerState): void {
  const tiles = [...player.hand, ...(player.drawnTile ? [player.drawnTile] : [])]
    .sort((a, b) => tileOrder(a.tile) - tileOrder(b.tile) || a.id.localeCompare(b.id));
  container.setAttribute('aria-label', t('accessibility.ownOpenHand', { tiles: tiles.map(tile => tileLabel(tile.tile)).join(t('result.summary.separator')) }));
  container.replaceChildren(...tiles.map(physical => {
    const item = document.createElement('li');
    const tile = document.createElement('span');
    tile.className = 'revealed-tile';
    tile.setAttribute('aria-hidden', 'true');
    tile.append(createTileElement(physical.tile));
    item.append(tile);
    return item;
  }));
}

function renderRevealedCpuHand(container: HTMLElement, player: PlayerState, tiles: readonly PhysicalTile[], seatNames: readonly string[], winningTileId?: string): void {
  container.setAttribute('aria-label', t('accessibility.playerOpenHand', { name: seatNames[player.id], tiles: tiles.map(tile => tileLabel(tile.tile)).join(t('result.summary.separator')) }));
  container.replaceChildren(...tiles.map(physical => {
    const tile = document.createElement('span');
    tile.className = physical.id === winningTileId ? 'revealed-tile winning-tile' : 'revealed-tile';
    tile.setAttribute('aria-hidden', 'true');
    tile.append(createTileElement(physical.tile));
    return tile;
  }));
}

const renderedWins = new WeakMap<HTMLElement, GameState['winResult']>();
function renderWinResult(game: GameState, settlement: RoundSettlement | null, seatNames: readonly string[]): void {
  const panel = document.querySelector<HTMLElement>('#win-result')!;
  const win = game.winResult;
  if (renderedWins.has(panel) && renderedWins.get(panel) === win && panel.dataset.renderLocale === getLocale()) return;
  renderedWins.set(panel, win);
  panel.dataset.renderLocale = getLocale();
  panel.hidden = !win;
  panel.replaceChildren();
  if (!win) return;
  for (const result of win.winMethod === 'ron' ? win.winners : [win]) {
    const section = document.createElement('section');
    section.className = 'winner-result';
    section.dataset.winnerId = String(result.winnerId);
    panel.append(section);
    const text = (tag: string, textContent: string) => Object.assign(document.createElement(tag), { textContent });
    const player = game.players[result.winnerId];
    section.append(text('h2', result.winMethod === 'ron' ? t('result.win.ronHeading') : t('result.win.tsumoHeading')));
    section.append(text('p', `${result.winMethod === 'ron' ? t('result.win.winnerPrefix') : ''}${t('format.seatWind', { name: seatNames[player.id], wind: windName(player.wind) })}`));
    if (result.winMethod === 'ron') {
      const discarder = game.players[result.discarderId];
      section.append(text('p', t('result.detail.discarder', { name: seatNames[discarder.id], wind: windName(discarder.wind) })));
    }
    {
      section.append(text('p', t('result.win.handLabel')));
      const hand = document.createElement('ol');
      hand.className = 'winning-hand';
      hand.setAttribute('aria-label', t('result.win.handAria'));
      const tiles = sortedWinningTiles(game, result);
      for (const physical of tiles) {
        const item = document.createElement('li');
        if (physical.id === result.winningTileId) item.className = 'winning-draw';
        item.append(createTileElement(physical.tile));
        hand.append(item);
      }
      section.append(hand);
      if(player.melds?.length) {
        section.append(text('p',t('result.win.meldsLabel')));
        const open=document.createElement('div');open.className='result-melds';renderMelds(open,player,undefined,seatNames);section.append(open);
      }
    }
    section.append(text('p', t('result.win.yakuHeading')));
    const list = document.createElement('ul');
    for (const yaku of result.candidate.yaku) list.append(text('li', yaku.id === 'renhou' ? t('result.win.renhouFixed') :
      `${yakuDisplayName(yaku.id)} ${yaku.yakuman > 0 ? yakumanMultiplierName(yaku.yakuman) : t('result.score.han', { han: yaku.han })}`));
    section.append(list);
    const paoBreakdown = result.yakumanBreakdown?.filter(entry => entry.responsiblePlayerId !== undefined);
    if (paoBreakdown?.length) {
      const details = document.createElement('details');
      details.className = 'pao-details';
      details.append(text('summary', t('result.win.paoHeading')));
      const breakdown = document.createElement('ul');
      for (const entry of result.yakumanBreakdown!) {
        const name = yakuDisplayName(entry.yakuId);
        const role = entry.responsiblePlayerId === undefined
          ? t('result.payment.settlementDetail', { name, details: t('result.payment.normalSettlement') })
          : t('result.payment.settlementDetail', { name, details: t('result.payment.responsibleName', { name: seatNames[entry.responsiblePlayerId] }) });
        breakdown.append(text('li', t('format.parenthetical', { value: role, detail: yakumanMultiplierName(entry.yakuman) })));
        for (const share of entry.payerShares) breakdown.append(text('li',
          t('result.payment.share', { payer: seatNames[share.playerId], winner: seatNames[result.winnerId], points: formatNumber(share.points), kind: share.pao ? t('result.payment.responsibility') : t('result.payment.normal') })));
      }
      details.append(breakdown);
      section.append(details);
    }
    if (result.yakumanCount > 0) {
      section.append(text('p', winTotalLabel(result.yakumanCount, result.totalHanIncludingDora,
        result.candidate.yaku.some(yaku => yaku.id === 'renhou'))));
    } else {
      const bonuses = document.createElement('div');
      bonuses.className = 'win-bonuses';
      bonuses.append(text('p', t('result.detail.normalDora', { count: result.doraCount, han: result.doraHan })));
      bonuses.append(text('p', t('result.detail.uraDora', { count: result.uraDoraCount, han: result.uraDoraHan })));
      bonuses.append(text('p', t('result.detail.redDora', { count: result.redDoraCount, han: result.redDoraHan })));
      section.append(bonuses);
      section.append(text('p', winTotalLabel(result.yakumanCount, result.totalHanIncludingDora)));
    }
    section.append(createResultDoraRow(exposedDoraIndicators(game, game.rules), false));
    // Read hidden indicators only for a confirmed winner with established riichi.
    if (game.rules?.uraDora !== false && game.phase === 'won' && player.riichi) {
      section.append(createResultDoraRow(uraDoraIndicators(game, game.rules), true));
    }
    if (result.fu !== null) section.append(text('p', t('result.detail.fu', { fu: result.fu })));
    const tier = scoreTierName(result.scoreTier);
    const method = t('result.detail.method', { seat: result.winnerId === game.dealerId ? t('result.seat.dealer') : t('result.seat.child'), method: result.winMethod === 'ron' ? t('result.win.ron') : t('result.win.tsumo') });
    const settledPayments = settlement?.payments.filter(payment => payment.recipientId === result.winnerId) ?? [];
    const depositPoints = settlement?.deposits?.recipientId === result.winnerId ? settlement.deposits.points : 0;
    const receivedPoints = result.yakumanCount > 0 && settledPayments.length
      ? settledPayments.reduce((sum, payment) => sum + payment.points, 0) + depositPoints
      : result.totalPoints;
    const score = text('p', t('result.detail.received', { tier: tier ? `${tier} ` : '', points: receivedPoints, method }));
    score.className = 'win-score';
    section.append(score, text('p', t('result.payment.heading')));
    const payments = document.createElement('ul');
    payments.className = 'win-payments';
    if (result.yakumanCount > 0 && settledPayments.length) {
      for (const payment of settledPayments) payments.append(text('li',
        t('result.payment.seatedDetailed', { payer: seatNames[payment.payerId], seat: payment.payerId === game.dealerId ? t('result.seat.dealer') : t('result.seat.child'), winner: seatNames[result.winnerId], points: payment.points, base: payment.basePoints, honba: payment.honbaPoints, noten: '' })));
    } else {
      for (const payment of result.payments) payments.append(text('li',
        t('result.payment.seated', { payer: seatNames[payment.playerId], seat: payment.playerId === game.dealerId ? t('result.seat.dealer') : t('result.seat.child'), winner: seatNames[result.winnerId], points: payment.points })));
    }
    section.append(payments);
    if (result.yakumanCount > 0 && settledPayments.length) {
      section.append(text('p', t('result.honba.detail', { honba: settlement!.honba })));
      if (depositPoints > 0) section.append(text('p', t('result.detail.deposit', { points: formatNumber(depositPoints) })));
    }
    section.append(text('p', game.winResult &&
      (game.winResult.winMethod === 'ron' ? game.winResult.winners : [game.winResult]).some(winner => winner.winnerId === game.dealerId)
      ? t('result.progress.continue') : t('result.progress.change')));
    if (result.fu !== null) {
      const details = document.createElement('details');
      details.className = 'fu-details';
      details.append(text('summary', t('result.fu.heading')));
      const breakdown = document.createElement('ul');
      for (const entry of result.fuBreakdown) breakdown.append(text('li', t('result.detail.fuEntry', { name: fuEntryLabel(entry), fu: entry.fu })));
      details.append(breakdown, text('p', t('result.detail.rawFu', { fu: result.rawFu ?? '' })), text('p', t('result.detail.finalFu', { fu: result.fu ?? '' })));
      section.append(details);
    }
  }
}

const scoreTierName = (tier: ScoreTier): string => tier === 'normal' ? '' : t(`score.${tier}`);
