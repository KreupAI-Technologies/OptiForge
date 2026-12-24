import { companyCurrency, compactMoney, currencySign, setCompanyCurrency, sharedCurrency } from './currency';

describe('currency', () => {
  afterEach(() => setCompanyCurrency('INR'));

  it('uses rupees until the company says otherwise', () => {
    expect(currencySign()).toBe('₹');
    setCompanyCurrency('EUR');
    expect(companyCurrency()).toBe('EUR');
    expect(currencySign()).toBe('€');
    setCompanyCurrency('');
    expect(currencySign()).toBe('₹');
  });

  it("keeps a record's own currency", () => {
    expect(currencySign('USD')).toBe('$');
    expect(currencySign('AED')).toBe('AED\u00a0');
    expect(currencySign(undefined)).toBe('₹');
  });

  it('shortens amounts the way each currency is read', () => {
    expect(compactMoney(1938000)).toBe('₹19.4L');
    expect(compactMoney('12500000')).toBe('₹1.3Cr');
    expect(compactMoney(-5500, 'USD')).toBe('-$5.5K');
    expect(compactMoney(1938000, 'USD')).toBe('$1.9M');
    expect(compactMoney(null)).toBe('₹0');
  });

  it('gives a total the currency its rows share', () => {
    expect(sharedCurrency([{ currency: 'USD' }, { currency: 'USD' }])).toBe('USD');
    expect(sharedCurrency([{ currency: 'USD' }, {}])).toBeUndefined();
    expect(sharedCurrency([])).toBeUndefined();
  });
});
