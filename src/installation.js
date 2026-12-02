// -----------------------------------------------------------------------------
// The "installation" the La Marzocco cloud knows this integration by: a random
// id and an ECDSA key pair, generated once and kept under /data (the only
// writable volume of the container) so the cloud does not see a new app
// installation at every restart. It holds no password.
// -----------------------------------------------------------------------------

import { generateKeyPairSync, randomUUID } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { buildInstallation } from './lamarzocco.js';

const DATA_DIR = process.env.DATA_DIR ?? '/data';

/**
 * Load the stored installation, or create and store a new one.
 * @param {string} dir directory holding `installation.json`
 */
export async function loadInstallation(dir = DATA_DIR) {
  const file = path.join(dir, 'installation.json');
  try {
    const stored = JSON.parse(await readFile(file, 'utf8'));
    if (stored.installationId && stored.privateKeyPem && stored.secret) {
      return stored;
    }
  } catch {
    // Missing or unreadable: create a new one below.
  }
  const { privateKey } = generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
  const installation = buildInstallation(
    randomUUID().toLowerCase(),
    privateKey.export({ type: 'pkcs8', format: 'pem' }),
  );
  await mkdir(dir, { recursive: true });
  await writeFile(file, JSON.stringify(installation), { mode: 0o600 });
  return installation;
}
