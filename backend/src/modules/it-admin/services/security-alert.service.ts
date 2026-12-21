import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { TenantContext } from '../../../common/tenancy/tenant-context';
import { SecurityAlert } from '../entities/security-alert.entity';

export const ALERT_STATUSES = ['new', 'investigating', 'resolved', 'dismissed'] as const;
export type AlertStatus = (typeof ALERT_STATUSES)[number];

/** Which status changes are allowed (closed alerts can be reopened). */
const NEXT: Record<AlertStatus, AlertStatus[]> = {
  new: ['investigating', 'resolved', 'dismissed'],
  investigating: ['resolved', 'dismissed'],
  resolved: ['investigating'],
  dismissed: ['investigating'],
};

export function statusChangeProblem(from: string, to: string, note?: string): string | null {
  if (!ALERT_STATUSES.includes(to as AlertStatus))
    return `Status must be one of ${ALERT_STATUSES.join(', ')}`;
  const allowed = NEXT[from as AlertStatus] ?? ['investigating'];
  if (!allowed.includes(to as AlertStatus)) return `A ${from} alert can't be marked ${to}`;
  if ((to === 'resolved' || to === 'dismissed') && !note?.trim())
    return 'Say what was done (or why it is dismissed)';
  return null;
}

export interface AlertStatusInput {
  status: string;
  note?: string;
}

/**
 * Security alerts of the signed-in company. Alerts are raised by the alert
 * rules (SecurityAlertingService); people only work them: investigate,
 * resolve or dismiss with a note.
 */
@Injectable()
export class SecurityAlertService {
  constructor(
    @InjectRepository(SecurityAlert)
    private readonly repository: Repository<SecurityAlert>,
  ) {}

  private companyId(): string {
    const id = TenantContext.companyId();
    if (!id)
      throw new ForbiddenException('Pick a company first: security alerts belong to a company');
    return id;
  }

  async findAll(filters?: {
    severity?: string;
    status?: string;
    type?: string;
    limit?: number;
  }): Promise<SecurityAlert[]> {
    const where: Record<string, any> = { companyId: this.companyId() };
    if (filters?.severity && filters.severity !== 'all') where.severity = filters.severity;
    if (filters?.status && filters.status !== 'all') where.status = filters.status;
    if (filters?.type && filters.type !== 'all') where.type = filters.type;
    const take = Math.min(Math.max(Number(filters?.limit) || 200, 1), 1000);
    return this.repository.find({ where, order: { createdAt: 'DESC' }, take });
  }

  async summary(): Promise<{
    open: number;
    critical: number;
    high: number;
    last24h: number;
    resolved30d: number;
  }> {
    const companyId = this.companyId();
    const row = await this.repository
      .createQueryBuilder('a')
      .select(`COUNT(*) FILTER (WHERE a.status IN ('new','investigating'))`, 'open')
      .addSelect(
        `COUNT(*) FILTER (WHERE a.status IN ('new','investigating') AND a.severity = 'critical')`,
        'critical',
      )
      .addSelect(
        `COUNT(*) FILTER (WHERE a.status IN ('new','investigating') AND a.severity = 'high')`,
        'high',
      )
      .addSelect(`COUNT(*) FILTER (WHERE a.createdAt > now() - interval '24 hours')`, 'last24h')
      .addSelect(
        `COUNT(*) FILTER (WHERE a.status = 'resolved' AND a.resolvedAt > now() - interval '30 days')`,
        'resolved30d',
      )
      .where('a.companyId = :companyId', { companyId })
      .getRawOne<Record<string, string>>();
    return {
      open: Number(row?.open ?? 0),
      critical: Number(row?.critical ?? 0),
      high: Number(row?.high ?? 0),
      last24h: Number(row?.last24h ?? 0),
      resolved30d: Number(row?.resolved30d ?? 0),
    };
  }

  async findOne(id: string): Promise<SecurityAlert> {
    const alert = await this.repository.findOne({ where: { id, companyId: this.companyId() } });
    if (!alert) throw new NotFoundException(`Security alert ${id} not found`);
    return alert;
  }

  async setStatus(
    id: string,
    input: AlertStatusInput,
    user: { id?: string; username?: string } = {},
  ): Promise<SecurityAlert> {
    const alert = await this.findOne(id);
    const to = String(input?.status ?? '').toLowerCase();
    const problem = statusChangeProblem(alert.status, to, input?.note);
    if (problem) throw new BadRequestException(problem);
    const who = user.username || user.id || 'unknown';
    alert.status = to;
    if (to === 'investigating') {
      alert.assignedTo = who;
      alert.resolvedAt = null;
      alert.resolvedBy = null;
    } else {
      alert.resolvedAt = new Date();
      alert.resolvedBy = who;
    }
    if (input?.note?.trim()) {
      const line = `${new Date().toISOString().slice(0, 16).replace('T', ' ')} ${who} (${to}): ${input.note.trim()}`;
      alert.actionTaken = alert.actionTaken ? `${alert.actionTaken}\n${line}` : line;
    }
    return this.repository.save(alert);
  }
}
