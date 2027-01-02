import * as fs from 'fs';
import * as path from 'path';
import {
  AUTHENTICATED,
  hasPermission,
  requiredPermission,
} from '../../../../src/common/access/access-policy';

describe('access policy', () => {
  it.each([
    ['GET', 'finance/journal-entries', 'FINANCE_VIEW'],
    ['POST', 'finance/journal-entries', 'FINANCE_CREATE'],
    ['PUT', 'finance/journal-entries/:id', 'FINANCE_EDIT'],
    ['PATCH', 'hr/employees/:id', 'HR_EDIT'],
    ['GET', 'hr/salary-slips', 'HR_CONFIDENTIAL_VIEW'],
    ['POST', 'hr/payrolls/:id/approve', 'HR_CONFIDENTIAL_APPROVE'],
    ['GET', 'hr/performance/cycles/:id/reviews', 'HR_CONFIDENTIAL_VIEW'],
    ['GET', 'hr/performance-goals', 'HR_VIEW'],
    ['POST', 'hr/performance/feedback', 'AUTHENTICATED'],
    ['GET', 'hr/recognitions', 'AUTHENTICATED'],
    ['PUT', 'workflow-repository/instances/:id/complete', 'ADMIN_EDIT'],
    ['POST', 'workflow/automation-rules', 'ADMIN_CREATE'],
    ['POST', 'workflow/notifications/send', 'ADMIN_CREATE'],
    ['POST', 'workflow/phases/:projectId/transition', 'PROJECT_CREATE'],
    ['POST', 'workflow/approvals/:id/action', 'AUTHENTICATED'],
    ['GET', 'api/workflow/tasks/inbox/:userId', 'AUTHENTICATED'],
    ['DELETE', 'inventory/items/:id', 'INVENTORY_DELETE'],
    ['POST', 'finance/journal-entries/:id/approve', 'FINANCE_APPROVE'],
    ['POST', 'procurement/purchase-orders/:id/reject', 'PROCUREMENT_APPROVE'],
    ['POST', 'quality/inspections/:id/approve', 'QUALITY_EDIT'],
    ['GET', 'crm/leads', 'SALES_VIEW'],
    ['POST', 'cpq/quotes', 'SALES_CREATE'],
    ['GET', 'core/vendors', 'PROCUREMENT_VIEW'],
    ['POST', 'core/customers', 'SALES_CREATE'],
    ['GET', 'core/items/:id', 'INVENTORY_VIEW'],
    ['GET', 'project-management/projects', 'PROJECT_VIEW'],
    ['POST', 'project-tasks', 'PROJECT_CREATE'],
    ['GET', 'after-sales/service-requests', 'SERVICE_VIEW'],
    ['DELETE', 'it-admin/roles/:id', 'ADMIN_DELETE'],
    ['GET', 'reports/sales', 'REPORTS_VIEW'],
  ])('%s /%s needs %s', (method, route, expected) => {
    expect(requiredPermission(method, route)).toBe(expected);
  });

  it('lets any logged-in user use self-service areas and read shared masters', () => {
    expect(requiredPermission('GET', 'auth/profile')).toBe(AUTHENTICATED);
    expect(requiredPermission('PUT', 'user/preferences')).toBe(AUTHENTICATED);
    expect(requiredPermission('GET', 'notifications')).toBe(AUTHENTICATED);
    expect(requiredPermission('GET', 'common-masters/countries')).toBe(AUTHENTICATED);
    expect(requiredPermission('POST', 'common-masters/countries')).toBe('ADMIN_CREATE');
  });

  it('matches whole path segments only', () => {
    expect(requiredPermission('GET', 'hrx/anything')).toBeNull();
    expect(requiredPermission('GET', 'salesforce')).toBeNull();
  });

  it('denies routes no rule covers', () => {
    expect(requiredPermission('GET', 'something-new/records')).toBeNull();
  });

  it('checks granted codes, including wildcards', () => {
    expect(hasPermission(['FINANCE_VIEW'], 'FINANCE_VIEW')).toBe(true);
    expect(hasPermission(['FINANCE_VIEW'], 'FINANCE_EDIT')).toBe(false);
    expect(hasPermission(['FINANCE_*'], 'FINANCE_EDIT')).toBe(true);
    expect(hasPermission(['*'], 'HR_DELETE')).toBe(true);
    expect(hasPermission(['HR_*'], 'HR_CONFIDENTIAL_VIEW')).toBe(true);
    expect(hasPermission(['HR_CONFIDENTIAL_*'], 'HR_CONFIDENTIAL_APPROVE')).toBe(true);
    expect(hasPermission(['HR_CONFIDENTIAL_*'], 'HR_VIEW')).toBe(false);
    expect(hasPermission(['HR_VIEW'], 'HR_CONFIDENTIAL_VIEW')).toBe(false);
    expect(hasPermission(['SUPER_ADMIN'], 'HR_DELETE')).toBe(true);
    expect(hasPermission([], 'HR_VIEW')).toBe(false);
    expect(hasPermission(undefined, 'HR_VIEW')).toBe(false);
  });

  it('covers every controller in the codebase', () => {
    const files: string[] = [];
    const walk = (dir: string) => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          walk(full);
        } else if (entry.name.endsWith('.ts') && !entry.name.endsWith('.spec.ts')) {
          files.push(full);
        }
      }
    };
    walk(path.join(__dirname, '../../../../src'));

    const uncovered: string[] = [];
    for (const file of files) {
      const src = fs.readFileSync(file, 'utf8');
      for (const m of src.matchAll(/@Controller\(\s*['"`]([^'"`]*)['"`]/g)) {
        const route = m[1];
        // @Public(): health checks, metrics (guarded by METRICS_TOKEN) and the
        // client approval pages (guarded by the secret in the link)
        if (['health', 'metrics', 'api/public-approvals'].includes(route)) {
          continue;
        }
        if (requiredPermission('GET', route) === null) {
          uncovered.push(`${route} (${path.basename(file)})`);
        }
      }
    }
    expect(uncovered).toEqual([]);
  });
});
