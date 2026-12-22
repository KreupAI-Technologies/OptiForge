#!/usr/bin/env node
/**
 * Runs psql-style SQL files against DATABASE_URL, each in one transaction
 * (like `psql -v ON_ERROR_STOP=1 -1 -f file`), for hosts without psql such as
 * Render's native runtime. Supports the psql features the demo seed uses:
 *
 *   \set name 'value'          set a variable ('' inside quotes is a quote)
 *   SELECT ... AS col \gset    run the query, set one variable per column
 *   :name  :'name'  :"name"    interpolate as-is, as a literal, as an identifier
 *
 * Variables are not interpolated inside string literals, dollar quotes or
 * comments, and `::type` casts are left alone, as in psql.
 *
 *   node scripts/db/run-sql-files.js prisma/demo-seed/00_company.sql ...
 */
const { readFileSync } = require('fs');
const { basename } = require('path');
const { clientFor } = require('./pg-connect');

function parseSetValue(raw) {
  const s = raw.trim();
  if (s.startsWith("'")) {
    let out = '';
    for (let i = 1; i < s.length; i++) {
      if (s[i] === "'") {
        if (s[i + 1] === "'") {
          out += "'";
          i++;
          continue;
        }
        return out;
      }
      out += s[i];
    }
    throw new Error(`unterminated quote in \\set value: ${raw}`);
  }
  return s;
}

const quoteLiteral = (v) => `'${String(v).replace(/'/g, "''")}'`;
const quoteIdent = (v) => `"${String(v).replace(/"/g, '""')}"`;

/** Replaces :var references outside quotes and comments. */
function interpolate(sql, vars) {
  let out = '';
  let i = 0;
  const n = sql.length;
  while (i < n) {
    const c = sql[i];
    if (c === "'") {
      const end = sql.indexOf("'", i + 1);
      // '' escapes are handled by scanning on: the next ' starts a new literal.
      const stop = end === -1 ? n : end + 1;
      out += sql.slice(i, stop);
      i = stop;
      continue;
    }
    if (c === '-' && sql[i + 1] === '-') {
      const end = sql.indexOf('\n', i);
      const stop = end === -1 ? n : end;
      out += sql.slice(i, stop);
      i = stop;
      continue;
    }
    if (c === '/' && sql[i + 1] === '*') {
      const end = sql.indexOf('*/', i + 2);
      const stop = end === -1 ? n : end + 2;
      out += sql.slice(i, stop);
      i = stop;
      continue;
    }
    if (c === '$') {
      const m = /^\$[A-Za-z_]*\$/.exec(sql.slice(i));
      if (m) {
        const end = sql.indexOf(m[0], i + m[0].length);
        const stop = end === -1 ? n : end + m[0].length;
        out += sql.slice(i, stop);
        i = stop;
        continue;
      }
    }
    if (c === ':' && sql[i + 1] === ':') {
      out += '::';
      i += 2;
      continue;
    }
    if (c === ':') {
      const m = /^:(?:'([A-Za-z_][A-Za-z0-9_]*)'|"([A-Za-z_][A-Za-z0-9_]*)"|([A-Za-z_][A-Za-z0-9_]*))/.exec(sql.slice(i));
      if (m) {
        const name = m[1] || m[2] || m[3];
        if (Object.prototype.hasOwnProperty.call(vars, name)) {
          const v = vars[name];
          out += m[1] ? quoteLiteral(v) : m[2] ? quoteIdent(v) : v;
          i += m[0].length;
          continue;
        }
      }
    }
    out += c;
    i++;
  }
  return out;
}

async function runFile(client, file) {
  const vars = {};
  let buffer = '';
  const flush = async () => {
    const sql = interpolate(buffer, vars);
    buffer = '';
    if (sql.trim()) await client.query(sql);
  };
  for (const line of readFileSync(file, 'utf8').split('\n')) {
    const set = /^\s*\\set\s+([A-Za-z_][A-Za-z0-9_]*)\s+(.*)$/.exec(line);
    if (set) {
      await flush();
      vars[set[1]] = parseSetValue(set[2]);
      continue;
    }
    const gset = line.indexOf('\\gset');
    if (gset !== -1) {
      const query = interpolate(buffer + line.slice(0, gset), vars);
      buffer = '';
      // Earlier statements in the buffer come back first; \gset reads the last.
      const result = await client.query(query);
      const res = Array.isArray(result) ? result[result.length - 1] : result;
      if (res.rows.length !== 1) {
        throw new Error(`\\gset query returned ${res.rows.length} rows, expected 1`);
      }
      for (const [k, v] of Object.entries(res.rows[0])) vars[k] = v === null ? '' : String(v);
      continue;
    }
    if (/^\s*\\/.test(line)) throw new Error(`unsupported psql command: ${line.trim()}`);
    buffer += line + '\n';
  }
  await flush();
}

(async () => {
  const files = process.argv.slice(2);
  if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is required');
  if (!files.length) throw new Error('no files given');
  const client = clientFor(process.env.DATABASE_URL);
  await client.connect();
  try {
    for (const file of files) {
      const started = Date.now();
      await client.query('BEGIN');
      try {
        await runFile(client, file);
        await client.query('COMMIT');
      } catch (e) {
        await client.query('ROLLBACK');
        throw new Error(`${basename(file)}: ${e.message}`);
      }
      console.log(`[sql] ${basename(file)} ok (${Date.now() - started} ms)`);
    }
  } finally {
    await client.end();
  }
})().catch((e) => {
  console.error(`[sql] failed: ${e.message}`);
  process.exit(1);
});
