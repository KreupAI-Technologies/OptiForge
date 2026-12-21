import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { Prisma } from '@prisma/client';
import { DataSource } from 'typeorm';
import { nextDocumentNumberPrisma } from '../../../common/numbering/document-sequence';
import { TenantContext } from '../../../common/tenancy/tenant-context';
import { PrismaService } from '../../prisma/prisma.service';
import { Employee, EmployeeStatus } from '../entities/employee.entity';

const actor = () => TenantContext.current()?.username ?? 'system';
const companyId = () => TenantContext.current()?.companyId ?? '';

export const ONBOARDING_STAGES = ['pre_joining', 'joining', 'orientation'] as const;
export type OnboardingStage = (typeof ONBOARDING_STAGES)[number];

type Flag =
  | 'offerAccepted'
  | 'documentsCollected'
  | 'bgvCompleted'
  | 'medicalCompleted'
  | 'firstDayCompleted'
  | 'idCardGenerated'
  | 'systemAccessGranted'
  | 'welcomeKitProvided'
  | 'hrInductionDone'
  | 'deptInductionDone'
  | 'trainingScheduled'
  | 'policiesAcknowledged';

/** Outcomes an item needs before it counts as done; the first ones are positive. */
const OUTCOMES: Partial<Record<Flag, { ok: string[]; bad: string[] }>> = {
  bgvCompleted: { ok: ['clear'], bad: ['discrepancy', 'unable_to_verify'] },
  medicalCompleted: { ok: ['fit', 'fit_with_conditions'], bad: ['unfit'] },
};

/** The checklist every joiner starts with; each step sets its flag on the process. */
export const STANDARD_STEPS: Array<{ key: Flag; category: OnboardingStage; itemName: string }> = [
  { key: 'offerAccepted', category: 'pre_joining', itemName: 'Offer accepted' },
  {
    key: 'documentsCollected',
    category: 'pre_joining',
    itemName: 'Joining documents collected and verified',
  },
  { key: 'bgvCompleted', category: 'pre_joining', itemName: 'Background verification' },
  { key: 'medicalCompleted', category: 'pre_joining', itemName: 'Pre-employment medical' },
  {
    key: 'firstDayCompleted',
    category: 'joining',
    itemName: 'First day setup: workstation, laptop, buddy',
  },
  { key: 'idCardGenerated', category: 'joining', itemName: 'ID card issued' },
  { key: 'systemAccessGranted', category: 'joining', itemName: 'System access: email and ERP' },
  { key: 'welcomeKitProvided', category: 'joining', itemName: 'Welcome kit handed over' },
  { key: 'hrInductionDone', category: 'orientation', itemName: 'HR induction' },
  { key: 'deptInductionDone', category: 'orientation', itemName: 'Department induction' },
  { key: 'trainingScheduled', category: 'orientation', itemName: 'Initial training scheduled' },
  {
    key: 'policiesAcknowledged',
    category: 'orientation',
    itemName: 'Company policies acknowledged',
  },
];
const STEP_BY_NAME = new Map(STANDARD_STEPS.map((s) => [s.itemName, s]));

export const STANDARD_DOCUMENTS: Array<{
  documentType: string;
  documentName: string;
  isMandatory: boolean;
}> = [
  { documentType: 'id_proof', documentName: 'Photo ID (PAN / passport)', isMandatory: true },
  { documentType: 'address_proof', documentName: 'Address proof', isMandatory: true },
  { documentType: 'education', documentName: 'Highest education certificate', isMandatory: true },
  {
    documentType: 'experience',
    documentName: 'Previous employer relieving letter',
    isMandatory: false,
  },
  { documentType: 'photo', documentName: 'Passport-size photograph', isMandatory: true },
  { documentType: 'bank', documentName: 'Cancelled cheque / bank details', isMandatory: true },
];

const DONE = ['completed', 'skipped'];

/**
 * New-joiner onboarding: one process per employee with a staged checklist.
 *
 *   pre_joining (offer, documents, background check, medical)
 *     -> joining, once pre-joining is done; joining items need the joining
 *        day recorded
 *     -> orientation -> completed
 *
 * A mandatory item can be skipped only with a reason. The documents step
 * completes itself when every mandatory document is verified; the background
 * check and medical need an outcome, and a negative one puts the process on
 * hold.
 */
@Injectable()
export class JoinerService {
  constructor(
    private readonly prisma: PrismaService,
    @InjectDataSource() private readonly ds: DataSource,
  ) {}

  private include = {
    checklistItems: { where: { isActive: true }, orderBy: { sortOrder: 'asc' as const } },
    documents: { where: { isActive: true }, orderBy: { createdAt: 'asc' as const } },
  };

  async list(filters: { status?: string; stage?: string; search?: string }) {
    const statuses = filters.status?.split(',').filter(Boolean);
    const stages = filters.stage?.split(',').filter(Boolean);
    return this.prisma.onboardingProcess.findMany({
      where: {
        isActive: true,
        ...(statuses?.length ? { status: { in: statuses } } : {}),
        ...(stages?.length ? { currentStage: { in: stages } } : {}),
        ...(filters.search
          ? {
              OR: [
                { candidateName: { contains: filters.search, mode: 'insensitive' } },
                { onboardingNumber: { contains: filters.search, mode: 'insensitive' } },
              ],
            }
          : {}),
      },
      include: this.include,
      orderBy: { expectedJoiningDate: 'asc' },
    });
  }

  async get(id: string) {
    const p = await this.prisma.onboardingProcess.findFirst({
      where: { id, isActive: true },
      include: this.include,
    });
    if (!p) throw new NotFoundException('Onboarding not found');
    return p;
  }

  /** Start onboarding for an employee (one live process each). */
  async start(input: {
    employeeId: string;
    expectedJoiningDate?: string;
    offerAccepted?: boolean;
    notes?: string;
  }) {
    const e = await this.ds.getRepository(Employee).findOne({ where: { id: input.employeeId } });
    if (!e) throw new NotFoundException('Employee not found');
    if (
      [EmployeeStatus.RESIGNED, EmployeeStatus.TERMINATED, EmployeeStatus.RETIRED].includes(
        e.status,
      )
    ) {
      throw new BadRequestException(`${e.fullName ?? e.employeeCode} is ${e.status}`);
    }
    const live = await this.prisma.onboardingProcess.findFirst({
      where: {
        employeeId: e.id,
        isActive: true,
        status: { in: ['pending', 'in_progress', 'on_hold'] },
      },
    });
    if (live)
      throw new ConflictException(
        `${e.fullName ?? e.employeeCode} is already being onboarded (${live.onboardingNumber})`,
      );
    const joining =
      input.expectedJoiningDate ?? (e.joiningDate ? String(e.joiningDate).slice(0, 10) : null);
    if (!joining) throw new BadRequestException('Give the expected joining date');
    const onboardingNumber = await nextDocumentNumberPrisma(
      this.prisma,
      'OnboardingProcess',
      'onboardingNumber',
      {
        prefix: 'ONB-',
        width: 5,
      },
    );
    const created = await this.prisma.$transaction(async (tx) => {
      const p = await tx.onboardingProcess.create({
        data: {
          onboardingNumber,
          employeeId: e.id,
          candidateName: e.fullName ?? `${e.firstName} ${e.lastName}`,
          candidateEmail: e.personalEmail ?? e.companyEmail ?? '',
          candidatePhone: e.mobileNumber,
          departmentId: e.departmentId,
          positionId: e.designationId,
          reportingManagerId: e.reportingManagerId,
          expectedJoiningDate: new Date(`${joining}T00:00:00Z`),
          status: 'in_progress',
          currentStage: 'pre_joining',
          notes: input.notes,
          companyId: companyId(),
        },
      });
      await tx.onboardingChecklistItem.createMany({
        data: STANDARD_STEPS.map((s, n) => ({
          onboardingId: p.id,
          category: s.category,
          itemName: s.itemName,
          sortOrder: n,
          companyId: companyId(),
          ...(s.key === 'offerAccepted' && input.offerAccepted
            ? {
                status: 'completed',
                completedAt: new Date(),
                completedBy: actor(),
                remarks: 'Offer accepted in recruitment',
              }
            : {}),
        })),
      });
      await tx.documentCollection.createMany({
        data: STANDARD_DOCUMENTS.map((d) => ({ ...d, onboardingId: p.id, companyId: companyId() })),
      });
      return p;
    });
    return this.refresh(created.id);
  }

  /** Recompute flags, stage, percentage and status from the checklist. */
  private async refresh(id: string) {
    const p = await this.get(id);
    const items = p.checklistItems;
    const flags: Partial<Record<Flag, boolean>> = {};
    for (const s of STANDARD_STEPS) {
      const it = items.find((i) => i.itemName === s.itemName && i.category === s.category);
      flags[s.key] = !!it && it.status === 'completed';
    }
    const mandatory = items.filter((i) => i.isMandatory);
    const done = mandatory.filter((i) => DONE.includes(i.status)).length;
    const stageDone = (st: OnboardingStage) =>
      mandatory.filter((i) => i.category === st).every((i) => DONE.includes(i.status));
    let stage: OnboardingStage = 'pre_joining';
    if (stageDone('pre_joining')) stage = 'joining';
    if (stage === 'joining' && p.actualJoiningDate && stageDone('joining')) stage = 'orientation';
    const all = stage === 'orientation' && stageDone('orientation');
    const onHold = items.some(
      (i) => i.status === 'in_progress' && i.remarks?.startsWith('On hold:'),
    );
    const status =
      p.status === 'cancelled'
        ? 'cancelled'
        : all
          ? 'completed'
          : onHold
            ? 'on_hold'
            : 'in_progress';
    await this.prisma.onboardingProcess.update({
      where: { id },
      data: {
        ...flags,
        currentStage: stage,
        status,
        completionPercentage: mandatory.length ? Math.round((done / mandatory.length) * 100) : 0,
      },
    });
    return this.get(id);
  }

  private assertOpen(p: { status: string; onboardingNumber: string }) {
    if (['completed', 'cancelled'].includes(p.status)) {
      throw new BadRequestException(`Onboarding ${p.onboardingNumber} is ${p.status}`);
    }
  }

  async updateItem(
    id: string,
    itemId: string,
    input: {
      status: 'completed' | 'pending' | 'skipped';
      remarks?: string;
      evidence?: string;
      outcome?: string;
    },
  ) {
    const p = await this.get(id);
    this.assertOpen(p);
    const item = p.checklistItems.find((i) => i.id === itemId);
    if (!item) throw new NotFoundException('Checklist item not found');
    const step = STEP_BY_NAME.get(item.itemName);
    const order = ONBOARDING_STAGES.indexOf(item.category as OnboardingStage);
    if (input.status !== 'pending') {
      if (order > ONBOARDING_STAGES.indexOf(p.currentStage as OnboardingStage)) {
        throw new BadRequestException(`Finish the ${p.currentStage.replace('_', '-')} steps first`);
      }
      if (item.category !== 'pre_joining' && !p.actualJoiningDate) {
        throw new BadRequestException('Record the joining day first');
      }
    }
    if (input.status === 'skipped' && item.isMandatory && !input.remarks?.trim()) {
      throw new BadRequestException('Say why a mandatory step is skipped');
    }
    if (input.status === 'completed' && step?.key === 'documentsCollected') {
      const open = p.documents.filter((d) => d.isMandatory && d.status !== 'verified');
      if (open.length)
        throw new BadRequestException(
          `Verify the documents first: ${open.map((d) => d.documentName).join(', ')}`,
        );
    }
    let status: string = input.status;
    let remarks = input.remarks ?? item.remarks;
    const rule = step && OUTCOMES[step.key];
    if (rule && input.status === 'completed') {
      if (!input.outcome || ![...rule.ok, ...rule.bad].includes(input.outcome)) {
        throw new BadRequestException(
          `Record the outcome: ${[...rule.ok, ...rule.bad].join(', ')}`,
        );
      }
      if (rule.bad.includes(input.outcome)) {
        status = 'in_progress';
        remarks = `On hold: ${input.outcome.replace(/_/g, ' ')}${input.remarks ? ` — ${input.remarks}` : ''}`;
      } else {
        remarks = `${input.outcome.replace(/_/g, ' ')}${input.remarks ? ` — ${input.remarks}` : ''}`;
      }
    }
    await this.prisma.onboardingChecklistItem.update({
      where: { id: itemId },
      data: {
        status,
        remarks,
        evidence: input.evidence ?? item.evidence,
        completedAt: DONE.includes(status) ? new Date() : null,
        completedBy: DONE.includes(status) ? actor() : null,
      },
    });
    return this.refresh(id);
  }

  async addItem(
    id: string,
    input: {
      category: OnboardingStage;
      itemName: string;
      description?: string;
      isMandatory?: boolean;
      dueDate?: string;
    },
  ) {
    const p = await this.get(id);
    this.assertOpen(p);
    if (STEP_BY_NAME.has(input.itemName))
      throw new ConflictException('That step is already on the checklist');
    await this.prisma.onboardingChecklistItem.create({
      data: {
        onboardingId: id,
        category: input.category,
        itemName: input.itemName,
        description: input.description,
        isMandatory: input.isMandatory ?? true,
        dueDate: input.dueDate ? new Date(input.dueDate) : undefined,
        sortOrder: p.checklistItems.length,
        companyId: companyId(),
      },
    });
    return this.refresh(id);
  }

  async addDocument(
    id: string,
    input: { documentType: string; documentName: string; isMandatory?: boolean },
  ) {
    const p = await this.get(id);
    this.assertOpen(p);
    await this.prisma.documentCollection.create({
      data: {
        onboardingId: id,
        ...input,
        isMandatory: input.isMandatory ?? true,
        companyId: companyId(),
      },
    });
    return this.refresh(id);
  }

  /**
   * submit (the joiner's copy received, with its link), verify, or reject with
   * a reason (back to the joiner). Verifying the last mandatory document
   * completes the documents step.
   */
  async updateDocument(
    id: string,
    docId: string,
    input: {
      action: 'submit' | 'verify' | 'reject';
      documentUrl?: string;
      rejectionReason?: string;
    },
  ) {
    const p = await this.get(id);
    this.assertOpen(p);
    const d = p.documents.find((x) => x.id === docId);
    if (!d) throw new NotFoundException('Document not found');
    const from: Record<string, string[]> = {
      submit: ['pending', 'rejected'],
      verify: ['submitted'],
      reject: ['submitted'],
    };
    if (!from[input.action].includes(d.status)) {
      throw new BadRequestException(
        `A ${d.status} document can't be ${input.action === 'submit' ? 'submitted' : `${input.action}ed`}`,
      );
    }
    let data: Prisma.DocumentCollectionUpdateInput;
    if (input.action === 'submit')
      data = {
        status: 'submitted',
        submittedAt: new Date(),
        documentUrl: input.documentUrl ?? d.documentUrl,
        rejectionReason: null,
      };
    else if (input.action === 'verify')
      data = { status: 'verified', verifiedAt: new Date(), verifiedBy: actor() };
    else {
      if (!input.rejectionReason?.trim())
        throw new BadRequestException('Say why the document is rejected');
      data = { status: 'rejected', rejectionReason: input.rejectionReason };
    }
    await this.prisma.documentCollection.update({ where: { id: docId }, data });
    if (input.action === 'verify') {
      const after = await this.prisma.documentCollection.findMany({
        where: { onboardingId: id, isActive: true },
      });
      const step = p.checklistItems.find((i) => i.itemName === STANDARD_STEPS[1].itemName);
      if (
        step &&
        step.status === 'pending' &&
        after.filter((x) => x.isMandatory).every((x) => x.status === 'verified')
      ) {
        await this.prisma.onboardingChecklistItem.update({
          where: { id: step.id },
          data: {
            status: 'completed',
            completedAt: new Date(),
            completedBy: actor(),
            remarks: 'All mandatory documents verified',
          },
        });
      }
    }
    return this.refresh(id);
  }

  /** Record the day the joiner reported; joining steps open from here. */
  async join(id: string, input: { actualJoiningDate?: string }) {
    const p = await this.get(id);
    this.assertOpen(p);
    if (p.currentStage === 'pre_joining')
      throw new BadRequestException('Finish the pre-joining steps first');
    if (p.actualJoiningDate) throw new ConflictException('The joining day is already recorded');
    const day = input.actualJoiningDate ?? new Date().toISOString().slice(0, 10);
    await this.prisma.onboardingProcess.update({
      where: { id },
      data: { actualJoiningDate: new Date(`${day}T00:00:00Z`) },
    });
    await this.ds.getRepository(Employee).update({ id: p.employeeId }, { joiningDate: day as any });
    return this.refresh(id);
  }

  async cancel(id: string, reason: string) {
    const p = await this.get(id);
    this.assertOpen(p);
    await this.prisma.onboardingProcess.update({
      where: { id },
      data: {
        status: 'cancelled',
        notes: [p.notes, `Cancelled: ${reason}`].filter(Boolean).join('\n'),
      },
    });
    return this.get(id);
  }

  async summary() {
    const rows = await this.prisma.onboardingProcess.findMany({ where: { isActive: true } });
    const open = rows.filter((r) => ['in_progress', 'on_hold', 'pending'].includes(r.status));
    const today = new Date();
    const in14 = new Date(Date.now() + 14 * 86_400_000);
    const monthStart = new Date(today.getFullYear(), today.getMonth(), 1);
    return {
      inProgress: open.length,
      preJoining: open.filter((r) => r.currentStage === 'pre_joining').length,
      joining: open.filter((r) => r.currentStage === 'joining').length,
      orientation: open.filter((r) => r.currentStage === 'orientation').length,
      onHold: open.filter((r) => r.status === 'on_hold').length,
      joiningNext14Days: open.filter((r) => !r.actualJoiningDate && r.expectedJoiningDate <= in14)
        .length,
      completedThisMonth: rows.filter((r) => r.status === 'completed' && r.updatedAt >= monthStart)
        .length,
      averageCompletion: open.length
        ? Math.round(open.reduce((s, r) => s + r.completionPercentage, 0) / open.length)
        : 0,
    };
  }
}
