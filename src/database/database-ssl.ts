import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

export function databaseSsl(env: NodeJS.ProcessEnv) {
  if (env.DB_SSL !== 'true') return false;

  const path = env.DB_SSL_CA_PATH?.trim();
  if (!path) return { rejectUnauthorized: true };

  const ca = readFileSync(resolve(__dirname, '../..', path), 'utf8');
  return { ca, rejectUnauthorized: true };
}
