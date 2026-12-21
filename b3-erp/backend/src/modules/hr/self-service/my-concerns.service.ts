import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { nextDocumentNumber } from '../../../common/numbering/document-sequence';
import { TenantContext } from '../../../common/tenancy/tenant-context';
import { GRIEVANCE_SLA_DAYS } from '../compliance/compliance-workflow.service';
import { HrGrievance } from '../entities/hr-grievance.entity';
import { PoshComplaint } from '../entities/posh-complaint.entity';
import { MyGrievanceDto, MyPoshComplaintDto } from './employee-self-service.dto';
import { EmployeeSelfServiceService, SelfUser } from './employee-self-service.service';

const today = () => new Date().toISOString().slice(0, 10);
const addDays = (iso: string, days: number) => {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};

/** What the employee sees of their own grievance: its progress, never HR's working notes. */
export function myGrievanceView(g: HrGrievance) {
  return {
    id: g.id,
    caseNumber: g.caseNumber,
    category: g.category,
    priority: g.priority,
    status: g.status,
    filedDate: g.filedDate,
    targetResolutionDate: g.targetResolutionDate,
    actualResolutionDate: g.actualResolutionDate,
    resolutionDetails: g.resolutionDetails,
    isAnonymous: !!g.isAnonymous,
  };
}

/** What the complainant sees of their POSH complaint: its stage and dates, not the committee's file. */
export function myPoshView(p: PoshComplaint) {
  return {
    id: p.id,
    complaintCode: p.complaintCode,
    subject: p.subject,
    status: p.status,
    filingDate: p.filingDate,
    inquiryStartDate: p.inquiryStartDate,
    inquiryCompletionDate: p.inquiryCompletionDate,
  };
}

/**
 * Grievances and POSH complaints an employee files themselves (hr/me). The
 * registers are confidential HR records; here each employee files in their
 * own name (taken from the sign-in) and follows only their own cases.
 */
@Injectable()
export class MyConcernsService {
  constructor(
    private readonly self: EmployeeSelfServiceService,
    @InjectRepository(HrGrievance) private readonly grievances: Repository<HrGrievance>,
    @InjectRepository(PoshComplaint) private readonly posh: Repository<PoshComplaint>,
  ) {}

  private companyId(): string {
    const companyId = TenantContext.companyId();
    if (!companyId) throw new BadRequestException('No company selected');
    return companyId;
  }

  async list(user: SelfUser) {
    const me = await this.self.me(user);
    const [g, p] = await Promise.all([
      this.grievances.find({
        where: { employeeId: me.id, caseType: 'grievance' },
        order: { createdAt: 'DESC' },
      }),
      this.posh.find({ where: { complainantEmployeeId: me.id }, order: { createdAt: 'DESC' } }),
    ]);
    return { grievances: g.map(myGrievanceView), poshComplaints: p.map(myPoshView) };
  }

  async fileGrievance(user: SelfUser, dto: MyGrievanceDto) {
    const me = await this.self.me(user);
    const companyId = this.companyId();
    const name = me.fullName?.trim() || [me.firstName, me.lastName].filter(Boolean).join(' ');
    const filed = today();
    const caseNumber = await nextDocumentNumber(this.grievances, 'caseNumber', {
      prefix: `GRV-${new Date().getFullYear()}-`,
      width: 5,
    });
    const saved = await this.grievances.save(
      this.grievances.create({
        companyId,
        caseType: 'grievance',
        caseNumber,
        filedDate: filed,
        employeeId: me.id,
        // Anonymous: the register shows "Anonymous"; the name stays in the confidential details for HR.
        employeeName: dto.isAnonymous ? 'Anonymous' : name,
        complainantDetails: dto.isAnonymous ? name : (null as any),
        department: dto.isAnonymous ? (null as any) : (me.department?.name ?? null),
        category: dto.category,
        description: dto.description.trim(),
        priority: dto.priority,
        isAnonymous: !!dto.isAnonymous,
        confidential: !!dto.isAnonymous,
        targetResolutionDate: addDays(filed, GRIEVANCE_SLA_DAYS[dto.priority] ?? 15),
        status: 'filed',
      }),
    );
    return myGrievanceView(saved);
  }

  async filePoshComplaint(user: SelfUser, dto: MyPoshComplaintDto) {
    const me = await this.self.me(user);
    const companyId = this.companyId();
    if (dto.incidentDate && dto.incidentDate.slice(0, 10) > today())
      throw new BadRequestException('The incident date is in the future');
    const complaintCode = await nextDocumentNumber(this.posh, 'complaintCode', {
      prefix: `POSH-${new Date().getFullYear()}-`,
      width: 4,
    });
    const saved = await this.posh.save(
      this.posh.create({
        companyId,
        complaintCode,
        subject: dto.subject.trim(),
        description: dto.description.trim(),
        isAnonymous: false,
        complainantName:
          me.fullName?.trim() || [me.firstName, me.lastName].filter(Boolean).join(' '),
        complainantEmployeeId: me.id,
        complainantDepartment: me.department?.name ?? (null as any),
        respondentName: dto.respondentName?.trim() || (null as any),
        respondentDepartment: dto.respondentDepartment?.trim() || (null as any),
        incidentDate: dto.incidentDate?.slice(0, 10) ?? (null as any),
        filingDate: today(),
        status: 'registered',
      }),
    );
    return myPoshView(saved);
  }
}
