import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { CreateCampaignDto, UpdateCampaignDto } from '../../../src/modules/crm/dto/campaign.dto';
import { CrmMastersService } from '../../../src/modules/crm/crm-masters.service';

const errors = (cls: new () => object, body: unknown) =>
  validate(plainToInstance(cls, body as object), { whitelist: true, forbidNonWhitelisted: true });

describe('Campaign DTOs', () => {
  // What crm/campaigns/edit/[id] sends on save.
  const editPayload = {
    name: 'Diwali promo',
    type: 'email',
    status: 'active',
    description: 'Kitchen range launch',
    startDate: '2026-10-01',
    endDate: '2026-11-15',
    budget: 250000,
    totalLeads: 1200,
    assignedToName: 'Asha Rao',
    objective: 'Generate 300 leads',
    tags: ['email', 'social'],
  };

  it('accepts the edit page payload on create and update', async () => {
    expect(await errors(CreateCampaignDto, editPayload)).toHaveLength(0);
    expect(await errors(UpdateCampaignDto, editPayload)).toHaveLength(0);
  });

  it('accepts a status-only update (view page pause/resume)', async () => {
    expect(await errors(UpdateCampaignDto, { status: 'paused' })).toHaveLength(0);
  });

  it('rejects a missing name on create, bad types and unknown fields', async () => {
    expect((await errors(CreateCampaignDto, { type: 'email' })).length).toBeGreaterThan(0);
    expect((await errors(CreateCampaignDto, { name: '' })).length).toBeGreaterThan(0);
    expect((await errors(UpdateCampaignDto, { budget: 'lots' })).length).toBeGreaterThan(0);
    expect((await errors(UpdateCampaignDto, { budget: -1 })).length).toBeGreaterThan(0);
    expect((await errors(UpdateCampaignDto, { startDate: 'next week' })).length).toBeGreaterThan(0);
    expect((await errors(UpdateCampaignDto, { tags: 'email' })).length).toBeGreaterThan(0);
    expect((await errors(UpdateCampaignDto, { totalLeads: 1.5 })).length).toBeGreaterThan(0);
    expect((await errors(UpdateCampaignDto, { companyId: 'other' })).length).toBeGreaterThan(0);
    expect((await errors(UpdateCampaignDto, { id: 'x' })).length).toBeGreaterThan(0);
  });
});

describe('CrmMastersService campaigns', () => {
  const repo = () => {
    const r: any = {
      create: jest.fn((x: object) => ({ ...x })),
      save: jest.fn(async (x: object) => ({ id: 'c1', ...x })),
      merge: jest.fn((target: object, patch: object) => Object.assign(target, patch)),
      findOne: jest.fn(),
    };
    return r;
  };

  it('stores campaign-model fields in the live columns and returns them back', async () => {
    const r = repo();
    const service = new CrmMastersService({} as any, r);
    const out = await service.createCampaign(
      {
        name: 'Promo',
        budget: 10,
        assignedToName: 'Asha',
        objective: 'Leads',
        totalLeads: 50,
        actualCost: 4,
      },
      'co-1',
    );
    const saved = r.save.mock.calls[0][0];
    expect(saved).toMatchObject({
      companyId: 'co-1',
      name: 'Promo',
      owner: 'Asha',
      spent: 4,
      goals: { objective: 'Leads' },
      metrics: { totalLeads: 50 },
    });
    expect(saved).not.toHaveProperty('assignedToName');
    expect(out).toMatchObject({
      assignedToName: 'Asha',
      objective: 'Leads',
      totalLeads: 50,
      actualCost: 4,
    });
  });

  it('an update keeps the other goals and metrics', async () => {
    const r = repo();
    r.findOne.mockResolvedValue({
      id: 'c1',
      name: 'Promo',
      goals: { objective: 'Old', kpi: 'CTR' },
      metrics: { totalLeads: 5, opens: 9 },
    });
    const service = new CrmMastersService({} as any, r);
    await service.updateCampaign('c1', { objective: 'New', totalLeads: 7 });
    expect(r.save.mock.calls[0][0]).toMatchObject({
      name: 'Promo',
      goals: { objective: 'New', kpi: 'CTR' },
      metrics: { totalLeads: 7, opens: 9 },
    });
  });
});
