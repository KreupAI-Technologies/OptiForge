import {
  groupForAccount,
  rootGroup,
  voucherTypeNamed,
} from '../../../src/modules/finance/tally/tally-groups';
import {
  mastersXml,
  parseTally,
  sourceIdOf,
  tallyAmount,
  tallyDate,
  vouchersXml,
} from '../../../src/modules/finance/tally/tally-xml';

const wrap = (body: string) =>
  `<ENVELOPE><BODY><DATA><TALLYMESSAGE xmlns:UDF="TallyUDF">${body}</TALLYMESSAGE></DATA></BODY></ENVELOPE>`;
const entry = (ledger: string, amount: string) =>
  `<LEDGERNAME>${ledger}</LEDGERNAME><AMOUNT>${amount}</AMOUNT>`;

describe('Tally XML', () => {
  it('reads ledgers, turning Tally debits (negative) into positive openings', () => {
    const file = parseTally(
      Buffer.from(
        wrap(
          `<GROUP NAME="North Debtors"><PARENT>Sundry Debtors</PARENT></GROUP>
           <LEDGER NAME="A &amp; B Traders" RESERVEDNAME=""><PARENT>North Debtors</PARENT><OPENINGBALANCE>-1,250.50</OPENINGBALANCE><PARTYGSTIN>29AAAAA0000A1Z5</PARTYGSTIN><UDF:X.LIST><UDF:X>1</UDF:X></UDF:X.LIST></LEDGER>
           <LEDGER NAME="Capital"><PARENT>Capital Account</PARENT><OPENINGBALANCE>1250.50</OPENINGBALANCE></LEDGER>
           <LEDGER><NAME.LIST><NAME>Plain</NAME></NAME.LIST><PARENT>&#4; Primary</PARENT></LEDGER>`,
        ),
      ),
    );
    expect(file.ledgers).toEqual([
      expect.objectContaining({
        name: 'A & B Traders',
        group: 'North Debtors',
        opening: 1250.5,
        gstin: '29AAAAA0000A1Z5',
      }),
      expect.objectContaining({ name: 'Capital', opening: -1250.5 }),
      expect.objectContaining({ name: 'Plain', group: 'Primary', opening: 0 }),
    ]);
    expect(rootGroup('North Debtors', file.groups)).toBe('sundry debtors');
    expect(rootGroup('Nowhere', file.groups)).toBeNull();
  });

  it('reads UTF-16 files, with and without a byte order mark', () => {
    const xml = wrap('<LEDGER NAME="कैश"><PARENT>Cash-in-hand</PARENT></LEDGER>');
    const le = Buffer.from(xml, 'utf16le');
    const be = Buffer.from(le).swap16();
    for (const file of [
      Buffer.concat([Buffer.from([0xff, 0xfe]), le]),
      le,
      Buffer.concat([Buffer.from([0xfe, 0xff]), be]),
    ]) {
      expect(parseTally(file).ledgers[0]?.name).toBe('कैश');
    }
  });

  it('reads accounting vouchers and item invoices', () => {
    const { vouchers } = parseTally(
      Buffer.from(
        wrap(
          `<VOUCHER REMOTEID="r1" VCHTYPE="Payment"><DATE>20260405</DATE><GUID>g1</GUID><VOUCHERTYPENAME>Payment</VOUCHERTYPENAME><VOUCHERNUMBER>7</VOUCHERNUMBER>
             <ALLLEDGERENTRIES.LIST>${entry('Rent', '-500.00')}</ALLLEDGERENTRIES.LIST>
             <ALLLEDGERENTRIES.LIST>${entry('Cash', '500.00')}</ALLLEDGERENTRIES.LIST></VOUCHER>
           <VOUCHER REMOTEID="r2" VCHTYPE="Sales"><DATE>20260406</DATE><ISCANCELLED>No</ISCANCELLED>
             <LEDGERENTRIES.LIST>${entry('Acme', '-118.00')}</LEDGERENTRIES.LIST>
             <LEDGERENTRIES.LIST>${entry('CGST', '18.00')}</LEDGERENTRIES.LIST>
             <ALLINVENTORYENTRIES.LIST><AMOUNT>100.00</AMOUNT><ACCOUNTINGALLOCATIONS.LIST>${entry('Sales', '100.00')}</ACCOUNTINGALLOCATIONS.LIST></ALLINVENTORYENTRIES.LIST></VOUCHER>
           <VOUCHER VCHTYPE="Journal"><DATE>20260407</DATE><ISOPTIONAL>Yes</ISOPTIONAL></VOUCHER>`,
        ),
      ),
    );
    expect(vouchers[0]).toMatchObject({
      key: 'g1',
      type: 'Payment',
      number: '7',
      date: '2026-04-05',
      lines: [
        { ledger: 'Rent', debit: 500, credit: 0 },
        { ledger: 'Cash', debit: 0, credit: 500 },
      ],
    });
    expect(vouchers[1].key).toBe('r2');
    expect(vouchers[1].lines.map((l) => [l.ledger, l.debit - l.credit])).toEqual([
      ['Acme', 118],
      ['CGST', -18],
      ['Sales', -100],
    ]);
    expect(vouchers[2]).toMatchObject({ optional: true, key: expect.stringMatching(/^print:/) });
  });

  it('reads the amounts and dates Tally writes, and refuses what is not a date', () => {
    expect(tallyAmount('-$100.00 @ ₹ 83.00/$ = -₹ 8300.00')).toBe(-8300);
    expect(tallyAmount('250.00 Dr')).toBe(-250);
    expect(tallyAmount('')).toBe(0);
    expect(tallyDate('20260401')).toBe('2026-04-01');
    expect(tallyDate('1-Apr-2026')).toBe('2026-04-01');
    expect(tallyDate('20260231')).toBe('');
    expect(tallyDate('soon')).toBe('');
  });

  it('refuses a file that is not XML', () => {
    expect(() => parseTally(Buffer.from('name,amount\nRent,5'))).toThrow();
    expect(() => parseTally(Buffer.from('<ENVELOPE><LEDGER NAME="x">'))).toThrow();
  });

  it('follows a renamed voucher type to its parent, and leaves out non-accounting ones', () => {
    const types = new Map([['export', 'Sales']]);
    expect(voucherTypeNamed('Export', types)).toBe('Sales');
    expect(voucherTypeNamed('GST Sales', types)).toBe('Sales');
    expect(voucherTypeNamed('Bank Receipt', types)).toBe('Receipt');
    expect(voucherTypeNamed('Receipt Note', types)).toBeNull();
    expect(voucherTypeNamed('Sales Order', types)).toBeNull();
    expect(voucherTypeNamed('Memorandum', types)).toBeNull();
    expect(voucherTypeNamed('Provision entry', types)).toBe('Journal');
  });

  it('writes files it can read back, with names escaped and debits negative', () => {
    const masters = mastersXml([
      { name: 'M/s "A" & <B>', group: 'Sundry Debtors', opening: 10 },
      { name: 'Loan', group: 'Loans (Liability)', opening: -10 },
    ]);
    expect(masters).toContain('<OPENINGBALANCE>-10.00</OPENINGBALANCE>');
    expect(parseTally(Buffer.from(masters)).ledgers).toEqual([
      expect.objectContaining({ name: 'M/s "A" & <B>', opening: 10 }),
      expect.objectContaining({ name: 'Loan', opening: -10 }),
    ]);
    const lines = [
      { ledger: 'Rent', debit: 5, credit: 0, isParty: false },
      { ledger: 'Cash', debit: 0, credit: 5, isParty: false },
    ];
    const xml = vouchersXml([
      {
        key: 'optiforge-1',
        type: 'Payment',
        number: 'P-1',
        date: '2026-04-01',
        narration: 'April & May',
        reference: '',
        lines,
      },
    ]);
    expect(parseTally(Buffer.from(xml)).vouchers[0]).toMatchObject({
      key: 'optiforge-1',
      date: '2026-04-01',
      narration: 'April & May',
      lines: lines.map(({ isParty: _, ...l }) => l),
    });
  });

  it('puts accounts in the Tally group they belong to', () => {
    const group = (name: string, subType: string, isCash = false) =>
      groupForAccount({ name, subType, isCash });
    expect(group('Cash in Hand', 'Current Asset', true)).toBe('Cash-in-hand');
    expect(group('HDFC 1234', 'Current Asset', true)).toBe('Bank Accounts');
    expect(group('GST Payable - CGST', 'Current Liability')).toBe('Duties & Taxes');
    expect(group('Raw Material Purchases', 'Cost of Goods Sold')).toBe('Purchase Accounts');
    expect(group('Bank Charges', 'Financial Expense')).toBe('Indirect Expenses');
  });

  it('gives a voucher the same 36 character id every time', () => {
    expect(sourceIdOf('g1')).toHaveLength(36);
    expect(sourceIdOf('g1')).toBe(sourceIdOf('g1'));
    expect(sourceIdOf('g1')).not.toBe(sourceIdOf('g2'));
  });
});
