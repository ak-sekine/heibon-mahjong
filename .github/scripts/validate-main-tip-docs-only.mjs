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

function parseRawDiff(bytes) {
  return bytes.toString('utf8').split('\0').filter(Boolean).map(record => {
    const [header, path] = record.split('\t');
    const fields = header?.trim().split(/\s+/) ?? [];
    return { oldMode: fields[0]?.slice(1) === '000000' ? '' : fields[0]?.slice(1), newMode: fields[1], status: fields.at(-1), path };
  });
}

if (process.argv[1]?.endsWith('/validate-main-tip-docs-only.mjs')) {
  const [candidate, latest, ancestor, diffPath] = process.argv.slice(2);
  const result = validateMainTipDocsOnly({ candidate, latest, ancestor: ancestor === 'true', entries: parseRawDiff(readFileSync(diffPath)) });
  if (!result.ok) { console.error(`::error::${result.reason}`); process.exitCode = 1; } else console.log(result.reason);
}
