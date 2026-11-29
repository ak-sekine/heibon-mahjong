import { t, formatNumber } from '../i18n/index.ts';
import type { SeatWind } from '../model/game.ts';

export type SeatLabelView = Readonly<{
  name: string;
  wind: SeatWind;
  points: number;
  isDealer: boolean;
  isSelf: boolean;
  isActive: boolean;
  displayOrder: number;
  isRiichi: boolean;
  isConnected?: boolean;
}>;

const WIND_LABELS: Readonly<Record<SeatWind, string>> = {
  east: t('wind.east'),
  south: t('wind.south'),
  west: t('wind.west'),
  north: t('wind.north'),
};

function span(className: string, content: string): HTMLSpanElement {
  const node = document.createElement('span');
  node.className = className;
  node.textContent = content;
  return node;
}

/** Render one compact player row shared by offline and online tables. */
export function renderSeatLabel(label: HTMLElement, view: SeatLabelView): void {
  label.className = 'seat-label';
  label.dataset.active = String(view.isActive);
  label.dataset.self = String(view.isSelf);
  label.dataset.displayOrder = String(view.displayOrder);

  const name = span('seat-name', view.name);
  name.title = view.name;
  name.setAttribute('aria-label', view.name);
  const details = document.createElement('span');
  details.className = 'seat-details';
  details.append(span('seat-wind', WIND_LABELS[view.wind]));
  if (view.isDealer) details.append(span('seat-role', t('table.seat.dealer')));

  const score = span('seat-points', t('result.score.points', { points: formatNumber(view.points) }));
  label.replaceChildren(name, details, score);

  // DOM order also carries the screen-reader order: viewer/self first, then
  // the other seats in relative turn order.
  const strip = label.parentElement;
  if (strip?.classList.contains('score-strip')) {
    const rows = Array.from(strip.children)
      .filter((child): child is HTMLElement => child.classList.contains('seat-label'))
      .sort((first, second) => Number(first.dataset.displayOrder) - Number(second.dataset.displayOrder));
    strip.append(...rows);
  }
}

export type TableRoundView = Readonly<{
  roundNumber: number;
  honba: number;
  liveWallCount: number;
  deadWallCount?: number;
}>;

export function renderRoundLabel(roundLabel: HTMLElement, view: Pick<TableRoundView, 'roundNumber' | 'honba'> & { roundWind?: 'east' | 'south' }): void {
  const wind = view.roundWind === 'south' ? t('wind.south') : t('wind.east');
  roundLabel.textContent = view.honba > 0 ? t('table.round.honba', { wind, round: view.roundNumber, honba: view.honba }) : t('table.round.basic', { wind, round: view.roundNumber });
  roundLabel.setAttribute('aria-label', roundLabel.textContent);
  roundLabel.title = roundLabel.textContent;
}

export function renderWallCount(wallCount: HTMLElement, view: Pick<TableRoundView, 'liveWallCount' | 'deadWallCount'>): void {
  const live = span('wall-live-count', t('table.wall.live', { count: view.liveWallCount }));
  const dead = view.deadWallCount === undefined
    ? null
    : span('wall-dead-count', t('table.wall.dead', { count: view.deadWallCount }));
  wallCount.replaceChildren(live, ...(dead ? [dead] : []));
}

/** Keep the round and wall readout in the same central panel in both modes. */
export function renderTableRoundInfo(
  roundLabel: HTMLElement,
  wallCount: HTMLElement,
  view: TableRoundView,
): void {
  renderRoundLabel(roundLabel, view);
  renderWallCount(wallCount, view);
}

export function setActionStatus(status: HTMLElement, message: string): void {
  status.textContent = message;
}
