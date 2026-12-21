import { CallHandler, ExecutionContext, Injectable, NestInterceptor } from '@nestjs/common';
import { Observable, map } from 'rxjs';
import { hasPermission } from '../../../common/access/access-policy';

/**
 * Employee master fields only HR officers (HR_CONFIDENTIAL_VIEW) may see or
 * set: pay, bank details, government ids and private personal data. Everyone
 * else with HR access (managers, supervisors, viewers) sees the directory
 * without them, except on their own record.
 */
export const EMPLOYEE_CONFIDENTIAL_FIELDS = [
  // Pay
  'basicSalary',
  'grossSalary',
  'ctc',
  'salaryFrequency',
  'salaryStructureId',
  'paymentMode',
  // Bank
  'bankName',
  'bankBranch',
  'accountNumber',
  'ifscCode',
  'accountHolderName',
  // Government and statutory ids
  'panNumber',
  'aadharNumber',
  'passportNumber',
  'passportExpiryDate',
  'pfNumber',
  'esiNumber',
  'uanNumber',
  // Private personal data
  'dateOfBirth',
  'religion',
  'maritalStatus',
  'personalEmail',
  'currentAddress',
  'permanentAddress',
  'postalCode',
  'emergencyContactName',
  'emergencyContactRelation',
  'emergencyContactPhone',
] as const;

/** Body fields that set pay through an action (promote). */
const CONFIDENTIAL_INPUTS = [...EMPLOYEE_CONFIDENTIAL_FIELDS, 'newSalary'];

type Caller =
  | { isSystemAdmin?: boolean; permissions?: string[]; employeeId?: string | null }
  | undefined;

export function seesConfidentialHr(user: Caller): boolean {
  return (
    !!user && (!!user.isSystemAdmin || hasPermission(user.permissions, 'HR_CONFIDENTIAL_VIEW'))
  );
}

function isOwn(row: any, user: Caller): boolean {
  const me = user?.employeeId;
  return !!me && (row?.id === me || row?.employeeCode === me);
}

/** The row without the confidential fields (null), unless it is the caller's own. */
export function redactEmployee<T>(row: T, user: Caller): T {
  if (!row || typeof row !== 'object' || isOwn(row, user)) return row;
  const copy: any = { ...(row as any) };
  for (const f of EMPLOYEE_CONFIDENTIAL_FIELDS) if (f in copy) copy[f] = null;
  return copy;
}

export function redactEmployees(body: any, user: Caller): any {
  if (Array.isArray(body)) return body.map((r) => redactEmployee(r, user));
  if (body && typeof body === 'object' && Array.isArray(body.data))
    return { ...body, data: redactEmployees(body.data, user) };
  return redactEmployee(body, user);
}

/** An HR employee master row (joined into attendance, skills, leave, ...): has a code and HR-master fields. */
function looksLikeEmployee(o: any): boolean {
  return (
    typeof o.employeeCode === 'string' &&
    ('companyEmail' in o || 'joiningDate' in o || 'reportingManagerId' in o) &&
    EMPLOYEE_CONFIDENTIAL_FIELDS.some((f) => f in o)
  );
}

/**
 * Blanks the confidential fields, in place, on every employee row found in a
 * response (top level or joined into other records), except the caller's own.
 * Returns how many rows it blanked.
 */
export function redactEmbeddedEmployees(body: unknown, user: Caller, maxDepth = 6): number {
  const seen = new Set<object>();
  let count = 0;
  const walk = (v: any, depth: number) => {
    if (!v || typeof v !== 'object' || depth > maxDepth || seen.has(v)) return;
    if (v instanceof Date || Buffer.isBuffer(v) || typeof v.pipe === 'function') return;
    seen.add(v);
    if (Array.isArray(v)) {
      for (const x of v) walk(x, depth + 1);
      return;
    }
    if (looksLikeEmployee(v) && !isOwn(v, user)) {
      for (const f of EMPLOYEE_CONFIDENTIAL_FIELDS) if (f in v) v[f] = null;
      count++;
    }
    for (const k of Object.keys(v)) walk(v[k], depth + 1);
  };
  walk(body, 0);
  return count;
}

/**
 * Global: any response that carries employee master rows (an attendance list
 * joined to its employees, a skill matrix, ...) goes out without pay, bank,
 * id or private fields unless the caller has confidential HR access.
 */
@Injectable()
export class EmployeeFieldsResponseInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    if (context.getType() !== 'http') return next.handle();
    const user: Caller = context.switchToHttp().getRequest()?.user;
    if (!user || seesConfidentialHr(user)) return next.handle();
    return next.handle().pipe(
      map((body) => {
        redactEmbeddedEmployees(body, user);
        return body;
      }),
    );
  }
}

/**
 * On the employee master: callers without confidential HR access get rows
 * with those fields blanked, and any of them they send is ignored (so saving
 * a redacted edit form never wipes pay or bank details).
 */
@Injectable()
export class EmployeeConfidentialInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const req = context.switchToHttp().getRequest();
    const user: Caller = req?.user;
    if (seesConfidentialHr(user)) return next.handle();
    if (req?.body && typeof req.body === 'object' && !Array.isArray(req.body)) {
      for (const f of CONFIDENTIAL_INPUTS) delete req.body[f];
    }
    return next.handle().pipe(map((body) => redactEmployees(body, user)));
  }
}
