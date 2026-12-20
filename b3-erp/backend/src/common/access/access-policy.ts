/**
 * Route → permission policy for the global AccessGuard (GAP-02).
 *
 * Permission codes follow the scheme the IT-admin seeders already use:
 *   <MODULE>_<VIEW | CREATE | EDIT | DELETE | APPROVE | EXPORT>
 * e.g. FINANCE_VIEW, PROCUREMENT_APPROVE. Roles get these through
 * role-permission-seeder.service.ts.
 *
 * A route's module comes from its path (controller path + route path, without
 * the global api/v1 prefix), matched against ROUTE_MODULES by longest prefix.
 * Its action comes from the HTTP method, with approve/reject endpoints mapped
 * to APPROVE. A route can override all of this with @Permissions(...).
 *
 * Anything that matches no rule is denied to everyone except system admins, so
 * a new controller can't silently ship without access control (a unit test
 * checks every controller in the codebase maps to a rule).
 */

/** Any logged-in user may call these (self-service or task-scoped endpoints). */
export const AUTHENTICATED = 'AUTHENTICATED';

export type PermissionModule =
  | 'HR'
  | 'HR_CONFIDENTIAL'
  | 'SALES'
  | 'FINANCE'
  | 'PRODUCTION'
  | 'INVENTORY'
  | 'PROCUREMENT'
  | 'QUALITY'
  | 'LOGISTICS'
  | 'PROJECT'
  | 'SERVICE'
  | 'ADMIN'
  | 'REPORTS';

/** Modules that have an _APPROVE permission; elsewhere approve maps to _EDIT. */
const MODULES_WITH_APPROVE = new Set<PermissionModule>([
  'HR',
  'HR_CONFIDENTIAL',
  'SALES',
  'FINANCE',
  'PROCUREMENT',
  'PROJECT',
]);

/**
 * Path prefix → module. Longest matching prefix wins. Keep sorted by area.
 */
export const ROUTE_MODULES: Record<string, PermissionModule | typeof AUTHENTICATED> = {
  // Self-service and task-scoped areas: every logged-in user.
  auth: AUTHENTICATED,
  'user/preferences': AUTHENTICATED,
  notifications: AUTHENTICATED,
  dashboard: AUTHENTICATED,
  collaboration: AUTHENTICATED,
  attachments: AUTHENTICATED,
  documentation: AUTHENTICATED,
  // Approval tasks and workflow instances are routed to the assigned approver;
  // their services check the assignee.
  approvals: AUTHENTICATED,
  workflow: AUTHENTICATED,
  'api/workflow': AUTHENTICATED,
  // Designing and running the workflow engine itself is administration: any
  // user could otherwise rewrite definitions, rules and templates, force a
  // workflow instance to "completed" or broadcast notifications.
  'workflow-repository': 'ADMIN',
  'workflow/definitions': 'ADMIN',
  'workflow/workflow-definitions': 'ADMIN',
  'workflow/versions': 'ADMIN',
  'workflow/config-templates': 'ADMIN',
  'workflow/automation-rules': 'ADMIN',
  'workflow/branch-rules': 'ADMIN',
  'workflow/test-scenarios': 'ADMIN',
  'workflow/error-policies': 'ADMIN',
  'workflow/failures': 'ADMIN',
  'workflow/notifications': 'ADMIN',
  'workflow/pending-approvals': 'ADMIN',
  'api/workflow/templates': 'ADMIN',
  'api/workflow/analytics': 'REPORTS',
  // Project phase gates and transitions belong to projects; order tracking to sales.
  'workflow/quality-gates': 'PROJECT',
  'workflow/phases': 'PROJECT',
  // Project documents; an assigned approver may still open the one they review.
  'workflow/documents': 'PROJECT',
  'api/workflow/projects': 'PROJECT',
  'api/workflow/order-tracking': 'SALES',

  // People
  hr: 'HR',
  // Employee self-service: each route works only on the caller's own employee record.
  'hr/me': AUTHENTICATED,
  // Peer feedback and recognition: every employee takes part; the services
  // scope each row to its sender/recipient.
  'hr/performance/feedback': AUTHENTICATED,
  'hr/recognitions': AUTHENTICATED,
  // Pay, personal finance, performance outcomes, cases and talent decisions:
  // HR_CONFIDENTIAL_* (granted to ADMIN and SUPER_ADMIN; HR_* grants it too).
  // HR_VIEW alone (managers, supervisors, viewers) does not reach these.
  'hr/payrolls': 'HR_CONFIDENTIAL',
  'hr/payroll-calendar': 'HR_CONFIDENTIAL',
  'hr/payroll-disbursements': 'HR_CONFIDENTIAL',
  'hr/payroll-reports': 'HR_CONFIDENTIAL',
  'hr/salary-components': 'HR_CONFIDENTIAL',
  'hr/salary-revisions': 'HR_CONFIDENTIAL',
  'hr/salary-slips': 'HR_CONFIDENTIAL',
  'hr/salary-structures': 'HR_CONFIDENTIAL',
  'hr/salary-templates': 'HR_CONFIDENTIAL',
  'hr/bonus': 'HR_CONFIDENTIAL',
  'hr/bonus-records': 'HR_CONFIDENTIAL',
  'hr/bonus-schemes': 'HR_CONFIDENTIAL',
  'hr/loans': 'HR_CONFIDENTIAL',
  'hr/loan-recoveries': 'HR_CONFIDENTIAL',
  'hr/advances': 'HR_CONFIDENTIAL',
  'hr/tax-declarations': 'HR_CONFIDENTIAL',
  'hr/tax-records': 'HR_CONFIDENTIAL',
  'hr/statutory-filings': 'HR_CONFIDENTIAL',
  'hr/performance': 'HR_CONFIDENTIAL',
  'hr/performance-reviews': 'HR_CONFIDENTIAL',
  'hr/performance-analytics': 'HR_CONFIDENTIAL',
  'hr/performance-pips': 'HR_CONFIDENTIAL',
  'hr/review-meetings': 'HR_CONFIDENTIAL',
  'hr/probation': 'HR_CONFIDENTIAL',
  'hr/probation-reviews': 'HR_CONFIDENTIAL',
  'hr/succession-plans': 'HR_CONFIDENTIAL',
  'hr/development-plans': 'HR_CONFIDENTIAL',
  'hr/transfers-promotions': 'HR_CONFIDENTIAL',
  'hr/recruitment': 'HR_CONFIDENTIAL',
  'hr/disciplinary-actions': 'HR_CONFIDENTIAL',
  'hr/grievances': 'HR_CONFIDENTIAL',
  'hr/compliance/grievances': 'HR_CONFIDENTIAL',
  'hr/posh-complaints': 'HR_CONFIDENTIAL',
  'hr/exits': 'HR_CONFIDENTIAL',
  'hr/diversity': 'HR_CONFIDENTIAL',

  // Customer-facing: CRM, quoting, estimation, proposals and sales
  crm: 'SALES',
  cpq: 'SALES',
  estimation: 'SALES',
  proposals: 'SALES',
  sales: 'SALES',
  'sales-masters': 'SALES',
  'api/boq': 'SALES',
  'core/customers': 'SALES',

  // Money
  finance: 'FINANCE',
  'api/accounts': 'FINANCE',

  // Making things
  production: 'PRODUCTION',
  'api/production': 'PRODUCTION',
  'api/technical-design': 'PRODUCTION',
  'api/design-verification': 'PRODUCTION',
  iot: 'PRODUCTION',

  // Stock and item masters
  inventory: 'INVENTORY',
  'core/items': 'INVENTORY',
  'core/uoms': 'INVENTORY',
  'core/categories': 'INVENTORY',

  // Buying
  procurement: 'PROCUREMENT',
  'api/procurement': 'PROCUREMENT',
  'core/vendors': 'PROCUREMENT',
  portal: 'PROCUREMENT',

  // Quality
  quality: 'QUALITY',
  'api/qc-packaging': 'QUALITY',
  compliance: 'QUALITY',

  // Moving things and site work
  logistics: 'LOGISTICS',
  'api/logistics': 'LOGISTICS',
  'api/logistics-installation': 'LOGISTICS',
  'api/installation': 'LOGISTICS',
  packaging: 'LOGISTICS',
  'api/packaging': 'LOGISTICS',

  // Projects
  'project-management': 'PROJECT',
  'api/project-management': 'PROJECT',
  projects: 'PROJECT',
  'api/projects': 'PROJECT',
  'api/project-closure': 'PROJECT',
  'api/project-attachments': 'PROJECT',
  'project-tasks': 'PROJECT',
  'project-resources': 'PROJECT',
  'project-resource-skills': 'PROJECT',
  'project-resource-requests': 'PROJECT',
  'project-milestones': 'PROJECT',
  'project-budgets': 'PROJECT',
  'time-logs': 'PROJECT',
  'mobile-api': 'PROJECT',

  // After-sales service and support desk
  support: 'SERVICE',
  'after-sales': 'SERVICE',
  'after-sales-service': 'SERVICE',

  // Reporting
  reports: 'REPORTS',

  // Administration and shared configuration
  'it-admin': 'ADMIN',
  companies: 'ADMIN',
  'common-masters': 'ADMIN',
  cms: 'ADMIN',
  'advanced-features': 'ADMIN',
  // Background job queues; the service also requires a system admin (all companies' jobs).
  'admin/jobs': 'ADMIN',
};

/** Read-only access to these modules is open to every logged-in user. */
const READ_OPEN_MODULES = new Set<string>(['common-masters']);

const SORTED_PREFIXES = Object.keys(ROUTE_MODULES).sort((a, b) => b.length - a.length);

export function normalizePath(path: string): string {
  return path.split('?')[0].split('/').filter(Boolean).join('/');
}

export function matchRoutePrefix(path: string): string | undefined {
  const p = normalizePath(path);
  return SORTED_PREFIXES.find((prefix) => p === prefix || p.startsWith(`${prefix}/`));
}

const APPROVAL_SEGMENT = /(^|\/)(approve|reject|approval|approvals)(\/|$)/i;

/**
 * The permission a request needs, AUTHENTICATED when any logged-in user may
 * call it, or null when the route isn't covered by the policy (deny).
 * `path` is the route template without the global prefix, e.g.
 * "finance/journal-entries/:id/approve".
 */
export function requiredPermission(method: string, path: string): string | null {
  const prefix = matchRoutePrefix(path);
  if (!prefix) {
    return null;
  }
  const module = ROUTE_MODULES[prefix];
  if (module === AUTHENTICATED) {
    return AUTHENTICATED;
  }

  const m = method.toUpperCase();
  if (m === 'GET' || m === 'HEAD' || m === 'OPTIONS') {
    return READ_OPEN_MODULES.has(prefix) ? AUTHENTICATED : `${module}_VIEW`;
  }
  if (APPROVAL_SEGMENT.test(normalizePath(path).slice(prefix.length))) {
    return MODULES_WITH_APPROVE.has(module) ? `${module}_APPROVE` : `${module}_EDIT`;
  }
  if (m === 'DELETE') {
    return `${module}_DELETE`;
  }
  if (m === 'PUT' || m === 'PATCH') {
    return `${module}_EDIT`;
  }
  return `${module}_CREATE`;
}

/** True when the granted codes satisfy `required` (wildcards included). */
export function hasPermission(granted: string[] | undefined, required: string): boolean {
  if (!granted?.length) {
    return false;
  }
  if (granted.includes('*') || granted.includes('SUPER_ADMIN')) {
    return true;
  }
  if (granted.includes(required)) {
    return true;
  }
  // HR_* covers HR_CONFIDENTIAL_VIEW too; HR_CONFIDENTIAL_* covers only the latter.
  const parts = required.split('_');
  for (let i = 1; i < parts.length; i++) {
    if (granted.includes(`${parts.slice(0, i).join('_')}_*`)) return true;
  }
  return false;
}

/** The module a route belongs to (AUTHENTICATED for self-service areas), or null when uncovered. */
export function moduleOfPath(path: string): PermissionModule | typeof AUTHENTICATED | null {
  const prefix = matchRoutePrefix(path);
  return prefix ? ROUTE_MODULES[prefix] : null;
}
