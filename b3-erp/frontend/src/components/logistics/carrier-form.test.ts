import { EMPTY_CARRIER_FORM, carrierPayload, carrierToForm } from './carrier-form';

describe('carrier form', () => {
  const form = {
    ...EMPTY_CARRIER_FORM,
    carrierCode: 'BD',
    carrierName: 'Blue Dart',
    carrierType: 'Courier Service',
    email: 'ops@bd.in',
    transportModes: ['Air', 'Surface'],
    coverageArea: 'Pan India',
    bankName: 'HDFC',
    accountNumber: '123',
    ifscCode: 'HDFC0001234',
    remarks: 'Good',
  };

  it('saves everything the form shows', () => {
    expect(carrierPayload(form)).toMatchObject({
      companyCode: 'BD',
      companyType: 'Courier',
      serviceTypes: ['Air', 'Road'],
      serviceAreas: ['Pan India'],
      bankName: 'HDFC',
      accountNumber: '123',
      ifscCode: 'HDFC0001234',
      notes: 'Good',
    });
  });

  it('reads a stored carrier back into the same form', () => {
    const back = carrierToForm({ ...carrierPayload(form), isActive: true });
    expect(back).toMatchObject({
      carrierCode: 'BD',
      carrierName: 'Blue Dart',
      carrierType: 'Courier Service',
      email: 'ops@bd.in',
      transportModes: ['Air', 'Surface'],
      coverageArea: 'Pan India',
      bankName: 'HDFC',
      remarks: 'Good',
      status: 'active',
    });
    expect(carrierPayload(back).serviceTypes).toEqual(['Air', 'Road']);
  });

  it('starts empty, with no sample carrier', () => {
    expect(EMPTY_CARRIER_FORM.carrierName).toBe('');
    expect(EMPTY_CARRIER_FORM.bankName).toBe('');
  });
});
