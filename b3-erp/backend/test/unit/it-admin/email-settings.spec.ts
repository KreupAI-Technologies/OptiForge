import {
  EmailSettingsService,
  emailSettingsProblems,
} from '../../../src/modules/it-admin/services/email-settings.service';
import {
  formatFrom,
  MailTransportService,
  smtpTransportOptions,
} from '../../../src/modules/it-admin/services/mail-transport.service';
import { TenantContext } from '../../../src/common/tenancy/tenant-context';

const COMPANY = 'c-1';
const ctx = { companyId: COMPANY, userId: 'u', username: 'admin', isSystemAdmin: false };
const config = {
  get: (k: string) =>
    (
      ({
        JWT_SECRET: 'x'.repeat(40),
        SMTP_HOST: 'mail.platform.test',
        SMTP_FROM: '"Platform" <noreply@platform.test>',
      }) as any
    )[k],
};

function repo(initial: any[] = []) {
  const rows = [...initial];
  return {
    rows,
    findOne: jest.fn(
      async ({ where }) =>
        rows.find((r) => Object.entries(where).every(([k, v]) => r[k] === v)) ?? null,
    ),
    create: (v: any) => ({ ...v }),
    save: jest.fn(async (v: any) => {
      const i = rows.indexOf(v);
      if (i < 0) rows.push(v);
      return { ...v, updatedAt: new Date() };
    }),
    insert: jest.fn(async (v: any) => {
      rows.push(v);
    }),
    find: jest.fn(async () => rows),
  };
}

describe('email settings', () => {
  it('validates own-server settings', () => {
    const base = {
      useOwnServer: true,
      host: null,
      port: 587,
      security: 'starttls' as const,
      fromEmail: null,
      replyTo: null,
      username: 'u',
      hasPassword: false,
    };
    expect(emailSettingsProblems(base)).toEqual(
      expect.arrayContaining([
        'SMTP host is required to use your own server',
        'Sender email is required to use your own server',
        'Enter the SMTP password for this username',
      ]),
    );
    expect(
      emailSettingsProblems({ ...base, useOwnServer: false, port: 70000, fromEmail: 'bad' }),
    ).toEqual(['Sender email is not a valid address', 'Port must be between 1 and 65535']);
  });

  it('seals the password, never returns it, and keeps it when the field is left empty', async () => {
    const settings = repo();
    const mail = new MailTransportService(settings as any, repo() as any, config as any);
    const svc = new EmailSettingsService(settings as any, repo() as any, mail);
    await TenantContext.run(ctx, async () => {
      const saved = await svc.saveSettings({
        useOwnServer: true,
        host: '93.184.216.34',
        port: 465,
        security: 'ssl',
        username: 'bot',
        password: 'p@ss',
        fromEmail: 'erp@acme.test',
      });
      expect(saved).not.toHaveProperty('passwordSealed');
      expect(saved.hasPassword).toBe(true);
      expect(settings.rows[0].passwordSealed).toMatch(/^v1:/);
      expect(settings.rows[0].passwordSealed).not.toContain('p@ss');
      const sealed = settings.rows[0].passwordSealed;
      await svc.saveSettings({ fromName: 'Acme', password: '' });
      expect(settings.rows[0].passwordSealed).toBe(sealed);
      expect(mail.targetFrom(settings.rows[0])).toMatchObject({
        server: 'company',
        password: 'p@ss',
        from: '"Acme" <erp@acme.test>',
      });
    });
  });

  it('refuses private SMTP hosts for a company server', async () => {
    const settings = repo();
    const mail = new MailTransportService(settings as any, repo() as any, config as any);
    const svc = new EmailSettingsService(settings as any, repo() as any, mail);
    delete process.env.OUTBOUND_ALLOW_PRIVATE_HOSTS;
    await TenantContext.run(ctx, () =>
      expect(
        svc.saveSettings({ useOwnServer: true, host: '10.0.0.5', fromEmail: 'a@b.co' }),
      ).rejects.toThrow(/private or reserved/),
    );
  });

  it('platform mail keeps the platform sender address but uses the company name and reply-to', () => {
    const mail = new MailTransportService(repo() as any, repo() as any, config as any);
    const t = mail.targetFrom({
      useOwnServer: false,
      fromName: 'Acme "Ltd"',
      fromEmail: 'sales@acme.test',
      replyTo: null,
    } as any);
    expect(t).toMatchObject({
      server: 'platform',
      from: '"Acme Ltd" <noreply@platform.test>',
      replyTo: 'sales@acme.test',
    });
  });

  it('a company that turned sending off gets skipped and logged', async () => {
    const log = repo();
    const mail = new MailTransportService(
      repo([{ companyId: COMPANY, sendingEnabled: false, useOwnServer: false }]) as any,
      log as any,
      config as any,
    );
    const res = await TenantContext.run(ctx, () =>
      mail.send({ to: 'x@y.co', subject: 'Hi', html: '<p>x</p>' }),
    );
    expect(res.status).toBe('skipped');
    expect(log.rows[0]).toMatchObject({
      companyId: COMPANY,
      status: 'skipped',
      toAddress: 'x@y.co',
    });
  });

  it('transport options pin the checked address but verify the certificate by name', () => {
    const o = smtpTransportOptions(
      { server: 'company', host: 'smtp.acme.test', port: 587, security: 'starttls', from: 'a@b' },
      '93.184.216.34',
    );
    expect(o).toMatchObject({
      host: '93.184.216.34',
      requireTLS: true,
      secure: false,
      tls: { servername: 'smtp.acme.test' },
    });
    expect(formatFrom('Bad\r\nBcc: x', 'a@b.co')).toBe('"BadBcc: x" <a@b.co>');
  });
});
