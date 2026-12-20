import { BadRequestException } from '@nestjs/common';
import { CorrectiveActionService } from '../../../src/modules/quality/services/corrective-action.service';
import { NonConformanceService } from '../../../src/modules/quality/services/non-conformance.service';
import { CorrectiveActionStatus } from '../../../src/modules/quality/entities/corrective-action.entity';
import { NCRStatus } from '../../../src/modules/quality/entities/non-conformance.entity';
import { PricingService } from '../../../src/modules/estimation/services/pricing.service';
import { PricingStatus } from '../../../src/modules/estimation/entities/pricing.entity';

const repoWith = (row: any) => ({ findOne: jest.fn(async () => row), save: jest.fn(async (r: any) => r) });

describe('quality and pricing lifecycle guards', () => {
  it('approves a corrective action only once submitted', async () => {
    const draft = new CorrectiveActionService(repoWith({ id: '1', status: CorrectiveActionStatus.DRAFT }) as any);
    await expect(draft.approve('1', 'boss')).rejects.toBeInstanceOf(BadRequestException);
    const submitted = new CorrectiveActionService(repoWith({ id: '1', status: CorrectiveActionStatus.SUBMITTED }) as any);
    await expect(submitted.approve('1', 'boss')).resolves.toMatchObject({ status: CorrectiveActionStatus.APPROVED });
  });

  it('refuses to reopen a closed NCR through approveCAPA or close it twice', async () => {
    const closed = new NonConformanceService(repoWith({ id: '1', status: NCRStatus.CLOSED }) as any);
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
    await expect(svc(PricingStatus.DRAFT).sendToCustomer('c', '1')).rejects.toBeInstanceOf(BadRequestException);
    await expect(svc(PricingStatus.SENT_TO_CUSTOMER).approve('c', '1', 'boss')).rejects.toBeInstanceOf(BadRequestException);
    await expect(svc(PricingStatus.APPROVED).update('c', '1', { notes: 'x' } as any)).rejects.toBeInstanceOf(BadRequestException);
  });
});

describe('more lifecycle guards', () => {
  it('a dispatched stock transfer cannot be resubmitted (and dispatched twice)', async () => {
    const { StockTransferService } = require('../../../src/modules/inventory/services/stock-transfer.service');
    const { TransferStatus } = require('../../../src/modules/inventory/entities/stock-transfer.entity');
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
    const { QualityAlertService } = require('../../../src/modules/quality/services/quality-alert.service');
    const svc = new QualityAlertService(repoWith({ id: 'a', status: 'New' }) as any);
    await expect(svc.close('a', 'me')).rejects.toBeInstanceOf(BadRequestException);
  });
});
