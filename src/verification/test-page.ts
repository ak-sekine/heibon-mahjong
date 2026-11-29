import { t } from '../i18n/index.ts';
import { controller, render, resetLocalActionChoices } from '../main.ts';
import { startMatch } from '../game/match.ts';
import { AutomaticTurnRunner, waitForTurn } from '../game/automatic-turns.ts';
import { getTestScenario } from './test-scenarios.ts';
import { createRiverTestState } from './river-test-fixture.ts';
import { DEFAULT_GAME_RULES } from '../model/rules.ts';
import { useFixedTestSeating } from './fixed-test-seating.ts';
import './style.css';

useFixedTestSeating(controller);

const select = document.querySelector<HTMLSelectElement>('#scenario')!;
let cpu1InspectionDelay = false;
const scenarioCpuRunner = new AutomaticTurnRunner({
  wait: (milliseconds, signal) => {
    const delay = cpu1InspectionDelay ? 1500 : milliseconds;
    cpu1InspectionDelay = false;
    return waitForTurn(delay, signal);
  },
});
let activeScenarioId = select.value;
const riverControls = document.querySelector<HTMLElement>('#river-test-controls')!;
const riverCountSelect = document.querySelector<HTMLSelectElement>('#river-count')!;
const riverBadge = document.querySelector<HTMLElement>('#river-test-badge')!;
const issue37Controls = document.querySelector<HTMLElement>('#issue37-controls')!;
const issue37DoubleSelect = document.querySelector<HTMLSelectElement>('#issue37-double-yakuman')!;

function startRiverScenario(selection: string): void {
  scenarioCpuRunner.cancel();
  controller.newGame();
  controller.selectedTileId = null;
  const cpu1 = selection === 'cpu1-18';
  const count = cpu1 ? 18 : Number(selection);
  try {
    controller.match = startMatch(createRiverTestState(count, cpu1 ? 1 : 0));
  } catch (error) {
    document.querySelector('#test-status')!.textContent = error instanceof Error ? error.message : t('verification.river.error');
    return;
  }
  resetLocalActionChoices();
  activeScenarioId = 'river-test';
  document.querySelector('#scenario-help')!.textContent =
    cpu1
      ? t('verification.river.cpuHelp')
      : t('verification.river.help', { count, next: count + 1, last: count === 23 ? t('verification.river.last') : '' });
  document.querySelector('#test-status')!.textContent = cpu1
    ? t('verification.river.cpuStart')
    : t('verification.river.humanStart');
  render();
  if (cpu1) {
    cpu1InspectionDelay = true;
    void scenarioCpuRunner.runMatch(
      () => controller.match,
      match => { controller.match = match; render(); },
      render,
    ).then(() => {
      document.querySelector('#test-status')!.textContent = controller.game.players[1].river.length >= 19
        ? t('verification.river.cpuDone')
        : t('verification.cpuEnd');
    });
  }
}

function startScenario(id: string): void {
  riverControls.hidden = id !== 'river-test';
  riverBadge.hidden = id !== 'river-test';
  if (id === 'river-test') {
    issue37Controls.hidden = true;
    activeScenarioId = id;
    startRiverScenario(riverCountSelect.value);
    return;
  }
  const scenario = getTestScenario(id);
  issue37Controls.hidden = !scenario.immediateTsumo;
  if (scenario.immediateTsumo) {
    scenarioCpuRunner.cancel();
    controller.newGame();
    const rules = { ...DEFAULT_GAME_RULES, doubleYakuman: issue37DoubleSelect.value === 'on' };
    controller.match = startMatch(scenario.generateInitialGameState(controller.playerSeat), rules);
    resetLocalActionChoices();
    activeScenarioId = scenario.id;
    document.querySelector('#scenario-help')!.textContent = scenario.description;
    controller.declareTsumo();
    document.querySelector('#test-status')!.textContent =
      t('verification.tsumo.done', { enabled: rules.doubleYakuman ? 'ON' : 'OFF' });
    render();
    return;
  }
  scenarioCpuRunner.cancel();
  controller.newGame(); // cancel any scheduled CPU turn before replacing the match
  controller.selectedTileId = null;
  controller.match = startMatch(scenario.generateInitialGameState());
  resetLocalActionChoices();
  activeScenarioId = scenario.id;
  document.querySelector('#scenario-help')!.textContent = scenario.description;
  document.querySelector('#test-status')!.textContent = scenario.targetPlayerId === 0
    ? t('verification.kyuushu.human')
    : t('verification.kyuushu.cpu');
  render();
  if (scenario.targetPlayerId !== 0) {
    void scenarioCpuRunner.runMatch(
      () => controller.match,
      match => { controller.match = match; render(); },
      render,
    ).then(() => {
      document.querySelector('#test-status')!.textContent = controller.game.abortiveDrawPlayerId === scenario.targetPlayerId
        ? t('verification.kyuushu.done', { name: scenario.displayName })
        : t('verification.otherCpuEnd');
    });
  }
}

document.querySelector('#load-scenario')!.addEventListener('click', () => startScenario(select.value));
select.addEventListener('change', () => {
  issue37Controls.hidden = !select.value.startsWith('issue37-');
});
document.querySelector('#start-river-test')!.addEventListener('click', () => startRiverScenario(riverCountSelect.value));
document.querySelector('#repeat-scenario')!.addEventListener('click', () => {
  select.value = activeScenarioId;
  startScenario(activeScenarioId);
});
const requestedDebug = new URLSearchParams(window.location.search).get('debug');
if (requestedDebug === 'river') select.value = 'river-test';
if (requestedDebug === 'issue37') select.value = 'issue37-suuankou-tanki';
activeScenarioId = select.value;
startScenario(activeScenarioId);
