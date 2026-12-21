import { localFallbackAllowed } from '../../../src/common/storage/storage.service';
import { checkSecrets } from '../../../src/common/config/secrets-check';

describe('storage local fallback', () => {
  it('is off in a production deployment and on elsewhere', () => {
    expect(localFallbackAllowed({ NODE_ENV: 'production' })).toBe(false);
    expect(localFallbackAllowed({ NODE_ENV: 'production', DEPLOYMENT_ENV: 'demo' })).toBe(true);
    expect(localFallbackAllowed({ NODE_ENV: 'development' })).toBe(true);
  });

  it('STORAGE_LOCAL_FALLBACK overrides', () => {
    expect(localFallbackAllowed({ NODE_ENV: 'production', STORAGE_LOCAL_FALLBACK: 'true' })).toBe(
      true,
    );
    expect(localFallbackAllowed({ NODE_ENV: 'development', STORAGE_LOCAL_FALLBACK: 'FALSE' })).toBe(
      false,
    );
  });

  it('the startup check warns when production has no object storage', () => {
    const warn = (env: Record<string, string>) =>
      checkSecrets({ NODE_ENV: 'production', ...env }).warnings.join();
    expect(warn({})).toMatch(/S3_\* is not set/);
    expect(warn({ S3_BUCKET: 'b', S3_ACCESS_KEY_ID: 'k', S3_SECRET_ACCESS_KEY: 's' })).not.toMatch(
      /S3_/,
    );
  });
});
