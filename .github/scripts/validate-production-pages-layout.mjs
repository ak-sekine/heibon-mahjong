import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const legacyDevPath = /(^|\/)dev(\/|$)/;
const legacyDevUrl = /\/heibon-mahjong\/dev(?:\/|\b)/;

export function validateProductionPagesLayout(root) {
  const files = [];
  const visit = directory => {
    for (const entry of readdirSync(directory)) {
      const path = join(directory, entry);
      if (statSync(path).isDirectory()) visit(path);
      else files.push(path);
    }
  };
  visit(root);
  for (const path of files) {
    const name = relative(root, path).replaceAll('\\', '/');
    if (legacyDevPath.test(name)) throw new Error(`legacy /dev/ subtree: ${name}`);
    if (/(?:heibon-mahjong[-_]dev.*(?:guide|redirect)|(?:guide|redirect).*heibon-mahjong[-_]dev)/i.test(name)) {
      throw new Error(`legacy /dev/ guide or redirect: ${name}`);
    }
    const content = readFileSync(path).toString('utf8');
    // Production's generated SW has one deliberate, exact exclusion predicate;
    // every other old URL reference remains forbidden.
    const allowedSwPredicate = name === 'sw.js' ? ' && !pathname.startsWith("/heibon-mahjong/dev/")' : '';
    const inspected = allowedSwPredicate && content.includes(allowedSwPredicate)
      ? content.replace(allowedSwPredicate, '')
      : content;
    if (legacyDevUrl.test(inspected)) throw new Error(`legacy /dev/ URL: ${name}`);
  }
  return files.map(path => relative(root, path).replaceAll('\\', '/'));
}

if (process.argv[1] && new URL(`file://${process.argv[1]}`).pathname === new URL(import.meta.url).pathname) {
  validateProductionPagesLayout(process.argv[2]);
}
