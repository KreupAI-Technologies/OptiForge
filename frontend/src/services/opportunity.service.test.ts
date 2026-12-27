import { OpportunityService, toOpportunityPayload, fromCrmOpportunity } from './opportunity.service';

const BASE = 'http://localhost:3001/api/v1';

function mockFetch(body: unknown, status = 200) {
  const fetchMock = jest.fn().mockResolvedValue({
    ok: status < 400,
    status,
    statusText: status < 400 ? 'OK' : 'Error',
    json: async () => body,
    text: async () => (body === undefined ? '' : JSON.stringify(body)),
  });
  global.fetch = fetchMock as unknown as typeof fetch;
  return fetchMock;
}

const row = {
  id: 'o1',
  opportunityNumber: 'OPP-1',
  name: 'Hotel kitchen',
  customerName: 'Grand Stay',
  ownerName: 'Emily',
  stage: 'proposal',
  amount: 1000,
  probability: 60,
  currency: 'INR',
  expectedCloseDate: '2026-03-01T00:00:00.000Z',
  createdAt: '2026-01-02T10:00:00.000Z',
  tags: [],
  companyId: 'c1',
  isActive: true,
  updatedAt: '2026-01-02T10:00:00.000Z',
};

describe('OpportunityService field mapping', () => {
  afterEach(() => jest.restoreAllMocks());

  it('renames account/owner to the backend customerName/ownerName', () => {
    const payload = toOpportunityPayload({
      name: 'Hotel kitchen',
      account: 'Grand Stay',
      owner: 'Emily',
      amount: 1000,
      probability: 60,
      expectedCloseDate: '2026-03-01',
    });
    expect(payload).toEqual({
      name: 'Hotel kitchen',
      customerName: 'Grand Stay',
      ownerName: 'Emily',
      amount: 1000,
      probability: 60,
      expectedCloseDate: '2026-03-01',
    });
    expect(payload).not.toHaveProperty('account');
    expect(payload).not.toHaveProperty('owner');
  });

  it('sends only the fields given on update', () => {
    expect(toOpportunityPayload({ owner: 'Sam' })).toEqual({ ownerName: 'Sam' });
    expect(toOpportunityPayload({ stage: 'closed_lost', lossReason: 'Price', competitor: 'X' })).toEqual({
      stage: 'closed_lost',
      lossReason: 'Price',
      competitor: 'X',
    });
  });

  it('maps a backend row to the page shape', () => {
    expect(fromCrmOpportunity(row as any)).toMatchObject({
      id: 'o1',
      account: 'Grand Stay',
      owner: 'Emily',
      expectedCloseDate: '2026-03-01',
      createdAt: '2026-01-02',
    });
  });

  it('createOpportunity posts the mapped body and maps the response', async () => {
    const fetchMock = mockFetch(row, 201);
    const created = await OpportunityService.createOpportunity({
      name: 'Hotel kitchen',
      account: 'Grand Stay',
      owner: 'Emily',
      amount: 1000,
      probability: 60,
      expectedCloseDate: '2026-03-01',
    });
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe(`${BASE}/crm/opportunities`);
    expect(init.method).toBe('POST');
    const body = JSON.parse(init.body);
    expect(body.customerName).toBe('Grand Stay');
    expect(body.ownerName).toBe('Emily');
    expect(body).not.toHaveProperty('account');
    expect(created.account).toBe('Grand Stay');
  });

  it('updateOpportunity PUTs the mapped body', async () => {
    const fetchMock = mockFetch({ ...row, ownerName: 'Sam' });
    const saved = await OpportunityService.updateOpportunity('o1', { owner: 'Sam' });
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe(`${BASE}/crm/opportunities/o1`);
    expect(init.method).toBe('PUT');
    expect(JSON.parse(init.body)).toEqual({ ownerName: 'Sam' });
    expect(saved.owner).toBe('Sam');
  });
});
