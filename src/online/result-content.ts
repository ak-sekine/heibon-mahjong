import { formatNumber } from '../i18n/index.ts';
import { t } from '../i18n/index.ts';
import { fuEntryLabel } from '../rendering/fu-label.ts';
import type { FuEntry } from '../analysis/fu.ts';
import type { YakuId } from '../analysis/yaku.ts';
import { HONORS, SUITS, ordinaryTile, type Tile } from '../model/tile.ts';
import type { PublicMeld, PlayerGameView, PublicWinSummary } from './game-view.ts';
import { createResultDoraRow } from '../rendering/dora.ts';
import { createTileElement, tileLabel } from '../rendering/tile-svg.ts';
import { yakuDisplayName } from '../rendering/yaku-names.ts';
import { scoreTierDisplayName, yakumanMultiplierName, winTotalLabel } from '../rendering/yakuman-display-name.ts';
import { renderRoundWinSummary } from '../rendering/round-win-summary.ts';
import { onlinePlayerName } from './player-name.ts';

const windKeys = { east: 'wind.east', south: 'wind.south', west: 'wind.west', north: 'wind.north' } as const;
const abortiveKeys = {
  'four-kans': 'result.abort.four-kans',
  'kyuushu-kyuuhai': 'result.abort.kyuushu-kyuuhai',
  'four-winds': 'result.abort.four-winds',
  'four-riichi': 'result.abort.four-riichi',
  'triple-ron': 'result.abort.triple-ron',
} as const;
function text(tag: string, content: string, className?: string): HTMLElement {
  const node = document.createElement(tag);
  node.textContent = content;
  if (className) node.className = className;
  return node;
}

function tileOrder(tile: Tile): number {
  return tile.category === 'suited'
    ? SUITS.indexOf(tile.suit) * 9 + tile.rank - 1
    : 27 + HONORS.indexOf(tile.honor);
}

function playerName(view: PlayerGameView, playerId: number): string {
  return onlinePlayerName(view, playerId);
}

/** Render the compact online win overview shared with the local table. */
export function renderOnlineWinSummary(container: HTMLElement, view: PlayerGameView): boolean {
  const winners = view.result?.winners;
  if (!winners?.length) return false;

  container.hidden = false;
  renderRoundWinSummary(container, winners.map(winner => ({
    winnerName: playerName(view, winner.winnerId),
    method: winner.method,
    han: winner.han,
    fu: winner.fu,
    scoreTier: winner.scoreTier,
    yakumanCount: winner.yakumanCount,
    points: winner.totalPoints,
    yaku: winner.yaku.map(yaku => ({ id: yaku.id as YakuId, yakuman: yaku.yakuman })),
    doraCounts: winner.doraCounts,
  })));
  return true;
}



function renderMelds(container: HTMLElement, melds: readonly PublicMeld[], playerId: number): void {
  for (const meld of melds) {
    const group = document.createElement('div');
    group.className = 'open-meld';
    group.dataset.meldType = meld.type;
    const direction = (meld.fromPlayerId - playerId + 4) % 4;
    group.dataset.fromDirection = String(direction);
    const calledIndex = meld.type === 'chi'
      ? meld.tiles.findIndex(tile => tile?.id === meld.calledTileId)
      : meld.type === 'ankan' ? -1 : direction === 3 ? 0 : direction === 2 ? 1 : meld.tiles.length - 1;
    meld.tiles.forEach((tile, index) => {
      const item = document.createElement('span');
      if (!tile) {
        item.className = 'concealed-kan-back';
        item.setAttribute('aria-label', t('accessibility.tile.back'));
      } else {
        if (tile.id === meld.calledTileId) item.classList.add('called-tile');
        const face = createTileElement(tile.tile);
        face.setAttribute('aria-hidden', 'true');
        item.append(face);
        if (meld.type === 'kakan' && tile.id === meld.calledTileId) {
          const added = meld.tiles.find(candidate => candidate?.id === meld.addedTileId);
          if (added) {
            const overlay = document.createElement('span');
            overlay.className = 'added-kan-tile';
            overlay.append(createTileElement(added.tile));
            item.append(overlay);
          }
        }
      }
      if (index === calledIndex) item.classList.add('called-tile');
      group.append(item);
    });
    container.append(group);
  }
}

function renderWin(container: HTMLElement, view: PlayerGameView, winner: PublicWinSummary): void {
  const seat = view.seats[winner.winnerId];
  const section = document.createElement('section');
  section.className = 'winner-result';
  section.dataset.winnerId = String(winner.winnerId);
  section.append(text('h2', winner.method === 'ron' ? t('result.win.ronHeading') : t('result.win.tsumoHeading')));
  section.append(text('p', t('result.detail.winner', { name: playerName(view, winner.winnerId), wind: t(windKeys[seat.wind]) })));
  if (winner.method === 'ron' && winner.discarderId !== undefined) {
    const discarder = view.seats[winner.discarderId];
    section.append(text('p', t('result.detail.discarder', { name: playerName(view, winner.discarderId), wind: t(windKeys[discarder.wind]) })));
  }

  const handTiles = [...(seat.revealedHand ?? [])].sort((a, b) =>
    tileOrder(a.tile) - tileOrder(b.tile) || Number(a.tile.isRed) - Number(b.tile.isRed) || a.id.localeCompare(b.id));
  section.append(text('p', t('result.win.handLabel')));
  const hand = document.createElement('ol');
  hand.className = 'winning-hand';
  hand.setAttribute('aria-label', t('result.win.handAria'));
  for (const physical of handTiles) {
    const item = document.createElement('li');
    if (physical.id === winner.winningTile.id) item.className = 'winning-draw';
    item.append(createTileElement(physical.tile));
    hand.append(item);
  }
  section.append(hand);
  if (seat.melds.length) {
    section.append(text('p', t('result.win.meldsLabel')));
    const melds = document.createElement('div');
    melds.className = 'result-melds';
    renderMelds(melds, seat.melds, winner.winnerId);
    section.append(melds);
  }

  section.append(text('p', t('result.win.yakuHeading')));
  const yakuList = document.createElement('ul');
  for (const yaku of winner.yaku) {
    const name = yakuDisplayName(yaku.id as YakuId) || yaku.id;
    yakuList.append(text('li', yaku.id === 'renhou' ? t('result.win.renhouFixed') :
      `${name} ${yaku.yakuman > 0 ? yakumanMultiplierName(yaku.yakuman) : t('result.score.han', { han: yaku.han })}`));
  }
  section.append(yakuList);
  const paoBreakdown = winner.yakumanBreakdown?.filter(entry => entry.responsiblePlayerId !== undefined);
  if (paoBreakdown?.length) {
    const details = document.createElement('details');
    details.className = 'pao-details';
    details.append(text('summary', t('result.win.paoHeading')));
    const breakdown = document.createElement('ul');
    for (const entry of winner.yakumanBreakdown!) {
      const name = yakuDisplayName(entry.yakuId as YakuId) || entry.yakuId;
      const responsible = entry.responsiblePlayerId === undefined
        ? t('result.payment.normalSettlement') : t('result.payment.responsibleName', { name: playerName(view, entry.responsiblePlayerId) });
      breakdown.append(text('li', t('result.payment.settlementDetail', {
        name, details: `${responsible}${t('format.parenthetical', { value: '', detail: yakumanMultiplierName(entry.yakuman) })}`,
      })));
      for (const share of entry.payerShares) breakdown.append(text('li',
        t('result.payment.share', { payer: playerName(view, share.playerId), winner: playerName(view, winner.winnerId), points: formatNumber(share.points), kind: share.pao ? t('result.payment.responsibility') : t('result.payment.normal') })));
    }
    details.append(breakdown);
    section.append(details);
  }
  if (winner.yakumanCount > 0) {
    section.append(text('p', winTotalLabel(winner.yakumanCount, winner.han)));
  } else {
    const bonuses = document.createElement('div');
    bonuses.className = 'win-bonuses';
    bonuses.append(text('p', t('result.detail.normalDora', { count: winner.doraCounts.normal, han: winner.dora.normal })));
    bonuses.append(text('p', t('result.detail.uraDora', { count: winner.doraCounts.ura, han: winner.dora.ura })));
    bonuses.append(text('p', t('result.detail.redDora', { count: winner.doraCounts.red, han: winner.dora.red })));
    section.append(bonuses, text('p', winTotalLabel(winner.yakumanCount, winner.han,
      winner.yaku.some(yaku => yaku.id === 'renhou'))));
  }
  section.append(createResultDoraRow(view.doraIndicators, false));
  if (view.rules.uraDora && seat.riichi && view.uraDoraIndicators) section.append(createResultDoraRow(view.uraDoraIndicators, true));
  if (winner.fu !== null) {
    section.append(text('p', t('result.detail.fu', { fu: winner.fu })));
    const details = document.createElement('details');
    details.className = 'fu-details';
    details.append(text('summary', t('result.fu.heading')));
    const breakdown = document.createElement('ul');
    for (const entry of winner.fuEntries) breakdown.append(text('li', t('result.detail.fuEntry', { name: fuEntryLabel(entry), fu: entry.fu })));
    details.append(breakdown, text('p', t('result.detail.rawFu', { fu: winner.rawFu ?? winner.fu })), text('p', t('result.detail.finalFu', { fu: winner.fu })));
    section.append(details);
  }

  const payments = view.result!.payments.filter(payment => payment.recipientId === winner.winnerId);
  const depositPoints = view.result!.deposits?.recipientId === winner.winnerId ? view.result!.deposits.points : 0;
  const settledPoints = payments.reduce((sum, payment) => sum + payment.points, 0) + depositPoints;
  const received = settledPoints || winner.totalPoints;
  const tier = scoreTierDisplayName(winner.scoreTier, winner.yakumanCount);
  const method = t('result.detail.method', { seat: seat.isDealer ? t('result.seat.dealer') : t('result.seat.child'), method: winner.method === 'ron' ? t('result.win.ron') : t('result.win.tsumo') });
  section.append(text('p', t('result.detail.received', { tier: tier ? `${tier} ` : '', points: formatNumber(received), method }), 'win-score'));
  section.append(text('p', t('result.payment.heading')));
  const paymentList = document.createElement('ul');
  paymentList.className = 'win-payments';
  if (payments.length) {
    for (const payment of payments) {
      paymentList.append(text('li', t('result.payment.seatedDetailed', { payer: playerName(view, payment.payerId), seat: view.seats[payment.payerId].isDealer ? t('result.seat.dealer') : t('result.seat.child'), winner: playerName(view, winner.winnerId), points: formatNumber(payment.points), base: payment.basePoints, honba: payment.honbaPoints, noten: payment.notenPoints ? t('result.payment.notenSuffix', { points: payment.notenPoints }) : '' })));
    }
  } else {
    paymentList.append(text('li', t('result.settlement.none')));
  }
  section.append(paymentList);
  if (depositPoints > 0) section.append(text('p', t('result.detail.deposit', { points: formatNumber(depositPoints) })));
  section.append(text('p', payments.some(payment => payment.recipientId === view.result!.dealerId) || winner.winnerId === view.result!.dealerId
    ? t('result.progress.continue') : t('result.progress.change')));
  container.append(section);
}

export function onlineResultTitle(view: PlayerGameView): string {
  const result = view.result;
  if (!result) return '';
  if (view.status === 'match-ended' || result.matchEnded) return t('result.title.matchEnded', { format: view.format === 'tonnan' ? t('result.match.tonnan') : t('result.match.tonpu') });
  return result.reason === 'nagashi-mangan' ? t('result.title.nagashi')
    : result.reason in abortiveKeys ? t('result.title.abortive', { reason: t(abortiveKeys[result.reason as keyof typeof abortiveKeys]) })
      : result.reason === 'draw' ? t('result.title.draw')
        : result.reason === 'ron' ? t('result.title.ron') : t('result.title.tsumo');
}

/** Render only the public, server-allowlisted result into the shared dialog. */
export function renderOnlineResultContent(container: HTMLElement, view: PlayerGameView): void {
  const result = view.result;
  container.replaceChildren();
  container.hidden = result === null;
  if (!result) return;

  for (const winner of result.winners) renderWin(container, view, winner);
  const settlement = document.createElement('section');
  settlement.className = 'online-settlement';
  settlement.append(text('h2', t('result.round.heading', { wind: result.roundWind === 'south' ? t('wind.south') : t('wind.east'), round: result.roundNumber, honba: result.honba, title: onlineResultTitle(view) })));

  if (result.reason === 'nagashi-mangan') {
    const winners = result.nagashiManganWinners ?? [];
    settlement.append(text('p', t('result.winners', { names: winners.map(playerId => playerName(view, playerId)).join(t('result.summary.separator')) || t('result.none') })));
    settlement.append(text('p', t('result.round.nagashiHonba', { honba: result.honba })));
  }
  if (result.reason === 'kyuushu-kyuuhai' && result.abortiveDrawPlayerId !== undefined) {
    const declarer = view.seats[result.abortiveDrawPlayerId];
    settlement.append(text('p', t('result.round.declarer', { player: playerName(view, declarer.seat) })));
    const hand = document.createElement('ol');
    hand.className = 'winning-hand';
    hand.setAttribute('aria-label', t('accessibility.hand.abortive', { player: playerName(view, declarer.seat) }));
    for (const tile of [...(declarer.revealedHand ?? [])].sort((a, b) =>
      tileOrder(a.tile) - tileOrder(b.tile) || a.id.localeCompare(b.id))) {
      const item = document.createElement('li');
      item.append(createTileElement(tile.tile));
      hand.append(item);
    }
    settlement.append(hand);
  }
  if (result.tenpai) {
    for (const seat of view.seats) {
      settlement.append(text('p', t('result.tenpai.player', { name: playerName(view, seat.seat), status: result.tenpai[seat.seat] ? t('result.tenpai.yes') : t('result.tenpai.no') })));
      if (result.tenpai[seat.seat] && seat.revealedHand) {
        const hand = document.createElement('ol');
        hand.className = 'winning-hand';
        hand.setAttribute('aria-label', t('accessibility.hand.drawPublic', { player: playerName(view, seat.seat) }));
        for (const tile of [...seat.revealedHand].sort((a, b) => tileOrder(a.tile) - tileOrder(b.tile) || a.id.localeCompare(b.id))) {
          const item = document.createElement('li');
          item.append(createTileElement(tile.tile));
          hand.append(item);
        }
        settlement.append(hand);
      }
    }
    settlement.append(text('p', t('result.noten.explanation')));
  }
  if (result.payments.length) {
    settlement.append(text('h3', t('result.payment.list')));
    const payments = document.createElement('ul');
    for (const payment of result.payments) {
      const reason = result.reason === 'nagashi-mangan' ? t('result.payment.mangan') : payment.notenPoints ? t('result.payment.noten') : t('result.payment.base');
      payments.append(text('li', t('result.payment.detail', { payer: playerName(view, payment.payerId), recipient: playerName(view, payment.recipientId), points: formatNumber(payment.points), reason, base: payment.basePoints, honba: payment.honbaPoints, noten: payment.notenPoints ? t('result.payment.notenSuffix', { points: payment.notenPoints }) : '' })));
    }
    settlement.append(payments);
  }
  if (result.deposits) settlement.append(text('p', t('result.round.depositRecipient', { player: playerName(view, result.deposits.recipientId), points: formatNumber(result.deposits.points) })));
  else if (['four-kans', 'kyuushu-kyuuhai', 'four-winds', 'four-riichi', 'triple-ron', 'draw'].includes(result.reason)) {
    settlement.append(text('p', t('result.round.depositCarry', { count: view.round.depositSticks })));
  }

  settlement.append(text('h3', t('result.after.heading')));
  for (const seat of view.seats) {
    const delta = result.deltas[seat.seat];
    settlement.append(text('p', t('result.after.player', { name: playerName(view, seat.seat), points: formatNumber(result.after[seat.seat]), sign: delta >= 0 ? t('format.deltaPositive') : t('format.deltaNegative'), delta: formatNumber(Math.abs(delta)) })));
  }
  if (result.reason === 'nagashi-mangan') {
    settlement.append(text('p', (result.nagashiManganWinners ?? []).includes(result.dealerId) ? t('result.next.dealerContinue') : t('result.next.dealerChange')));
  } else if (result.reason in abortiveKeys) settlement.append(text('p', t('result.next.dealerHonba')));
  if (result.next) settlement.append(text('p', t('result.next.detail', { wind: result.next.roundWind === 'south' ? t('wind.south') : t('wind.east'), round: result.next.roundNumber, honba: result.next.honba, dealer: playerName(view, result.next.dealerId) })));
  if (view.status === 'match-ended' || result.matchEnded) {
    settlement.append(text('h2', t('result.title.matchEnded', { format: view.format === 'tonnan' ? t('result.match.tonnan') : t('result.match.tonpu') })));
    const rankings = [...view.seats].map(seat => ({ seat, points: result.after[seat.seat] }))
      .sort((a, b) => b.points - a.points || a.seat.seat - b.seat.seat);
    const ranking = document.createElement('ol');
    rankings.forEach(({ seat, points }, index) => ranking.append(text('li', t('result.match.ranking', { rank: index + 1, player: playerName(view, seat.seat), points: formatNumber(points) }))));
    settlement.append(ranking);
  }
  container.append(settlement);
}
