import * as webpush from 'web-push';
import {
  SmsService,
  normalisePhone,
  readTwilioConfig,
} from '../../../src/modules/notifications/services/sms.service';
import {
  WebPushService,
  isAllowedPushEndpoint,
  readVapidKeys,
} from '../../../src/modules/notifications/services/web-push.service';

jest.mock('web-push', () => ({ sendNotification: jest.fn() }));

const ENV = { ...process.env };
afterEach(() => {
  process.env = { ...ENV };
  jest.restoreAllMocks();
});

describe('SMS', () => {
  it('normalises international numbers and refuses local ones', () => {
    expect(normalisePhone('+91 98450 12345')).toBe('+919845012345');
    expect(normalisePhone('+1 (415) 555-0100')).toBe('+14155550100');
    expect(normalisePhone('09845012345')).toBeNull();
    expect(normalisePhone('')).toBeNull();
  });

  it('needs the account, token and a sender', () => {
    expect(readTwilioConfig({ TWILIO_ACCOUNT_SID: 'AC1', TWILIO_AUTH_TOKEN: 't' })).toBeNull();
    expect(
      readTwilioConfig({
        TWILIO_ACCOUNT_SID: 'AC1',
        TWILIO_AUTH_TOKEN: 't',
        TWILIO_FROM_NUMBER: '+15550001111',
      }),
    ).toEqual(expect.objectContaining({ from: '+15550001111' }));
  });

  it('refuses to send when not set up', async () => {
    delete process.env.TWILIO_ACCOUNT_SID;
    await expect(new SmsService().send('+919845012345', 'hi')).rejects.toThrow('SMS is not set up');
  });

  it('posts the message to Twilio and surfaces a refusal', async () => {
    Object.assign(process.env, {
      TWILIO_ACCOUNT_SID: 'AC1',
      TWILIO_AUTH_TOKEN: 'tok',
      TWILIO_FROM_NUMBER: '+15550001111',
    });
    const fetchMock = jest
      .spyOn(global, 'fetch' as any)
      .mockResolvedValueOnce({ ok: true, status: 201, json: async () => ({ sid: 'SM1' }) } as any)
      .mockResolvedValueOnce({
        ok: false,
        status: 400,
        json: async () => ({ code: 21211, message: 'Invalid To' }),
      } as any);
    const sms = new SmsService();
    await expect(sms.send('+91 98450 12345', 'Approval needed')).resolves.toEqual({ id: 'SM1' });
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('https://api.twilio.com/2010-04-01/Accounts/AC1/Messages.json');
    expect(String(init.body)).toBe('To=%2B919845012345&Body=Approval+needed&From=%2B15550001111');
    expect((init.headers as Record<string, string>).Authorization).toBe(
      `Basic ${Buffer.from('AC1:tok').toString('base64')}`,
    );
    await expect(sms.send('+919845012345', 'x')).rejects.toThrow('Invalid To');
  });
});

describe('Web Push', () => {
  it('only posts to known push services over https', () => {
    expect(isAllowedPushEndpoint('https://fcm.googleapis.com/fcm/send/abc')).toBe(true);
    expect(isAllowedPushEndpoint('https://updates.push.services.mozilla.com/wpush/v2/x')).toBe(
      true,
    );
    expect(isAllowedPushEndpoint('https://wns2-par02p.notify.windows.com/w/?token=x')).toBe(true);
    expect(isAllowedPushEndpoint('https://web.push.apple.com/x')).toBe(true);
    expect(isAllowedPushEndpoint('http://fcm.googleapis.com/x')).toBe(false);
    expect(isAllowedPushEndpoint('https://169.254.169.254/latest/meta-data')).toBe(false);
    expect(isAllowedPushEndpoint('https://evilfcm.googleapis.com.attacker.test/x')).toBe(false);
    expect(
      isAllowedPushEndpoint('https://push.internal.example/x', {
        PUSH_ALLOWED_HOSTS: 'push.internal.example',
      }),
    ).toBe(true);
  });

  it('is off unless all three VAPID values are set', () => {
    expect(readVapidKeys({ VAPID_PUBLIC_KEY: 'p', VAPID_PRIVATE_KEY: 'k' })).toBeNull();
    expect(
      readVapidKeys({
        VAPID_PUBLIC_KEY: 'p',
        VAPID_PRIVATE_KEY: 'k',
        VAPID_SUBJECT: 'mailto:ops@example.com',
      }),
    ).not.toBeNull();
  });

  it('sends to each browser and drops subscriptions the push service says are gone', async () => {
    Object.assign(process.env, {
      VAPID_PUBLIC_KEY: 'pub',
      VAPID_PRIVATE_KEY: 'priv',
      VAPID_SUBJECT: 'mailto:ops@example.com',
    });
    const rows = [
      {
        id: 'a',
        endpoint: 'https://fcm.googleapis.com/fcm/send/a',
        p256dh: 'k',
        auth: 'x',
        failureCount: 0,
      },
      {
        id: 'b',
        endpoint: 'https://fcm.googleapis.com/fcm/send/b',
        p256dh: 'k',
        auth: 'x',
        failureCount: 0,
      },
      {
        id: 'c',
        endpoint: 'https://fcm.googleapis.com/fcm/send/c',
        p256dh: 'k',
        auth: 'x',
        failureCount: 2,
      },
    ];
    const repo = { find: jest.fn().mockResolvedValue(rows), update: jest.fn(), delete: jest.fn() };
    (webpush.sendNotification as jest.Mock)
      .mockResolvedValueOnce({ statusCode: 201 })
      .mockRejectedValueOnce(Object.assign(new Error('gone'), { statusCode: 410 }))
      .mockRejectedValueOnce(Object.assign(new Error('busy'), { statusCode: 503 }));
    const service = new WebPushService(repo as any);
    const result = await service.sendToUser('u1', {
      title: 'Approval needed',
      body: 'PO-1',
      url: '/approvals',
    });
    expect(result).toEqual({ sent: 1, failed: 1, removed: 1 });
    expect(repo.delete).toHaveBeenCalledWith({ id: 'b' });
    expect(repo.update).toHaveBeenCalledWith({ id: 'c' }, { failureCount: 3 });
    const [, payload, opts] = (webpush.sendNotification as jest.Mock).mock.calls[0];
    expect(JSON.parse(payload)).toEqual({
      title: 'Approval needed',
      body: 'PO-1',
      url: '/approvals',
    });
    expect(opts.vapidDetails).toEqual({
      publicKey: 'pub',
      privateKey: 'priv',
      subject: 'mailto:ops@example.com',
    });
  });

  it('refuses a subscription to an unknown host', async () => {
    Object.assign(process.env, {
      VAPID_PUBLIC_KEY: 'pub',
      VAPID_PRIVATE_KEY: 'priv',
      VAPID_SUBJECT: 'mailto:ops@example.com',
    });
    const service = new WebPushService({} as any);
    await expect(
      service.subscribe('u1', { endpoint: 'https://10.0.0.5/push', p256dh: 'k', auth: 'a' }),
    ).rejects.toThrow('Unsupported push service');
  });
});
