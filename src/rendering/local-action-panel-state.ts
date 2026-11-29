import { t } from '../i18n/index.ts';
import type { ActionButtonState, ActionChoiceOption, ActionPanelState } from '../ui/action-panel.ts';
import { choiceAccessibleLabel } from '../ui/action-panel.ts';
import type { MatchState } from '../model/match.ts';
import type { PlayerId } from '../model/game.ts';
import { canDeclareRiichi } from '../game/riichi.ts';
import { canDeclareTsumo } from '../game/tsumo.ts';
import { canDeclareRon } from '../game/ron.ts';
import { canDeclareKyuushuKyuuhai } from '../game/special-draws.ts';
import { isForbiddenDiscard } from '../game/melds.ts';
import { kuikaeDiscardNotice } from '../ui/kuikae-feedback.ts';
import { canDiscard } from '../game/discard.ts';
import { getKanOptions } from '../game/kan.ts';
import { getCallOptions } from '../game/calls.ts';
import { actionChoicesForDisplay } from '../ui/action-panel.ts';
import { tileLabel } from './tile-svg.ts';

const defaultSeatNames = () => [t('player.self'), 'CPU1', 'CPU2', 'CPU3'] as const;
const button = (visible: boolean, enabled: boolean, label: string): ActionButtonState => ({ visible, enabled, label });

/** Convert the local match state and existing rule helpers into the shared panel contract. */
export function createLocalActionPanelState(
  match: MatchState,
  selectedTileId: string | null,
  progressing: boolean,
  kanChoicesOpen: boolean,
  viewerSeat = 0,
  seatNames: readonly string[] = defaultSeatNames(),
): ActionPanelState {
  const game = match.game;
  const playerId = viewerSeat as PlayerId;
  const player = game.players[playerId];
  const ownTurn = match.status === 'playing' && player.control === 'human' && canDiscard(game, playerId);
  const selected = [...player.hand, ...(player.drawnTile ? [player.drawnTile] : [])]
    .find(tile => tile.id === selectedTileId);
  const discardTile = player.riichi ? player.drawnTile : selected;
  const forbiddenDiscard = Boolean(discardTile && isForbiddenDiscard(player, discardTile.id));
  const discardVisible = ownTurn;
  const canRiichi = Boolean(ownTurn && selected && canDeclareRiichi(game, playerId, selected.id, match.points[viewerSeat]));
  const canTsumo = ownTurn && player.control === 'human' && canDeclareTsumo(game, playerId);
  const kanOptions = getKanOptions(game, playerId);
  const kyuushu = ownTurn && canDeclareKyuushuKyuuhai(game, playerId);
  const canRon = player.control === 'human' && canDeclareRon(game, playerId);
  const callOptions = game.phase === 'awaiting-call' ? getCallOptions(game, playerId) : [];
  const callTarget = callOptions.length
    ? game.players[callOptions[0].fromPlayerId].river.find(tile => tile.id === callOptions[0].calledTileId)?.tile ?? null
    : null;
  const allCallChoices: ActionChoiceOption[] = callOptions.map(option => {
    const label = option.type === 'pon' ? t('action.pon') : option.type === 'daiminkan' ? t('action.daiminkan') : t('action.chi');
    return {
      id: option.id,
      label,
      operationType: option.type,
      tiles: option.tiles,
      accessibleLabel: choiceAccessibleLabel(label, option.tiles),
      enabled: !progressing,
    };
  });
  const callChoices = actionChoicesForDisplay('call', allCallChoices);
  const callCount = (operation: 'pon' | 'chi' | 'daiminkan'): number => callChoices.filter(option => option.operationType === operation).length;
  const kanChoices: ActionChoiceOption[] = kanOptions.map(option => ({
    id: option.id,
    label: option.meld.type === 'ankan' ? t('action.ankan') : t('action.kakan'),
    operationType: option.meld.type,
    tiles: option.meld.tiles,
    enabled: !progressing,
  }));

  let actionStatus: string;
  if (progressing) actionStatus = t('status.progress.round');
  else if (match.status === 'round-ended') actionStatus = t('status.round.ended');
  else if (match.status === 'match-ended') actionStatus = t('status.match.ended', { format: match.format === 'tonnan' ? t('result.match.tonnan') : t('result.match.tonpu') });
  else if (game.phase === 'wall-exhausted') actionStatus = t('status.wall.exhausted');
  else if (game.phase === 'awaiting-call') actionStatus = t('status.decision.call');
  else if (game.phase === 'awaiting-ron') actionStatus = t('status.decision.ron');
  else if (!ownTurn) actionStatus = t('status.turn.other', { player: seatNames[game.turnPlayerId] });
  else if (player.riichi) actionStatus = t('status.riichi');
  else if (forbiddenDiscard) actionStatus = kuikaeDiscardNotice();
  else if (selected) actionStatus = t('status.selected.tile', { tile: tileLabel(selected.tile) });
  else actionStatus = t('status.turn.choose');

  const roundResultAvailable = match.lastSettlement !== null;

  return {
    buttons: {
      discard: button(discardVisible, discardVisible && !progressing && Boolean(discardTile) && !forbiddenDiscard, player.riichi ? t('action.discard.drawn') : t('action.discard')),
      riichi: button(canRiichi, canRiichi && !progressing, t('action.riichi')),
      tsumo: button(canTsumo, canTsumo && !progressing, t('action.tsumo')),
      kyuushu: button(kyuushu, kyuushu && !progressing, t('action.kyuushu')),
      'kan-toggle': button(kanOptions.length > 0, kanOptions.length > 0 && !progressing, t('action.kan')),
      'call-pon': button(callCount('pon') > 0, callCount('pon') > 0 && !progressing, t('action.pon')),
      'call-kan': button(callCount('daiminkan') > 0, callCount('daiminkan') > 0 && !progressing, t('action.kan')),
      'call-chi': button(callCount('chi') > 0, callCount('chi') > 0 && !progressing, t('action.chi')),
      ron: button(canRon, canRon && !progressing, t('action.ron')),
      'pass-ron': button(canRon, canRon && !progressing, t('action.pass.ron')),
      'pass-call': button(callChoices.length > 0, callChoices.length > 0 && !progressing, t('action.pass.call')),
      'next-round': button(match.status === 'round-ended', match.status === 'round-ended' && !progressing, t('action.nextRound')),
      'show-result': button(roundResultAvailable, roundResultAvailable, t('action.roundResult')),
      'show-match-result': button(match.status === 'match-ended' && Boolean(match.lastSettlement?.matchEnded),
        match.status === 'match-ended' && Boolean(match.lastSettlement?.matchEnded), t('action.matchResult')),
    },
    actionStatus,
    progressing: progressing,
    callGroup: { visible: callChoices.length > 0, status: '', options: callChoices, target: callTarget },
    kanGroup: {
      visible: kanChoicesOpen && kanChoices.length > 0,
      status: '',
      options: kanChoices,
    },
    ronGroup: {
      visible: canRon,
      status: '',
    },
    roundActionsVisible: roundResultAvailable,
    ronPending: canRon,
    gameEnded: game.phase === 'won',
    resultAvailable: roundResultAvailable,
  };
}
