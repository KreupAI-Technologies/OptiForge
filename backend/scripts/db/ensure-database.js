#!/usr/bin/env node
// Creates DATABASE_NAME on the server of DATABASE_URL when it does not exist.
// Never drops or changes an existing database.
const { clientFor } = require('./pg-connect');

(async () => {
  const { DATABASE_URL, DATABASE_NAME } = process.env;
  if (!DATABASE_URL || !DATABASE_NAME) throw new Error('DATABASE_URL and DATABASE_NAME are required');
  if (!/^[A-Za-z_][A-Za-z0-9_]{0,62}$/.test(DATABASE_NAME)) {
    throw new Error(`DATABASE_NAME "${DATABASE_NAME}" must be a plain identifier`);
  }
  const client = clientFor(DATABASE_URL);
  await client.connect();
  try {
    const found = await client.query('SELECT 1 FROM pg_database WHERE datname = $1', [DATABASE_NAME]);
    if (found.rowCount) {
      console.log(`[db] database ${DATABASE_NAME} exists`);
      return;
    }
    await client.query(`CREATE DATABASE "${DATABASE_NAME}"`);
    console.log(`[db] created database ${DATABASE_NAME}`);
  } finally {
    await client.end();
  }
})().catch((e) => {
  console.error(`[db] ensure-database failed: ${e.message}`);
  process.exit(1);
});
