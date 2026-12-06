import { HONORS, SUITS, type Tile } from '../model/tile.ts';
import type { PublicTile } from './game-view.ts';

function tileOrder(tile: Tile): number {
  return tile.category === 'suited'
    ? SUITS.indexOf(tile.suit) * 9 + tile.rank - 1
    : 27 + HONORS.indexOf(tile.honor);
}

/** Return a display-only copy in the same order used by online result details. */
export function sortPublicHandForDisplay(tiles: readonly PublicTile[], options: { redTieBreak?: boolean } = {}): PublicTile[] {
  const redTieBreak = options.redTieBreak ?? true;
  return [...tiles].sort((a, b) =>
    tileOrder(a.tile) - tileOrder(b.tile) ||
    (redTieBreak ? Number(a.tile.isRed) - Number(b.tile.isRed) : 0) || a.id.localeCompare(b.id));
}
