import { t } from '../i18n/index.ts';
import type { ActionButtonState, ActionChoiceOption, ActionPanelState } from '../ui/action-panel.ts';
import { choiceAccessibleLabel } from '../ui/action-panel.ts';
import { actionChoicesForDisplay } from '../ui/action-panel.ts';
import type { PlayerGameView } from './game-view.ts';

import { KUIKAE_DISCARD_NOTICE } from '../ui/kuikae-feedback.ts';

export function isOnlineKuikaeSelection(view: PlayerGameView, tileId: string): boolean {
  return view.status === 'playing' && view.phase === 'awaiting-discard' &&
    view.turnPlayerId === view.viewerSeat && !view.self.decision && !view.seats[view.viewerSeat].riichi &&
    Array.isArray(view.self.kuikaeForbiddenTileIds) && view.self.kuikaeForbiddenTileIds.includes(tileId);
}

const button = (visible: boolean, enabled: boolean, label: string): ActionButtonState => ({ visible, enabled, label });

function displayName(seat: PlayerGameView['seats'][number]): string {
  return seat.name;
}

/** Map only the viewer-scoped, server-provided legal operations into the shared panel contract. */
export function createOnlineActionPanelState(
  view: PlayerGameView,
  selectedTileId: string | null,
  actionPending: boolean,
  decisionPending: boolean,
  kanChoicesOpen: boolean,
  secondsLeft: number | null,
  notice = '',
): ActionPanelState {
  const active = view.status === 'playing';
  const decision = view.self.decision;
  const viewer = view.seats[view.viewerSeat];
  const ownTurn = active && view.turnPlayerId === view.viewerSeat && decision === null;
  const discardTileId = viewer.riichi
    ? viewer.drawnTile?.id ?? null
    : selectedTileId && view.self.discardableTileIds.includes(selectedTileId) ? selectedTileId : null;
  const expired = Boolean(decision && secondsLeft === 0);
  const callsAllowed = Boolean(decision?.type === 'call' && !decision.answered && !expired && !decisionPending);
  const ronAllowed = Boolean(decision?.type === 'ron' && !decision.answered && view.self.canRon && !expired);
  const allCallChoices: ActionChoiceOption[] = decision?.type === 'call'
    ? view.self.callOptions.map(option => {
      const label = option.type === 'pon' ? t('action.pon') : option.type === 'chi' ? t('action.chi') : t('action.daiminkan');
      const operationType: NonNullable<ActionChoiceOption['operationType']> = option.type === 'pon' ? 'pon' : option.type === 'chi' ? 'chi' : 'daiminkan';
      return {
        id: option.id,
        label,
        operationType,
        tiles: option.tiles,
        accessibleLabel: choiceAccessibleLabel(label, option.tiles),
        enabled: callsAllowed && !actionPending,
      } satisfies ActionChoiceOption;
    }) : [];
  const callChoices = actionChoicesForDisplay('call', allCallChoices);
  const callCount = (operation: 'pon' | 'chi' | 'daiminkan'): number => callChoices.filter(option => option.operationType === operation).length;
  const firstCall = view.self.callOptions[0];
  const callTarget = firstCall?.tiles.find(tile => tile.id === firstCall.calledTileId)?.tile ?? null;
  const kanChoices: ActionChoiceOption[] = view.self.kanOptions.map(option => {
    const operationType: NonNullable<ActionChoiceOption['operationType']> = option.type === 'ankan' ? 'ankan' : 'kakan';
    return {
      id: option.id,
      label: operationType === 'ankan' ? t('action.ankan') : t('action.kakan'),
      operationType,
      tiles: option.tiles,
      enabled: !actionPending && active && decision === null,
    } satisfies ActionChoiceOption;
  });
  const seconds = secondsLeft === null ? 0 : secondsLeft;
  const decisionStatus = !decision ? '' : expired
    ? t('status.decision.expired')
    : decision.answered
      ? t('status.decision.answered.seconds', { seconds })
      : t('status.decision.remaining', { decision: decision.type === 'ron' ? t('status.decision.ronName') : t('status.decision.callName'), seconds });

  let actionStatus: string;
  if (actionPending) actionStatus = decisionPending
    ? t('status.decision.sending', { detail: decision?.type === 'call' ? ` ${decisionStatus}` : '' })
    : t('status.action.pending');
  else if (notice) actionStatus = notice;
  else if (decision?.answered) actionStatus = t('status.decision.accepted');
  else if (decision?.type === 'call') actionStatus = t('status.decision.call');
  else if (decision?.type === 'ron') actionStatus = t('status.decision.ron');
  else if (view.status === 'round-ended') actionStatus = view.self.nextRoundReady
    ? t('status.wait.players') : t('status.round.ended');
  else if (view.status === 'match-ended') actionStatus = t('status.match.ended', { format: view.format === 'tonnan' ? t('result.match.tonnan') : t('result.match.tonpu') });
  else if (view.status === 'aborted') actionStatus = view.abortReason === 'participant-left'
    ? t('status.match.abort.left')
    : t('status.match.abort');
  else if (view.phase === 'awaiting-ron') actionStatus = t('status.decision.ron');
  else if (view.phase === 'awaiting-call') actionStatus = t('status.decision.call');
  else if (view.turnPlayerId !== view.viewerSeat) actionStatus = t('status.turn.other', { player: displayName(view.seats[view.turnPlayerId]) });
  else if (selectedTileId && isOnlineKuikaeSelection(view, selectedTileId)) actionStatus = KUIKAE_DISCARD_NOTICE;
  else if (view.self.discardableTileIds.length) actionStatus = discardTileId ? t('status.tile.selected') : t('status.tile.choose');
  else actionStatus = t('status.server.wait');

  const resultAvailable = view.result !== null;
  const showResult = resultAvailable;
  const nextRound = view.status === 'round-ended';
  const nextRoundReady = view.self.nextRoundReady;

  return {
    buttons: {
      discard: button(ownTurn, ownTurn && !actionPending && discardTileId !== null, viewer.riichi ? t('action.discard.drawn') : t('action.discard')),
      riichi: button(ownTurn && discardTileId !== null && view.self.riichiTileIds.includes(discardTileId),
        !actionPending && ownTurn && discardTileId !== null && view.self.riichiTileIds.includes(discardTileId), t('action.riichi')),
      tsumo: button(ownTurn && view.self.canTsumo, ownTurn && view.self.canTsumo && !actionPending, t('action.tsumo')),
      kyuushu: button(ownTurn && view.self.canKyuushuKyuuhai, ownTurn && view.self.canKyuushuKyuuhai && !actionPending, t('action.kyuushu')),
      'kan-toggle': button(ownTurn && kanChoices.length > 0, ownTurn && kanChoices.length > 0 && !actionPending, t('action.kan')),
      'call-pon': button(callCount('pon') > 0 && callsAllowed, callCount('pon') > 0 && callsAllowed && !actionPending, t('action.pon')),
      'call-kan': button(callCount('daiminkan') > 0 && callsAllowed, callCount('daiminkan') > 0 && callsAllowed && !actionPending, t('action.kan')),
      'call-chi': button(callCount('chi') > 0 && callsAllowed, callCount('chi') > 0 && callsAllowed && !actionPending, t('action.chi')),
      ron: button(decision?.type === 'ron', ronAllowed && !actionPending, t('action.ron')),
      'pass-ron': button(decision?.type === 'ron', ronAllowed && !actionPending, t('action.pass.ron')),
      'pass-call': button(decision?.type === 'call', callsAllowed && !actionPending, t('action.pass.call')),
      'next-round': button(nextRound,
        nextRound && !nextRoundReady && !actionPending,
        nextRoundReady ? t('status.wait.players.ellipsis') : t('action.nextRound')),
      'show-result': button(showResult, showResult, t('action.roundResult')),
      'show-match-result': button(view.status === 'match-ended' && Boolean(view.result?.matchEnded),
        view.status === 'match-ended' && Boolean(view.result?.matchEnded), t('action.matchResult')),
    },
    actionStatus,
    progressing: actionPending,
    callGroup: {
      visible: decision?.type === 'call' && !decision.answered && !expired && !decisionPending,
      status: decision?.type === 'call' ? decisionStatus : '',
      options: callChoices,
      target: callTarget,
    },
    kanGroup: {
      visible: kanChoicesOpen && ownTurn && kanChoices.length > 0,
      status: '',
      options: kanChoices,
    },
    ronGroup: {
      visible: decision?.type === 'ron',
      status: decision?.type === 'ron' ? decisionStatus : '',

    },
    roundActionsVisible: showResult || nextRound,
    ronPending: decision?.type === 'ron' && ronAllowed,
    gameEnded: false,
    resultAvailable,
  };
}
