import { csvCell, isFormulaLike, neutralizeCsvFormulas, toCsv } from './csv';

describe('lib/csv formula injection', () => {
  it.each(['=1+1', '+SUM(A1)', '-2+3', '@cmd', '\t=x', '\r=x', '=HYPERLINK("http://e.vil","x")'])(
    'treats %p as a formula',
    (v) => expect(isFormulaLike(v)).toBe(true)
  );

  it.each(['-12.5', '+91', '-1,234.50', '-5%', '1e-3', 'Acme', '', 'a=b'])('leaves %p alone', (v) =>
    expect(isFormulaLike(v)).toBe(false)
  );

  it('csvCell prefixes and quotes', () => {
    expect(csvCell('=1+1')).toBe("'=1+1");
    expect(csvCell('=A1,"x"')).toBe(`"'=A1,""x"""`);
    expect(csvCell(-3)).toBe('-3');
    expect(csvCell(null)).toBe('');
  });

  it('toCsv builds rows', () => {
    expect(
      toCsv([
        ['Name', 'Note'],
        ['Acme', '@evil'],
      ])
    ).toBe("Name,Note\nAcme,'@evil");
  });

  it('neutralises unquoted and quoted fields in built CSV without moving columns', () => {
    const input = [
      'Name,Amount,Note',
      "=cmd|'/C calc'!A0,-12.50,ok",
      '"Acme, Inc.",100,"=HYPERLINK(""http://e.vil"",""x"")"',
      '"multi\nline",+5,"-1+1"',
    ].join('\r\n');
    const out = neutralizeCsvFormulas(input);
    expect(out).toBe(
      [
        'Name,Amount,Note',
        "'=cmd|'/C calc'!A0,-12.50,ok",
        '"Acme, Inc.",100,"\'=HYPERLINK(""http://e.vil"",""x"")"',
        '"multi\nline",+5,"\'-1+1"',
      ].join('\r\n')
    );
  });

  it('keeps a BOM and trailing newline, and is idempotent', () => {
    const input = '﻿a,=b\n';
    const once = neutralizeCsvFormulas(input);
    expect(once).toBe("﻿a,'=b\n");
    expect(neutralizeCsvFormulas(once)).toBe(once);
  });

  it('handles empty fields and empty input', () => {
    expect(neutralizeCsvFormulas('')).toBe('');
    expect(neutralizeCsvFormulas(',,=x,')).toBe(",,'=x,");
  });
});
