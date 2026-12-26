import { createHash } from 'crypto';
import { SaxesParser } from 'saxes';
import { round2 } from '../services/financial-statements';

export interface TallyLedger {
  name: string;
  /** Group the ledger is in, as Tally names it. */
  group: string;
  /** Net debit: Tally writes debits as negative amounts, here they are positive. */
  opening: number;
  gstin?: string;
  email?: string;
  phone?: string;
}

export interface TallyVoucherLine {
  ledger: string;
  debit: number;
  credit: number;
}

export interface TallyVoucher {
  /** Tally's own id of the voucher, or a fingerprint when the file has none. */
  key: string;
  type: string;
  number: string;
  /** YYYY-MM-DD, or '' when the file's date can't be read. */
  date: string;
  narration: string;
  reference: string;
  optional: boolean;
  cancelled: boolean;
  lines: TallyVoucherLine[];
}

export interface TallyFile {
  /** Group to parent group, by name key. */
  groups: Map<string, string>;
  /** Voucher type to parent type, by name key. */
  voucherTypes: Map<string, string>;
  ledgers: TallyLedger[];
  vouchers: TallyVoucher[];
}

interface Node {
  name: string;
  attributes: Record<string, string>;
  text: string;
  children: Node[];
}

const RECORDS = new Set(['GROUP', 'LEDGER', 'VOUCHERTYPE', 'VOUCHER']);
const key = (s: string) => s.replace(/\s+/g, ' ').trim().toLowerCase();

/** Tally writes UTF-16 or UTF-8, and puts control characters that XML forbids before built-in names. */
export function decodeTally(buffer: Buffer): string {
  let text: string;
  if (buffer[0] === 0xff && buffer[1] === 0xfe) text = buffer.toString('utf16le', 2);
  else if (buffer[0] === 0xfe && buffer[1] === 0xff) {
    text = Buffer.from(buffer.subarray(2, buffer.length - (buffer.length % 2)))
      .swap16()
      .toString('utf16le');
  } else if (buffer.length > 1 && buffer[1] === 0) text = buffer.toString('utf16le');
  else text = buffer.toString('utf8').replace(/^\uFEFF/, '');
  return (
    text
      .replace(/&#(?:x0*([0-9a-f]+)|0*([0-9]+));/gi, (whole, hex, dec) => {
        const code = hex ? parseInt(hex, 16) : Number(dec);
        return code < 32 && code !== 9 && code !== 10 && code !== 13 ? '' : whole;
      })
      // eslint-disable-next-line no-control-regex
      .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, '')
      .trimStart()
  );
}

/** "-1,250.50", "1250.50 Dr" or "-$100.00 @ 83/$ = -8300.00" as a number, Tally's sign kept. */
export function tallyAmount(text: string): number {
  const last = text.split('=').pop() ?? '';
  const n = Number(last.replace(/[^0-9.\-]/g, ''));
  if (!Number.isFinite(n)) return 0;
  return round2(/\bdr\b/i.test(last) ? -Math.abs(n) : n);
}

/** "20260401", "2026-04-01" or "1-Apr-2026" as YYYY-MM-DD; '' when it is no date. */
export function tallyDate(text: string): string {
  const t = text.trim();
  const months = 'janfebmaraprmayjunjulaugsepoctnovdec';
  let m = /^(\d{4})-?(\d{2})-?(\d{2})$/.exec(t);
  let parts = m && [m[1], m[2], m[3]];
  if (!parts) {
    m = /^(\d{1,2})[- ]([a-z]{3})[a-z]*[- ](\d{4})$/i.exec(t);
    const month = m ? months.indexOf(m[2].toLowerCase()) / 3 + 1 : 0;
    if (m && Number.isInteger(month) && month > 0) {
      parts = [m[3], String(month).padStart(2, '0'), m[1].padStart(2, '0')];
    }
  }
  if (!parts) return '';
  const iso = parts.join('-');
  const d = new Date(`${iso}T00:00:00Z`);
  return !Number.isNaN(+d) && d.toISOString().slice(0, 10) === iso ? iso : '';
}

const child = (n: Node, name: string) => n.children.find((c) => c.name === name);
const all = (n: Node, ...names: string[]) => n.children.filter((c) => names.includes(c.name));
const value = (n: Node, name: string) => (child(n, name)?.text ?? '').trim();
const yes = (n: Node, name: string) => /^yes$/i.test(value(n, name));

function recordName(n: Node): string {
  const list = child(n, 'NAME.LIST') ?? child(child(n, 'LANGUAGENAME.LIST') ?? n, 'NAME.LIST');
  return (n.attributes.NAME || value(n, 'NAME') || (list && value(list, 'NAME')) || '').trim();
}

function ledgerLines(nodes: Node[]): TallyVoucherLine[] {
  return nodes
    .map((n) => {
      const amount = tallyAmount(value(n, 'AMOUNT'));
      return {
        ledger: value(n, 'LEDGERNAME'),
        debit: amount < 0 ? -amount : 0,
        credit: amount > 0 ? amount : 0,
      };
    })
    .filter((l) => l.ledger && (l.debit || l.credit));
}

export const isBalanced = (lines: TallyVoucherLine[]): boolean =>
  round2(lines.reduce((s, l) => s + l.debit - l.credit, 0)) === 0;

/**
 * A voucher's ledger lines. An accounting voucher lists them all; an item
 * invoice lists the party and taxes and keeps sales or purchases under each item.
 */
function voucherLines(n: Node): TallyVoucherLine[] {
  const whole = ledgerLines(all(n, 'ALLLEDGERENTRIES.LIST'));
  const some = ledgerLines(all(n, 'LEDGERENTRIES.LIST'));
  const items = ledgerLines(
    all(n, 'ALLINVENTORYENTRIES.LIST', 'INVENTORYENTRIES.LIST').flatMap((i) =>
      all(i, 'ACCOUNTINGALLOCATIONS.LIST'),
    ),
  );
  const ways = [whole, [...some, ...items], some, [...whole, ...items]].filter((w) => w.length > 0);
  return ways.find((w) => w.length > 1 && isBalanced(w)) ?? ways[0] ?? [];
}

function readVoucher(n: Node): TallyVoucher {
  const v = {
    type: value(n, 'VOUCHERTYPENAME') || n.attributes.VCHTYPE || '',
    number: value(n, 'VOUCHERNUMBER'),
    date: tallyDate(value(n, 'DATE')),
    narration: value(n, 'NARRATION'),
    reference: value(n, 'REFERENCE'),
    optional: yes(n, 'ISOPTIONAL'),
    cancelled: yes(n, 'ISCANCELLED') || /^(cancel|delete)$/i.test(n.attributes.ACTION ?? ''),
    lines: voucherLines(n),
  };
  const id = value(n, 'GUID') || n.attributes.REMOTEID;
  return { key: id || `print:${JSON.stringify([v.type, v.number, v.date, v.lines])}`, ...v };
}

/** Reads the groups, ledgers, voucher types and vouchers out of a file exported by Tally. */
export function parseTally(buffer: Buffer): TallyFile {
  const file: TallyFile = {
    groups: new Map(),
    voucherTypes: new Map(),
    ledgers: [],
    vouchers: [],
  };
  // Only the records are kept as trees, one at a time, so a large file stays small in memory.
  const stack: Node[] = [];
  const parser = new SaxesParser();
  parser.on('error', (e) => {
    throw e;
  });
  parser.on('opentag', (tag) => {
    const name = tag.name.toUpperCase();
    // A record inside a record, such as <LEDGER> as a plain field, is just a field.
    if (!stack.length && (!RECORDS.has(name) || tag.isSelfClosing)) return;
    const attributes: Record<string, string> = {};
    for (const [k, v] of Object.entries(tag.attributes)) attributes[k.toUpperCase()] = String(v);
    const node: Node = { name, attributes, text: '', children: [] };
    stack[stack.length - 1]?.children.push(node);
    stack.push(node);
  });
  const addText = (t: string) => {
    if (stack.length) stack[stack.length - 1].text += t;
  };
  parser.on('text', addText);
  parser.on('cdata', addText);
  parser.on('closetag', () => {
    const node = stack.pop();
    if (!node || stack.length) return;
    if (node.name === 'VOUCHER') {
      file.vouchers.push(readVoucher(node));
      return;
    }
    const name = recordName(node);
    if (!name) return;
    if (node.name === 'GROUP') file.groups.set(key(name), value(node, 'PARENT'));
    else if (node.name === 'VOUCHERTYPE') file.voucherTypes.set(key(name), value(node, 'PARENT'));
    else {
      const gst = child(node, 'LEDGSTREGDETAILS.LIST');
      file.ledgers.push({
        name,
        group: value(node, 'PARENT'),
        opening: round2(-tallyAmount(value(node, 'OPENINGBALANCE'))) || 0,
        gstin: value(node, 'PARTYGSTIN') || (gst && value(gst, 'GSTIN')) || undefined,
        email: value(node, 'EMAIL') || undefined,
        phone: value(node, 'LEDGERMOBILE') || value(node, 'LEDGERPHONE') || undefined,
      });
    }
  });
  parser.write(decodeTally(buffer)).close();
  return file;
}

/** journal_entries.sourceId holds 36 characters; Tally's ids are longer. */
export function sourceIdOf(voucherKey: string): string {
  const h = createHash('sha256').update(voucherKey).digest('hex');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20, 32)}`;
}

// ---------------------------------------------------------------------------
// Writing

const escape = (s: string) =>
  s
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
const tag = (name: string, text: string) => `<${name}>${escape(text)}</${name}>`;
/** A net debit the way Tally writes it: debits negative. */
const signed = (net: number) => (net === 0 ? '0.00' : (-net).toFixed(2));

/** Marks vouchers that came from here, so a file sent back doesn't enter them twice. */
export const OWN_KEY = 'optiforge-';

function envelope(report: 'All Masters' | 'Vouchers', messages: string[]): string {
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<ENVELOPE><HEADER><TALLYREQUEST>Import Data</TALLYREQUEST></HEADER><BODY><IMPORTDATA>',
    `<REQUESTDESC><REPORTNAME>${report}</REPORTNAME></REQUESTDESC><REQUESTDATA>`,
    ...messages.map((m) => `<TALLYMESSAGE xmlns:UDF="TallyUDF">${m}</TALLYMESSAGE>`),
    '</REQUESTDATA></IMPORTDATA></BODY></ENVELOPE>',
    '',
  ].join('\n');
}

export function mastersXml(ledgers: TallyLedger[]): string {
  return envelope(
    'All Masters',
    ledgers.map(
      (l) =>
        `<LEDGER NAME="${escape(l.name)}" ACTION="Create">` +
        `<NAME.LIST>${tag('NAME', l.name)}</NAME.LIST>` +
        // Profit & Loss A/c is built in and has no group.
        (l.group ? tag('PARENT', l.group) : '') +
        (l.group.startsWith('Sundry ') ? tag('ISBILLWISEON', 'No') : '') +
        tag('OPENINGBALANCE', signed(l.opening)) +
        '</LEDGER>',
    ),
  );
}

export function vouchersXml(
  vouchers: (Omit<TallyVoucher, 'optional' | 'cancelled' | 'lines'> & {
    lines: (TallyVoucherLine & { isParty: boolean })[];
  })[],
): string {
  return envelope(
    'Vouchers',
    vouchers.map((v) => {
      const date = v.date.replace(/-/g, '');
      const party = v.lines.find((l) => l.isParty);
      return (
        `<VOUCHER REMOTEID="${escape(v.key)}" VCHTYPE="${escape(v.type)}" ACTION="Create" OBJVIEW="Accounting Voucher View">` +
        tag('DATE', date) +
        tag('EFFECTIVEDATE', date) +
        tag('GUID', v.key) +
        tag('VOUCHERTYPENAME', v.type) +
        tag('VOUCHERNUMBER', v.number) +
        (v.reference ? tag('REFERENCE', v.reference) : '') +
        (party ? tag('PARTYLEDGERNAME', party.ledger) : '') +
        tag('NARRATION', v.narration) +
        v.lines
          .map(
            (l) =>
              '<ALLLEDGERENTRIES.LIST>' +
              tag('LEDGERNAME', l.ledger) +
              tag('ISDEEMEDPOSITIVE', l.debit > 0 ? 'Yes' : 'No') +
              (l.isParty ? tag('ISPARTYLEDGER', 'Yes') : '') +
              tag('AMOUNT', signed(l.debit - l.credit)) +
              '</ALLLEDGERENTRIES.LIST>',
          )
          .join('') +
        '</VOUCHER>'
      );
    }),
  );
}
