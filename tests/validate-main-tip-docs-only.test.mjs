import test from 'node:test';
import assert from 'node:assert/strict';
import { validateMainTipDocsOnly } from '../.github/scripts/validate-main-tip-docs-only.mjs';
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
