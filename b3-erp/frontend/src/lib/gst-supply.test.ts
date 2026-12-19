import { gstSupplyType } from './gst-supply';

describe('gstSupplyType', () => {
  it('is CGST+SGST within one state and IGST across states', () => {
    expect(gstSupplyType('32AAACB1234C1Z5', '32ABCDE1234F1Z9')).toBe('CGST+SGST');
    expect(gstSupplyType('32AAACB1234C1Z5', '27ABCDE1234F1Z9')).toBe('IGST');
  });

  it('is unknown when a GSTIN is missing or malformed', () => {
    expect(gstSupplyType('', '27ABCDE1234F1Z9')).toBeNull();
    expect(gstSupplyType('32AAACB1234C1Z5', 'N/A')).toBeNull();
    expect(gstSupplyType(undefined, undefined)).toBeNull();
  });
});
