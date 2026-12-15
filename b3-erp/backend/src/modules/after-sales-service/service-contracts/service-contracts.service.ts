import { Injectable } from '@nestjs/common';
import { DocumentCollection, DocumentStore } from '../../../common/persistence/document-store';
import { CreateServiceContractDto } from '../dto/create-service-contract.dto';
import { UpdateServiceContractDto } from '../dto/update-service-contract.dto';
import { ServiceContract, ContractStatus } from '../entities/service-contract.entity';

@Injectable()
export class ServiceContractsService {
  // Stored in app_documents (was a process-memory array, lost on restart).
  private readonly contracts: DocumentCollection<ServiceContract>;

  constructor(store: DocumentStore) {
    this.contracts = store.collection<ServiceContract>('after-sales.service-contracts');
  }

  private async nextIds(): Promise<{ id: string; contractNumber: string }> {
    const seq = await this.contracts.nextNumber();
    return {
      id: `CONTRACT-${String(seq).padStart(6, '0')}`,
      contractNumber: `AMC-${new Date().getFullYear()}-${String(seq).padStart(4, '0')}`,
    };
  }

  async create(createServiceContractDto: CreateServiceContractDto): Promise<ServiceContract> {
    const contract: ServiceContract = {
      ...(await this.nextIds()),
      status: ContractStatus.DRAFT,
      ...createServiceContractDto,
      renewalCount: 0,
      totalBilled: 0,
      totalPaid: 0,
      outstandingAmount: 0,
      renewalNotificationDays: [90, 60, 30],
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    return this.contracts.insert(contract);
  }

  async findAll(filters?: {
    status?: string;
    customerId?: string;
    contractType?: string;
  }): Promise<ServiceContract[]> {
    let filtered = await this.contracts.all();

    if (filters?.status) {
      filtered = filtered.filter((c) => c.status === filters.status);
    }
    if (filters?.customerId) {
      filtered = filtered.filter((c) => c.customerId === filters.customerId);
    }
    if (filters?.contractType) {
      filtered = filtered.filter((c) => c.contractType === filters.contractType);
    }

    return filtered;
  }

  findOne(id: string): Promise<ServiceContract | null> {
    return this.contracts.get(id);
  }

  async update(
    id: string,
    updateServiceContractDto: UpdateServiceContractDto,
  ): Promise<ServiceContract | null> {
    const existing = await this.contracts.get(id);
    if (!existing) return null;

    return this.contracts.save({
      ...existing,
      ...updateServiceContractDto,
      id: existing.id,
      contractType: (updateServiceContractDto.contractType as any) || existing.contractType,
      pricingTier: (updateServiceContractDto.pricingTier as any) || existing.pricingTier,
      updatedAt: new Date(),
    } as ServiceContract);
  }

  async renewContract(
    id: string,
    duration: number,
    startDate: Date,
    updatedBy: string,
  ): Promise<ServiceContract | null> {
    const contract = await this.findOne(id);
    if (!contract) return null;

    // Create new contract for renewal
    const endDate = new Date(startDate);
    endDate.setMonth(endDate.getMonth() + duration);

    const renewedContract: ServiceContract = {
      ...contract,
      ...(await this.nextIds()),
      status: ContractStatus.DRAFT,
      startDate,
      endDate,
      duration,
      parentContractId: id,
      renewalCount: contract.renewalCount + 1,
      totalBilled: 0,
      totalPaid: 0,
      outstandingAmount: 0,
      updatedBy,
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    // Update old contract
    contract.status = ContractStatus.RENEWED;
    contract.renewedToContractId = renewedContract.id;
    contract.updatedBy = updatedBy;
    contract.updatedAt = new Date();

    await this.contracts.save(contract);
    return this.contracts.insert(renewedContract);
  }

  async activateContract(id: string, updatedBy: string): Promise<ServiceContract | null> {
    const contract = await this.findOne(id);
    if (!contract) return null;

    contract.status = ContractStatus.ACTIVE;
    contract.activationDate = new Date();
    contract.updatedBy = updatedBy;
    contract.updatedAt = new Date();

    return this.contracts.save(contract);
  }

  async suspendContract(
    id: string,
    reason: string,
    updatedBy: string,
  ): Promise<ServiceContract | null> {
    const contract = await this.findOne(id);
    if (!contract) return null;

    contract.status = ContractStatus.SUSPENDED;
    contract.suspensionDate = new Date();
    contract.terminationReason = reason;
    contract.updatedBy = updatedBy;
    contract.updatedAt = new Date();

    return this.contracts.save(contract);
  }

  async terminateContract(
    id: string,
    reason: string,
    updatedBy: string,
  ): Promise<ServiceContract | null> {
    const contract = await this.findOne(id);
    if (!contract) return null;

    contract.status = ContractStatus.TERMINATED;
    contract.terminationDate = new Date();
    contract.terminationReason = reason;
    contract.updatedBy = updatedBy;
    contract.updatedAt = new Date();

    return this.contracts.save(contract);
  }

  async getExpiringContracts(days: number): Promise<ServiceContract[]> {
    const now = new Date();
    const futureDate = new Date();
    futureDate.setDate(futureDate.getDate() + days);

    return (await this.contracts.all()).filter((contract) => {
      const end = new Date(contract.endDate);
      return contract.status === ContractStatus.ACTIVE && end >= now && end <= futureDate;
    });
  }

  async getStatistics() {
    const contracts = await this.contracts.all();
    const total = contracts.length;
    const active = contracts.filter(
      (c) => c.status === ContractStatus.ACTIVE,
    ).length;
    const expiring30Days = (await this.getExpiringContracts(30)).length;
    const totalValue = contracts
      .filter((c) => c.status === ContractStatus.ACTIVE)
      .reduce((sum, c) => sum + c.contractValue, 0);

    return {
      totalContracts: total,
      activeContracts: active,
      expiringIn30Days: expiring30Days,
      totalActiveValue: totalValue,
      renewalRate:
        total > 0
          ? (contracts.filter((c) => c.status === ContractStatus.RENEWED)
            .length /
            total) *
          100
          : 0,
    };
  }

  async remove(id: string): Promise<{ message: string }> {
    if (!(await this.contracts.remove(id))) {
      return { message: 'Contract not found' };
    }
    return { message: 'Contract deleted successfully' };
  }
}
