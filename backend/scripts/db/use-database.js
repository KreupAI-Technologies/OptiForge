#!/usr/bin/env node
// Prints DATABASE_URL with its database replaced by DATABASE_NAME, so
// render-start.sh can point the app at a database beside the original one.
const { withDatabase } = require('./pg-connect');

const { DATABASE_URL, DATABASE_NAME } = process.env;
if (!DATABASE_URL || !DATABASE_NAME) {
  console.error('use-database: DATABASE_URL and DATABASE_NAME are required');
  process.exit(1);
}
process.stdout.write(withDatabase(DATABASE_URL, DATABASE_NAME));
