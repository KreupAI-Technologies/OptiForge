import { assertDemoModeAllowed, isDemoModeEnabled } from '../../../src/common/config/demo-mode';

describe('demo mode switch', () => {
  it('is off by default', () => {
    expect(isDemoModeEnabled({})).toBe(false);
    expect(() => assertDemoModeAllowed({})).not.toThrow();
  });

  it('is on only with DEMO_MODE=true and DEPLOYMENT_ENV=demo', () => {
    const env = { DEMO_MODE: 'true', DEPLOYMENT_ENV: 'demo' };
    expect(isDemoModeEnabled(env)).toBe(true);
    expect(() => assertDemoModeAllowed(env)).not.toThrow();
  });

  it.each([undefined, 'production', 'staging', 'DEMO'])(
    'refuses to start when DEMO_MODE=true and DEPLOYMENT_ENV=%s',
    (deploymentEnv) => {
      const env = { DEMO_MODE: 'true', DEPLOYMENT_ENV: deploymentEnv, NODE_ENV: 'production' };
      expect(isDemoModeEnabled(env)).toBe(false);
      expect(() => assertDemoModeAllowed(env)).toThrow(/Refusing to start/);
    },
  );

  it('ignores DEPLOYMENT_ENV=demo when DEMO_MODE is not true', () => {
    expect(isDemoModeEnabled({ DEMO_MODE: 'false', DEPLOYMENT_ENV: 'demo' })).toBe(false);
  });
});
