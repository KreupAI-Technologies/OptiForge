import * as fs from 'fs';
import { isIP } from 'net';
import { checkServerIdentity, PeerCertificate, TlsOptions } from 'tls';

/**
 * One place that decides how the app talks TLS to PostgreSQL, used by the
 * app module, the TypeORM CLI and the migration scripts.
 *
 *   DB_SSL                      'false' turns TLS off (local or on-prem
 *                               database on the same host/LAN). Default:
 *                               on when DATABASE_URL is used, off for the
 *                               DB_HOST variables unless DB_SSL=true.
 *   DB_SSL_CA / DB_SSL_CA_FILE  PEM bundle (inline, or a path) for a
 *                               provider CA that Node does not ship, such
 *                               as the AWS RDS CA bundle. Azure, Neon and
 *                               Render use public CAs and need nothing.
 *   DB_SSL_REJECT_UNAUTHORIZED  'false' skips certificate verification.
 *                               Refused on production deployments.
 *
 * Certificates are verified by default, so a man-in-the-middle cannot
 * read or change database traffic.
 */
export type DbSsl =
  | false
  | (TlsOptions & {
      checkServerIdentity?: (hostname: string, cert: PeerCertificate) => Error | undefined;
    });

const SSL_URL_PARAMS = ['ssl', 'sslmode', 'sslrootcert', 'sslcert', 'sslkey', 'uselibpqcompat'];

function isProductionDeployment(env: NodeJS.ProcessEnv): boolean {
  return env.NODE_ENV === 'production' && env.DEPLOYMENT_ENV !== 'demo';
}

export function databaseSsl(env: NodeJS.ProcessEnv, usingUrl: boolean): DbSsl {
  const host = usingUrl ? urlHost(env.DATABASE_URL) : env.DB_HOST;
  const flag = (env.DB_SSL ?? '').trim().toLowerCase();
  const enabled = usingUrl ? flag !== 'false' : flag === 'true';
  if (!enabled) {
    return false;
  }

  const verify = (env.DB_SSL_REJECT_UNAUTHORIZED ?? '').trim().toLowerCase() !== 'false';
  if (!verify && isProductionDeployment(env)) {
    throw new Error(
      'DB_SSL_REJECT_UNAUTHORIZED=false is not allowed in production: give the provider CA in DB_SSL_CA or DB_SSL_CA_FILE instead',
    );
  }

  const options: Exclude<DbSsl, false> = { rejectUnauthorized: verify };
  const ca = env.DB_SSL_CA?.trim()
    ? env.DB_SSL_CA.replace(/\\n/g, '\n')
    : env.DB_SSL_CA_FILE?.trim()
      ? fs.readFileSync(env.DB_SSL_CA_FILE.trim(), 'utf8')
      : undefined;
  if (ca) {
    options.ca = ca;
  }
  // pg only sets the TLS server name for host names, so a connection by IP
  // address would be checked against "localhost". Check the real address.
  if (verify && host && isIP(host)) {
    options.checkServerIdentity = (_servername, cert) => checkServerIdentity(host, cert);
  }
  return options;
}

function urlHost(url?: string): string | undefined {
  if (!url) {
    return undefined;
  }
  try {
    return new URL(url).hostname.replace(/^\[|\]$/g, '');
  } catch {
    return undefined;
  }
}

/**
 * pg lets ssl settings in the connection string override the ssl option,
 * so drop them and let databaseSsl() be the only source of truth.
 */
export function stripSslParams(url: string): string {
  try {
    const parsed = new URL(url);
    for (const key of SSL_URL_PARAMS) {
      parsed.searchParams.delete(key);
    }
    return parsed.toString();
  } catch {
    return url;
  }
}
