import { BadRequestException, ConflictException, Type } from '@nestjs/common';
import { DataSource, EntityTarget, FindOptionsWhere, In, ObjectLiteral } from 'typeorm';
import { PermissionModule, moduleOfPath, requiredPermission } from '../../common/access';
import { TenantContext } from '../../common/tenancy/tenant-context';
import type { RecordFact } from '../workflow/services/approval-record';

/** What a route's approve and reject get to work with. */
export interface Decision {
  id: string;
  companyId: string;
  comment?: string;
  /** Login name of whoever decides. */
  actor: string;
  /** A provider of any module. */
  get<T>(service: Type<T>): T;
  /** Changes the row only while it is still in one of `from`: for records whose module has no such action. */
  move<E extends ObjectLiteral & { status: string }>(
    entity: EntityTarget<E>,
    from: string[],
    patch: Record<string, unknown>,
  ): Promise<void>;
}

/**
 * One kind of business record that waits for somebody's approval.
 *
 * Column fields (`number`, `subject`, `amount`, ...) are SQL expressions over the
 * record's table, which has the alias `r`. They are constants of the code and
 * never contain input.
 */
export interface ApprovalRoute {
  /** Also the approval's type: the inbox shows and filters by it. */
  type: string;
  /** Other approval types that people raise by hand for the same record. */
  aliases?: string[];
  /**
   * The endpoint that takes the same decision on the record's own screen, such as
   * `POST finance/invoices/:id/approve`. The permission it asks for says who
   * gets the request and who may decide.
   */
  endpoint: string;
  table: string;
  /** Defaults to `r.id`. */
  id?: string;
  /** Set for tables whose id column is text; the others are uuid. */
  textId?: boolean;
  /** Defaults to `r."companyId"`. */
  company?: string;
  /** Defaults to `r.status`. */
  status?: string;
  /** Statuses that wait for the decision, in lower case. */
  waiting: string[];
  /** Further condition for a row to belong to this route. */
  where?: string;
  number: string;
  subject: string;
  amount?: string;
  currency?: string;
  priority?: string;
  /** Who raised it: user id, login name, employee code or a plain name. */
  requester?: string;
  /** Name of the requester, where `requester` is an id nobody can read. */
  requesterName?: string;
  /** Project id, where the record belongs to one. */
  project?: string;
  facts?: Array<[label: string, value: string, kind?: RecordFact['kind']]>;
  /** The page that shows the record. */
  url: (id: string, projectId: string | null) => string;
  /** Absent when approving needs more than a comment: `needsRecord` then says what. */
  approve?: (d: Decision) => Promise<unknown>;
  reject?: (d: Decision) => Promise<unknown>;
  needsRecord?: string;
}

export function routePermission(route: ApprovalRoute): string {
  const [method, path] = route.endpoint.split(' ');
  return requiredPermission(method, path)!;
}

export const routeModule = (route: ApprovalRoute): PermissionModule =>
  moduleOfPath(route.endpoint.split(' ')[1]) as PermissionModule;

export const company = (route: ApprovalRoute) => route.company ?? 'r."companyId"';
export const recordId = (route: ApprovalRoute) => route.id ?? 'r.id';
export const statusText = (route: ApprovalRoute) => `lower((${route.status ?? 'r.status'})::text)`;
export const belongs = (route: ApprovalRoute) => (route.where ? `(${route.where})` : 'TRUE');

/** Name of the employee whose id is in `column`. */
export const employeeName = (column: string) =>
  `(SELECT e."firstName" || ' ' || e."lastName" FROM hr_employees e WHERE e.id::text = ${column}::text LIMIT 1)`;

/** What jobs and seeds write where a person's name belongs. */
export const isPerson = (name: string | null): boolean =>
  !!name && !/^(system|seed|demo-seed)$/i.test(name);

export const day = (column: string) => `to_char(${column}::date, 'DD Mon YYYY')`;

/** The values that are there, with commas between them. */
export const list = (...values: string[]) =>
  `concat_ws(', ', ${values.map((v) => `NULLIF(TRIM((${v})::text), '')`).join(', ')})`;

/** "05 Jan 2026 to 09 Jan 2026" */
export const period = (from: string, to: string) => `concat_ws(' to ', ${day(from)}, ${day(to)})`;

export function decisionFor(
  dataSource: DataSource,
  get: Decision['get'],
  id: string,
  companyId: string,
  comment?: string,
): Decision {
  return {
    id,
    companyId,
    comment: comment?.trim() || undefined,
    actor: TenantContext.current()?.username ?? 'system',
    get,
    move: async (entity, from, patch) => {
      const result = await dataSource
        .getRepository(entity)
        .update({ id, status: In(from) } as unknown as FindOptionsWhere<any>, patch as any);
      if (!result.affected) {
        throw new ConflictException('The record changed in the meantime');
      }
    },
  };
}

/** What became of a record that no longer waits, from the status it has now. */
export function outcomeOf(
  route: ApprovalRoute,
  status: string | null,
): 'approved' | 'rejected' | 'cancelled' {
  if (status === null || route.waiting.includes(status)) {
    return 'cancelled'; // deleted, or withdrawn while keeping its status
  }
  if (/cancel|withdraw|void|terminat|expire|archiv|obsolete|revoked|inactive/.test(status)) {
    return 'cancelled';
  }
  return /reject|declin|draft|in progress|changes/.test(status) ? 'rejected' : 'approved';
}

export function assertCanBe(route: ApprovalRoute, outcome: 'approved' | 'rejected'): void {
  if (outcome === 'approved' && !route.approve) {
    throw new BadRequestException(route.needsRecord ?? 'Open the record to approve it');
  }
  if (outcome === 'rejected' && !route.reject) {
    throw new BadRequestException('Open the record to change it; it cannot be rejected from here');
  }
}
