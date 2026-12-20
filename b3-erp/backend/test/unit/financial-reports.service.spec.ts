import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { FinancialReportsService } from '../../src/modules/finance/services/financial-reports.service';
import { Invoice } from '../../src/modules/finance/entities/invoice.entity';
import { createMockRepository } from '../utils/test-setup';

function makeQb(rows: any[]) {
  return {
    leftJoinAndSelect: jest.fn().mockReturnThis(),
    where: jest.fn().mockReturnThis(),
    andWhere: jest.fn().mockReturnThis(),
    getMany: jest.fn().mockResolvedValue(rows),
  } as any;
}

describe('FinancialReportsService', () => {
  let service: FinancialReportsService;
  let invoiceRepo: jest.Mocked<Repository<Invoice>>;

  beforeEach(async () => {
    invoiceRepo = createMockRepository<Invoice>();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        FinancialReportsService,
        { provide: getRepositoryToken(Invoice), useValue: invoiceRepo },
      ],
    }).compile();
    service = module.get(FinancialReportsService);
  });

  describe('getReceivablesAging (aging buckets)', () => {
    it('buckets an open invoice by days overdue and totals the summary', async () => {
      const asOf = '2026-06-30';
      // dueDate 45 days before asOf => bucket days30to60
      const dueDate = new Date('2026-05-16');
      const invoices = [
        {
          partyId: 'p1',
          partyName: 'Cust One',
          partyType: 'Customer',
          balanceAmount: 1000,
          dueDate,
          invoiceNumber: 'INV-1',
          invoiceDate: new Date('2026-04-16'),
          creditDays: 30,
          currency: 'INR',
        },
      ];
      invoiceRepo.createQueryBuilder.mockReturnValue(makeQb(invoices));

      const result = await service.getReceivablesAging({ asOfDate: asOf });

      expect(result.reportType).toBe('Receivables Aging');
      expect(result.data).toHaveLength(1);
      const bucket = result.data[0];
      expect(bucket.days30to60).toBe(1000);
      expect(bucket.current).toBe(0);
      expect(bucket.totalOutstanding).toBe(1000);
      expect(result.summary.total).toBe(1000);
      expect(result.summary.overdue).toBe(1000);
      expect(result.summary.overduePercentage).toBe(100);
      expect(result.summary.partyCount).toBe(1);
    });

    it('places a not-yet-overdue invoice in the current bucket', async () => {
      const asOf = '2026-06-30';
      const invoices = [
        {
          partyId: 'p2',
          partyName: 'Cust Two',
          partyType: 'Customer',
          balanceAmount: 500,
          dueDate: new Date('2026-06-20'), // 10 days => current
          invoiceNumber: 'INV-2',
          invoiceDate: new Date('2026-06-01'),
          creditDays: 30,
          currency: 'INR',
        },
      ];
      invoiceRepo.createQueryBuilder.mockReturnValue(makeQb(invoices));
      const result = await service.getReceivablesAging({ asOfDate: asOf });
      expect(result.data[0].current).toBe(500);
      expect(result.summary.overdue).toBe(0);
      expect(result.summary.overduePercentage).toBe(0);
    });
  });
});
