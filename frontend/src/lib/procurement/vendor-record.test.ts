import { isGst, isMobile, isPostalCode, toAddresses, toCertifications, toContactPersons } from './vendor-record';

describe('vendor record', () => {
  it('reads contacts that carry role and phone', () => {
    const [c] = toContactPersons({ contactPersons: [{ name: 'Klaus', role: 'Export', phone: '+49 69 1' }] });
    expect(c).toMatchObject({ name: 'Klaus', designation: 'Export', mobile: '+49 69 1', isPrimary: true });
  });

  it('fills the first address from the vendor itself', () => {
    const [a] = toAddresses({ address: 'Street 1', zipCode: '60311', addresses: [{ city: 'Frankfurt', country: 'Germany' }] });
    expect(a).toMatchObject({ addressLine1: 'Street 1', pinCode: '60311', city: 'Frankfurt', type: 'registered' });
  });

  it('reads certifications given as names', () => {
    expect(toCertifications(['ISO 9001', 'MSME'], {})).toEqual({
      iso9001: true,
      iso14001: false,
      ohsas18001: false,
      other: ['MSME'],
    });
  });

  it('takes foreign postal codes and phone numbers', () => {
    expect(isPostalCode('60311', 'Germany')).toBe(true);
    expect(isPostalCode('60311', 'India')).toBe(false);
    expect(isMobile('+49-69-11223344')).toBe(true);
    expect(isMobile('12345')).toBe(false);
    expect(isGst('24AABCB1234D1ZY')).toBe(true);
  });
});
