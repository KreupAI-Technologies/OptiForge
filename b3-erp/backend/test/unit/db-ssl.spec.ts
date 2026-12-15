import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { databaseSsl, stripSslParams } from '../../src/database/db-ssl';

describe('database TLS settings', () => {
  it('verifies certificates by default when using DATABASE_URL', () => {
    expect(databaseSsl({}, true)).toEqual({ rejectUnauthorized: true });
  });

  it('keeps TLS off for DB_HOST unless DB_SSL=true', () => {
    expect(databaseSsl({}, false)).toBe(false);
    expect(databaseSsl({ DB_SSL: 'true' }, false)).toEqual({ rejectUnauthorized: true });
  });

  it('lets on-prem turn TLS off', () => {
    expect(databaseSsl({ DB_SSL: 'false' }, true)).toBe(false);
  });

  it('uses a provider CA given inline or as a file', () => {
    expect(databaseSsl({ DB_SSL_CA: 'line1\\nline2' }, true)).toEqual({
      rejectUnauthorized: true,
      ca: 'line1\nline2',
    });
    const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'ca-')), 'rds.pem');
    fs.writeFileSync(file, 'PEM');
    expect(databaseSsl({ DB_SSL_CA_FILE: file }, true)).toEqual({
      rejectUnauthorized: true,
      ca: 'PEM',
    });
  });

  it('allows skipping verification only outside production', () => {
    expect(
      databaseSsl({ DB_SSL_REJECT_UNAUTHORIZED: 'false', NODE_ENV: 'development' }, true),
    ).toEqual({
      rejectUnauthorized: false,
    });
    expect(
      databaseSsl(
        { DB_SSL_REJECT_UNAUTHORIZED: 'false', NODE_ENV: 'production', DEPLOYMENT_ENV: 'demo' },
        true,
      ),
    ).toEqual({ rejectUnauthorized: false });
    expect(() =>
      databaseSsl({ DB_SSL_REJECT_UNAUTHORIZED: 'false', NODE_ENV: 'production' }, true),
    ).toThrow(/not allowed in production/);
  });

  it('removes ssl parameters from the URL so they cannot override verification', () => {
    expect(
      stripSslParams(
        'postgres://u:p@db.example.com/app?sslmode=require&channel_binding=require&sslrootcert=x',
      ),
    ).toBe('postgres://u:p@db.example.com/app?channel_binding=require');
    expect(stripSslParams('postgres://u:p@localhost:5432/app')).toBe(
      'postgres://u:p@localhost:5432/app',
    );
  });
});

describe('database TLS host check for IP addresses', () => {
  it('checks the certificate against the IP itself, not "localhost"', () => {
    const ssl = databaseSsl({ DATABASE_URL: 'postgres://u:p@10.0.0.5:5432/app' }, true) as any;
    expect(typeof ssl.checkServerIdentity).toBe('function');
    const err = ssl.checkServerIdentity('localhost', {
      subject: { CN: 'localhost' },
      subjectaltname: 'DNS:localhost',
    });
    expect(err?.message).toMatch(/10\.0\.0\.5/);
    expect(
      ssl.checkServerIdentity('localhost', { subject: {}, subjectaltname: 'IP Address:10.0.0.5' }),
    ).toBeUndefined();
  });

  it('leaves host names to the driver', () => {
    const ssl = databaseSsl({ DATABASE_URL: 'postgres://u:p@db.example.com/app' }, true) as any;
    expect(ssl.checkServerIdentity).toBeUndefined();
  });
});
