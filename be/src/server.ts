import { randomBytes } from 'node:crypto';
import { existsSync } from 'node:fs';
import { buildApp } from './app.js';

if (existsSync('.env')) {
  process.loadEnvFile('.env');
}

const configuredToken = process.env.KIOKUDO_SERVICE_TOKEN;
const hasValidToken =
  typeof configuredToken === 'string' &&
  configuredToken.length >= 24 &&
  !configuredToken.startsWith('replace-');
const serviceToken = hasValidToken
  ? configuredToken
  : randomBytes(32).toString('hex');

const app = buildApp({ logger: true, serviceToken });
if (!hasValidToken) {
  app.log.warn(
    'KIOKUDO_SERVICE_TOKEN is not configured; using an ephemeral per-process token so protected API routes stay locked.',
  );
}

const port = Number(process.env.PORT ?? 4000);
const host = process.env.HOST ?? '127.0.0.1';

try {
  await app.listen({ port, host });
} catch (err) {
  app.log.error(err);
  process.exit(1);
}
