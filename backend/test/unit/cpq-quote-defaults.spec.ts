import { discountProblem, quoteDefaults } from '../../src/modules/cpq/services/quote-defaults';
import { rememberCompanyCurrency, TenantContext } from '../../src/common/tenancy';
import { settingsProblem } from '../../src/modules/cpq/services/cpq-settings.service';

describe('CPQ quote rules from settings', () => {
  it('fills currency and validity only when the quote leaves them out', () => {
    const rules = { defaultQuoteValidityDays: 45 };
    rememberCompanyCurrency('co-eu', 'EUR');
    const inCompany = <T>(fn: () => T) =>
      TenantContext.run({ companyId: 'co-eu', isSystemAdmin: false }, fn);
    expect(inCompany(() => quoteDefaults({}, rules))).toEqual({
      currency: 'EUR',
      validityDays: 45,
    });
    expect(inCompany(() => quoteDefaults({ currency: 'USD', validityDays: 10 }, rules))).toEqual(
      {},
    );
    expect(inCompany(() => quoteDefaults({}, null))).toEqual({ currency: 'EUR' });
  });

  it('refuses a header or line discount above the maximum', () => {
    const rules = { maxDiscountPercentage: '20.00' };
    expect(discountProblem(rules, 20, [{ discountPercentage: 5 }])).toBeNull();
    expect(discountProblem(rules, 25)).toMatch(/25% is above the 20% maximum/);
    expect(discountProblem(rules, 0, [{ discountPercentage: 30, name: 'Oven' }])).toMatch(
      /30% on Oven/,
    );
    expect(discountProblem(null, 90)).toBeNull();
  });

  it('validates a settings patch', () => {
    expect(settingsProblem({ maxDiscountPercentage: 120 })).toMatch(/between 0 and 100/);
    expect(settingsProblem({ defaultQuoteValidityDays: 0 })).toMatch(/at least 1 day/);
    expect(settingsProblem({ maxDiscountPercentage: 15 })).toBeNull();
  });
});
