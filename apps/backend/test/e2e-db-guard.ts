/**
 * Backend e2e suites register throwaway users (alice/bob/call_bob@example.com).
 * Refuse to start when DATABASE_URL points anywhere but a local database, so a
 * developer's .env can never send them into production again.
 */
const LOCAL_HOSTS = new Set(['127.0.0.1', 'localhost', '[::1]', '::1']);

for (const name of ['DATABASE_URL', 'DIRECT_URL']) {
  const value = process.env[name];
  if (!value) continue;
  let host: string;
  try {
    host = new URL(value).hostname;
  } catch {
    throw new Error(`${name} is not a valid URL; e2e tests need a local test database.`);
  }
  if (!LOCAL_HOSTS.has(host) && process.env.E2E_ALLOW_REMOTE_DB !== 'true') {
    throw new Error(
      `${name} points to ${host}, not a local database. Backend e2e tests create test users ` +
        'and must never run against production. Start a local Postgres (docker compose -f docker-compose.dev.yml up postgres) ' +
        'and point DATABASE_URL at it.',
    );
  }
}
