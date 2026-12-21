import 'reflect-metadata';
import { NCRService } from '../../../src/modules/quality/services/ncr.service';
import { CAPAService } from '../../../src/modules/quality/services/capa.service';
import { InspectionService } from '../../../src/modules/quality/services/inspection.service';
import { ReworkItemService } from '../../../src/modules/quality/services/rework-item.service';
import { NCRStatus, NCRSeverity } from '../../../src/modules/quality/entities/ncr.entity';
import {
  CAPAStatus,
  CAPAType,
  CAPAPriority,
} from '../../../src/modules/quality/entities/capa.entity';
import {
  InspectionStatus,
  InspectionResultEnum,
  InspectionType,
} from '../../../src/modules/quality/entities/inspection.entity';
import { ReworkStatus } from '../../../src/modules/quality/entities/rework-item.entity';
import { TenantContext } from '../../../src/common/tenancy/tenant-context';

/** Minimal in-memory TypeORM repository: enough for these services. */
function memoryRepo<T extends { id?: string }>(rows: T[] = []) {
  let n = 0;
  return {
    rows,
    create: (data: Partial<T>) => ({ ...data }) as T,
    save: async (e: T) => {
      if (!e.id) e.id = `id-${++n}`;
      const i = rows.findIndex((r) => r.id === e.id);
      if (i >= 0) rows[i] = e;
      else rows.push(e);
      return e;
    },
    find: async () => rows,
    findOne: async ({ where }: { where: Partial<T> }) =>
      rows.find((r) => Object.entries(where).every(([k, v]) => (r as any)[k] === v)) ?? null,
    remove: async (e: T) => rows.splice(rows.indexOf(e), 1),
  };
}

const asUser = <T>(fn: () => Promise<T>) =>
  TenantContext.run(
    { companyId: 'c1', userId: 'u1', username: 'qa.lead', isSystemAdmin: false },
    fn,
  );

describe('Quality workflow (GAP-23)', () => {
  describe('NCR', () => {
    const ncr = (status: NCRStatus, extra: Record<string, unknown> = {}) => ({
      id: `n-${Math.random()}`,
      ncrNumber: 'NCR-2026-001',
      title: 'Weld crack',
      source: 'Production',
      severity: NCRSeverity.MAJOR,
      status,
      description: 'Crack on seam',
      reportedBy: 'op',
      reportedDate: '2026-12-01',
      ...extra,
    });

    it('closes an open NCR with the signed-in user and the closure notes', async () => {
      const repo = memoryRepo<any>([ncr(NCRStatus.CONTAINMENT)]);
      const svc = new NCRService(repo as any);
      const out = await asUser(() =>
        svc.close(repo.rows[0].id, { closureNotes: 'Reworked and re-inspected' }),
      );
      expect(out.status).toBe(NCRStatus.CLOSED);
      expect(out.closedBy).toBe('qa.lead');
      expect(out.resolution).toBe('Reworked and re-inspected');
      expect(out.closedDate).toBeTruthy();
      await expect(svc.close(repo.rows[0].id, {})).rejects.toThrow(/already closed/);
    });

    it('assigns a stage and owner but refuses to close through assign', async () => {
      const repo = memoryRepo<any>([ncr(NCRStatus.OPEN)]);
      const svc = new NCRService(repo as any);
      const out = await svc.assign(repo.rows[0].id, {
        status: NCRStatus.ROOT_CAUSE,
        assignedTo: 'Priya',
      });
      expect(out.status).toBe(NCRStatus.ROOT_CAUSE);
      expect(out.assignedTo).toBe('Priya');
      await expect(svc.assign(repo.rows[0].id, { status: NCRStatus.CLOSED })).rejects.toThrow(
        /close or reject/,
      );
    });

    it('rejects only with a reason', async () => {
      const repo = memoryRepo<any>([ncr(NCRStatus.OPEN)]);
      const svc = new NCRService(repo as any);
      await expect(svc.reject(repo.rows[0].id, {})).rejects.toThrow(/reason/);
      const out = await svc.reject(repo.rows[0].id, { reason: 'Raised in error' });
      expect(out.status).toBe(NCRStatus.REJECTED);
    });

    it('counts open, closed and severity for the dashboard', async () => {
      const repo = memoryRepo<any>([
        ncr(NCRStatus.OPEN, { severity: NCRSeverity.CRITICAL }),
        ncr(NCRStatus.ROOT_CAUSE),
        ncr(NCRStatus.CLOSED, { reportedDate: '2026-12-01', closedDate: '2026-12-05' }),
        ncr(NCRStatus.REJECTED),
      ]);
      const stats = await new NCRService(repo as any).statistics();
      expect(stats).toMatchObject({
        total: 4,
        open: 2,
        closed: 1,
        rejected: 1,
        avgResolutionDays: 4,
      });
      expect(stats.bySeverity).toMatchObject({ critical: 1, major: 3 });
    });
  });

  describe('CAPA', () => {
    const create = (svc: CAPAService) =>
      svc.create({
        capaNumber: 'CAPA-2026-001',
        title: 'Fix weld parameters',
        description: 'd',
        problemStatement: 'p',
        rootCauseAnalysis: 'Wrong amperage',
        actionPlan: 'a',
        targetDate: '2026-12-01',
        capaType: CAPAType.CORRECTIVE,
        priority: CAPAPriority.HIGH,
      } as any);

    it('runs the full lifecycle with guarded transitions', async () => {
      const repo = memoryRepo<any>();
      const svc = new CAPAService(repo as any);
      const { id } = await create(svc);
      await expect(svc.start(id)).rejects.toThrow(/only Approved/);
      expect((await asUser(() => svc.initiate(id))).status).toBe(CAPAStatus.SUBMITTED);
      await expect(svc.reject(id, ' ')).rejects.toThrow(/reason/);
      expect((await svc.reject(id, 'Root cause too thin')).status).toBe(CAPAStatus.REJECTED);
      expect((await svc.initiate(id)).status).toBe(CAPAStatus.SUBMITTED);
      const approved = await asUser(() => svc.approve(id));
      expect(approved).toMatchObject({
        status: CAPAStatus.APPROVED,
        approvedBy: 'qa.lead',
        rejectionReason: null,
      });
      expect((await svc.start(id)).status).toBe(CAPAStatus.IN_PROGRESS);
      expect((await svc.submitForVerification(id)).status).toBe(CAPAStatus.PENDING_VERIFICATION);
      // Not effective: back to the owner.
      expect((await svc.verify(id, 'qa', false)).status).toBe(CAPAStatus.IN_PROGRESS);
      await expect(svc.close(id)).rejects.toThrow(/only Verified/);
      await svc.submitForVerification(id);
      expect((await svc.verify(id, 'qa', true)).status).toBe(CAPAStatus.VERIFIED);
      const closed = await svc.close(id);
      expect(closed).toMatchObject({ status: CAPAStatus.CLOSED, progressPercentage: 100 });
    });

    it('reports open, overdue and effectiveness', async () => {
      const repo = memoryRepo<any>();
      const svc = new CAPAService(repo as any);
      const a = await create(svc);
      await create(svc).then((c) => svc.update(c.id, { targetDate: '2027-06-01' } as any));
      repo.rows[0].verifiedAt = new Date();
      repo.rows[0].isEffective = true;
      repo.rows[0].status = CAPAStatus.CLOSED;
      repo.rows[0].closedAt = new Date('2026-12-10');
      repo.rows[0].initiatedAt = new Date('2026-12-01');
      const stats = await svc.statistics(new Date('2026-12-16'));
      expect(a.id).toBeTruthy();
      expect(stats).toMatchObject({
        total: 2,
        open: 1,
        closed: 1,
        overdue: 0,
        effectivenessRate: 100,
        avgCompletionDays: 9,
      });
      repo.rows[1].targetDate = '2026-12-01';
      expect((await svc.statistics(new Date('2026-12-16'))).overdue).toBe(1);
    });
  });

  describe('Inspection', () => {
    const events = { emitInspectionPassed: jest.fn(), emitInspectionFailed: jest.fn() };
    const inspection = (status: InspectionStatus, extra: Record<string, unknown> = {}) => ({
      id: 'i-1',
      inspectionNumber: 'INS-2026-0001',
      inspectionType: InspectionType.FINAL,
      status,
      lotQuantity: 10,
      ...extra,
    });

    it('records a result, completing the inspection for approval', async () => {
      const repo = memoryRepo<any>([inspection(InspectionStatus.SCHEDULED)]);
      const svc = new InspectionService(repo as any, events as any);
      await expect(
        svc.recordResult('i-1', {
          result: InspectionResultEnum.FAILED,
          acceptedQuantity: 8,
          rejectedQuantity: 5,
        }),
      ).rejects.toThrow(/exceeds the lot quantity/);
      const out = await asUser(() =>
        svc.recordResult('i-1', {
          result: InspectionResultEnum.FAILED,
          acceptedQuantity: 8,
          rejectedQuantity: 2,
          majorDefects: 2,
          notes: 'Burrs on edge',
        }),
      );
      expect(out).toMatchObject({
        status: InspectionStatus.COMPLETED,
        result: InspectionResultEnum.FAILED,
        rejectedQuantity: 2,
        totalDefects: 2,
        inspectedByName: 'qa.lead',
        notes: 'Burrs on edge',
      });
      expect(repo.rows[0].rejectionRate).toBe(20);
      await expect(
        svc.recordResult('i-1', { result: InspectionResultEnum.PASSED }),
      ).rejects.toThrow(/no longer/);
      const approved = await asUser(() => svc.approve('i-1', ''));
      expect(approved.approvedBy).toBe('qa.lead');
    });

    it('submits a draft to the schedule', async () => {
      const repo = memoryRepo<any>([inspection(InspectionStatus.DRAFT)]);
      const svc = new InspectionService(repo as any, events as any);
      expect((await svc.submit('i-1')).status).toBe(InspectionStatus.SCHEDULED);
    });

    it('computes pass rate over decided inspections', async () => {
      const repo = memoryRepo<any>([
        inspection(InspectionStatus.APPROVED, {
          id: 'a',
          result: InspectionResultEnum.PASSED,
          totalDefects: 0,
        }),
        inspection(InspectionStatus.REJECTED, {
          id: 'b',
          result: InspectionResultEnum.FAILED,
          totalDefects: 3,
          majorDefects: 3,
        }),
        inspection(InspectionStatus.COMPLETED, { id: 'c', result: InspectionResultEnum.PASSED }),
        inspection(InspectionStatus.SCHEDULED, { id: 'd' }),
      ]);
      const stats = await new InspectionService(repo as any, events as any).statistics();
      expect(stats).toMatchObject({
        totalInspections: 4,
        pending: 1,
        awaitingApproval: 1,
        failRate: 33.3,
        passRate: 66.7,
      });
      expect(stats.defectsByType.major).toBe(3);
    });
  });

  describe('Rework', () => {
    it('counts each trip into rework as an iteration', async () => {
      const repo = memoryRepo<any>([
        { id: 'r1', reworkCode: 'RW-1', status: ReworkStatus.PENDING, iterations: 0 },
      ]);
      const svc = new ReworkItemService(repo as any);
      await svc.update('r1', { status: ReworkStatus.IN_REWORK });
      await svc.update('r1', { status: ReworkStatus.RE_INSPECTION });
      const again = await svc.update('r1', { status: ReworkStatus.IN_REWORK });
      expect(again.iterations).toBe(2);
      expect((await svc.update('r1', { status: ReworkStatus.COMPLETED })).iterations).toBe(2);
    });
  });
});
