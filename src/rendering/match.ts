import { getLocale, t } from '../i18n/index.ts';
import { formatNumber } from '../i18n/index.ts';
import type { MatchState } from '../model/match.ts';
import { rankPlayers } from '../game/match.ts';
import { createTileElement } from './tile-svg.ts';
import { renderDepositSticks } from './deposit-sticks.ts';
import { HONORS, SUITS, type Tile } from '../model/tile.ts';
import { renderRoundLabel } from './shared-table-components.ts';
const defaultNames = () => [t('player.self'),'CPU1','CPU2','CPU3'];
const renderedSettlements = new WeakMap<HTMLElement, MatchState['lastSettlement']>();
const abortiveNames = () => ({
  'four-kans': t('result.abort.four-kans'),
  'kyuushu-kyuuhai': t('result.abort.kyuushu-kyuuhai'),
  'four-winds': t('result.abort.four-winds'),
  'four-riichi': t('result.abort.four-riichi'),
  'triple-ron': t('result.abort.triple-ron'),
} as const);
function tileOrder(tile: Tile): number {
  return tile.category === 'suited' ? SUITS.indexOf(tile.suit) * 9 + tile.rank - 1 : 27 + HONORS.indexOf(tile.honor);
}
export function renderMatch(match: MatchState, names: readonly string[] = defaultNames()): void {
  const round=document.querySelector<HTMLElement>('#table-round');
  if(round) renderRoundLabel(round, { roundWind: match.roundWind, roundNumber: match.roundNumber, honba: match.honba });
  const deposits = document.querySelector<HTMLElement>('#deposit-sticks');
  if (deposits) renderDepositSticks(deposits, match.depositSticks);
  const panel = document.querySelector<HTMLElement>('#match-result')!;
  // A locale change needs fresh text even when the settlement object is unchanged.
  if (renderedSettlements.has(panel) && renderedSettlements.get(panel) === match.lastSettlement && panel.dataset.renderLocale === getLocale()) return;
  renderedSettlements.set(panel, match.lastSettlement);
  panel.dataset.renderLocale = getLocale();
  panel.hidden = !match.lastSettlement;
  panel.replaceChildren();
  const result = match.lastSettlement;
  if (!result) return;
  const text = (tag: string, textContent: string) => Object.assign(document.createElement(tag),{textContent});
  const title = result.reason === 'draw' ? t('result.title.draw')
    : result.reason === 'nagashi-mangan' ? t('result.title.nagashi')
      : result.reason in abortiveNames() ? t('result.abort.title', { reason: abortiveNames()[result.reason as keyof ReturnType<typeof abortiveNames>] })
        : result.reason === 'ron' ? t('result.title.ron') : t('result.title.tsumo');
  panel.append(text('h2',t('result.round.plainHeading', { wind: result.roundWind === 'south' ? t('wind.south') : t('wind.east'), round: result.roundNumber, honba: result.honba, title })));
  if (result.reason === 'nagashi-mangan') {
    const winners = result.nagashiManganWinners ?? [];
    panel.append(text('p',t('result.winners', { names: winners.map(id=>names[id]).join(t('result.summary.separator')) })));
    panel.append(text('p',t('result.nagashi.detail', { honba: result.honba })));
  }
  if (result.reason === 'kyuushu-kyuuhai' && match.game.abortiveDrawPlayerId !== undefined) {
    const player = match.game.players[match.game.abortiveDrawPlayerId];
    panel.append(text('p', t('result.declarer', { name: names[player.id] })));
    const hand = document.createElement('ol');
    hand.className = 'winning-hand';
    hand.setAttribute('aria-label', t('accessibility.abortHand', { name: names[player.id] }));
    const tiles = [...player.hand, ...(player.drawnTile ? [player.drawnTile] : [])]
      .sort((a, b) => tileOrder(a.tile) - tileOrder(b.tile) || a.id.localeCompare(b.id));
    for (const tile of tiles) {
      const item = document.createElement('li');
      item.append(createTileElement(tile.tile));
      hand.append(item);
    }
    panel.append(hand);
  }
  if (result.tenpai) {
    for (const player of match.game.players) {
      panel.append(text('p',t('result.tenpai.player', { name: names[player.id], status: result.tenpai[player.id] ? t('result.tenpai.yes') : t('result.tenpai.no') })));
      if (result.tenpai[player.id]) {
        const hand = document.createElement('ol'); hand.className = 'winning-hand'; hand.setAttribute('aria-label',t('accessibility.drawHand', { name: names[player.id] }));
        const tiles = [...player.hand, ...(player.drawnTile ? [player.drawnTile] : [])]
          .sort((a, b) => tileOrder(a.tile) - tileOrder(b.tile) || a.id.localeCompare(b.id));
        for (const tile of tiles) { const item = document.createElement('li'); item.append(createTileElement(tile.tile)); hand.append(item); }
        panel.append(hand);
      }
    }
    panel.append(text('p',t('result.noten.explanation')));
  }
  for (const payment of result.payments) panel.append(text('p',t('result.payment.detail', { payer: names[payment.payerId], recipient: names[payment.recipientId], points: formatNumber(payment.points), reason: result.reason === 'nagashi-mangan' ? t('result.payment.mangan') : t('result.payment.base'), base: payment.basePoints, honba: payment.honbaPoints, noten: payment.notenPoints ? t('result.payment.notenSuffix', { points: payment.notenPoints }) : '' })));
  if (result.deposits) panel.append(text('p',t('result.deposit.recipient', { name: names[result.deposits.recipientId], points: result.deposits.points })));
  else if (['four-kans','kyuushu-kyuuhai','four-winds','four-riichi','triple-ron','draw'].includes(result.reason)) {
    panel.append(text('p',t('result.deposit.carry', { count: match.depositSticks })));
  }
  panel.append(text('h3',t('result.after.heading')));
  for (let id=0;id<4;id++) panel.append(text('p',t('result.after.player', { name: names[id], points: formatNumber(result.after[id]), sign: result.deltas[id]>=0 ? t('format.deltaPositive') : t('format.deltaNegative'), delta: formatNumber(Math.abs(result.deltas[id])) })));
  if (result.reason === 'nagashi-mangan') {
    const repeated = (result.nagashiManganWinners ?? []).includes(result.dealerId);
    panel.append(text('p', repeated ? t('result.next.dealerContinue') : t('result.next.dealerChange')));
  } else if (result.reason in abortiveNames()) panel.append(text('p',t('result.next.dealerHonba')));
  if (result.next) panel.append(text('p',t('result.next.detail', { wind: result.next.roundWind === 'south' ? t('wind.south') : t('wind.east'), round: result.next.roundNumber, honba: result.next.honba, dealer: names[result.next.dealerId] })));
  if (result.matchEnded) {
    panel.append(text('h2', t('result.match.end', { format: match.format === 'tonnan' ? t('result.match.tonnan') : t('result.match.tonpu') })));
    const ranking = document.createElement('ol');
    for (const player of rankPlayers(match)) ranking.append(text('li',t('result.match.fullRank', { rank: player.rank, name: names[player.playerId], points: formatNumber(player.points) })));
    panel.append(ranking);
  }
}
