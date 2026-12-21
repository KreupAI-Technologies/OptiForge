import { BadRequestException } from '@nestjs/common';

/** Lifecycle of a fleet maintenance job (logistics_vehicle_maintenance.status). */
export const MAINTENANCE_STATUSES = ['scheduled', 'in_progress', 'completed', 'cancelled'] as const;
export type MaintenanceStatus = (typeof MAINTENANCE_STATUSES)[number];

const FINAL: MaintenanceStatus[] = ['completed', 'cancelled'];

export function maintenanceStatus(
  value: unknown,
  fallback: MaintenanceStatus = 'scheduled',
): MaintenanceStatus {
  if (value === undefined || value === null || value === '') return fallback;
  const s = String(value)
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, '_');
  if ((MAINTENANCE_STATUSES as readonly string[]).includes(s)) return s as MaintenanceStatus;
  throw new BadRequestException(
    `Unknown maintenance status "${value}" (use ${MAINTENANCE_STATUSES.join(', ')}).`,
  );
}

/** A completed or cancelled job keeps its status. */
export function assertStatusChange(from: string, to: MaintenanceStatus): void {
  const current = maintenanceStatus(from);
  if (current !== to && FINAL.includes(current)) {
    throw new BadRequestException(
      `This maintenance job is ${current} and can no longer change status.`,
    );
  }
}

interface PartLine {
  quantity?: unknown;
  cost?: unknown;
}

const amount = (v: unknown): number => {
  const n = Number(v ?? 0);
  return Number.isFinite(n) ? n : 0;
};

/**
 * Parts cost is the sum of the parts lines when there are any (quantity x unit
 * cost), else the entered parts cost; total = labour + parts.
 */
export function maintenanceCosts(input: {
  laborCost?: unknown;
  partsCost?: unknown;
  partsReplaced?: unknown;
}): {
  laborCost: number;
  partsCost: number;
  totalCost: number;
} {
  const parts = Array.isArray(input.partsReplaced) ? (input.partsReplaced as PartLine[]) : [];
  const fromLines = parts.reduce((sum, p) => sum + amount(p?.quantity) * amount(p?.cost), 0);
  const laborCost = Math.round(amount(input.laborCost) * 100) / 100;
  const partsCost = Math.round((parts.length ? fromLines : amount(input.partsCost)) * 100) / 100;
  if (laborCost < 0 || partsCost < 0) throw new BadRequestException('Costs cannot be negative.');
  return { laborCost, partsCost, totalCost: Math.round((laborCost + partsCost) * 100) / 100 };
}
