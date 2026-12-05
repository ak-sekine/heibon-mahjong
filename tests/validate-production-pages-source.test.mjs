import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { validateProductionPagesSource } from '../.github/scripts/validate-production-pages-source.mjs';
import { REQUIRED_ENVIRONMENT_JOBS } from '../.github/scripts/check-browser-ui-matrix.mjs';

const sha = 'a'.repeat(40), digest = 'sha256:' + 'b'.repeat(64);
function fixture() {
  const expected = { repository: 'ak-sekine/heibon-mahjong', workflowId: 415213931, workflowPath: '.github/workflows/environments.yml', branch: 'issue/75-development-ui-isolation', sha, mainSha: sha, runId: 123, attempt: 1, artifactId: 456, digest, productionWorkerUrl: 'https://heibon-mahjong-online.ak-sekine.workers.dev' };
  const run = { id: 123, workflow_id: 415213931, path: expected.workflowPath, event: 'push', head_branch: expected.branch, head_sha: sha, run_attempt: 1, status: 'completed', conclusion: 'success', repository: { full_name: expected.repository }, head_repository: { full_name: expected.repository } };
  const audit = { name: 'audit', run_id: 123, run_attempt: 1, head_sha: sha, status: 'completed', conclusion: 'success', steps: [{ name: 'Audit the same-run production Pages artifact without publishing', conclusion: 'success' }] };
  const jobs = REQUIRED_ENVIRONMENT_JOBS.map(name => name === 'audit' ? audit : ({ name, run_id: 123, run_attempt: 1, head_sha: sha, status: 'completed', conclusion: 'success' }));
  const artifact = { id: 456, name: `pages-dist-${sha}-1`, digest, expired: false, expires_at: '2099-01-01T00:00:00Z', workflow_run: { id: 123, head_sha: sha, head_branch: expected.branch, repository_id: 1415016053, head_repository_id: 1415016053 } };
  const zipBytes = Buffer.from('verified zip bytes');
  expected.digest = 'sha256:' + createHash('sha256').update(zipBytes).digest('hex'); artifact.digest = expected.digest;
  const files = new Map([['index.html', '<main>production</main>'], ['manifest.webmanifest', '{"id": "/heibon-mahjong/", "start_url": "/heibon-mahjong/", "scope": "/heibon-mahjong/"}'], ['sw.js', 'heibon-mahjong-shell-'], ['THIRD-PARTY-NOTICES.txt', readFileSync('node_modules/vite/LICENSE.md')]]);
  files.set('assets/app.js', expected.productionWorkerUrl);
  return { expected, run, jobs, artifact, zipBytes, files };
}
test('accepts one explicit successful candidate run and production artifact', () => {
  const f = fixture(); assert.deepEqual(validateProductionPagesSource(f), { runId: 123, attempt: 1, artifactId: 456, digest: f.expected.digest, expiresAt: f.artifact.expires_at });
});
test('rejects stale, mixed, unverified, expired, tampered, and development artifacts', () => {
  const cases = [
    f => { f.expected.mainSha = 'c'.repeat(40); }, f => { f.run.run_attempt = 2; }, f => { f.jobs[0].head_sha = 'c'.repeat(40); },
    f => { f.jobs.find(j => j.name === 'audit').steps[0].conclusion = 'failure'; }, f => { f.artifact.expired = true; },
    f => { f.zipBytes = Buffer.from('tampered'); }, f => { f.files.set('assets/app.js', 'https://heibon-mahjong-online-dev.ak-sekine.workers.dev'); },
    f => { f.files.delete('THIRD-PARTY-NOTICES.txt'); }, f => { f.files.set('THIRD-PARTY-NOTICES.txt', Buffer.from('altered')); },
  ];
  for (const mutate of cases) { const f = fixture(); mutate(f); assert.throws(() => validateProductionPagesSource(f), /Invalid production Pages source/); }
});
test('accepts an omitted optional job attempt when the attempt endpoint and SHA agree', () => {
  const f = fixture();
  for (const job of f.jobs) delete job.run_attempt;
  assert.equal(validateProductionPagesSource(f).artifactId, 456);
});
