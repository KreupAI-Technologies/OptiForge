import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, Repository } from 'typeorm';
import { nextDocumentNumber } from '../../../common/numbering/document-sequence';
import { TenantContext } from '../../../common/tenancy/tenant-context';
import { ComplianceAudit } from '../entities/compliance-audit.entity';
import { ComplianceLicense } from '../entities/compliance-license.entity';
import { ComplianceRegister } from '../entities/compliance-register.entity';
import { ComplianceReturn } from '../entities/compliance-return.entity';
import { DisciplinaryAction } from '../entities/disciplinary-action.entity';
import { HrGrievance } from '../entities/hr-grievance.entity';
import { PolicyViolation } from '../entities/policy-violation.entity';
import {
  CompleteAuditDto,
  CompleteRenewalDto,
  FileGrievanceDto,
  FileReturnDto,
  LicenseRenewalDto,
  ViolationActionDto,
} from './compliance-workflow.dto';

const actor = () => TenantContext.current()?.username ?? 'system';
const today = () => new Date().toISOString().slice(0, 10);
const norm = (s?: string | null) =>
  String(s ?? '')
    .trim()
    .toLowerCase();
const addDays = (iso: string, days: number) => {
  const d = new Date(`${iso.slice(0, 10)}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};
const daysUntil = (iso: string) =>
  Math.round(
    (Date.parse(`${iso.slice(0, 10)}T00:00:00Z`) - Date.parse(`${today()}T00:00:00Z`)) / 86_400_000,
  );

/** Days to resolve a grievance by priority. */
export const GRIEVANCE_SLA_DAYS: Record<string, number> = {
  critical: 3,
  high: 7,
  medium: 15,
  low: 30,
};
/** How far ahead a licence or return starts showing as due. */
export const LICENCE_WARNING_DAYS = 60;
export const RETURN_WARNING_DAYS = 15;

const FREQUENCY_DAYS: Record<string, number> = {
  daily: 1,
  weekly: 7,
  monthly: 30,
  quarterly: 91,
  'half-yearly': 182,
  half_yearly: 182,
  annual: 365,
  annually: 365,
  yearly: 365,
};

export interface ComplianceAlertRow {
  id: string;
  kind: 'licence' | 'return' | 'grievance' | 'register' | 'audit';
  recordId: string;
  severity: 'critical' | 'high' | 'medium';
  title: string;
  detail: string;
  dueDate: string | null;
  /** For returns: pf / esi / tds / pt / lwf. */
  subType?: string;
}

/**
 * HR statutory compliance actions: file a statutory return (late if after its
 * due date), renew a licence (renewal in progress -> active with a later
 * expiry), turn a policy violation into a disciplinary action, file /
 * acknowledge / resolve a grievance against a priority-based target date,
 * complete a compliance register (the next due date follows its frequency) and
 * complete an audit with its findings. Alerts are derived from these records.
 */
@Injectable()
export class ComplianceWorkflowService {
  constructor(
    @InjectRepository(ComplianceReturn) private readonly returns: Repository<ComplianceReturn>,
    @InjectRepository(ComplianceLicense) private readonly licenses: Repository<ComplianceLicense>,
    @InjectRepository(PolicyViolation) private readonly violations: Repository<PolicyViolation>,
    @InjectRepository(HrGrievance) private readonly grievances: Repository<HrGrievance>,
    @InjectRepository(ComplianceAudit) private readonly audits: Repository<ComplianceAudit>,
    @InjectRepository(ComplianceRegister)
    private readonly registers: Repository<ComplianceRegister>,
    private readonly dataSource: DataSource,
  ) {}

  private async get<T extends { id: string }>(
    repo: Repository<T>,
    id: string,
    what: string,
  ): Promise<T> {
    const row = await repo.findOne({ where: { id } as any });
    if (!row) throw new NotFoundException(`${what} not found`);
    return row;
  }

  // ----------------------------------------------------------------- returns

  async fileReturn(id: string, dto: FileReturnDto): Promise<ComplianceReturn> {
    const r = await this.get(this.returns, id, 'Statutory return');
    if (['filed', 'filed_late'].includes(norm(r.status)))
      throw new BadRequestException(
        `This ${r.returnType} return was already filed on ${r.filingDate}`,
      );
    const filed = dto.filingDate.slice(0, 10);
    if (filed > today()) throw new BadRequestException('The filing date cannot be in the future');
    if (!dto.challanNumber?.trim() && !dto.acknowledgmentNumber?.trim())
      throw new BadRequestException('Enter the challan or acknowledgement number from the portal');
    const late = !!r.dueDate && filed > String(r.dueDate).slice(0, 10);
    const res = await this.returns
      .createQueryBuilder()
      .update(ComplianceReturn)
      .set({
        status: late ? 'filed_late' : 'filed',
        filingDate: filed,
        challanNumber: dto.challanNumber ?? r.challanNumber,
        acknowledgmentNumber: dto.acknowledgmentNumber ?? r.acknowledgmentNumber,
        totalPaid: dto.totalPaid ?? r.totalPaid,
        remarks: dto.remarks ?? r.remarks,
      })
      .where('id = :id', { id })
      .andWhere('status NOT IN (:...done)', { done: ['filed', 'filed_late'] })
      .execute();
    if (!res.affected)
      throw new ConflictException('The return was filed in the meantime; reload it');
    return this.get(this.returns, id, 'Statutory return');
  }

  // ---------------------------------------------------------------- licences

  async startRenewal(id: string, dto: LicenseRenewalDto): Promise<ComplianceLicense> {
    const l = await this.get(this.licenses, id, 'Licence');
    if (norm(l.status) === 'renewal_in_progress')
      throw new BadRequestException(`Renewal of ${l.name} is already in progress`);
    if (norm(l.status) === 'cancelled') throw new BadRequestException(`${l.name} is cancelled`);
    if (
      dto.submissionDeadline &&
      l.expiryDate &&
      dto.submissionDeadline.slice(0, 10) > String(l.expiryDate).slice(0, 10)
    ) {
      throw new BadRequestException(`Submit before the licence expires on ${l.expiryDate}`);
    }
    Object.assign(l, {
      status: 'renewal_in_progress',
      renewalDueDate: l.expiryDate,
      applicationNumber: dto.applicationNumber ?? l.applicationNumber,
      renewalCost: dto.renewalCost ?? l.renewalCost,
      submissionDeadline: dto.submissionDeadline?.slice(0, 10) ?? l.submissionDeadline,
      assignedTo: dto.assignedTo ?? l.assignedTo ?? actor(),
    });
    return this.licenses.save(l);
  }

  async completeRenewal(id: string, dto: CompleteRenewalDto): Promise<ComplianceLicense> {
    const l = await this.get(this.licenses, id, 'Licence');
    if (norm(l.status) !== 'renewal_in_progress')
      throw new BadRequestException(`Start the renewal of ${l.name} first`);
    const next = dto.newExpiryDate.slice(0, 10);
    if (next <= today())
      throw new BadRequestException('The renewed licence must expire in the future');
    if (l.expiryDate && next <= String(l.expiryDate).slice(0, 10))
      throw new BadRequestException(`The new expiry must be after ${l.expiryDate}`);
    Object.assign(l, {
      status: 'active',
      lastRenewalDate: today(),
      newExpiryDate: next,
      expiryDate: next,
      validUntil: next,
      number: dto.number ?? l.number,
      verifiedBy: actor(),
      verificationDate: today(),
    });
    return this.licenses.save(l);
  }

  // -------------------------------------------------------------- violations

  async violationAction(
    id: string,
    dto: ViolationActionDto,
  ): Promise<{ violation: PolicyViolation; action: DisciplinaryAction }> {
    const v = await this.get(this.violations, id, 'Policy violation');
    if (!['open', 'under_investigation', 'investigating'].includes(norm(v.status)))
      throw new BadRequestException(
        `The violation is ${v.status}; action is taken on an open violation`,
      );
    if (dto.actionType === 'suspension') {
      if (!dto.suspensionStartDate || !dto.suspensionEndDate)
        throw new BadRequestException('A suspension needs start and end dates');
      if (dto.suspensionEndDate < dto.suspensionStartDate)
        throw new BadRequestException('The suspension ends before it starts');
    }
    return this.dataSource.transaction(async (m) => {
      const res = await m
        .createQueryBuilder()
        .update(PolicyViolation)
        .set({ status: 'action_taken', actionTaken: dto.actionType })
        .where('id = :id', { id })
        .andWhere('status = :s', { s: v.status })
        .execute();
      if (!res.affected)
        throw new ConflictException('The violation changed in the meantime; reload it');
      const repo = m.getRepository(DisciplinaryAction);
      const days =
        dto.suspensionStartDate && dto.suspensionEndDate
          ? daysUntil(dto.suspensionEndDate) - daysUntil(dto.suspensionStartDate) + 1
          : null;
      const action = await repo.save(
        repo.create({
          companyId: v.companyId,
          employeeId: v.employeeId,
          employeeName: v.employeeName,
          department: v.department,
          designation: v.designation,
          actionType: dto.actionType,
          violationCategory: v.category ?? v.violationType,
          incidentDate: v.violationDate,
          actionDate: today(),
          issuedBy: actor(),
          severity: v.severity,
          description: v.description,
          justification: dto.justification.trim(),
          suspensionStartDate: dto.suspensionStartDate ?? (null as any),
          suspensionEndDate: dto.suspensionEndDate ?? (null as any),
          suspensionDuration: days ? `${days} days` : (null as any),
          appealStatus: 'none',
          appealDeadline: addDays(today(), 7),
          status: 'active',
          remarks: `From violation ${v.policyName ?? ''} (${v.id})`,
        } as Partial<DisciplinaryAction>),
      );
      const violation = await m.getRepository(PolicyViolation).findOneOrFail({ where: { id } });
      return { violation, action };
    });
  }

  async dismissViolation(id: string, reason: string): Promise<PolicyViolation> {
    const v = await this.get(this.violations, id, 'Policy violation');
    if (!['open', 'under_investigation', 'investigating'].includes(norm(v.status)))
      throw new BadRequestException(`The violation is ${v.status}`);
    if (!reason?.trim()) throw new BadRequestException('Say why the report is dismissed');
    v.status = 'dismissed';
    v.remarks = reason.trim();
    return this.violations.save(v);
  }

  // -------------------------------------------------------------- grievances

  async fileGrievance(dto: FileGrievanceDto): Promise<HrGrievance> {
    const companyId = TenantContext.companyId();
    if (!companyId) throw new BadRequestException('No company selected');
    const filed = today();
    const caseNumber = await nextDocumentNumber(this.grievances, 'caseNumber', {
      prefix: `GRV-${new Date().getFullYear()}-`,
      width: 5,
    });
    return this.grievances.save(
      this.grievances.create({
        companyId,
        caseType: 'grievance',
        caseNumber,
        filedDate: filed,
        employeeId: dto.employeeId,
        employeeName: dto.isAnonymous ? 'Anonymous' : dto.employeeName.trim(),
        complainantDetails: dto.isAnonymous ? dto.employeeName.trim() : (null as any),
        department: dto.department,
        category: dto.category,
        description: dto.description.trim(),
        priority: dto.priority,
        isAnonymous: !!dto.isAnonymous,
        confidential: !!dto.isAnonymous,
        targetResolutionDate: addDays(filed, GRIEVANCE_SLA_DAYS[dto.priority] ?? 15),
        status: 'filed',
      }),
    );
  }

  async acknowledgeGrievance(id: string, assignedTo: string): Promise<HrGrievance> {
    const g = await this.get(this.grievances, id, 'Grievance');
    if (norm(g.status) !== 'filed')
      throw new BadRequestException(
        `The grievance is ${g.status}; only a newly filed one is acknowledged`,
      );
    if (!assignedTo?.trim()) throw new BadRequestException('Name who will investigate');
    g.status = 'acknowledged';
    g.assignedTo = assignedTo.trim();
    return this.grievances.save(g);
  }

  async resolveGrievance(id: string, details: string): Promise<HrGrievance> {
    const g = await this.get(this.grievances, id, 'Grievance');
    if (!['acknowledged', 'in_progress', 'under_investigation'].includes(norm(g.status)))
      throw new BadRequestException(
        `The grievance is ${g.status}; acknowledge it before resolving`,
      );
    if (!details?.trim()) throw new BadRequestException('Describe the resolution');
    g.status = 'resolved';
    g.resolutionDetails = details.trim();
    g.actualResolutionDate = today();
    g.actionTaken = g.actionTaken ?? details.trim();
    return this.grievances.save(g);
  }

  // ------------------------------------------------------- registers, audits

  async completeRegister(id: string, completedOn: string): Promise<ComplianceRegister> {
    const r = await this.get(this.registers, id, 'Register');
    const done = completedOn.slice(0, 10);
    if (done > today())
      throw new BadRequestException('The completion date cannot be in the future');
    const days = FREQUENCY_DAYS[norm(r.frequency)];
    r.lastCompleted = done;
    r.lastUpdated = today();
    r.nextDue = days ? addDays(done, days) : r.nextDue;
    r.status = 'compliant';
    r.totalEntries = (r.totalEntries ?? 0) + 1;
    return this.registers.save(r);
  }

  async completeAudit(id: string, dto: CompleteAuditDto): Promise<ComplianceAudit> {
    const a = await this.get(this.audits, id, 'Audit');
    if (norm(a.status) === 'completed')
      throw new BadRequestException('The audit is already completed');
    if (dto.criticalFindings > dto.findings)
      throw new BadRequestException('Critical findings cannot exceed total findings');
    if (dto.nextAuditDue && dto.nextAuditDue.slice(0, 10) <= today())
      throw new BadRequestException('The next audit must be in the future');
    Object.assign(a, {
      status: 'completed',
      completedDate: today(),
      findings: dto.findings,
      criticalFindings: dto.criticalFindings,
      complianceScore: dto.complianceScore,
      nextAuditDue: dto.nextAuditDue?.slice(0, 10) ?? a.nextAuditDue,
    });
    return this.audits.save(a);
  }

  // ------------------------------------------------------------------ alerts

  async alerts(): Promise<ComplianceAlertRow[]> {
    const out: ComplianceAlertRow[] = [];
    const sev = (d: number): ComplianceAlertRow['severity'] =>
      d < 0 ? 'critical' : d <= 7 ? 'high' : 'medium';
    for (const l of await this.licenses.find({
      where: { status: In(['active', 'expiring', 'expired', 'renewal_in_progress']) },
    })) {
      if (!l.expiryDate) continue;
      const d = daysUntil(String(l.expiryDate));
      if (d > LICENCE_WARNING_DAYS) continue;
      out.push({
        id: `licence:${l.id}`,
        kind: 'licence',
        recordId: l.id,
        severity: sev(d),
        dueDate: String(l.expiryDate).slice(0, 10),
        title: `${l.name} ${d < 0 ? 'expired' : 'expires'}${l.status === 'renewal_in_progress' ? ' (renewal in progress)' : ''}`,
        detail: d < 0 ? `${-d} days ago` : `in ${d} days`,
      });
    }
    for (const r of await this.returns.find({
      where: { status: In(['draft', 'pending', 'overdue']) },
    })) {
      if (!r.dueDate) continue;
      const d = daysUntil(String(r.dueDate));
      if (d > RETURN_WARNING_DAYS) continue;
      out.push({
        id: `return:${r.id}`,
        kind: 'return',
        recordId: r.id,
        subType: r.returnType,
        severity: sev(d),
        dueDate: String(r.dueDate).slice(0, 10),
        title:
          `${r.returnType} return ${r.returnPeriod ?? r.returnMonth ?? ''} ${d < 0 ? 'overdue' : 'due'}`.replace(
            /\s+/g,
            ' ',
          ),
        detail: d < 0 ? `${-d} days late` : `in ${d} days`,
      });
    }
    for (const g of await this.grievances.find({
      where: { status: In(['filed', 'acknowledged', 'in_progress']) },
    })) {
      if (!g.targetResolutionDate) continue;
      const d = daysUntil(String(g.targetResolutionDate));
      if (d > 2) continue;
      out.push({
        id: `grievance:${g.id}`,
        kind: 'grievance',
        recordId: g.id,
        severity: sev(d),
        dueDate: g.targetResolutionDate,
        title: `Grievance ${g.caseNumber ?? ''} ${d < 0 ? 'past its target date' : 'due for resolution'}`,
        detail: `${g.category ?? ''} · ${g.status}`,
      });
    }
    for (const r of await this.registers.find()) {
      if (!r.nextDue) continue;
      const d = daysUntil(String(r.nextDue));
      if (d > 7) continue;
      out.push({
        id: `register:${r.id}`,
        kind: 'register',
        recordId: r.id,
        severity: sev(d),
        dueDate: String(r.nextDue).slice(0, 10),
        title: `${r.registerName ?? r.requirement ?? 'Register'} ${d < 0 ? 'overdue' : 'due'}`,
        detail: d < 0 ? `${-d} days overdue` : `in ${d} days`,
      });
    }
    for (const a of await this.audits.find({ where: { status: 'scheduled' } })) {
      if (!a.scheduledDate) continue;
      const d = daysUntil(String(a.scheduledDate));
      if (d >= 0) continue;
      out.push({
        id: `audit:${a.id}`,
        kind: 'audit',
        recordId: a.id,
        severity: 'high',
        dueDate: String(a.scheduledDate).slice(0, 10),
        title: `Audit ${a.title ?? a.auditId ?? ''} not completed`,
        detail: `scheduled ${-d} days ago`,
      });
    }
    const rank = { critical: 0, high: 1, medium: 2 };
    return out.sort(
      (x, y) =>
        rank[x.severity] - rank[y.severity] || String(x.dueDate).localeCompare(String(y.dueDate)),
    );
  }
}
