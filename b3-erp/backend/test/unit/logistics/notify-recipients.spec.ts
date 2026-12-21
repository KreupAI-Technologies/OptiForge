import {
  deliveryStatus,
  escapeHtml,
  isEmail,
  normalizeRecipients,
} from '../../../src/modules/logistics/services/notify-recipients';

describe('normalizeRecipients', () => {
  it('cleans, validates emails and drops repeats', () => {
    expect(
      normalizeRecipients([
        { name: ' Blue Dart ', email: 'Ops@BlueDart.com', role: 'Transporter' },
        { name: 'Blue Dart again', email: 'ops@bluedart.com' },
        { name: 'Ravi', phone: '99', email: 'not-an-email' },
        { name: 'Ravi', phone: '99' },
        {},
        'junk',
        null,
      ]),
    ).toEqual([
      {
        name: 'Blue Dart',
        email: 'ops@bluedart.com',
        role: 'Transporter',
        phone: undefined,
        source: undefined,
      },
      { name: 'Ravi', phone: '99', email: undefined, role: undefined, source: undefined },
    ]);
  });

  it('names a recipient by email when no name is given', () => {
    expect(normalizeRecipients([{ email: 'a@b.co' }])[0].name).toBe('a@b.co');
  });
});

describe('deliveryStatus', () => {
  it('summarises per-recipient results', () => {
    expect(deliveryStatus([{ name: 'a', delivered: true }])).toBe('sent');
    expect(
      deliveryStatus([
        { name: 'a', delivered: true },
        { name: 'b', delivered: false },
      ]),
    ).toBe('partially_sent');
    expect(deliveryStatus([{ name: 'a', delivered: false }])).toBe('failed');
  });
});

it('escapes html and checks emails', () => {
  expect(escapeHtml('<b>"x" & y</b>')).toBe('&lt;b&gt;&quot;x&quot; &amp; y&lt;/b&gt;');
  expect(isEmail('x@y.in')).toBe(true);
  expect(isEmail('x@y')).toBe(false);
  expect(isEmail('a b@c.com')).toBe(false);
});
