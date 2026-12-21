import { BadRequestException } from '@nestjs/common';
import { seriesOf } from '../../src/common/numbering/document-sequence';
import { cleanSchemes, numberFormat } from '../../src/modules/cpq/services/cpq-numbering';

describe('CPQ numbering schemes', () => {
  const now = new Date(2026, 9, 5); // October 2026

  it('falls back to the legacy prefix with the default layout', () => {
    expect(numberFormat(null, 'quote', 'QX', now)(42)).toBe('QX-2026-00042');
    expect(numberFormat(undefined, 'contract', null, now)(7)).toBe('CT-2026-00007');
  });

  it('builds year, month and width from a saved scheme', () => {
    const schemes = cleanSchemes({
      contract: {
        prefix: 'ct',
        separator: '/',
        yearFormat: 'YY',
        includeMonth: true,
        sequenceLength: 4,
      },
    });
    const format = numberFormat(schemes, 'contract', 'IGNORED', now);
    expect(format(89)).toBe('CT/26/10/0089');
    // The year and month sit in the series prefix, so each month restarts.
    expect(seriesOf(format)).toEqual({ prefix: 'CT/26/10/', width: 4 });
  });

  it('rejects schemes the counter cannot follow', () => {
    expect(() =>
      cleanSchemes({
        quote: { prefix: 'Q T', separator: '-', yearFormat: 'YYYY', sequenceLength: 5 },
      }),
    ).toThrow(BadRequestException);
    expect(() =>
      cleanSchemes({
        quote: { prefix: 'QT', separator: '#', yearFormat: 'YYYY', sequenceLength: 5 },
      }),
    ).toThrow(/separator/);
    expect(() =>
      cleanSchemes({
        quote: { prefix: 'QT', separator: '-', yearFormat: 'YYYY', sequenceLength: 12 },
      }),
    ).toThrow(/3 to 8/);
    expect(() =>
      cleanSchemes({
        quote: {
          prefix: 'QT',
          separator: '-',
          yearFormat: '',
          includeMonth: true,
          sequenceLength: 5,
        },
      }),
    ).toThrow(/month/);
  });
});
