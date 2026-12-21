import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { NotFoundException } from '@nestjs/common';
import { AssetItemService } from '../../src/modules/hr/services/asset-item.service';
import { AssetItem } from '../../src/modules/hr/entities/asset-item.entity';
import { ExpenseClaimService } from '../../src/modules/hr/services/expense-claim.service';
import { ExpenseClaim } from '../../src/modules/hr/entities/expense-claim.entity';
import { ExpenseCategory } from '../../src/modules/hr/entities/expense-category.entity';
import { ExpenseApprovalRule } from '../../src/modules/hr/entities/expense-approval-rule.entity';
import { DataSource } from 'typeorm';
import { TravelRequestService } from '../../src/modules/hr/services/travel-request.service';
import { TravelRequest } from '../../src/modules/hr/entities/travel-request.entity';
import { createMockRepository } from '../utils/test-setup';

describe('AssetItemService', () => {
  let service: AssetItemService;
  let repo: ReturnType<typeof createMockRepository>;

  beforeEach(async () => {
    repo = createMockRepository<AssetItem>();
    const module: TestingModule = await Test.createTestingModule({
      providers: [AssetItemService, { provide: getRepositoryToken(AssetItem), useValue: repo }],
    }).compile();
    service = module.get(AssetItemService);
  });
  afterEach(() => jest.clearAllMocks());

  it('findAll orders by assetTag and applies assetClass filter', async () => {
    const rows = [{ id: 'a1' }];
    repo.find.mockResolvedValue(rows as any);
    const result = await service.findAll('c1', 'IT-Equipment');
    expect(repo.find).toHaveBeenCalledWith({
      where: { companyId: 'c1', assetClass: 'IT-Equipment' },
      order: { assetTag: 'ASC' },
    });
    expect(result).toEqual(rows);
  });

  it('findAll without assetClass scopes to companyId only', async () => {
    repo.find.mockResolvedValue([] as any);
    await service.findAll('c1');
    expect(repo.find).toHaveBeenCalledWith({
      where: { companyId: 'c1' },
      order: { assetTag: 'ASC' },
    });
  });

  it('findOne throws when missing', async () => {
    repo.findOne.mockResolvedValue(null);
    await expect(service.findOne('x')).rejects.toThrow(NotFoundException);
  });

  it('create saves the constructed entity', async () => {
    const dto = { companyId: 'c1', assetTag: 'AST-1' } as any;
    repo.create.mockReturnValue(dto);
    repo.save.mockResolvedValue(dto);
    const result = await service.create(dto);
    expect(repo.save).toHaveBeenCalledWith(dto);
    expect(result).toBe(dto);
  });
});

describe('ExpenseClaimService', () => {
  let service: ExpenseClaimService;
  let repo: ReturnType<typeof createMockRepository>;

  beforeEach(async () => {
    repo = createMockRepository<ExpenseClaim>();
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ExpenseClaimService,
        { provide: getRepositoryToken(ExpenseClaim), useValue: repo },
        {
          provide: getRepositoryToken(ExpenseCategory),
          useValue: createMockRepository<ExpenseCategory>(),
        },
        {
          provide: getRepositoryToken(ExpenseApprovalRule),
          useValue: createMockRepository<ExpenseApprovalRule>(),
        },
        { provide: DataSource, useValue: {} },
      ],
    }).compile();
    service = module.get(ExpenseClaimService);
  });
  afterEach(() => jest.clearAllMocks());

  it('findAll applies kind + status filters', async () => {
    repo.find.mockResolvedValue([{ id: 'e1' }] as any);
    const result = await service.findAll('c1', {
      kind: 'reimbursement',
      status: 'Pending',
    });
    expect(repo.find).toHaveBeenCalledWith({
      where: { companyId: 'c1', kind: 'reimbursement', status: 'Pending' },
      order: { createdAt: 'DESC' },
    });
    expect(result).toEqual([{ id: 'e1' }]);
  });

  it('update merges a draft but leaves its status to the workflow', async () => {
    const entity: any = { id: 'e1', status: 'draft', employeeName: 'Asha', amount: 100 };
    repo.findOne.mockResolvedValue(entity);
    repo.save.mockImplementation(async (x: any) => x);
    const result = await service.update('e1', { status: 'approved', amount: 250 } as any);
    expect(result.status).toBe('draft');
    expect(result.amount).toBe(250);
  });

  it('update refuses a submitted claim', async () => {
    repo.findOne.mockResolvedValue({
      id: 'e1',
      status: 'pending',
      employeeName: 'Asha',
      amount: 100,
    } as any);
    await expect(service.update('e1', { amount: 5 } as any)).rejects.toThrow(/can't be edited/);
  });

  it('remove throws when missing', async () => {
    repo.findOne.mockResolvedValue(null);
    await expect(service.remove('x')).rejects.toThrow(NotFoundException);
  });
});

describe('TravelRequestService', () => {
  let service: TravelRequestService;
  let repo: ReturnType<typeof createMockRepository>;

  beforeEach(async () => {
    repo = createMockRepository<TravelRequest>();
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        TravelRequestService,
        { provide: getRepositoryToken(TravelRequest), useValue: repo },
      ],
    }).compile();
    service = module.get(TravelRequestService);
  });
  afterEach(() => jest.clearAllMocks());

  it('findAll applies status filter', async () => {
    repo.find.mockResolvedValue([{ id: 'tr1' }] as any);
    const result = await service.findAll('c1', 'Approved');
    expect(repo.find).toHaveBeenCalledWith({
      where: { companyId: 'c1', status: 'Approved' },
      order: { createdAt: 'DESC' },
    });
    expect(result).toEqual([{ id: 'tr1' }]);
  });

  it('findOne throws when missing', async () => {
    repo.findOne.mockResolvedValue(null);
    await expect(service.findOne('x')).rejects.toThrow(NotFoundException);
  });

  it('create submits the request and works out its duration', async () => {
    const dto = {
      companyId: 'c1',
      requestNumber: 'TR-1',
      employeeName: 'Asha',
      toLocation: 'Pune',
      startDate: '2027-01-10',
      endDate: '2027-01-11',
    } as any;
    repo.create.mockImplementation((x: any) => x);
    repo.save.mockImplementation(async (x: any) => x);
    const result = await service.create(dto);
    expect(result).toMatchObject({ status: 'pending', duration: 2, requestNumber: 'TR-1' });
  });

  it('create refuses a trip that ends before it starts', async () => {
    await expect(
      service.create({
        companyId: 'c1',
        employeeName: 'Asha',
        toLocation: 'Pune',
        startDate: '2027-01-10',
        endDate: '2027-01-09',
      } as any),
    ).rejects.toThrow(/before it starts/);
  });
});
