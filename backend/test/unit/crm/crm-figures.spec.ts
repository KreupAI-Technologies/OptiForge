import { campaignFigures } from '../../../src/modules/crm/engines/campaign-figures';
import { interactionAnalysis } from '../../../src/modules/crm/engines/interaction-analysis';
import { leadSourceReport } from '../../../src/modules/crm/engines/lead-source-report';
import {
  opportunityAsDeal,
  opportunityView,
  stageFields,
  stageKey,
} from '../../../src/modules/crm/engines/opportunity-view';
import {
  inTerritory,
  territoryPerformance,
} from '../../../src/modules/crm/engines/territory-performance';

const now = new Date('2026-06-15T00:00:00Z');

describe('opportunity stages', () => {
  it('stamps the stage and closing date, and the probability of the stage', () => {
    expect(stageFields({ stage: 'proposal' }, { stage: 'closed_won' }, now)).toEqual({
      stageChangedAt: now,
      actualCloseDate: now,
      probability: 100,
    });
    expect(
      stageFields({ stage: 'proposal' }, { stage: 'negotiation', probability: 60 }, now),
    ).toEqual({ stageChangedAt: now });
  });

  it('clears the closing date when a deal is reopened, and ignores an unchanged stage', () => {
    expect(
      stageFields({ stage: 'closed_lost' }, { stage: 'proposal' }, now).actualCloseDate,
    ).toBeNull();
    expect(stageFields({ stage: 'proposal' }, { stage: 'proposal' }, now)).toEqual({});
    expect(stageFields({ stage: 'proposal' }, {}, now)).toEqual({});
  });

  it('shows a won deal with its days to close and weighted value', () => {
    const view = opportunityView(
      {
        id: 'o1',
        stage: 'closed_won',
        amount: '1000',
        probability: 100,
        createdAt: '2026-06-01T00:00:00Z',
        stageChangedAt: '2026-06-11T00:00:00Z',
        customFields: { contactName: 'Asha', productInterest: ['Oven'] },
      },
      now,
    );
    expect(view).toMatchObject({
      id: 'o1',
      contact: 'Asha',
      products: ['Oven'],
      value: 1000,
      weightedValue: 1000,
      daysInStage: 4,
      daysToClose: 10,
    });
  });

  it('counts a won opportunity as a won deal', () => {
    expect(
      opportunityAsDeal({ id: 'o1', stage: 'closed_won', amount: '5', actualCloseDate: now }),
    ).toMatchObject({ status: 'won', estimatedValue: 5, wonAt: now });
  });

  it('matches a configured stage to the stored one', () => {
    expect(stageKey({ name: 'Proposal Sent' })).toBe('proposal');
    expect(stageKey({ name: 'Signed', isWon: true })).toBe('closed_won');
    expect(stageKey({ name: 'Site visit' })).toBe('site_visit');
  });
});

describe('interaction analysis', () => {
  const row = (dateTime: string, outcome: string | null, duration: number | null = null) => ({
    type: 'call',
    dateTime,
    outcome,
    duration,
  });

  it('compares the period with the one before and leaves unknown figures empty', () => {
    const report = interactionAnalysis(
      [
        row('2026-06-10T00:00:00Z', 'Positive', 30),
        row('2026-06-09T00:00:00Z', 'Not interested'),
        row('2026-06-08T00:00:00Z', null),
        row('2026-05-01T00:00:00Z', 'Positive'),
      ],
      30,
      now,
    );
    expect(report).toMatchObject({ totalInteractions: 3, change: 200, successRate: 50 });
    expect(report.byType).toEqual([
      { type: 'call', count: 3, change: 200, successRate: 50, avgDuration: 30 },
    ]);
    expect(interactionAnalysis([], 30, now)).toMatchObject({ change: null, successRate: null });
  });
});

describe('campaign figures', () => {
  it('reads the names each kind of campaign uses', () => {
    expect(campaignFigures({ emailsSent: 100, opens: 40, leadsGenerated: 5 })).toMatchObject({
      sent: 100,
      delivered: 100,
      opened: 40,
      leads: 5,
    });
    expect(campaignFigures(null)).toMatchObject({ sent: 0, tracked: false });
    expect(campaignFigures({ sent: 100, delivered: 0, opened: 0 })).toMatchObject({
      delivered: 0,
      tracked: true,
    });
  });
});

describe('lead sources', () => {
  it('compares this month with last month', () => {
    const lead = (createdAt: string, status = 'new') => ({
      leadSource: 'Website',
      status,
      estimatedValue: '10',
      leadScore: 50,
      createdAt,
    });
    expect(
      leadSourceReport([lead('2026-06-05'), lead('2026-06-06', 'won'), lead('2026-05-10')], now),
    ).toEqual([
      expect.objectContaining({
        name: 'Website',
        totalLeads: 3,
        conversionRate: 33.3,
        totalValue: 30,
        thisMonth: 2,
        lastMonth: 1,
        trend: 'up',
      }),
    ]);
  });
});

describe('territory performance', () => {
  it('matches every place the territory names', () => {
    expect(inTerritory({ state: 'OH' }, { city: 'Cleveland, OH' })).toBe(true);
    expect(
      inTerritory({ country: 'India', city: 'Pune' }, { country: 'India', city: 'Delhi' }),
    ).toBe(false);
    expect(inTerritory({}, { city: 'Pune' })).toBe(false);
  });

  it('adds up won leads against the quota', () => {
    const report = territoryPerformance(
      [
        { status: 'won', estimatedValue: '500', wonAt: '2026-06-01' },
        { status: 'lost' },
        { status: 'new' },
      ],
      1000,
      now,
    );
    expect(report.performance).toMatchObject({
      accounts: 1,
      activeOpportunities: 1,
      revenue: 500,
      quotaAttainment: 50,
      winRate: 50,
    });
    expect(report.growth).toEqual({ accountsChange: 1, revenueChange: null });
  });
});
