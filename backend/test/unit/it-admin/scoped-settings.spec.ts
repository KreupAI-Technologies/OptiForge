import { ForbiddenException } from '@nestjs/common';
import { settingScope } from '../../../src/modules/it-admin/services/setting-scope';
import { ScopedSettingsService } from '../../../src/modules/it-admin/services/scoped-settings.service';
import { TenantContext } from '../../../src/common/tenancy/tenant-context';

function store() {
  const rows: any[] = [];
  const match = (where: any) => (r: any) => Object.entries(where).every(([k, v]) => r[k] === v);
  return {
    rows,
    findOne: jest.fn(async ({ where }) => rows.find(match(where)) ?? null),
    upsert: jest.fn(async (v: any) => {
      const i = rows.findIndex(match({ companyId: v.companyId, userId: v.userId, key: v.key }));
      if (i >= 0) rows[i] = { ...rows[i], ...v };
      else rows.push(v);
    }),
    delete: jest.fn(async (where: any) => {
      for (let i = rows.length - 1; i >= 0; i--) if (match(where)(rows[i])) rows.splice(i, 1);
    }),
  };
}

const platform = {
  getValue: jest.fn(async (key: string) => {
    if (key === 'api.rate_limit_requests') return 100;
    throw new Error('not found');
  }),
  setValue: jest.fn(async () => ({})),
};

const as = (companyId: string, userId: string, isSystemAdmin = false) => ({
  companyId,
  userId,
  username: userId,
  isSystemAdmin,
});

describe('settings scopes', () => {
  it('classifies keys', () => {
    expect(settingScope('preferences.appearance')).toBe('user');
    expect(settingScope('it.branding')).toBe('company');
    expect(settingScope('regional.timezone')).toBe('company');
    expect(settingScope('api.rate_limit_requests')).toBe('platform');
  });

  it('company settings are kept per company and personal ones per user', async () => {
    const repo = store();
    const svc = new ScopedSettingsService(repo as any, platform as any);
    await TenantContext.run(as('A', 'u1'), () => svc.write('regional.formats', { date: 'DD/MM' }));
    await TenantContext.run(as('B', 'u2'), () => svc.write('regional.formats', { date: 'MM/DD' }));
    await TenantContext.run(as('A', 'u1'), () =>
      svc.write('preferences.appearance', { theme: 'dark' }),
    );

    const a = await TenantContext.run(as('A', 'u3'), () => svc.read('regional.formats'));
    expect(a).toMatchObject({ value: { date: 'DD/MM' }, scope: 'company', isDefault: false });
    const otherUser = await TenantContext.run(as('A', 'u3'), () =>
      svc.read('preferences.appearance'),
    );
    expect(otherUser).toMatchObject({ value: {}, isDefault: true });
    const own = await TenantContext.run(as('A', 'u1'), () => svc.read('preferences.appearance'));
    expect(own.value).toEqual({ theme: 'dark' });
  });

  it('platform keys need a system admin to change', async () => {
    const svc = new ScopedSettingsService(store() as any, platform as any);
    await TenantContext.run(as('A', 'u1'), () =>
      expect(svc.write('api.rate_limit_requests', 5)).rejects.toBeInstanceOf(ForbiddenException),
    );
    await TenantContext.run(as('A', 'root', true), () => svc.write('api.rate_limit_requests', 5));
    expect(platform.setValue).toHaveBeenCalledWith('api.rate_limit_requests', 5, 'root');
  });

  it('the personal route refuses company keys', async () => {
    const svc = new ScopedSettingsService(store() as any, platform as any);
    await TenantContext.run(as('A', 'u1'), () =>
      expect(svc.write('it.sso.config', {}, 'user')).rejects.toThrow(/not a user setting/),
    );
  });
});

describe('session rules setting', () => {
  it('stores normalised rules and refuses nonsense', async () => {
    const repo: any = {
      rows: [] as any[],
      upsert: jest.fn(async (v: any) => repo.rows.push(v)),
      findOne: jest.fn(async () => null),
    };
    const svc = new ScopedSettingsService(repo, {} as any);
    await TenantContext.run(
      { companyId: 'A', userId: 'u', username: 'u', isSystemAdmin: false },
      async () => {
        await svc.write('it.session.settings', {
          maxSessions: 3,
          sessionTimeout: 480,
          idleTimeout: 30,
          rememberMe: true,
        });
        expect(repo.rows[0].value).toEqual({
          maxSessions: 3,
          sessionTimeoutMinutes: 480,
          idleTimeoutMinutes: 30,
        });
        await expect(svc.write('it.session.settings', { idleTimeoutMinutes: 2 })).rejects.toThrow(
          /idleTimeoutMinutes/,
        );
        await expect(
          svc.write('it.session.settings', { idleTimeoutMinutes: 60, sessionTimeoutMinutes: 30 }),
        ).rejects.toThrow(/cannot be longer/);
      },
    );
  });
});

describe('branding setting', () => {
  it('keeps only real colours and the logo switch (older shape understood)', async () => {
    const { parseBranding } = await import('../../../src/modules/it-admin/services/branding');
    expect(
      parseBranding({ colors: { primary: '#3B82F6', secondary: '#8B5CF6' }, customCSS: 'body{}' }),
    ).toEqual({
      primaryColor: '#3b82f6',
      accentColor: '#8b5cf6',
      showLogoInHeader: false,
    });
    const repo: any = {
      rows: [] as any[],
      upsert: jest.fn(async (v: any) => repo.rows.push(v)),
      findOne: jest.fn(async () => null),
    };
    const svc = new ScopedSettingsService(repo, {} as any);
    await TenantContext.run(
      { companyId: 'A', userId: 'u', username: 'u', isSystemAdmin: false },
      async () => {
        await expect(
          svc.write('it.branding', { primaryColor: 'url(javascript:x)' }),
        ).rejects.toThrow(/primaryColor/);
        await svc.write('it.branding', {
          primaryColor: '#112233',
          showLogoInHeader: true,
          customCSS: '*{}',
        });
      },
    );
    expect(repo.rows[0].value).toEqual({
      primaryColor: '#112233',
      accentColor: null,
      showLogoInHeader: true,
    });
  });
});
