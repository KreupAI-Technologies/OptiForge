import { In, Repository } from 'typeorm';
import { CPQApprovalItem } from '../entities/cpq-approval-item.entity';
import { TenantContext } from '../../../common/tenancy/tenant-context';

type Category = CPQApprovalItem['category'];

/**
 * The CPQ approval inbox (cpq_approval_items) holds one pending item per
 * record awaiting approval. Quote, proposal and contract services open an
 * item when the record is submitted and close it when it is decided, however
 * the decision was made (from the record's page or from the inbox).
 */
export async function openApprovalItem(
  repo: Repository<CPQApprovalItem> | undefined,
  companyId: string,
  item: {
    category: Category;
    reference: string;
    recordId: string;
    title?: string | null;
    customerName?: string | null;
    value?: number | null;
    reason?: string | null;
    priority?: CPQApprovalItem['priority'];
  },
): Promise<void> {
  if (!repo) return;
  await repo.save(
    repo.create({
      companyId,
      category: item.category,
      reference: item.reference,
      title: item.title ?? null,
      customerName: item.customerName ?? null,
      value: item.value ?? null,
      reason: item.reason ?? null,
      priority: item.priority ?? 'medium',
      requestedBy: TenantContext.current()?.username ?? null,
      status: 'pending',
      dueDate: new Date(Date.now() + 2 * 86_400_000),
      payload: { recordId: item.recordId },
    }),
  );
}

/** Marks the record's open inbox items decided. */
export async function closeApprovalItems(
  repo: Repository<CPQApprovalItem> | undefined,
  companyId: string,
  categories: Category[],
  reference: string,
  status: 'approved' | 'rejected',
): Promise<void> {
  if (!repo) return;
  await repo.update(
    { companyId, category: In(categories), reference, status: In(['pending', 'escalated']) },
    { status },
  );
}
