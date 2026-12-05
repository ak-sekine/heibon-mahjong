import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { REQUIRED_ENVIRONMENT_JOBS } from './check-browser-ui-matrix.mjs';
import { NOTICE_NAME, isVerifiedViteLicense } from '../../scripts/vite-license.mjs';

const SHA = /^[a-f0-9]{40}$/;
const DIGEST = /^sha256:[a-f0-9]{64}$/;
const WORKFLOW_PATH = '.github/workflows/environments.yml';
const AUDIT_STEP = 'Audit the same-run production Pages artifact without publishing';

function fail(message) { throw new Error(`Invalid production Pages source: ${message}`); }

/**
 * Validate an explicitly supplied candidate-run Pages artifact.
 * This function performs no GitHub API calls and deliberately does not search
 * for runs or artifacts; callers must provide one complete API response set.
 */
export function validateProductionPagesSource({ expected, run, jobs, artifact, zipBytes, files, now = Date.now() }) {
  if (!expected || !SHA.test(expected.sha) || !Number.isSafeInteger(expected.runId) || expected.runId <= 0 ||
      !Number.isSafeInteger(expected.attempt) || expected.attempt <= 0 || !Number.isSafeInteger(expected.artifactId) || expected.artifactId <= 0 ||
      !DIGEST.test(expected.digest) || !SHA.test(expected.mainSha) || expected.repository !== 'ak-sekine/heibon-mahjong' ||
      expected.workflowId !== 415213931 || expected.workflowPath !== WORKFLOW_PATH ||
      !/^issue\/[a-z0-9][a-z0-9-]*$/.test(expected.branch)) fail('invalid expected identity');
  if (expected.sha !== expected.mainSha) fail('candidate SHA is not the current main SHA');
  const repo = run?.repository;
  if (!run || run.id !== expected.runId || run.workflow_id !== expected.workflowId ||
      !(run.path === expected.workflowPath || run.path === `${expected.workflowPath}@refs/heads/${expected.branch}` || run.path === `${expected.workflowPath}@${expected.branch}`) ||
      run.event !== 'push' || run.head_branch !== expected.branch || run.head_sha !== expected.sha ||
      run.run_attempt !== expected.attempt || run.status !== 'completed' || run.conclusion !== 'success' ||
      repo?.full_name !== expected.repository || run.head_repository?.full_name !== expected.repository) fail('run identity or result mismatch');
  if (!Array.isArray(jobs)) fail('jobs are unavailable');
  for (const name of REQUIRED_ENVIRONMENT_JOBS) {
    const matches = jobs.filter(job => job?.name === name);
    if (matches.length !== 1) fail(`required job is missing or duplicated: ${name}`);
    const job = matches[0];
    if (job.run_id !== expected.runId || (job.run_attempt != null && job.run_attempt !== expected.attempt) || job.head_sha !== expected.sha ||
        job.status !== 'completed' || job.conclusion !== 'success') fail(`required job is not the same successful attempt: ${name}`);
  }
  const audit = jobs.find(job => job.name === 'audit');
  if (!audit || !Array.isArray(audit.steps) || audit.steps.filter(step => step?.name === AUDIT_STEP && step.conclusion === 'success').length !== 1) {
    fail('production Pages artifact audit step is not uniquely successful');
  }
  if (!artifact || artifact.id !== expected.artifactId || artifact.name !== `pages-dist-${expected.sha}-${expected.attempt}` ||
      artifact.digest !== expected.digest || artifact.expired !== false || artifact.workflow_run?.id !== expected.runId ||
      artifact.workflow_run?.head_sha !== expected.sha || artifact.workflow_run?.head_branch !== expected.branch ||
      artifact.workflow_run?.repository_id !== 1415016053 || artifact.workflow_run?.head_repository_id !== 1415016053 ||
      !Number.isFinite(Date.parse(artifact.expires_at)) || Date.parse(artifact.expires_at) <= now) fail('artifact metadata mismatch or expired');
  if (!Buffer.isBuffer(zipBytes) || `sha256:${createHash('sha256').update(zipBytes).digest('hex')}` !== expected.digest) fail('ZIP hash mismatch');
  if (!(files instanceof Map)) fail('artifact files are unavailable');
  const index = files.get('index.html') ?? '';
  const manifest = files.get('manifest.webmanifest') ?? '';
  const sw = files.get('sw.js') ?? '';
  const all = [...files.values()].join('\n');
  if (!index || !manifest || !sw || !isVerifiedViteLicense(files.get(NOTICE_NAME)) || !all.includes(expected.productionWorkerUrl) ||
      all.includes('heibon-mahjong-online-dev.ak-sekine.workers.dev') || all.includes('heibon-mahjong-dev-shell-') ||
      !manifest.includes('"id": "/heibon-mahjong/"') || !manifest.includes('"start_url": "/heibon-mahjong/"') ||
      !manifest.includes('"scope": "/heibon-mahjong/"') || !sw.includes('heibon-mahjong-shell-')) fail('artifact is not an isolated production Pages build');
  return { runId: expected.runId, attempt: expected.attempt, artifactId: expected.artifactId, digest: expected.digest, expiresAt: artifact.expires_at };
}
