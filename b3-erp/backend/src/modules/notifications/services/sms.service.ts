import {
  BadRequestException,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';

/** E.164: + and 7 to 15 digits. */
export const E164 = /^\+[1-9]\d{6,14}$/;

/** Accepts "+91 98xxx xxxxx", "+1 (415) 555-0100": spaces, dashes, dots and brackets are dropped. */
export function normalisePhone(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const compact = raw.trim().replace(/[\s\-().]/g, '');
  return E164.test(compact) ? compact : null;
}

interface TwilioConfig {
  accountSid: string;
  authToken: string;
  from?: string;
  messagingServiceSid?: string;
}

export function readTwilioConfig(env: NodeJS.ProcessEnv = process.env): TwilioConfig | null {
  const accountSid = env.TWILIO_ACCOUNT_SID?.trim();
  const authToken = env.TWILIO_AUTH_TOKEN?.trim();
  const from = env.TWILIO_FROM_NUMBER?.trim() || undefined;
  const messagingServiceSid = env.TWILIO_MESSAGING_SERVICE_SID?.trim() || undefined;
  if (!accountSid || !authToken || (!from && !messagingServiceSid)) return null;
  return { accountSid, authToken, from, messagingServiceSid };
}

/**
 * SMS through Twilio's REST API. Configure TWILIO_ACCOUNT_SID,
 * TWILIO_AUTH_TOKEN and TWILIO_FROM_NUMBER (or TWILIO_MESSAGING_SERVICE_SID).
 * Without them SMS is off and send() refuses.
 */
@Injectable()
export class SmsService {
  private readonly logger = new Logger(SmsService.name);
  private readonly config = readTwilioConfig();

  isConfigured(): boolean {
    return this.config !== null;
  }

  async send(to: string, body: string): Promise<{ id: string }> {
    if (!this.config) throw new ServiceUnavailableException('SMS is not set up on this server');
    const phone = normalisePhone(to);
    if (!phone) throw new BadRequestException(`Not an international phone number: ${to}`);
    const text = body.trim();
    if (!text) throw new BadRequestException('The message is empty');

    const form = new URLSearchParams({ To: phone, Body: text.slice(0, 1600) });
    if (this.config.messagingServiceSid)
      form.set('MessagingServiceSid', this.config.messagingServiceSid);
    else form.set('From', this.config.from!);
    const auth = Buffer.from(`${this.config.accountSid}:${this.config.authToken}`).toString(
      'base64',
    );
    const res = await fetch(
      `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(this.config.accountSid)}/Messages.json`,
      {
        method: 'POST',
        headers: {
          Authorization: `Basic ${auth}`,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: form.toString(),
        signal: AbortSignal.timeout(15_000),
      },
    );
    const json = (await res.json().catch(() => ({}))) as {
      sid?: string;
      message?: string;
      code?: number;
    };
    if (!res.ok || !json.sid) {
      this.logger.warn(
        `Twilio refused an SMS (${res.status}${json.code ? ` code ${json.code}` : ''})`,
      );
      throw new Error(`SMS not sent: ${json.message ?? `HTTP ${res.status}`}`);
    }
    return { id: json.sid };
  }
}
