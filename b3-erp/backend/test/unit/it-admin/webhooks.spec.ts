import * as http from 'http';
import { AddressInfo } from 'net';
import {
  signWebhook,
  verifyWebhookSignature,
  maskSecret,
  newWebhookSecret,
} from '../../../src/modules/it-admin/services/webhook-signing';
import {
  postWebhook,
  webhookUrlProblem,
} from '../../../src/modules/it-admin/services/webhook-sender';
import {
  subscribes,
  webhookBody,
  webhookRetryDelayMs,
  WebhookDeliveryService,
} from '../../../src/modules/it-admin/services/webhook-delivery.service';
import {
  normaliseEvents,
  WebhookEndpointService,
} from '../../../src/modules/it-admin/services/webhook-endpoint.service';

describe('webhook signing', () => {
  it('signs t.body with HMAC-SHA256 and verifies within the tolerance', () => {
    const secret = newWebhookSecret();
    const at = new Date('2026-12-20T10:00:00Z');
    const header = signWebhook(secret, '{"a":1}', at);
    expect(header).toMatch(/^t=\d+,v1=[0-9a-f]{64}$/);
    expect(verifyWebhookSignature(secret, '{"a":1}', header, 300, at)).toBe(true);
    expect(verifyWebhookSignature(secret, '{"a":2}', header, 300, at)).toBe(false);
    expect(verifyWebhookSignature('other', '{"a":1}', header, 300, at)).toBe(false);
    expect(
      verifyWebhookSignature(secret, '{"a":1}', header, 300, new Date(at.getTime() + 600_000)),
    ).toBe(false);
  });

  it('masks secrets', () => {
    expect(maskSecret('whsec_abcdef0123')).toBe('whsec_…0123');
    expect(maskSecret(null)).toBeNull();
  });
});

describe('webhook endpoints', () => {
  const env = process.env.OUTBOUND_ALLOW_PRIVATE_HOSTS;
  afterEach(() => (process.env.OUTBOUND_ALLOW_PRIVATE_HOSTS = env));

  it('needs https (http only on-prem) and no credentials in the URL', () => {
    delete process.env.OUTBOUND_ALLOW_PRIVATE_HOSTS;
    expect(webhookUrlProblem('https://hooks.example.com/x')).toBeNull();
    expect(webhookUrlProblem('http://hooks.example.com/x')).toMatch(/https/);
    expect(webhookUrlProblem('https://u:p@hooks.example.com')).toMatch(/credentials/);
    expect(webhookUrlProblem('nope')).toMatch(/valid/);
    process.env.OUTBOUND_ALLOW_PRIVATE_HOSTS = 'true';
    expect(webhookUrlProblem('http://10.0.0.5/hook')).toBeNull();
  });

  it('accepts only events business code raises', () => {
    expect(normaliseEvents('purchase_order.created, invoice.created')).toEqual([
      'purchase_order.created',
      'invoice.created',
    ]);
    expect(normaliseEvents(['*'])).toEqual(['*']);
    expect(() => normaliseEvents('user.login')).toThrow('Unknown events: user.login');
    expect(() => normaliseEvents('')).toThrow('at least one');
  });

  it('subscription matches the type or *, only when active', () => {
    expect(subscribes({ events: ['invoice.created'], status: 'active' }, 'invoice.created')).toBe(
      true,
    );
    expect(subscribes({ events: ['*'], status: 'active' }, 'stock.low')).toBe(true);
    expect(subscribes({ events: ['invoice.created'], status: 'inactive' }, 'invoice.created')).toBe(
      false,
    );
    expect(subscribes({ events: ['invoice.sent'], status: 'active' }, 'invoice.created')).toBe(
      false,
    );
  });

  it('retry delays grow and are capped', () => {
    expect(webhookRetryDelayMs(1)).toBe(60_000);
    expect(webhookRetryDelayMs(2)).toBe(300_000);
    expect(webhookRetryDelayMs(10)).toBe(12 * 3_600_000);
  });

  it('generates the secret on create, shows it once, and never takes one from the client', async () => {
    const rows: any[] = [];
    const repo = {
      create: (d: any) => ({ ...d }),
      save: async (d: any) => {
        if (!d.id) d.id = `w${rows.length + 1}`;
        rows.push(d);
        return d;
      },
      find: async () => rows,
      findOne: async ({ where: { id } }: any) => rows.find((r) => r.id === id) ?? null,
    };
    const svc = new WebhookEndpointService(repo as any);
    const created = await svc.create({
      name: 'ERP',
      url: 'https://h.example.com',
      events: ['invoice.created'],
      secret: 'mine',
      successCount: 99,
    } as any);
    expect(created.secret).toMatch(/^whsec_[0-9a-f]{48}$/);
    expect(created.successCount).toBe(0);
    const [listed] = await svc.findAll();
    expect(listed.secret).toBeUndefined();
    expect(listed.secretHint).toMatch(/^whsec_…/);
    const updated = await svc.update(created.id, { secret: 'x', failureCount: 5 } as any);
    expect(updated.secret).toBeUndefined();
    expect(rows[0].secret).toBe(created.secret);
    const rotated = await svc.rotateSecret(created.id);
    expect(rotated.secret).not.toBe(created.secret);
  });
});

describe('postWebhook', () => {
  const env = process.env.OUTBOUND_ALLOW_PRIVATE_HOSTS;
  let server: http.Server;
  let received: { headers: http.IncomingHttpHeaders; body: string }[] = [];
  let answer = 200;
  beforeAll(async () => {
    server = http.createServer((req, res) => {
      let body = '';
      req.on('data', (c) => (body += c));
      req.on('end', () => {
        received.push({ headers: req.headers, body });
        res.statusCode = answer;
        res.end('ok');
      });
    });
    await new Promise<void>((r) => server.listen(0, '127.0.0.1', () => r()));
  });
  afterAll(() => new Promise<void>((r) => server.close(() => r())));
  afterEach(() => {
    process.env.OUTBOUND_ALLOW_PRIVATE_HOSTS = env;
    received = [];
    answer = 200;
  });
  const url = () => `http://127.0.0.1:${(server.address() as AddressInfo).port}/hook`;

  it('refuses private hosts on a shared deployment', async () => {
    delete process.env.OUTBOUND_ALLOW_PRIVATE_HOSTS;
    const res = await postWebhook(url().replace('http:', 'https:'), '{}', {});
    expect(res.error).toMatch(/private or reserved/);
    expect(received).toHaveLength(0);
  });

  it('posts the body and headers; non-2xx is an error', async () => {
    process.env.OUTBOUND_ALLOW_PRIVATE_HOSTS = 'true';
    const ok = await postWebhook(url(), '{"x":1}', { 'X-OptiForge-Event': 'invoice.created' });
    expect(ok).toMatchObject({ status: 200, error: null });
    expect(received[0].body).toBe('{"x":1}');
    expect(received[0].headers['x-optiforge-event']).toBe('invoice.created');
    expect(received[0].headers['content-type']).toBe('application/json');
    answer = 500;
    const bad = await postWebhook(url(), '{}', {});
    expect(bad).toMatchObject({ status: 500, error: 'Endpoint answered HTTP 500' });
  });

  it('a test delivery is signed with the endpoint secret', async () => {
    process.env.OUTBOUND_ALLOW_PRIVATE_HOSTS = 'true';
    const endpoint = {
      id: 'e1',
      companyId: 'c1',
      url: url(),
      secret: 'whsec_test',
      status: 'active',
      events: ['*'],
    };
    const saved: any[] = [];
    const deliveries = {
      create: (d: any) => ({ ...d }),
      save: async (d: any) => {
        d.id = 'd1';
        d.createdAt = new Date();
        saved.push(d);
        return d;
      },
      update: async (_id: string, patch: any) => Object.assign(saved[0], patch),
      findOneOrFail: async () => saved[0],
    };
    const svc = new WebhookDeliveryService(
      {} as any,
      { findOne: async () => endpoint } as any,
      deliveries as any,
    );
    const row = await svc.test('e1');
    expect(row.status).toBe('delivered');
    const r = received[0];
    expect(
      verifyWebhookSignature('whsec_test', r.body, String(r.headers['x-optiforge-signature'])),
    ).toBe(true);
    expect(JSON.parse(r.body)).toMatchObject({
      id: 'd1',
      type: 'webhook.test',
      data: { message: 'Test delivery from OptiForge' },
    });
    expect(
      webhookBody({ id: 'a', eventType: 't', payload: { k: 1 }, createdAt: new Date(0) }),
    ).toBe('{"id":"a","type":"t","createdAt":"1970-01-01T00:00:00.000Z","data":{"k":1}}');
  });
});
