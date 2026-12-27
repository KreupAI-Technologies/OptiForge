import 'reflect-metadata';
import { readFileSync, readdirSync } from 'fs';
import { join } from 'path';
import {
  ApprovalRoute,
  assertCanBe,
  outcomeOf,
  routeModule,
  routePermission,
} from '../../../src/modules/approval-routing/approval-route';
import { APPROVAL_ROUTES } from '../../../src/modules/approval-routing/approval-routes';

const MODULES = join(__dirname, '../../../src/modules');
const PAGES = join(__dirname, '../../../../frontend/src/app');

/**
 * Decisions that do not open a request in the workflow inbox, and why. Anything
 * else that approves or rejects a record needs a route in
 * src/modules/approval-routing/routes, so that nobody has to find it by hand.
 */
const NOT_ROUTED: Record<string, string> = {
  'finance/vouchers/:/approve': 'a voucher is a journal entry or a payment; both have a route',
  'cpq/approval-items/:/decision':
    'mirrors a quote, contract or discount; the quote and the contract have a route',
  'core/vendors/:/approve': 'the same vendor record as procurement/vendors',
  'api/project-management/ta-settlement/claims/:/approve': 'the same claims as hr/expense-claims',
  'api/project-management/ta-settlement/claims/:/reject': 'the same claims as hr/expense-claims',
  'crm/quotes/:/accept': "records the customer's answer",
  'crm/quotes/:/reject': "records the customer's answer",
  'sales/quotations/:/accept': "records the customer's answer",
  'hr/recruitment/offers/:/accept': "records the candidate's answer",
  'hr/recruitment/candidates/:/reject': 'screening of applicants, no request waits for it',
  'procurement/rfq/bids/:/reject': 'picking between bids; the purchase order is approved',
  'procurement/quality/inspections/:/reject': 'result of an inspection, not an approval',
  'quality/ncr/:/reject': 'closes a report that was raised in error',
  'quality/non-conformance/:/approve-capa': 'the corrective action itself has a route',
  'hr/exits/:/clearance/sign-off': 'checklist of the exit; the settlement is approved',
  'inventory/reorder/suggestions/:/approve':
    'turns a suggestion into a requisition, which is approved',
  'production/resilience/supply-chain-risks/:/reorders/:/approve':
    'turns a suggestion into a requisition, which is approved',
  'production/collaboration/customer-portal/:/approval-request':
    'asks the customer, on their portal',
  'production/collaboration/customer-portal/:/approval/:/respond': "the customer's answer",
  'production/collaboration/customer-portal/:/document/:/approval': "the customer's answer",
  'api/design-verification/approvals/request': 'asks the client by link',
  'api/design-verification/approvals/submit': "the client's answer",
  'project-management/project-costing/:/approval': 'sends the costs for approval',
  'finance/approval-workflows': 'settings',
  'finance/approval-workflows/:': 'settings',
  'finance/books/approval/post-missing': 'posting run, decides on nothing',
  'finance/tally/approval/import': 'import, decides on nothing',
  'workflow/documents/:/submit-approval': 'opens an approval in the inbox itself',
  'workflow/pending-approvals/:/decision': 'the company queue of the inbox itself',
};

const DECISION = /(^|\/)[^/]*(approv|reject|decision|decide|accept|sign-off|send-back)[^/]*(\/|$)/i;
const plain = (path: string) => path.replace(/:\w+/g, ':').replace(/^\/|\/$/g, '');
const record = (path: string) => path.replace(/\/[^/:]+$/, '');

function controllers(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory()
      ? controllers(join(dir, e.name))
      : /controller\.ts$/.test(e.name)
        ? [join(dir, e.name)]
        : [],
  );
}

function decisionEndpoints(): string[] {
  const found = new Set<string>();
  for (const file of controllers(MODULES)) {
    let base = '';
    for (const m of readFileSync(file, 'utf8').matchAll(
      /@(Controller|Post|Put|Patch)\(\s*(?:\{[^}]*path:\s*)?(?:'([^']*)')?/g,
    )) {
      if (m[1] === 'Controller') {
        base = m[2] ?? '';
      } else if (DECISION.test(m[2] ?? '')) {
        found.add(plain(`${base}/${m[2] ?? ''}`));
      }
    }
  }
  return [...found].filter((p) => !p.startsWith('workflow/approvals')).sort();
}

describe('Approval routes', () => {
  it('cover every endpoint that approves or rejects something', () => {
    const endpoints = decisionEndpoints();
    expect(endpoints.length).toBeGreaterThan(100);
    const routed = new Set(APPROVAL_ROUTES.map((r) => record(plain(r.endpoint.split(' ')[1]))));
    const loose = endpoints.filter((e) => !routed.has(record(e)) && !(e in NOT_ROUTED));
    const stale = Object.keys(NOT_ROUTED).filter((e) => !endpoints.includes(e));
    expect({ loose, stale }).toEqual({ loose: [], stale: [] });
  });

  it('have a type of their own and a permission somebody can hold', () => {
    const types = APPROVAL_ROUTES.map((r) => r.type);
    expect(new Set(types).size).toBe(types.length);
    for (const route of APPROVAL_ROUTES) {
      expect(routePermission(route)).toMatch(/^[A-Z_]+_(APPROVE|EDIT|CREATE)$/);
      expect(routeModule(route)).toBeTruthy();
      expect(route.waiting).toEqual(route.waiting.map((s) => s.toLowerCase()));
      expect(route.approve || route.needsRecord).toBeTruthy();
    }
  });

  it('lead to a page that exists', () => {
    const pages = new Set<string>();
    const walk = (dir: string, path: string) => {
      for (const e of readdirSync(dir, { withFileTypes: true })) {
        if (e.isDirectory()) {
          walk(join(dir, e.name), /^\(.*\)$/.test(e.name) ? path : `${path}/${e.name}`);
        } else if (e.name === 'page.tsx') {
          pages.add(path.replace(/\[\w+\]/g, 'ID'));
        }
      }
    };
    walk(PAGES, '');
    expect(APPROVAL_ROUTES.map((r) => r.url('ID', 'ID')).filter((u) => !pages.has(u))).toEqual([]);
  });

  it('read the outcome from the status a record moved to', () => {
    const route = { waiting: ['submitted'] } as ApprovalRoute;
    expect(outcomeOf(route, 'approved')).toBe('approved');
    expect(outcomeOf(route, 'fully ordered')).toBe('approved');
    expect(outcomeOf(route, 'rejected')).toBe('rejected');
    expect(outcomeOf(route, 'draft')).toBe('rejected');
    expect(outcomeOf(route, 'cancelled')).toBe('cancelled');
    expect(outcomeOf(route, 'submitted')).toBe('cancelled');
    expect(outcomeOf(route, null)).toBe('cancelled');
  });

  it('say why when a record cannot be decided from the inbox', () => {
    const route = { needsRecord: 'It asks for a date' } as ApprovalRoute;
    expect(() => assertCanBe(route, 'approved')).toThrow('It asks for a date');
    expect(() => assertCanBe(route, 'rejected')).toThrow('cannot be rejected');
  });
});
