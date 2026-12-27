import { purchaseRequisitionService } from '@/services/purchase-requisition.service';
import { procurementRFQService } from '@/services/procurement-rfq.service';
import { MasterDataService } from '@/services/master-data.service';

/**
 * Pages open a record by its id, but other records often keep only its number
 * (a purchase order names its requisition "PR-0001"). These find the id;
 * null when no record has that number.
 */
const same = (a: unknown, b: string) => String(a ?? '').trim().toLowerCase() === b.trim().toLowerCase();

export async function requisitionIdByNumber(number: string): Promise<string | null> {
  const { data } = await purchaseRequisitionService.getAllRequisitions({ search: number });
  return data.find((r) => same(r.prNumber, number))?.id ?? null;
}

export async function rfqIdByNumber(number: string): Promise<string | null> {
  const { data } = await procurementRFQService.getAllRFQs({ search: number });
  return data.find((r) => same(r.rfqNumber, number))?.id ?? null;
}

export async function projectIdByNumber(number: string): Promise<string | null> {
  const rows = (await MasterDataService.getProjects()) as any[];
  return rows.find((p) => same(p.projectCode ?? p.projectNumber ?? p.code, number) || p.id === number)?.id ?? null;
}
