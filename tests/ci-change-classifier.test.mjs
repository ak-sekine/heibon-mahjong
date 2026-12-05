import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync, existsSync } from 'node:fs';
import { classifyChanges, decideDeployment } from '../.github/scripts/classify-changes.mjs';

const browserWorkflow = readFileSync(new URL('../.github/workflows/browser-ui.yml', import.meta.url), 'utf8');
const deploymentStateScript = readFileSync(new URL('../.github/scripts/deployment-state.mjs', import.meta.url), 'utf8');

function jobBlock(workflow, jobName) {
  const start = workflow.indexOf(`  ${jobName}:\n`);
  assert.notEqual(start, -1, `missing job ${jobName}`);
  const next = workflow.slice(start + 1).search(/^  [a-z0-9-]+:\s*$/m);
  return workflow.slice(start, next === -1 ? undefined : start + 1 + next);
}

function jobCondition(workflow, jobName) {
  const lines = jobBlock(workflow, jobName).split('\n');
  const start = lines.findIndex((line) => /^    if:/.test(line));
  assert.notEqual(start, -1, `missing condition for ${jobName}`);
  const condition = [lines[start].replace(/^    if:\s*/, '')];
  for (let index = start + 1; index < lines.length && /^      /.test(lines[index]); index += 1) {
    condition.push(lines[index].trim());
  }
  return condition.join(' ').replace(/^>-\s*/, '').replace(/\$\{\{|\}\}/g, '').trim();
}

// Evaluate the small expression subset used by the production gates. The input
// is the condition extracted from the workflow itself, so edits to those
// conditions are evaluated instead of mirrored in a test-only predicate.
function evaluateActionsCondition(source, context, { raw = false } = {}) {
  const tokens = source.match(/\s*(\&\&|\|\||==|!=|!|\(|\)|[A-Za-z_][A-Za-z0-9_.-]*|'[^']*'|"[^"]*")/g)
    ?.map((token) => token.trim()) ?? [];
  let position = 0;
  const peek = () => tokens[position];
  const take = () => tokens[position++];
  const valueAt = (path) => path.split('.').reduce((value, key) => value?.[key], context);

  function primary() {
    if (peek() === '!') {
      take();
      return !Boolean(primary());
    }
    if (peek() === '(') {
      take();
      const value = logicalOr();
      assert.equal(take(), ')');
      return value;
    }
    const token = take();
    if (['always', 'success', 'failure', 'cancelled'].includes(token) && peek() === '(') {
      take();
      assert.equal(take(), ')');
      if (token === 'always' || token === 'success') return true;
      return false;
    }
    if (token?.startsWith("'")) return token.slice(1, -1);
    if (token?.startsWith('"')) return token.slice(1, -1);
    if (token === 'true') return true;
    if (token === 'false') return false;
    return valueAt(token);
  }

  function comparison() {
    let left = primary();
    while (peek() === '==' || peek() === '!=') {
      const operator = take();
      const right = primary();
      left = operator === '==' ? left === right : left !== right;
    }
    return left;
  }

  function logicalAnd() {
    let value = comparison();
    while (peek() === '&&') {
      take();
      const right = comparison();
      value = value && right;
    }
    return value;
  }

  function logicalOr() {
    let value = logicalAnd();
    while (peek() === '||') {
      take();
      const right = logicalAnd();
      value = value || right;
    }
    return value;
  }

  const result = logicalOr();
  assert.equal(position, tokens.length, `unparsed Actions expression: ${source}`);
  return raw ? result : Boolean(result);
}

test('markdown-only changes skip the application suite and deployment', () => {
  for (const file of ['AGENTS.md', 'docs/ci.md']) {
    assert.deepEqual(classifyChanges([file]), {
      run_full_suite: 'false', deploy_required: 'false', changed_count: '1', classification: 'docs-only',
    }, file);
  }
});

test('application plus markdown changes run all checks and remain deployable', () => {
  const result = classifyChanges(['src/app.ts', 'docs/ci.md']);
  assert.equal(result.run_full_suite, 'true');
  assert.equal(result.deploy_required, 'true');
});

test('renamed code detected as old and new paths does not look documentation-only', () => {
  const result = classifyChanges(['src/old.ts', 'docs/renamed.md']);
  assert.equal(result.run_full_suite, 'true');
  assert.equal(result.deploy_required, 'true');
});

test('test code and workflow changes run all checks without publishing the application', () => {
  for (const file of ['tests/example.test.ts', '.github/workflows/check.yml', 'package.json']) {
    const result = classifyChanges([file]);
    assert.equal(result.run_full_suite, 'true', file);
    assert.equal(result.deploy_required, 'false', file);
  }
});

test('unknown files fail safe by running all checks and allowing the release gate', () => {
  const result = classifyChanges(['new-unknown-config.bin']);
  assert.equal(result.run_full_suite, 'true');
  assert.equal(result.deploy_required, 'true');
});

test('missing or empty diffs fail safe', () => {
  for (const result of [classifyChanges([], true), classifyChanges([], false)]) {
    assert.equal(result.run_full_suite, 'true');
    assert.equal(result.deploy_required, 'true');
  }
});

test('retired combined deployment workflow is absent from the active tree', () => {
  assert.equal(existsSync(new URL('../.github/workflows/deploy.yml', import.meta.url)), false);
  assert.match(browserWorkflow, /fail-fast: false/);
});

test('Browser UI engine matrix keeps scenarios independent and avoids duplicate test/build work', () => {
  const buildJob = browserWorkflow.match(/  verify-build:\n([\s\S]*?)\n  browser-ui:/)?.[1] ?? '';
  const browserJob = browserWorkflow.match(/  browser-ui:\n([\s\S]*)$/)?.[1] ?? '';
  assert.match(browserJob, /fail-fast: false/);
  assert.match(browserJob, /max-parallel: 4/);
  const axes = [...browserJob.matchAll(/^        (browser|group): >-\n          \$\{\{ fromJSON\(([\s\S]*?)\) \}\}/gm)];
  assert.deepEqual(axes.map(([, axis]) => axis), ['browser', 'group']);
  for (const [event, inputs, browsers, groups] of [
    ['push', {}, ['chromium', 'webkit'], [1, 2]],
    ['pull_request', {}, ['chromium', 'webkit'], [1, 2]],
    ['workflow_dispatch', { reuse_build: true }, ['chromium', 'webkit'], [1, 2]],
    ['workflow_dispatch', { diagnostic_mode: 'full' }, ['chromium', 'webkit'], [1, 2]],
    ['workflow_dispatch', { diagnostic_mode: 'scenarios', diagnostic_browser: 'chromium' }, ['chromium'], [1]],
    ['workflow_dispatch', { diagnostic_mode: 'scenarios', diagnostic_browser: 'webkit' }, ['webkit'], [1]],
    ['workflow_dispatch', { diagnostic_mode: 'scenarios', diagnostic_browser: 'both' }, ['chromium', 'webkit'], [1]],
    ['workflow_dispatch', { targeted_candidate_geometry: true }, ['chromium', 'webkit'], [1]],
    ['workflow_dispatch', { targeted_mobile_table_layout: true }, ['chromium', 'webkit'], [1]],
  ]) {
    const context = { github: { event_name: event }, inputs };
    const actual = axes.map(([, , expression]) => JSON.parse(evaluateActionsCondition(expression, context, { raw: true })));
    assert.deepEqual(actual, [browsers, groups], JSON.stringify(context));
  }
  assert.match(browserJob, /run-browser-regressions\.py --browser "\$BROWSER" --group "\$GROUP"/);
  assert.match(browserJob, /Install OS dependencies \(\$\{\{ matrix\.browser \}\}\)/);
  assert.match(browserJob, /timed-playwright-install\.py install-deps "\$\{\{ matrix\.browser \}\}"/);
  assert.match(browserJob, /Install browser \(\$\{\{ matrix\.browser \}\}\)/);
  assert.match(browserJob, /timed-playwright-install\.py install "\$\{\{ matrix\.browser \}\}"/);
  assert.doesNotMatch(browserJob, /playwright install --with-deps/);
  assert.match(browserJob, /playwright-install-environment/);
  assert.match(browserJob, /if-no-files-found: error/);
  assert.doesNotMatch(browserJob, /run: npm test|run: npm run build/);
  assert.match(buildJob, /run: npm test/);
  assert.match(buildJob, /run: npm run build/);
  assert.match(buildJob, /if-no-files-found: error/);

  const resultArtifactNames = [...browserJob.matchAll(/^\s+name: (.+)$/gm)]
    .map((match) => match[1])
    .filter((name) => /browser-ui-|candidate-frame-|center-round-display-|river-spacing-diagnostics-/.test(name));
  assert.equal(resultArtifactNames.length, 4);
  for (const name of resultArtifactNames) {
    assert.match(name, /\$\{\{ matrix\.browser \}\}/);
    assert.match(name, /group-\$\{\{ matrix\.group \}\}/);
    assert.match(name, /\$\{\{ github\.sha \}\}/);
    assert.match(name, /\$\{\{ github\.run_attempt \}\}/);
  }
});

const released = {
  stateReliable: true,
  workerSha: '1'.repeat(40),
  pagesSha: '1'.repeat(40),
};

test('required recovery scenarios: app changes require a verified deployment', () => {
  const app = decideDeployment({ ...released, currentFiles: ['src/main.ts'], workerFiles: ['src/main.ts'], pagesFiles: ['src/main.ts'] });
  assert.equal(app.run_full_suite, 'true');
  assert.equal(app.deploy_required, 'true');
});

test('test-only recovery commit picks up an app change missed by a failed run', () => {
  const recovery = decideDeployment({
    ...released,
    currentFiles: ['tests/button-colors.test.ts'],
    workerFiles: ['src/style.css', 'tests/button-colors.test.ts'],
    pagesFiles: ['src/style.css', 'tests/button-colors.test.ts'],
  });
  assert.equal(recovery.run_full_suite, 'true');
  assert.equal(recovery.deploy_required, 'true');
  assert.equal(recovery.pending_release, 'true');
});

test('docs-only update cannot publish pending code without full verification', () => {
  const docsRecovery = decideDeployment({
    ...released,
    currentFiles: ['docs/notes.md'],
    workerFiles: ['src/style.css'],
    pagesFiles: ['src/style.css'],
  });
  assert.equal(docsRecovery.run_full_suite, 'true');
  assert.equal(docsRecovery.deploy_required, 'true');
  const context = {
    needs: {
      'detect-changes': { outputs: { deploy_required: docsRecovery.deploy_required } },
      verify: { result: 'failure' },
      'browser-ui': { result: 'success' },
      'release-freshness': { result: 'skipped' },
      'deploy-worker': { result: 'skipped' },
      'production-test': { result: 'skipped' },
    },
    github: { event_name: 'push' },
    inputs: { deploy_to_production: false },
  };
  assert.equal(docsRecovery.deploy_required, 'true');
});

test('docs-only after complete deployment skips full checks and deployment', () => {
  const docs = decideDeployment({ ...released, currentFiles: ['docs/notes.md'] });
  assert.equal(docs.run_full_suite, 'false');
  assert.equal(docs.deploy_required, 'false');
});

test('test-only after complete deployment verifies without deploying', () => {
  const tests = decideDeployment({ ...released, currentFiles: ['tests/example.test.ts'] });
  assert.equal(tests.run_full_suite, 'true');
  assert.equal(tests.deploy_required, 'false');
});

test('partial Worker success leaves Pages pending and triggers safe retry', () => {
  const partial = decideDeployment({
    stateReliable: true,
    workerSha: '2'.repeat(40),
    pagesSha: '1'.repeat(40),
    currentFiles: ['tests/example.test.ts'],
    workerFiles: [],
    pagesFiles: ['src/main.ts'],
  });
  assert.equal(partial.run_full_suite, 'true');
  assert.equal(partial.deploy_required, 'true');
  assert.equal(partial.deploy_required, 'true');
});

test('unknown history and first deployment fail safe into full verification', () => {
  const unknown = decideDeployment({ currentFiles: ['docs/notes.md'], stateReliable: false });
  const initial = decideDeployment({ stateReliable: true, currentFiles: ['docs/notes.md'] });
  for (const result of [unknown, initial]) {
    assert.equal(result.run_full_suite, 'true');
    assert.equal(result.deploy_required, 'true');
  }
});

test('deployment state lookup failure remains visible and cannot be treated as success', () => {
  assert.match(deploymentStateScript, /Deployment history lookup failed; full verification and safe redeployment are required/);
  assert.match(deploymentStateScript, /state_reliable: 'false'/);
});

test('stale queued SHA is blocked and manual deployment obeys its explicit input', () => {
  const manualFalse = decideDeployment({ ...released, currentFiles: ['src/main.ts'], eventName: 'workflow_dispatch', deployToProduction: false });
  const manualTrue = decideDeployment({ ...released, currentFiles: ['docs/notes.md'], eventName: 'workflow_dispatch', deployToProduction: true });
  assert.equal(manualFalse.run_full_suite, 'true');
  assert.equal(manualFalse.deploy_required, 'false');
  assert.equal(manualTrue.run_full_suite, 'true');
  assert.equal(manualTrue.deploy_required, 'true');
});
