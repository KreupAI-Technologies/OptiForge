jest.mock('./api/client', () => {
  const calls: Array<{ method: string; url: string; body: any }> = [];
  const reply = (url: string, body: any) => ({
    data: {
      id: url.includes('/copy') ? 'copy-1' : 'b1', bomCode: body?.bomCode ?? 'X', bomName: 'n', itemId: body?.itemId ?? 'i0',
      itemCode: 'c', itemName: 'n', bomType: 'Manufacture', status: 'Draft', version: '1', quantity: 1, uom: 'Nos',
      createdAt: 'c', updatedAt: 'u',
    },
  });
  return {
    __calls: calls,
    apiClient: {
      post: jest.fn(async (url: string, body: any) => { calls.push({ method: 'POST', url, body }); return reply(url, body); }),
      put: jest.fn(async (url: string, body: any) => { calls.push({ method: 'PUT', url, body }); return reply(url, body); }),
      get: jest.fn(),
    },
  };
});
import { bomService } from './bom.service';
// eslint-disable-next-line @typescript-eslint/no-var-requires
const calls: Array<{ method: string; url: string; body: any }> = require('./api/client').__calls;

describe('BOM dialogs send what the API takes', () => {
  beforeEach(() => { calls.length = 0; });

  it('create posts the picked item, not a product id', async () => {
    await bomService.createFromDialog({
      productId: 'i1', productCode: 'FG-1', productName: 'Sink', uom: 'Nos', bomCode: 'BOM-1',
      version: '1.0', revision: 2, effectiveDateFrom: '2026-12-19', effectiveDateTo: '', notes: '',
    });
    expect(calls[0]).toMatchObject({
      method: 'POST', url: '/production/bom',
      body: { itemId: 'i1', itemCode: 'FG-1', itemName: 'Sink', bomName: 'Sink BOM', version: 1, revision: '2' },
    });
    expect(calls[0].body).not.toHaveProperty('productId');
  });

  it('edit never activates directly', async () => {
    await bomService.updateFromDialog('b1', {
      version: '2', revision: 1, effectiveDateFrom: '', effectiveDateTo: '', status: 'active', notes: 'x',
    });
    expect(calls[0].body).not.toHaveProperty('status');
    await bomService.updateFromDialog('b1', {
      version: '2', revision: 1, effectiveDateFrom: '', effectiveDateTo: '', status: 'obsolete', notes: 'x',
    });
    expect(calls[1].body.status).toBe('Obsolete');
  });

  it('copy uses the copy route, then retargets the new draft', async () => {
    await bomService.copyFromDialog('b1', {
      targetProductId: 'i9', targetProductCode: 'FG-9', targetProductName: 'Tap', newBomCode: 'BOM-9',
      newVersion: '1.0', copyNotes: false,
    });
    expect(calls[0]).toMatchObject({ method: 'POST', url: '/production/bom/b1/copy' });
    expect(calls[1]).toMatchObject({
      method: 'PUT', url: '/production/bom/copy-1',
      body: { bomCode: 'BOM-9', itemId: 'i9', itemCode: 'FG-9', itemName: 'Tap', notes: '' },
    });
  });
});
