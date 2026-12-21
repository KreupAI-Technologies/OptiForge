import {
  emailConnector,
  mesConnector,
  pushConnector,
  smsConnector,
  ssoConnector,
  storageConnector,
  webhookConnector,
} from '../../../src/modules/it-admin/services/integration-status';

const email = {
  sendingEnabled: true,
  useOwnServer: false,
  host: null,
  fromEmail: null,
  platformConfigured: true,
  platformFrom: 'noreply@example.com',
  sentThisMonth: 4,
  failedThisMonth: 0,
  lastSentAt: new Date('2026-12-10'),
  lastFailure: null,
};

describe('integration status rules', () => {
  it('email: platform server counts as connected; off and missing host are reported', () => {
    expect(emailConnector(email).state).toBe('connected');
    expect(emailConnector({ ...email, sendingEnabled: false }).state).toBe('off');
    expect(emailConnector({ ...email, useOwnServer: true }).state).toBe('not_set_up');
    expect(emailConnector({ ...email, platformConfigured: false }).state).toBe('not_set_up');
  });

  it('email: a failure after the last success needs attention, an older one does not', () => {
    const late = emailConnector({
      ...email,
      lastFailure: { at: new Date('2026-12-11'), error: 'auth refused' },
    });
    expect(late.state).toBe('attention');
    expect(late.problem).toContain('auth refused');
    expect(
      emailConnector({ ...email, lastFailure: { at: new Date('2026-12-01'), error: 'x' } }).state,
    ).toBe('connected');
  });

  it('sso: needs an issuer and a domain once switched on', () => {
    const base = {
      exists: true,
      enabled: true,
      provider: 'oidc',
      issuer: 'https://id.example.com',
      domains: ['example.com'],
      requireSso: false,
      lastLoginAt: null,
    };
    expect(ssoConnector({ ...base, exists: false }).state).toBe('not_set_up');
    expect(ssoConnector({ ...base, enabled: false }).state).toBe('off');
    expect(ssoConnector({ ...base, domains: [] }).state).toBe('attention');
    expect(ssoConnector(base).state).toBe('connected');
  });

  it('webhooks: latest failure after the latest delivery needs attention', () => {
    const base = {
      endpoints: 2,
      activeEndpoints: 1,
      delivered7d: 5,
      failed7d: 1,
      pending: 0,
      lastDeliveredAt: new Date('2026-12-10'),
      lastFailure: null,
    };
    expect(webhookConnector({ ...base, endpoints: 0, activeEndpoints: 0 }).state).toBe(
      'not_set_up',
    );
    expect(webhookConnector({ ...base, activeEndpoints: 0 }).state).toBe('off');
    expect(webhookConnector(base).state).toBe('connected');
    const failed = webhookConnector({
      ...base,
      lastFailure: { at: new Date('2026-12-12'), endpoint: 'CRM', error: 'HTTP 500' },
    });
    expect(failed.state).toBe('attention');
    expect(failed.problem).toBe('Delivery to CRM failed: HTTP 500');
  });

  it('mes: an active link in error needs attention', () => {
    const ok = {
      name: 'Line 1',
      status: 'active',
      isActive: true,
      lastSyncAt: null,
      lastSyncStatus: 'success',
    };
    expect(mesConnector([]).state).toBe('not_set_up');
    expect(mesConnector([ok]).state).toBe('connected');
    expect(mesConnector([{ ...ok, status: 'inactive' }]).state).toBe('off');
    expect(mesConnector([ok, { ...ok, name: 'Line 2', lastSyncStatus: 'failed' }]).problem).toBe(
      'Line 2 reported an error.',
    );
  });

  it('server connectors read the environment without exposing secrets', () => {
    const s3 = storageConnector(
      { S3_BUCKET: 'docs', S3_ACCESS_KEY_ID: 'AKIA', S3_SECRET_ACCESS_KEY: 'secret' },
      true,
    );
    expect(s3.state).toBe('connected');
    expect(JSON.stringify(s3)).not.toContain('secret"');
    expect(JSON.stringify(s3)).not.toContain('AKIA');
    expect(storageConnector({}, true).state).toBe('attention');
    expect(storageConnector({}, false).state).toBe('connected');

    expect(smsConnector({}).state).toBe('not_set_up');
    expect(smsConnector({ TWILIO_ACCOUNT_SID: 'AC1' }).state).toBe('attention');
    const sms = smsConnector({
      TWILIO_ACCOUNT_SID: 'AC1',
      TWILIO_AUTH_TOKEN: 'tok',
      TWILIO_FROM_NUMBER: '+15550100',
    });
    expect(sms.state).toBe('connected');
    expect(JSON.stringify(sms)).not.toContain('tok');

    expect(pushConnector({}, 0).state).toBe('not_set_up');
    expect(
      pushConnector({ VAPID_PUBLIC_KEY: 'a', VAPID_PRIVATE_KEY: 'b', VAPID_SUBJECT: 'mailto:x' }, 3)
        .facts[0].value,
    ).toBe('3');
  });
});
