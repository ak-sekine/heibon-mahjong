import { t } from '../i18n/index.ts';
import { ankanGame, kakanGame, kanGame, openingAnkanGame } from './kan-fixture.ts';
import { discardTile } from '../game/discard.ts';

export const scenarioHelp = {
pon: t('verification.scenario.pon'),
'pon-multiple': t('verification.scenario.pon-multiple'),
'chi-scroll': t('verification.scenario.chi-scroll'),
opening: t('verification.scenario.opening'),
ankan: t('verification.scenario.ankan'),
daiminkan: t('verification.scenario.daiminkan'),
kakan: t('verification.scenario.kakan'),
chankan: t('verification.scenario.chankan'),
rinshan: t('verification.scenario.rinshan'),
multiple: t('verification.scenario.multiple'),
} as const;
export type Scenario = keyof typeof scenarioHelp;

/** Same physical-wall fixtures and setup actions as browser-step13-5.py. */
export function scenarioGame(mode: Scenario) {
  if (mode === 'pon') {
    const game = kanGame({
      hands: { 0: ['11z','234m','456p','678s','23z'] },
      turn: 3,
      draw: 'east',
    });
    return discardTile(game, 3, game.players[3].drawnTile!.id);
  }
  if (mode === 'pon-multiple') {
    const game = kanGame({
      hands: { 0: ['550m','234m','789s','45p','23z'] },
      turn: 1,
      draw: 'man-5',
    });
    return discardTile(game, 1, game.players[1].drawnTile!.id);
  }
  if (mode === 'chi-scroll') {
    const game = kanGame({ hands: { 0: ['23m', '444m', '50m', '6m', '789p', '12z'] }, turn: 3, draw: 'man-4' });
    return discardTile(game, 3, game.players[3].drawnTile!.id);
  }
  if (mode === 'opening') return openingAnkanGame();
  if (mode === 'ankan' || mode === 'rinshan') return ankanGame();
  if (mode === 'kakan') return kakanGame();
  if (mode === 'daiminkan') {
    const g = kanGame({ hands: { 0: ['111z','234m','456p','678s','2z'] }, turn: 3, draw: 'east', rinshan: ['south'] });
    return discardTile(g, 3, g.players[3].drawnTile!.id);
  }
  if (mode === 'chankan') return kanGame({ turn: 1, draw: 'man-1', melds: { 1: [{ type: 'pon', group: '111m' }] }, hands: { 1: ['234p','678s','22z','45s'], 0: ['23m','456p','789s','333z','66s'] } });
  return kanGame({ hands: { 0: ['1111z','5550m','234p','67s'] }, draw: 'sou-8', rinshan: ['west','north'] });
}
