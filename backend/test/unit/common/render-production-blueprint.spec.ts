import { randomBytes } from 'crypto';
import { readFileSync } from 'fs';
import { join } from 'path';
import { isDemoModeEnabled } from '../../../src/common/config/demo-mode';
import { checkSecrets, isProductionDeployment } from '../../../src/common/config/secrets-check';
import { demoDataEnabled } from '../../../src/common/seeding';

// Comes with @nestjs/swagger; it has no type declarations here.
const { load } = jest.requireActual('js-yaml');
const read = (file: string) => load(readFileSync(join(__dirname, '../../../..', file), 'utf8'));

/** The production site must pass the startup checks and never act as the demo. */
describe('render.production.yaml', () => {
  const blueprint = read('render.production.yaml');
  const named = (name: string) => blueprint.services.find((s: any) => s.name === name);
  const api = named('optiforge-prod-api');

  // What Render would hand the backend: generated and linked values filled in.
  const env: Record<string, string> = {};
  for (const v of api.envVars) {
    if (v.value !== undefined) env[v.key] = v.value;
    else if (v.generateValue) env[v.key] = randomBytes(32).toString('base64');
    else if (v.key === 'DATABASE_URL')
      env[v.key] = `postgresql://u:${randomBytes(16).toString('hex')}@db/optiforge`;
    else if (v.key === 'REDIS_URL') env[v.key] = 'redis://redis:6379';
  }
  env.FRONTEND_URL = 'https://erp.acme.com';

  it('passes the production startup checks', () => {
    expect(isProductionDeployment(env)).toBe(true);
    expect(checkSecrets(env).errors).toEqual([]);
  });

  it('has no demo behaviour', () => {
    expect(isDemoModeEnabled(env)).toBe(false);
    expect(demoDataEnabled(env)).toBe(false);
    expect(env.ALLOW_SELF_APPROVAL).toBe('false');
    expect(env.MFA_REQUIRED_FOR_ADMINS).toBe('true');
  });

  it('keeps the backend, database and Redis off the internet', () => {
    expect(api.type).toBe('pserv');
    expect(named('optiforge-prod-redis').ipAllowList).toEqual([]);
    expect(blueprint.databases[0].ipAllowList).toEqual([]);
  });

  it('shares no service, image tag or address with the demo', () => {
    const demo = read('render.yaml');
    const names = demo.services.map((s: any) => s.name);
    for (const s of blueprint.services) expect(names).not.toContain(s.name);
    expect(named('optiforge-prod-web').image.url).not.toMatch(/:latest$/);
    const settings = JSON.stringify(blueprint);
    expect(settings).not.toMatch(/kreup\.ai|l6zd/);
  });
});
