import { withCode } from '../../../src/modules/crm/crm-masters.service';

describe('withCode', () => {
  it('derives a missing code from the name', () => {
    expect(withCode<{ name: string; code?: string }>({ name: ' Trade show / expo ' }).code).toBe(
      'TRADE_SHOW_EXPO',
    );
  });

  it('keeps a given code', () => {
    expect(withCode({ name: 'Web', code: 'WEB1' }).code).toBe('WEB1');
  });
});
