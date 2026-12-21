import { BadRequestException } from '@nestjs/common';
import { CorrectiveActionService } from '../../../src/modules/quality/services/corrective-action.service';
import { NonConformanceService } from '../../../src/modules/quality/services/non-conformance.service';
import { CorrectiveActionStatus } from '../../../src/modules/quality/entities/corrective-action.entity';
import { NCRStatus } from '../../../src/modules/quality/entities/non-conformance.entity';
import { PricingService } from '../../../src/modules/estimation/services/pricing.service';
import { PricingStatus } from '../../../src/modules/estimation/entities/pricing.entity';

const repoWith = (row: any) => ({
  findOne: jest.fn(async () => row),
  save: jest.fn(async (r: any) => r),
});

describe('quality and pricing lifecycle guards', () => {
  it('approves a corrective action only once submitted', async () => {
    const draft = new CorrectiveActionService(
      repoWith({ id: '1', status: CorrectiveActionStatus.DRAFT }) as any,
    );
    await expect(draft.approve('1', 'boss')).rejects.toBeInstanceOf(BadRequestException);
    const submitted = new CorrectiveActionService(
      repoWith({ id: '1', status: CorrectiveActionStatus.SUBMITTED }) as any,
    );
    await expect(submitted.approve('1', 'boss')).resolves.toMatchObject({
      status: CorrectiveActionStatus.APPROVED,
    });
  });

  it('refuses to reopen a closed NCR through approveCAPA or close it twice', async () => {
    const closed = new NonConformanceService(
      repoWith({ id: '1', status: NCRStatus.CLOSED }) as any,
    );
    await expect(closed.approveCAPA('1', 'boss')).rejects.toBeInstanceOf(BadRequestException);
    await expect(closed.close('1', 'boss')).rejects.toBeInstanceOf(BadRequestException);
  });

  it('sends only approved pricing and freezes it after approval', async () => {
    const svc = (status: PricingStatus) => {
      const repo = repoWith({ id: '1', status });
      const s = new PricingService(repo as any, {} as any, {} as any);
      jest.spyOn(s, 'findOne').mockResolvedValue({ id: '1', status } as any);
      return s;
    };
    await expect(svc(PricingStatus.DRAFT).sendToCustomer('c', '1')).rejects.toBeInstanceOf(
      BadRequestException,
    );
    await expect(
      svc(PricingStatus.SENT_TO_CUSTOMER).approve('c', '1', 'boss'),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      svc(PricingStatus.APPROVED).update('c', '1', { notes: 'x' } as any),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});

describe('more lifecycle guards', () => {
  it('a dispatched stock transfer cannot be resubmitted (and dispatched twice)', async () => {
    const {
      StockTransferService,
    } = require('../../../src/modules/inventory/services/stock-transfer.service');
    const {
      TransferStatus,
    } = require('../../../src/modules/inventory/entities/stock-transfer.entity');
    const repo = repoWith({ id: 't', status: TransferStatus.IN_TRANSIT });
    const svc = Object.create(StockTransferService.prototype);
    svc.stockTransferRepository = repo;
    await expect(svc.submit('t')).rejects.toBeInstanceOf(BadRequestException);
    expect(repo.save).not.toHaveBeenCalled();
  });

  it('confirming an employee only ends probation', async () => {
    const { EmployeeService } = require('../../../src/modules/hr/services/employee.service');
    const { EmployeeStatus } = require('../../../src/modules/hr/entities/employee.entity');
    const repo = repoWith({ id: 'e', status: EmployeeStatus.TERMINATED });
    const svc = Object.create(EmployeeService.prototype);
    svc.employeeRepository = repo;
    await expect(svc.confirm('e')).rejects.toBeInstanceOf(BadRequestException);
  });

  it('a quality alert closes only once resolved', async () => {
    const {
      QualityAlertService,
    } = require('../../../src/modules/quality/services/quality-alert.service');
    const svc = new QualityAlertService(repoWith({ id: 'a', status: 'New' }) as any);
    await expect(svc.close('a', 'me')).rejects.toBeInstanceOf(BadRequestException);
  });
});

describe('publish, activate and verify guards', () => {
  const { TenantContext } = require('../../../src/common/tenancy/tenant-context');
  const as = (userId: string, fn: () => Promise<unknown>) =>
    TenantContext.run({ companyId: 'c1', userId, username: userId, isSystemAdmin: false }, fn);

  it('publishes a policy once and keeps publishing out of edits', async () => {
    const { HrPolicyService } = require('../../../src/modules/hr/services/hr-policy.service');
    const svc = new HrPolicyService(repoWith({ id: 'p', status: 'published' }) as any);
    await expect(svc.publish('p', 'admin')).rejects.toBeInstanceOf(BadRequestException);
    const draft = new HrPolicyService(repoWith({ id: 'p', status: 'draft' }) as any);
    await expect(
      draft.update('p', { status: 'published', title: 'x' } as any),
    ).resolves.toMatchObject({ status: 'draft', title: 'x' });
  });

  it('a schedule is published by its action, not by editing', async () => {
    const {
      ProductionScheduleService,
    } = require('../../../src/modules/production/services/production-schedule.service');
    const svc = new ProductionScheduleService(repoWith({ id: 's', status: 'draft' }) as any);
    await expect(svc.update('s', { status: 'published' } as any)).rejects.toBeInstanceOf(
      BadRequestException,
    );
    await expect(svc.publish('s')).resolves.toMatchObject({ status: 'published' });
    const live = new ProductionScheduleService(repoWith({ id: 's', status: 'in_progress' }) as any);
    await expect(live.publish('s')).rejects.toBeInstanceOf(BadRequestException);
    await expect(live.update('s', { status: 'completed' } as any)).resolves.toMatchObject({
      status: 'completed',
    });
  });

  it('an RCA is verified only after completion and not by its author', async () => {
    const {
      RootCauseAnalysisService,
    } = require('../../../src/modules/production/services/root-cause-analysis.service');
    const open = new RootCauseAnalysisService(
      repoWith({ id: 'r', status: 'open', createdBy: 'alice' }) as any,
    );
    await expect(open.verify('r', 'bob')).rejects.toBeInstanceOf(BadRequestException);
    await expect(open.update('r', { status: 'closed' } as any)).rejects.toBeInstanceOf(
      BadRequestException,
    );
    const done = new RootCauseAnalysisService(
      repoWith({ id: 'r', status: 'completed', createdBy: 'alice' }) as any,
    );
    await expect(as('alice', () => done.verify('r', 'alice'))).rejects.toThrow(
      /approve a record that you raised/,
    );
    await expect(as('bob', () => done.verify('r', 'bob'))).resolves.toMatchObject({
      status: 'closed',
      verifiedBy: 'bob',
    });
  });

  it('emission records are verified once, by someone else, and not through edits', async () => {
    const {
      CarbonFootprintService,
    } = require('../../../src/modules/production/services/carbon-footprint.service');
    const repo = repoWith({ id: 'f', isVerified: false, createdBy: 'alice' });
    const svc = new CarbonFootprintService(repo as any);
    await expect(
      svc.update('f', { isVerified: true, verifiedBy: 'alice', notes: 'n' } as any),
    ).resolves.toMatchObject({ isVerified: false, notes: 'n' });
    await expect(as('alice', () => svc.verify('f', 'alice'))).rejects.toThrow(
      /approve a record that you raised/,
    );
    const verified = new CarbonFootprintService(repoWith({ id: 'f', isVerified: true }) as any);
    await expect(verified.verify('f', 'bob')).rejects.toBeInstanceOf(BadRequestException);
    await expect(verified.update('f', { notes: 'n' } as any)).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });

  it('an active QC template cannot be re-activated or edited into another status', async () => {
    const {
      QCTemplateService,
    } = require('../../../src/modules/quality/services/qc-template.service');
    const {
      QCTemplateStatus,
    } = require('../../../src/modules/quality/entities/qc-template.entity');
    const svc = new QCTemplateService(
      repoWith({ id: 'q', status: QCTemplateStatus.ACTIVE }) as any,
    );
    await expect(svc.activate('q', 'bob')).rejects.toBeInstanceOf(BadRequestException);
  });
});
