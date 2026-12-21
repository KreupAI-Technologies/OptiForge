/**
 * The integrations this system really has, and how each one is doing.
 * Pure rules over facts the service collects; exported for tests.
 *
 * Company connectors are set up by the company (email server, SSO,
 * webhooks, MES links). Server connectors come from the deployment's
 * environment (file storage, SMS, browser push) and only a system admin
 * can change them.
 */

export type ConnectorState = 'connected' | 'attention' | 'off' | 'not_set_up';
export type ConnectorScope = 'company' | 'server';

export interface ConnectorFact {
  label: string;
  value: string;
}

export interface ConnectorStatus {
  key: 'email' | 'sso' | 'webhooks' | 'mes' | 'storage' | 'sms' | 'push';
  name: string;
  purpose: string;
  scope: ConnectorScope;
  state: ConnectorState;
  /** Why the state is attention / not set up, in words a person can act on. */
  problem: string | null;
  facts: ConnectorFact[];
  lastActivityAt: string | null;
  /** Screen where it is set up; null for server settings (environment variables). */
  configureHref: string | null;
  /** Environment variables that set up a server connector. */
  envVars?: string[];
}

const iso = (d: Date | string | null | undefined): string | null =>
  d ? new Date(d).toISOString() : null;

export interface EmailFacts {
  sendingEnabled: boolean;
  useOwnServer: boolean;
  host: string | null;
  fromEmail: string | null;
  platformConfigured: boolean;
  platformFrom: string;
  sentThisMonth: number;
  failedThisMonth: number;
  lastSentAt: Date | null;
  lastFailure: { at: Date; error: string | null } | null;
}

export function emailConnector(f: EmailFacts): ConnectorStatus {
  const base = {
    key: 'email' as const,
    name: 'Outgoing email',
    purpose: 'Sends notifications, documents and scheduled reports',
    scope: 'company' as const,
    configureHref: '/it-admin/system/email',
  };
  const server = f.useOwnServer ? (f.host ?? '(no host)') : `Platform server (${f.platformFrom})`;
  const facts: ConnectorFact[] = [
    { label: 'Server', value: server },
    { label: 'Sent this month', value: String(f.sentThisMonth) },
    { label: 'Failed this month', value: String(f.failedThisMonth) },
  ];
  const lastActivityAt = iso(f.lastSentAt);
  if (!f.sendingEnabled) {
    return {
      ...base,
      state: 'off',
      problem: 'Email sending is switched off for this company.',
      facts,
      lastActivityAt,
    };
  }
  const ready = f.useOwnServer ? Boolean(f.host) : f.platformConfigured;
  if (!ready) {
    return {
      ...base,
      state: 'not_set_up',
      problem: f.useOwnServer
        ? 'No SMTP host is saved for the company server.'
        : 'This server has no platform SMTP set up; add your own server.',
      facts,
      lastActivityAt,
    };
  }
  const failedSinceLastSend =
    f.lastFailure && (!f.lastSentAt || f.lastFailure.at.getTime() > f.lastSentAt.getTime());
  if (failedSinceLastSend) {
    return {
      ...base,
      state: 'attention',
      problem: `The last email failed${f.lastFailure?.error ? `: ${f.lastFailure.error.slice(0, 200)}` : '.'}`,
      facts,
      lastActivityAt: iso(f.lastFailure!.at),
    };
  }
  return { ...base, state: 'connected', problem: null, facts, lastActivityAt };
}

export interface SsoFacts {
  exists: boolean;
  enabled: boolean;
  provider: string | null;
  issuer: string | null;
  domains: string[];
  requireSso: boolean;
  lastLoginAt: Date | null;
}

export function ssoConnector(f: SsoFacts): ConnectorStatus {
  const base = {
    key: 'sso' as const,
    name: 'Single sign-on',
    purpose: 'Lets staff sign in with the company identity provider',
    scope: 'company' as const,
    configureHref: '/it-admin/security/sso',
  };
  if (!f.exists) {
    return { ...base, state: 'not_set_up', problem: null, facts: [], lastActivityAt: null };
  }
  const facts: ConnectorFact[] = [
    { label: 'Provider', value: (f.provider ?? 'oidc').toUpperCase() },
    { label: 'Domains', value: f.domains.length ? f.domains.join(', ') : 'none' },
    { label: 'Password sign-in', value: f.requireSso ? 'refused for these domains' : 'allowed' },
  ];
  if (!f.enabled) {
    return {
      ...base,
      state: 'off',
      problem: 'Saved but switched off.',
      facts,
      lastActivityAt: iso(f.lastLoginAt),
    };
  }
  if (!f.issuer || !f.domains.length) {
    return {
      ...base,
      state: 'attention',
      problem: !f.issuer
        ? 'Switched on without an issuer.'
        : 'Switched on without any email domain, so nobody is routed to it.',
      facts,
      lastActivityAt: iso(f.lastLoginAt),
    };
  }
  return { ...base, state: 'connected', problem: null, facts, lastActivityAt: iso(f.lastLoginAt) };
}

export interface WebhookFacts {
  endpoints: number;
  activeEndpoints: number;
  delivered7d: number;
  failed7d: number;
  pending: number;
  lastDeliveredAt: Date | null;
  lastFailure: { at: Date; endpoint: string; error: string | null } | null;
}

export function webhookConnector(f: WebhookFacts): ConnectorStatus {
  const base = {
    key: 'webhooks' as const,
    name: 'Webhooks',
    purpose: 'Posts business events to other systems',
    scope: 'company' as const,
    configureHref: '/it-admin/system/webhooks',
  };
  const facts: ConnectorFact[] = [
    { label: 'Endpoints', value: `${f.activeEndpoints} active of ${f.endpoints}` },
    { label: 'Delivered (7 days)', value: String(f.delivered7d) },
    { label: 'Failed (7 days)', value: String(f.failed7d) },
    { label: 'Waiting to send', value: String(f.pending) },
  ];
  const lastActivityAt = iso(f.lastDeliveredAt);
  if (!f.endpoints)
    return { ...base, state: 'not_set_up', problem: null, facts: [], lastActivityAt: null };
  if (!f.activeEndpoints) {
    return {
      ...base,
      state: 'off',
      problem: 'Every endpoint is switched off.',
      facts,
      lastActivityAt,
    };
  }
  const failedSinceLastDelivery =
    f.lastFailure &&
    (!f.lastDeliveredAt || f.lastFailure.at.getTime() > f.lastDeliveredAt.getTime());
  if (failedSinceLastDelivery) {
    return {
      ...base,
      state: 'attention',
      problem: `Delivery to ${f.lastFailure!.endpoint} failed${f.lastFailure!.error ? `: ${f.lastFailure!.error.slice(0, 200)}` : '.'}`,
      facts,
      lastActivityAt: iso(f.lastFailure!.at),
    };
  }
  return { ...base, state: 'connected', problem: null, facts, lastActivityAt };
}

export interface MesLink {
  name: string;
  status: string;
  isActive: boolean;
  lastSyncAt: Date | null;
  lastSyncStatus: string | null;
}

export function mesConnector(links: MesLink[]): ConnectorStatus {
  const base = {
    key: 'mes' as const,
    name: 'Shop-floor systems (MES)',
    purpose: 'Exchanges work orders and production counts with MES / SCADA',
    scope: 'company' as const,
    configureHref: '/production/automation?view=mes-integration',
  };
  if (!links.length)
    return { ...base, state: 'not_set_up', problem: null, facts: [], lastActivityAt: null };
  const active = links.filter((l) => l.isActive && l.status === 'active');
  const broken = links.filter(
    (l) => l.isActive && (l.status === 'error' || /fail|error/i.test(l.lastSyncStatus ?? '')),
  );
  const last = links
    .map((l) => l.lastSyncAt)
    .filter((d): d is Date => !!d)
    .sort((a, b) => b.getTime() - a.getTime())[0];
  const facts: ConnectorFact[] = [
    { label: 'Links', value: `${active.length} active of ${links.length}` },
    { label: 'With errors', value: String(broken.length) },
  ];
  if (broken.length) {
    return {
      ...base,
      state: 'attention',
      problem: `${broken
        .map((l) => l.name)
        .slice(0, 3)
        .join(', ')} reported an error.`,
      facts,
      lastActivityAt: iso(last),
    };
  }
  if (!active.length) {
    return {
      ...base,
      state: 'off',
      problem: 'No link is active.',
      facts,
      lastActivityAt: iso(last),
    };
  }
  return { ...base, state: 'connected', problem: null, facts, lastActivityAt: iso(last) };
}

const has = (env: NodeJS.ProcessEnv, k: string) => Boolean(env[k]?.trim());

export function storageConnector(env: NodeJS.ProcessEnv, production: boolean): ConnectorStatus {
  const base = {
    key: 'storage' as const,
    name: 'File storage',
    purpose: 'Keeps uploaded documents, photos and attachments',
    scope: 'server' as const,
    configureHref: null,
    envVars: ['S3_BUCKET', 'S3_ACCESS_KEY_ID', 'S3_SECRET_ACCESS_KEY', 'S3_REGION', 'S3_ENDPOINT'],
  };
  const s3 =
    has(env, 'S3_BUCKET') && has(env, 'S3_ACCESS_KEY_ID') && has(env, 'S3_SECRET_ACCESS_KEY');
  if (s3) {
    const facts: ConnectorFact[] = [
      { label: 'Store', value: has(env, 'S3_ENDPOINT') ? 'S3-compatible' : 'Amazon S3' },
      { label: 'Bucket', value: env.S3_BUCKET!.trim() },
      { label: 'Region', value: env.S3_REGION?.trim() || 'us-east-1' },
    ];
    return { ...base, state: 'connected', problem: null, facts, lastActivityAt: null };
  }
  const facts: ConnectorFact[] = [{ label: 'Store', value: 'Local disk (uploads/)' }];
  return production
    ? {
        ...base,
        state: 'attention',
        problem:
          'Files are on the server disk, which is lost when the server is replaced. Set up S3.',
        facts,
        lastActivityAt: null,
      }
    : { ...base, state: 'connected', problem: null, facts, lastActivityAt: null };
}

export function smsConnector(env: NodeJS.ProcessEnv): ConnectorStatus {
  const base = {
    key: 'sms' as const,
    name: 'SMS (Twilio)',
    purpose: 'Sends text-message alerts',
    scope: 'server' as const,
    configureHref: null,
    envVars: [
      'TWILIO_ACCOUNT_SID',
      'TWILIO_AUTH_TOKEN',
      'TWILIO_FROM_NUMBER',
      'TWILIO_MESSAGING_SERVICE_SID',
    ],
  };
  const sid = has(env, 'TWILIO_ACCOUNT_SID');
  const token = has(env, 'TWILIO_AUTH_TOKEN');
  const sender = has(env, 'TWILIO_FROM_NUMBER') || has(env, 'TWILIO_MESSAGING_SERVICE_SID');
  if (sid && token && sender) {
    const facts = [
      {
        label: 'Sender',
        value: has(env, 'TWILIO_FROM_NUMBER')
          ? env.TWILIO_FROM_NUMBER!.trim()
          : 'Messaging service',
      },
    ];
    return { ...base, state: 'connected', problem: null, facts, lastActivityAt: null };
  }
  if (sid || token || sender) {
    return {
      ...base,
      state: 'attention',
      problem:
        'Partly set up: it needs the account SID, auth token and a from number or messaging service.',
      facts: [],
      lastActivityAt: null,
    };
  }
  return { ...base, state: 'not_set_up', problem: null, facts: [], lastActivityAt: null };
}

export function pushConnector(env: NodeJS.ProcessEnv, subscriptions: number): ConnectorStatus {
  const base = {
    key: 'push' as const,
    name: 'Browser push',
    purpose: 'Shows notifications in the browser when the app is closed',
    scope: 'server' as const,
    configureHref: null,
    envVars: ['VAPID_PUBLIC_KEY', 'VAPID_PRIVATE_KEY', 'VAPID_SUBJECT'],
  };
  const keys = ['VAPID_PUBLIC_KEY', 'VAPID_PRIVATE_KEY', 'VAPID_SUBJECT'].filter((k) =>
    has(env, k),
  );
  if (keys.length === 3) {
    const facts = [{ label: 'Subscribed browsers (company)', value: String(subscriptions) }];
    return { ...base, state: 'connected', problem: null, facts, lastActivityAt: null };
  }
  if (keys.length) {
    return {
      ...base,
      state: 'attention',
      problem: 'Partly set up: all three VAPID variables are needed.',
      facts: [],
      lastActivityAt: null,
    };
  }
  return { ...base, state: 'not_set_up', problem: null, facts: [], lastActivityAt: null };
}
