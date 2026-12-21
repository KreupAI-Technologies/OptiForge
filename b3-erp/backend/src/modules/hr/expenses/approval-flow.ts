import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { FindOptionsWhere, In, ObjectLiteral, Repository } from 'typeorm';
import { assertNotOwnRecord } from '../../../common/approvals/segregation-of-duties';
import { TenantContext } from '../../../common/tenancy/tenant-context';

export const actor = () => TenantContext.current()?.username ?? 'system';
export const today = () => new Date().toISOString().slice(0, 10);

/** Fields only the workflow sets; stripped from create/update bodies. */
export const WORKFLOW_FIELDS = [
  'status',
  'approver',
  'approvedDate',
  'paidDate',
  'disbursedDate',
  'settledDate',
  'rejectionReason',
  'createdBy',
  'submittedDate',
  'companyId',
  'id',
  'createdAt',
  'updatedAt',
];

export function stripWorkflow<T extends ObjectLiteral>(body: Partial<T>): Partial<T> {
  const out: Record<string, unknown> = { ...body };
  for (const f of WORKFLOW_FIELDS) delete out[f];
  return out as Partial<T>;
}

/**
 * Status change only from the given statuses (a conditional update, so two
 * people acting at once can't both succeed). `approval` applies the
 * separation-of-duties check against the record's creator.
 */
export async function transition<T extends { id: string; status: string }>(
  repo: Repository<T>,
  id: string,
  from: string[],
  patch: Partial<T>,
  what: string,
  approval = false,
): Promise<T> {
  const row = await repo.findOne({ where: { id } as FindOptionsWhere<T> });
  if (!row) throw new NotFoundException(`${what} not found`);
  if (approval) assertNotOwnRecord(row as any);
  if (!from.includes(row.status)) {
    throw new BadRequestException(
      `The ${what.toLowerCase()} is ${row.status}; this needs it to be ${from.join(' or ')}`,
    );
  }
  const res = await repo.update(
    { id, status: In(from) } as unknown as FindOptionsWhere<T>,
    patch as any,
  );
  if (!res.affected)
    throw new ConflictException(`The ${what.toLowerCase()} changed in the meantime`);
  return (await repo.findOne({ where: { id } as FindOptionsWhere<T> }))!;
}
