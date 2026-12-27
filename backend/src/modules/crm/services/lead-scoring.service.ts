import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { CrmLeadScoringRule } from '../entities/crm-lead-scoring-rule.entity';
import { Lead, LeadRating, LeadStatus } from '../entities/lead.entity';
import { ActivityRecord } from '../entities/activity-record.entity';
import {
  DEFAULT_SCORING_RULES,
  ScoringRuleLike,
  activityFacts,
  ratingFor,
  recommendedActions,
  scoreLead,
} from '../engines/lead-scoring.engine';
import { CONDITION_OPERATORS } from '../engines/rule-conditions';

const band = (score: number) => (score >= 70 ? 'hot' : score >= 40 ? 'warm' : 'cold');

@Injectable()
export class LeadScoringService {
  constructor(
    @InjectRepository(CrmLeadScoringRule)
    private readonly rules: Repository<CrmLeadScoringRule>,
    @InjectRepository(Lead)
    private readonly leads: Repository<Lead>,
    @InjectRepository(ActivityRecord)
    private readonly activities: Repository<ActivityRecord>,
  ) {}

  // ---- rules ----------------------------------------------------------

  listRules(): Promise<CrmLeadScoringRule[]> {
    return this.rules.find({ order: { category: 'ASC', points: 'DESC' } });
  }

  /** The company's rules, or the built-in defaults while it has none. */
  async effectiveRules(): Promise<{ rules: ScoringRuleLike[]; usingDefaults: boolean }> {
    const saved = await this.rules.find();
    return saved.length
      ? { rules: saved, usingDefaults: false }
      : { rules: DEFAULT_SCORING_RULES, usingDefaults: true };
  }

  private validate(data: Partial<CrmLeadScoringRule>) {
    if (data.operator && !CONDITION_OPERATORS.includes(data.operator as any)) {
      throw new BadRequestException(`Unknown operator "${data.operator}"`);
    }
    if (
      data.points !== undefined &&
      (!Number.isInteger(Number(data.points)) || Math.abs(Number(data.points)) > 100)
    ) {
      throw new BadRequestException('Points must be a whole number between -100 and 100');
    }
  }

  async createRule(data: Partial<CrmLeadScoringRule>) {
    this.validate(data);
    if (!data.name || !data.field || !data.operator || data.points === undefined) {
      throw new BadRequestException('name, field, operator and points are required');
    }
    return this.rules.save(this.rules.create(data));
  }

  async updateRule(id: string, data: Partial<CrmLeadScoringRule>) {
    this.validate(data);
    const row = await this.rules.findOne({ where: { id } });
    if (!row) throw new NotFoundException(`Scoring rule ${id} not found`);
    Object.assign(row, data);
    return this.rules.save(row);
  }

  async removeRule(id: string) {
    const row = await this.rules.findOne({ where: { id } });
    if (!row) throw new NotFoundException(`Scoring rule ${id} not found`);
    await this.rules.remove(row);
  }

  /** Saves the built-in defaults as the company's own rules, to edit from there. */
  async adoptDefaults() {
    if ((await this.rules.count()) > 0)
      throw new BadRequestException('This company already has scoring rules');
    return this.rules.save(
      DEFAULT_SCORING_RULES.map((r) => this.rules.create({ ...r, isActive: true })),
    );
  }

  // ---- scoring --------------------------------------------------------

  /** Score for one lead (used when leads are created or edited). */
  async scoreFor(lead: Partial<Lead>): Promise<number> {
    const { rules } = await this.effectiveRules();
    const acts = lead.id
      ? await this.activities.find({ where: { relatedType: 'lead', relatedId: lead.id } })
      : [];
    return scoreLead(lead as any, activityFacts(acts), rules).score;
  }

  /**
   * Every open lead scored by the rules, with factor breakdown, next steps
   * and the conversion rate actually seen for closed leads in the same band.
   */
  async scoredLeads(limit = 50) {
    const { rules, usingDefaults } = await this.effectiveRules();
    const leads = await this.leads.find();
    const ids = leads.map((l) => l.id);
    const acts = ids.length
      ? await this.activities.find({ where: { relatedType: 'lead', relatedId: In(ids) } })
      : [];
    const actsByLead = new Map<string, ActivityRecord[]>();
    for (const a of acts) actsByLead.set(a.relatedId, [...(actsByLead.get(a.relatedId) ?? []), a]);

    const scored = leads.map((lead) => {
      const facts = activityFacts(actsByLead.get(lead.id) ?? []);
      return { lead, facts, ...scoreLead(lead as any, facts, rules) };
    });

    // Observed outcomes of closed leads per band.
    const history: Record<string, { won: number; closed: number; days: number[] }> = {};
    for (const s of scored) {
      const b = band(s.score);
      history[b] ??= { won: 0, closed: 0, days: [] };
      if (s.lead.status === LeadStatus.WON || s.lead.status === LeadStatus.LOST)
        history[b].closed++;
      if (s.lead.status === LeadStatus.WON) {
        history[b].won++;
        const d =
          (new Date(s.lead.updatedAt).getTime() - new Date(s.lead.createdAt).getTime()) / 86400000;
        if (Number.isFinite(d) && d >= 0) history[b].days.push(d);
      }
    }

    const open = scored
      .filter((s) => s.lead.status !== LeadStatus.WON && s.lead.status !== LeadStatus.LOST)
      .sort((a, b) => b.score - a.score)
      .slice(0, limit);

    return {
      usingDefaultRules: usingDefaults,
      ruleCount: rules.length,
      leads: open.map((s) => {
        const h = history[band(s.score)] ?? { won: 0, closed: 0, days: [] };
        return {
          leadId: s.lead.id,
          leadName: `${s.lead.firstName ?? ''} ${s.lead.lastName ?? ''}`.trim(),
          leadCompany: s.lead.company ?? '',
          email: s.lead.email ?? '',
          phone: s.lead.phone ?? s.lead.mobile ?? '',
          source: s.lead.leadSource ?? '',
          assignedTo: s.lead.assignedTo ?? '',
          status: s.lead.status,
          estimatedValue: Number(s.lead.estimatedValue) || 0,
          lastContactDate: s.lead.lastContactDate ?? null,
          score: {
            currentScore: s.score,
            previousScore: Number(s.lead.leadScore ?? s.score),
            rating: ratingFor(s.score),
            trend:
              s.score > Number(s.lead.leadScore ?? s.score)
                ? 'up'
                : s.score < Number(s.lead.leadScore ?? s.score)
                  ? 'down'
                  : 'stable',
            factors: s.factors,
            matchedRules: s.matched,
            prediction: {
              // Share of closed leads in this score band that were won (0 when none closed yet).
              conversionProbability: h.closed ? Math.round((h.won / h.closed) * 100) : 0,
              timeToConvert: h.days.length
                ? Math.round(h.days.reduce((a, b) => a + b, 0) / h.days.length)
                : 0,
              recommendedActions: recommendedActions(s.lead as any, s.facts, s.score),
              // How many closed leads the rate is based on, as a 0-100 confidence.
              confidence: Math.min(100, h.closed * 10),
              basedOnClosedLeads: h.closed,
            },
          },
        };
      }),
    };
  }

  /** Re-scores every lead with the current rules and stores score and rating. */
  async recalculateAll(): Promise<{ updated: number }> {
    const { rules } = await this.effectiveRules();
    const leads = await this.leads.find();
    const ids = leads.map((l) => l.id);
    const acts = ids.length
      ? await this.activities.find({ where: { relatedType: 'lead', relatedId: In(ids) } })
      : [];
    let updated = 0;
    for (const lead of leads) {
      const { score } = scoreLead(
        lead as any,
        activityFacts(acts.filter((a) => a.relatedId === lead.id)),
        rules,
      );
      const rating = ratingFor(score) as unknown as LeadRating;
      if (lead.leadScore !== score || lead.rating !== rating) {
        await this.leads.update(lead.id, { leadScore: score, rating });
        updated++;
      }
    }
    return { updated };
  }
}
