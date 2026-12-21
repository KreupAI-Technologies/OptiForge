import { Lead, LeadStatus } from '../../../src/modules/crm/entities/lead.entity';
import {
  conversionBlocker,
  leadToOpportunity,
  statusAfterConversion,
} from '../../../src/modules/crm/services/lead-conversion';

const lead = (over: Partial<Lead> = {}): Lead =>
  ({
    id: 'L1',
    companyId: 'C1',
    firstName: 'Asha',
    lastName: 'Rao',
    company: 'Spice Route Hotels',
    email: 'asha@spice.example',
    status: LeadStatus.CONTACTED,
    estimatedValue: '450000.00' as any,
    probability: 40,
    leadSource: 'Website',
    assignedTo: 'Ravi',
    tags: ['hotel'],
    ...over,
  }) as Lead;

describe('lead conversion', () => {
  it('maps the lead onto a qualification-stage opportunity', () => {
    expect(leadToOpportunity(lead())).toMatchObject({
      name: 'Spice Route Hotels - Asha Rao',
      customerName: 'Spice Route Hotels',
      stage: 'qualification',
      amount: 450000,
      probability: 40,
      leadSource: 'Website',
      ownerName: 'Ravi',
      companyId: 'C1',
      customFields: { leadId: 'L1', contactName: 'Asha Rao', contactEmail: 'asha@spice.example' },
    });
  });

  it('converts a lead once and never a lost one', () => {
    expect(conversionBlocker(lead())).toBeNull();
    expect(conversionBlocker(lead({ customFields: { convertedOpportunityId: 'O1' } }))).toMatch(
      /already/,
    );
    expect(conversionBlocker(lead({ status: LeadStatus.LOST }))).toMatch(/lost/);
  });

  it('qualifies early leads and keeps later statuses', () => {
    expect(statusAfterConversion(LeadStatus.NEW)).toBe(LeadStatus.QUALIFIED);
    expect(statusAfterConversion(LeadStatus.NEGOTIATION)).toBe(LeadStatus.NEGOTIATION);
  });
});
