import { createHash } from 'node:crypto';
import { lstatSync, readFileSync } from 'node:fs';
import path from 'node:path';

export const NOTICE_NAME = 'THIRD-PARTY-NOTICES.txt';
export const VITE_LICENSE_VERSION = '7.3.7';
export const VITE_LICENSE_SHA256 = 'a77a1c089806b39ad339535bdf3677f636c91d96693e8ad7b11fe733f650ea64';

export function isVerifiedViteLicense(bytes) {
  return Buffer.isBuffer(bytes) && createHash('sha256').update(bytes).digest('hex') === VITE_LICENSE_SHA256;
}

export function readVerifiedViteLicense({ projectRoot = process.cwd(), viteRoot = path.join(projectRoot, 'node_modules/vite') } = {}) {
  const lock = JSON.parse(readFileSync(path.join(projectRoot, 'package-lock.json'), 'utf8'));
  const lockedVite = lock.packages?.['node_modules/vite'];
  const installedVite = JSON.parse(readFileSync(path.join(viteRoot, 'package.json'), 'utf8'));
  if (!lockedVite || installedVite.version !== lockedVite.version || installedVite.version !== VITE_LICENSE_VERSION || installedVite.license !== 'MIT') {
    throw new Error('Installed Vite license or version differs from package-lock.json.');
  }
  const licensePath = path.join(viteRoot, 'LICENSE.md');
  const licenseInfo = lstatSync(licensePath);
  if (!licenseInfo.isFile() || licenseInfo.isSymbolicLink()) throw new Error('Vite license must be a regular file.');
  const license = readFileSync(licensePath);
  if (createHash('sha256').update(license).digest('hex') !== VITE_LICENSE_SHA256) {
    throw new Error('Installed Vite license differs from the verified original.');
  }
  return license;
}
