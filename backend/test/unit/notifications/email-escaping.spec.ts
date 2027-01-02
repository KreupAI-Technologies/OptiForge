import {
  EmailService,
  actionLink,
} from '../../../src/modules/notifications/services/email.service';
import { escapeHtml, escapeHtmlLines } from '../../../src/common/utils/html-escape';
import { NotificationProcessor } from '../../../src/modules/workflow/processors/notification.processor';

describe('notification emails', () => {
  const svc = new EmailService({} as any);

  it('escapes record values in the title and message', () => {
    const html = svc.renderNotificationEmail(
      'PR <b>x</b>',
      'Hi <a href="https://evil.example">click</a>\nline 2',
    );
    expect(html).toContain('PR &lt;b&gt;x&lt;/b&gt;');
    expect(html).toContain(
      'Hi &lt;a href=&quot;https://evil.example&quot;&gt;click&lt;/a&gt;<br/>line 2',
    );
    expect(html).not.toContain('<a href="https://evil.example"');
  });

  it('links only app paths under FRONTEND_URL', () => {
    process.env.FRONTEND_URL = 'https://erp.example.com/';
    expect(actionLink('/workflow/approvals')).toContain(
      'href="https://erp.example.com/workflow/approvals"',
    );
    expect(actionLink('//evil.example')).toBe('');
    expect(actionLink('https://evil.example')).toBe('');
    expect(actionLink('/x" onclick="y')).toContain('&quot; onclick=&quot;y');
    expect(actionLink(null)).toBe('');
  });

  it('escapeHtml helpers', () => {
    expect(escapeHtml(`<'&">`)).toBe('&lt;&#39;&amp;&quot;&gt;');
    expect(escapeHtmlLines('a\r\nb')).toBe('a<br/>b');
  });
});

describe('workflow send-email job', () => {
  it('sends to each recipient address and fails when a send fails', async () => {
    const sent: string[] = [];
    const email = {
      canSend: async () => true,
      renderNotificationEmail: (t: string, m: string) => `<h2>${t}</h2><p>${m}</p>`,
      sendMail: jest.fn(async (to: string) => {
        sent.push(to);
        return to !== 'bad@example.com';
      }),
    };
    const proc = new NotificationProcessor({} as any, email as any, {} as any, {} as any);
    await proc.sendEmail({
      data: { recipients: ['a@example.com', 'b@example.com'], subject: 'S', body: 'B' },
    } as any);
    expect(sent).toEqual(['a@example.com', 'b@example.com']);
    await expect(
      proc.sendEmail({ data: { recipients: ['bad@example.com'], subject: 'S', body: 'B' } } as any),
    ).rejects.toThrow('1 of 1 emails failed');
  });
});
