import { pageLabel, segmentLabel } from './page-label';

describe('page labels', () => {
  it('writes acronyms in capitals and the rest in sentence case', () => {
    expect(segmentLabel('crm')).toBe('CRM');
    expect(segmentLabel('purchase-orders')).toBe('Purchase orders');
    expect(segmentLabel('gst-returns')).toBe('GST returns');
  });

  it('hides record ids but keeps document numbers', () => {
    expect(segmentLabel('b3000000-0000-4000-8000-000000000001')).toBe('Details');
    expect(segmentLabel('42')).toBe('Details');
    expect(segmentLabel('PO-2026-0012')).toBe('PO-2026-0012');
  });

  it('names a page by its last segment', () => {
    expect(pageLabel('/sales/orders')).toBe('Orders');
    expect(pageLabel('/')).toBe('OptiForge');
  });
});
