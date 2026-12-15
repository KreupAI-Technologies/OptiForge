import { Injectable } from '@nestjs/common';
import { DocumentCollection, DocumentStore } from '../../../common/persistence/document-store';
import { CreateWarrantyClaimDto } from '../dto/create-warranty-claim.dto';
import { CreateWarrantyDto } from '../dto/create-warranty.dto';
import { UpdateWarrantyDto } from '../dto/update-warranty.dto';
import {
  Warranty,
  WarrantyClaim,
  WarrantyStatus,
  WarrantyClaimStatus as ClaimStatus,
} from '../entities/warranty.entity';

@Injectable()
export class WarrantiesService {
  // Stored in app_documents (were process-memory arrays, lost on restart).
  // The demo claims that used to be seeded here on every boot are gone: they
  // would have shown up as real claims once stored.
  private readonly warranties: DocumentCollection<Warranty>;
  private readonly claims: DocumentCollection<WarrantyClaim>;

  constructor(private readonly store: DocumentStore) {
    this.warranties = store.collection<Warranty>('after-sales.warranties');
    this.claims = store.collection<WarrantyClaim>('after-sales.warranty-claims');
  }

  private async nextWarrantyIds(): Promise<{ id: string; warrantyNumber: string }> {
    const seq = await this.warranties.nextNumber();
    return {
      id: `WARRANTY-${String(seq).padStart(6, '0')}`,
      warrantyNumber: `WRN-${new Date().getFullYear()}-${String(seq).padStart(5, '0')}`,
    };
  }

  async findAllClaims(filters?: {
    status?: string;
    customerId?: string;
    warrantyId?: string;
  }): Promise<WarrantyClaim[]> {
    let result = await this.claims.all();
    if (filters?.status) {
      result = result.filter((c) => c.status === filters.status);
    }
    if (filters?.customerId) {
      result = result.filter((c) => c.customerId === filters.customerId);
    }
    if (filters?.warrantyId) {
      result = result.filter((c) => c.warrantyId === filters.warrantyId);
    }
    return result;
  }

  async create(createWarrantyDto: CreateWarrantyDto): Promise<Warranty> {
    const warranty: Warranty = {
      ...(await this.nextWarrantyIds()),
      status: WarrantyStatus.ACTIVE,
      ...createWarrantyDto,
      totalClaims: 0,
      totalClaimCost: 0,
      extensionOfferSent: false,
      approvedClaims: 0,
      rejectedClaims: 0,
      expiryAlertDays: [90, 60, 30],
      termsAndConditions: 'Standard warranty terms apply.',
      manufacturerWarranty: false,
      createdAt: new Date(),
      updatedAt: new Date(),
    } as Warranty;

    return this.warranties.insert(warranty);
  }

  async findAll(filters?: {
    status?: string;
    customerId?: string;
    warrantyType?: string;
  }): Promise<Warranty[]> {
    let filtered = await this.warranties.all();

    if (filters?.status) {
      filtered = filtered.filter((w) => w.status === filters.status);
    }
    if (filters?.customerId) {
      filtered = filtered.filter((w) => w.customerId === filters.customerId);
    }
    if (filters?.warrantyType) {
      filtered = filtered.filter((w) => w.warrantyType === filters.warrantyType);
    }

    return filtered;
  }

  findOne(id: string): Promise<Warranty | null> {
    return this.warranties.get(id);
  }

  async update(id: string, updateWarrantyDto: UpdateWarrantyDto): Promise<Warranty | null> {
    const existing = await this.warranties.get(id);
    if (!existing) {
      return null;
    }

    const updated = {
      ...existing,
      ...updateWarrantyDto,
      id: existing.id,
      status: (updateWarrantyDto.status as WarrantyStatus) || existing.status,
      updatedAt: new Date(),
    } as Warranty;

    return this.warranties.save(updated);
  }

  async extendWarranty(
    id: string,
    durationMonths: number,
    extensionValue: number,
    updatedBy: string,
  ): Promise<Warranty | null> {
    const warranty = await this.findOne(id);
    if (!warranty) {
      return null;
    }

    const newEndDate = new Date(warranty.endDate);
    newEndDate.setMonth(newEndDate.getMonth() + durationMonths);

    const extendedWarranty: Warranty = {
      ...warranty,
      ...(await this.nextWarrantyIds()),
      status: WarrantyStatus.ACTIVE,
      endDate: newEndDate,
      durationMonths: warranty.durationMonths + durationMonths,
      isExtended: true,
      baseWarrantyId: warranty.isExtended ? warranty.baseWarrantyId : id,
      extendedCost: extensionValue,
      updatedBy,
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    // WarrantyStatus has no EXTENDED; the original stays ACTIVE.
    warranty.status = WarrantyStatus.ACTIVE;
    warranty.updatedBy = updatedBy;
    warranty.updatedAt = new Date();
    return this.store.transaction(async (tx) => {
      const warranties = tx.collection<Warranty>(this.warranties.name);
      await warranties.save(warranty);
      return warranties.insert(extendedWarranty);
    });
  }

  async transferWarranty(
    id: string,
    newCustomerId: string,
    newCustomerName: string,
    transferReason: string,
    transferredBy: string,
  ): Promise<Warranty | null> {
    const warranty = await this.findOne(id);
    if (!warranty) {
      return null;
    }

    warranty.transferredFrom = warranty.customerId;
    warranty.transferredTo = newCustomerId;
    warranty.transferDate = new Date();
    warranty.transferReason = transferReason;

    warranty.customerId = newCustomerId;
    warranty.customerName = newCustomerName;
    warranty.updatedBy = transferredBy;
    warranty.updatedAt = new Date();

    return this.warranties.save(warranty);
  }

  async voidWarranty(id: string, reason: string, updatedBy: string): Promise<Warranty | null> {
    const warranty = await this.findOne(id);
    if (!warranty) {
      return null;
    }

    // The entity has no void reason/date fields; status and updatedBy record it.
    warranty.status = WarrantyStatus.CANCELLED;
    warranty.updatedBy = updatedBy;
    warranty.updatedAt = new Date();

    return this.warranties.save(warranty);
  }

  async getExpiringWarranties(days: number): Promise<Warranty[]> {
    const now = new Date();
    const futureDate = new Date();
    futureDate.setDate(futureDate.getDate() + days);

    return (await this.warranties.all()).filter((warranty) => {
      const end = new Date(warranty.endDate);
      return warranty.status === WarrantyStatus.ACTIVE && end >= now && end <= futureDate;
    });
  }

  async createClaim(
    warrantyId: string,
    createWarrantyClaimDto: CreateWarrantyClaimDto,
  ): Promise<WarrantyClaim | null> {
    const warranty = await this.findOne(warrantyId);
    if (!warranty) {
      return null;
    }

    if (warranty.status !== WarrantyStatus.ACTIVE) {
      throw new Error('Can only create claims for active warranties');
    }

    const seq = await this.claims.nextNumber();
    const claim: WarrantyClaim = {
      ...createWarrantyClaimDto,
      id: `CLAIM-${String(seq).padStart(6, '0')}`,
      claimNumber: `WCL-${new Date().getFullYear()}-${String(seq).padStart(5, '0')}`,
      warrantyId,
      status: ClaimStatus.SUBMITTED,
      approvalDate: undefined,
      createdAt: new Date(),
      updatedAt: new Date(),
      eligibilityChecked: false,
      eligibilityStatus: 'pending',
      approvalRequired: true,
      laborCost: 0,
      partsCost: 0,
      totalCost: 0,
      customerCharge: 0,
      companyBearing: 0,
      oemClaim: false,
    } as WarrantyClaim;

    warranty.totalClaims += 1;
    warranty.updatedAt = new Date();
    // One transaction: the claim and the warranty's claim count land together,
    // and the warranty's version check refuses a count from a stale read.
    await this.store.transaction(async (tx) => {
      await tx.collection<Warranty>(this.warranties.name).save(warranty);
      await tx.collection<WarrantyClaim>(this.claims.name).insert(claim);
    });

    return claim;
  }

  findClaim(claimId: string): Promise<WarrantyClaim | null> {
    return this.claims.get(claimId);
  }

  async approveClaim(
    claimId: string,
    approvedBy: string,
    approvalNotes?: string,
  ): Promise<WarrantyClaim | null> {
    const claim = await this.findClaim(claimId);
    if (!claim) {
      return null;
    }

    claim.status = ClaimStatus.APPROVED;
    claim.approvalDate = new Date();
    claim.approvedBy = approvedBy;
    claim.approvalNotes = approvalNotes;
    claim.updatedAt = new Date();

    return this.claims.save(claim);
  }

  async rejectClaim(
    claimId: string,
    rejectedBy: string,
    rejectionReason: string,
  ): Promise<WarrantyClaim | null> {
    const claim = await this.findClaim(claimId);
    if (!claim) {
      return null;
    }

    claim.status = ClaimStatus.REJECTED;
    claim.rejectionReason = rejectionReason;
    claim.reviewedBy = rejectedBy;
    claim.updatedAt = new Date();

    return this.claims.save(claim);
  }

  async closeClaim(
    claimId: string,
    resolution: string,
    closedBy: string,
    actualCost?: number,
    partsReplaced?: string[],
  ): Promise<WarrantyClaim | null> {
    const claim = await this.findClaim(claimId);
    if (!claim) {
      return null;
    }

    claim.status = ClaimStatus.CLOSED;
    claim.resolutionDate = new Date();
    claim.resolutionNotes = resolution;
    claim.totalCost = actualCost ?? claim.totalCost;
    if (partsReplaced) {
      claim.partsReplaced = partsReplaced.map((name) => ({
        partId: 'unknown',
        partName: name,
        quantity: 1,
        cost: 0,
      }));
    }
    claim.updatedAt = new Date();
    await this.store.transaction(async (tx) => {
      await tx.collection<WarrantyClaim>(this.claims.name).save(claim);
      const warranties = tx.collection<Warranty>(this.warranties.name);
      const warranty = await warranties.get(claim.warrantyId);
      if (warranty && actualCost) {
        warranty.totalClaimCost += actualCost;
        warranty.updatedAt = new Date();
        await warranties.save(warranty);
      }
    });

    return claim;
  }

  async getStatistics() {
    const [warranties, claims, expiring] = await Promise.all([
      this.warranties.all(),
      this.claims.all(),
      this.getExpiringWarranties(30),
    ]);
    const total = warranties.length;
    const active = warranties.filter((w) => w.status === WarrantyStatus.ACTIVE).length;
    const totalClaims = claims.length;
    const pendingClaims = claims.filter((c) => c.status === ClaimStatus.SUBMITTED).length;
    const approvedClaims = claims.filter((c) => c.status === ClaimStatus.APPROVED).length;

    return {
      totalWarranties: total,
      activeWarranties: active,
      expiringIn30Days: expiring.length,
      totalClaims,
      pendingClaims,
      approvedClaims,
      claimApprovalRate: totalClaims > 0 ? (approvedClaims / totalClaims) * 100 : 0,
      averageClaimsPerWarranty: total > 0 ? totalClaims / total : 0,
    };
  }

  async remove(id: string): Promise<{ message: string }> {
    if (!(await this.warranties.remove(id))) {
      return { message: 'Warranty not found' };
    }
    return { message: 'Warranty deleted successfully' };
  }
}
