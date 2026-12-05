import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, openSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { validateCommitDiff, validateMainTipDocsOnly } from '../.github/scripts/validate-main-tip-docs-only.mjs';
const a = 'a'.repeat(40), b = 'b'.repeat(40);
const valid = path => ({ status: 'M', path, oldMode: '100644', newMode: '100644' });
test('accepts equal tip and ancestor-only non-delivered Markdown', () => {
  assert.equal(validateMainTipDocsOnly({ candidate: a, latest: a, ancestor: false, entries: [] }).ok, true);
  assert.equal(validateMainTipDocsOnly({ candidate: a, latest: b, ancestor: true, entries: [valid('docs/operations/environments.md'), valid('docs/verification/result.md')] }).ok, true);
});
test('rejects mixed, reverted, non-ancestor, incomplete, bounded, renamed, and special-file changes', () => {
  const cases = [
    { ancestor: false, entries: [valid('docs/operations/x.md')] }, { ancestor: true, entries: [valid('src/app.ts')] },
    { ancestor: true, entries: [{ ...valid('docs/operations/x.md'), status: 'D' }] }, { ancestor: true, entries: [{ ...valid('docs/operations/x.md'), oldMode: '120000' }] },
    { ancestor: true, entries: [{ ...valid('docs/operations/x.md'), newMode: '120000' }] }, { ancestor: true, complete: false, entries: [valid('docs/operations/x.md')] },
    { ancestor: true, entries: Array.from({ length: 129 }, () => valid('docs/operations/x.md')) },
  ];
  for (const extra of cases) assert.equal(validateMainTipDocsOnly({ candidate: a, latest: b, entries: [], ...extra }).ok, false);
});
test('requires every ancestor commit to have a non-empty ordinary raw-diff entry', () => {
  assert.equal(validateCommitDiff([valid('docs/operations/x.md')]).ok, true);
  assert.equal(validateCommitDiff([]).ok, false);
  assert.equal(validateCommitDiff([{ ...valid('docs/operations/x.md'), status: 'R' }]).ok, false);
});
test('CLI accepts two document commits and rejects code-then-revert history', () => {
  const root = mkdtempSync(path.join(tmpdir(), 'main-tip-docs-'));
  const run = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim();
  const raw = path.join(root, 'raw');
  try {
    run('init', '-q'); run('config', 'user.name', 'fixture'); run('config', 'user.email', 'fixture@example.invalid');
    mkdirSync(path.join(root, 'docs', 'operations'), { recursive: true }); writeFileSync(path.join(root, 'docs/operations/a.md'), 'a'); run('add', '.'); run('commit', '-qm', 'a'); const base = run('rev-parse', 'HEAD');
    writeFileSync(path.join(root, 'docs/operations/b.md'), 'b'); run('add', '.'); run('commit', '-qm', 'b'); const second = run('rev-parse', 'HEAD');
    execFileSync('git', ['diff-tree', '--raw', '-z', '--no-commit-id', '-r', '--no-renames', `${second}^`, second], { cwd: root, stdio: ['ignore', openSync(raw, 'w'), 'inherit'] });
    const cli = path.resolve(import.meta.dirname, '../.github/scripts/validate-main-tip-docs-only.mjs');
    execFileSync(process.execPath, [cli, second, second, 'true', raw], { stdio: 'pipe' });
    writeFileSync(path.join(root, 'src.tmp'), 'code'); run('add', '.'); run('commit', '-qm', 'code'); const code = run('rev-parse', 'HEAD');
    run('rm', 'src.tmp'); run('commit', '-qam', 'revert code'); const reverted = run('rev-parse', 'HEAD');
    execFileSync('git', ['diff-tree', '--raw', '-z', '--no-commit-id', '-r', '--no-renames', `${reverted}^`, reverted], { cwd: root, stdio: ['ignore', openSync(raw, 'w'), 'inherit'] });
    assert.throws(() => execFileSync(process.execPath, [cli, code, reverted, 'true', raw], { stdio: 'pipe' }));
    assert.notEqual(base, second);
  } finally { rmSync(root, { recursive: true, force: true }); }
});
