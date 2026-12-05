import { readFileSync } from 'node:fs';

const SHA = /^[a-f0-9]{40}$/;
const ALLOWED = /^docs\/(?:operations|verification)\/.+\.md$/;
const MAX_ENTRIES = 128;

export function validateMainTipDocsOnly({ candidate, latest, ancestor, entries, complete = true }) {
  if (!SHA.test(candidate) || !SHA.test(latest)) return { ok: false, reason: 'invalid SHA' };
  if (candidate === latest) return { ok: true, reason: 'same main tip' };
  if (!ancestor) return { ok: false, reason: 'candidate is not an ancestor of main' };
  if (!complete || !Array.isArray(entries) || entries.length > MAX_ENTRIES) return { ok: false, reason: 'incomplete or bounded diff unavailable' };
  for (const entry of entries) {
    if (!entry || (entry.status !== 'M' && entry.status !== 'A') || !ALLOWED.test(entry.path) ||
        (entry.oldMode && entry.oldMode !== '100644') || entry.newMode !== '100644') {
      return { ok: false, reason: `non-document change: ${entry?.path ?? 'unknown'}` };
    }
  }
  return { ok: true, reason: 'ancestor gap contains only non-delivered Markdown' };
}

export function validateCommitDiff(entries) {
  if (!Array.isArray(entries) || entries.length === 0 || entries.length > MAX_ENTRIES) return { ok: false, reason: 'empty or oversized commit diff' };
  return validateMainTipDocsOnly({ candidate: 'a'.repeat(40), latest: 'b'.repeat(40), ancestor: true, entries });
}

function parseRawDiff(bytes) {
  const parts = bytes.toString('utf8').split('\0');
  if (parts.at(-1) !== '') throw new Error('incomplete raw diff record');
  parts.pop();
  if (parts.length === 0 || parts.length % 2 !== 0) throw new Error('malformed raw diff record');
  return Array.from({ length: parts.length / 2 }, (_, i) => {
    const fields = parts[i * 2].trim().split(/\s+/), path = parts[i * 2 + 1];
    if (!fields[0]?.startsWith(':') || fields.length !== 5 || !path) throw new Error('malformed raw diff header');
    return { oldMode: fields[0].slice(1) === '000000' ? '' : fields[0].slice(1), newMode: fields[1], status: fields[4], path };
  });
}

if (process.argv[1]?.endsWith('/validate-main-tip-docs-only.mjs')) {
  const [candidate, latest, ancestor, diffPath] = process.argv.slice(2);
  const result = validateCommitDiff(parseRawDiff(readFileSync(diffPath)));
  if (!result.ok) { console.error(`::error::${result.reason}`); process.exitCode = 1; } else console.log(result.reason);
}
