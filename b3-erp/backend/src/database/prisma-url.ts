/**
 * The connection URL for the Prisma client, from the same settings TypeORM
 * uses (see data-source.ts): DATABASE_URL when set, otherwise DB_HOST,
 * DB_PORT, DB_USERNAME, DB_PASSWORD and DB_DATABASE. So an Azure, AWS or
 * on-prem deployment configured with the DB_* variables needs no separate
 * DATABASE_URL just for Prisma.
 *
 * TLS follows DB_SSL the same way: on by default with DATABASE_URL, off for
 * the DB_* variables unless DB_SSL=true. DB_SSL_CA_FILE (e.g. the AWS RDS
 * bundle) becomes Prisma's `sslcert` (its root CA file; use an absolute
 * path). Certificates are verified (`sslaccept=strict`, Prisma's default
 * would accept any certificate) unless DB_SSL_REJECT_UNAUTHORIZED=false,
 * which db-ssl.ts already refuses on production deployments. An inline
 * DB_SSL_CA is not passed to Prisma: give the bundle as DB_SSL_CA_FILE.
 */
export function prismaDatabaseUrl(env: NodeJS.ProcessEnv = process.env): string {
  const flag = (env.DB_SSL ?? '').trim().toLowerCase();
  let url: URL;
  let tls: boolean;
  if (env.DATABASE_URL) {
    url = new URL(env.DATABASE_URL);
    tls = flag !== 'false';
  } else {
    url = new URL('postgresql://localhost');
    url.hostname = env.DB_HOST || 'localhost';
    url.port = env.DB_PORT || '5432';
    url.username = encodeURIComponent(env.DB_USERNAME || 'postgres');
    url.password = encodeURIComponent(env.DB_PASSWORD || 'postgres');
    url.pathname = `/${encodeURIComponent(env.DB_DATABASE || 'manufacturing_erp')}`;
    tls = flag === 'true';
  }
  // An explicit sslmode in DATABASE_URL wins, except that DB_SSL=false always
  // turns TLS off (local and same-host on-prem databases).
  if (!tls) {
    url.searchParams.set('sslmode', 'disable');
  } else if (!url.searchParams.has('sslmode')) {
    url.searchParams.set('sslmode', 'require');
  }
  if (tls && env.DB_SSL_CA_FILE && !url.searchParams.has('sslcert')) {
    url.searchParams.set('sslcert', env.DB_SSL_CA_FILE);
  }
  if (tls && !url.searchParams.has('sslaccept')) {
    const verify = (env.DB_SSL_REJECT_UNAUTHORIZED ?? '').trim().toLowerCase() !== 'false';
    url.searchParams.set('sslaccept', verify ? 'strict' : 'accept_invalid_certs');
  }
  return url.toString();
}
