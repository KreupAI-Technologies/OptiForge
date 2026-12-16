/**
 * Runs before every Jest test file. The *.pg.spec.ts suites drop and
 * recreate the schema of TENANT_TEST_DATABASE_URL, so pointing it at a real
 * database would wipe it. Refuse unless the database is plainly a test one.
 */
const url = process.env.TENANT_TEST_DATABASE_URL;
if (url) {
  let name = '';
  try {
    name = decodeURIComponent(new URL(url).pathname.replace(/^\//, ''));
  } catch {
    throw new Error('TENANT_TEST_DATABASE_URL is not a valid URL');
  }
  if (!/test/i.test(name)) {
    throw new Error(
      `TENANT_TEST_DATABASE_URL points at database "${name}". The integration specs ` +
        'drop its schema, so its name must contain "test" (e.g. tenant_test).',
    );
  }
}

/** job-outbox.pg.spec flushes the REDIS_TEST_URL database: keep it local. */
const redisUrl = process.env.REDIS_TEST_URL;
if (redisUrl) {
  let host = '';
  try {
    host = new URL(redisUrl).hostname.replace(/^\[|\]$/g, '');
  } catch {
    throw new Error('REDIS_TEST_URL is not a valid URL');
  }
  if (!['localhost', '127.0.0.1', '::1'].includes(host) && !/test/i.test(host)) {
    throw new Error(
      `REDIS_TEST_URL points at "${host}". The job-outbox spec flushes that Redis database, ` +
        'so it must be on localhost or a host whose name contains "test".',
    );
  }
}
