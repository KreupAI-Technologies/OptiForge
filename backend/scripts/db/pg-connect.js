// Shared by the scripts in this folder: a pg client for a connection URL,
// with TLS on unless DB_SSL=false (Neon and other hosted databases need it).
const { Client } = require('pg');

function clientFor(url) {
  const ssl = (process.env.DB_SSL || '').trim().toLowerCase() === 'false' ? false : { rejectUnauthorized: true };
  const u = new URL(url);
  // pg reads sslmode from the URL and would override the ssl option.
  u.searchParams.delete('sslmode');
  u.searchParams.delete('channel_binding');
  return new Client({ connectionString: u.toString(), ssl });
}

/** The same URL pointing at another database on the same server. */
function withDatabase(url, name) {
  const u = new URL(url);
  u.pathname = `/${encodeURIComponent(name)}`;
  return u.toString();
}

module.exports = { clientFor, withDatabase };
