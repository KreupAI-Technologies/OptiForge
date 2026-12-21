import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from 'crypto';

/**
 * AES-256-GCM for TOTP secrets at rest, so a database dump alone can't mint
 * codes. The key comes from MFA_ENCRYPTION_KEY (32 bytes, base64 or hex);
 * without it, a key is derived from JWT_SECRET. Rotating whichever key is in
 * use means users have to enrol again, so set MFA_ENCRYPTION_KEY in
 * production and keep it stable.
 */
export class SecretBox {
  private readonly key: Buffer;

  /**
   * `purpose` gives other secrets (e.g. SMTP passwords) their own key derived
   * from the same master key; MFA leaves it unset so existing secrets open.
   */
  constructor(opts: { encryptionKey?: string; fallbackSecret?: string; purpose?: string }) {
    if (opts.encryptionKey) {
      const raw = /^[0-9a-f]{64}$/i.test(opts.encryptionKey)
        ? Buffer.from(opts.encryptionKey, 'hex')
        : Buffer.from(opts.encryptionKey, 'base64');
      if (raw.length !== 32) {
        throw new Error('MFA_ENCRYPTION_KEY must be 32 bytes (64 hex or 44 base64 characters)');
      }
      this.key = opts.purpose
        ? Buffer.from(hkdfSync('sha256', raw, 'optiforge-secret', opts.purpose, 32))
        : raw;
    } else if (opts.fallbackSecret) {
      this.key = Buffer.from(
        hkdfSync(
          'sha256',
          opts.fallbackSecret,
          'optiforge-mfa',
          opts.purpose ?? 'totp-secret-key',
          32,
        ),
      );
    } else {
      throw new Error('MFA needs MFA_ENCRYPTION_KEY or JWT_SECRET');
    }
  }

  seal(plain: string): string {
    const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', this.key, iv);
    const ct = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
    return `v1:${Buffer.concat([iv, cipher.getAuthTag(), ct]).toString('base64')}`;
  }

  open(sealed: string): string {
    if (!sealed?.startsWith('v1:')) throw new Error('Unknown secret format');
    const buf = Buffer.from(sealed.slice(3), 'base64');
    const decipher = createDecipheriv('aes-256-gcm', this.key, buf.subarray(0, 12));
    decipher.setAuthTag(buf.subarray(12, 28));
    return Buffer.concat([decipher.update(buf.subarray(28)), decipher.final()]).toString('utf8');
  }
}
