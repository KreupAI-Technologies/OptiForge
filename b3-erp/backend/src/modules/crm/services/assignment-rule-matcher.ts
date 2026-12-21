/**
 * Picks the owner for a new lead from the company's assignment rules
 * (crm_assignment_rules). Pure so it can be unit tested; the caller persists
 * the rule's updated counters.
 */
export interface RuleAssignee {
  id?: string;
  name?: string;
  email?: string;
  currentLoad?: number;
  maxLoad?: number;
  territories?: string[];
}

export interface RuleLike {
  id: string;
  type: string;
  active: boolean;
  priority: number;
  criteria?: {
    leadSource?: string[];
    valueRange?: { min?: number | null; max?: number | null };
    territory?: string[];
    industry?: string[];
    company?: string[];
  } | null;
  assignees?: RuleAssignee[] | null;
  totalAssignments?: number;
}

export interface LeadLike {
  leadSource?: string | null;
  estimatedValue?: number | string | null;
  country?: string | null;
  state?: string | null;
  city?: string | null;
  industry?: string | null;
  company?: string | null;
}

const norm = (v: unknown) =>
  String(v ?? '')
    .trim()
    .toLowerCase();
const inList = (list: string[] | undefined, value: unknown) =>
  !list || list.length === 0 || list.some((x) => norm(x) === norm(value));

export function ruleMatches(rule: RuleLike, lead: LeadLike): boolean {
  const c = rule.criteria ?? {};
  if (!inList(c.leadSource, lead.leadSource)) return false;
  if (!inList(c.industry, lead.industry)) return false;
  if (!inList(c.company, lead.company)) return false;
  if (c.territory && c.territory.length) {
    const places = [lead.country, lead.state, lead.city].map(norm).filter(Boolean);
    if (!c.territory.some((t) => places.includes(norm(t)))) return false;
  }
  if (c.valueRange) {
    const value = Number(lead.estimatedValue ?? 0);
    if (c.valueRange.min != null && value < Number(c.valueRange.min)) return false;
    if (c.valueRange.max != null && value > Number(c.valueRange.max)) return false;
  }
  return true;
}

const hasCapacity = (a: RuleAssignee) => !a.maxLoad || (a.currentLoad ?? 0) < a.maxLoad;

/** The assignee a rule hands the next lead to, or null when everyone is full. */
export function pickAssignee(rule: RuleLike, lead: LeadLike): RuleAssignee | null {
  let pool = (rule.assignees ?? []).filter((a) => (a.name || a.email) && hasCapacity(a));
  if (rule.type === 'territory') {
    const places = [lead.country, lead.state, lead.city].map(norm).filter(Boolean);
    const local = pool.filter((a) => a.territories?.some((t) => places.includes(norm(t))));
    if (local.length) pool = local;
  }
  if (pool.length === 0) return null;
  switch (rule.type) {
    case 'load_balanced':
      return [...pool].sort((a, b) => {
        const ra = (a.currentLoad ?? 0) / (a.maxLoad || Number.MAX_SAFE_INTEGER);
        const rb = (b.currentLoad ?? 0) / (b.maxLoad || Number.MAX_SAFE_INTEGER);
        return ra - rb || (a.currentLoad ?? 0) - (b.currentLoad ?? 0);
      })[0];
    case 'round_robin':
    case 'territory':
      return pool[(rule.totalAssignments ?? 0) % pool.length];
    default:
      return pool[0];
  }
}

/** First active rule (lowest priority number) that matches and has someone free. */
export function chooseAssignment(
  rules: RuleLike[],
  lead: LeadLike,
): { rule: RuleLike; assignee: RuleAssignee } | null {
  const ordered = rules
    .filter((r) => r.active)
    .sort((a, b) => (a.priority ?? 0) - (b.priority ?? 0));
  for (const rule of ordered) {
    if (!ruleMatches(rule, lead)) continue;
    const assignee = pickAssignee(rule, lead);
    if (assignee) return { rule, assignee };
  }
  return null;
}
