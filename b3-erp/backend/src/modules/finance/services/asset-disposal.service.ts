import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { DataSource, In } from 'typeorm';
import { assertNotOwnRecord } from '../../../common/approvals/segregation-of-duties';
import { nextDocumentNumber } from '../../../common/numbering';
import { TenantContext } from '../../../common/tenancy/tenant-context';
import { AssetDisposal, DisposalMethod, DisposalStatus } from '../entities/asset-disposal.entity';
import { AssetStatus, FixedAsset } from '../entities/fixed-asset.entity';

const round2 = (n: number) => Math.round((Number(n) || 0) * 100) / 100;

const FINAL_STATUS: Record<DisposalMethod, AssetStatus> = {
  [DisposalMethod.SALE]: AssetStatus.SOLD,
  [DisposalMethod.TRADE_IN]: AssetStatus.SOLD,
  [DisposalMethod.SCRAP]: AssetStatus.DISPOSED,
  [DisposalMethod.DONATION]: AssetStatus.DISPOSED,
  [DisposalMethod.WRITE_OFF]: AssetStatus.WRITTEN_OFF,
};

export interface DisposalInput {
  assetId: string;
  disposalMethod: DisposalMethod;
  disposalDate: string;
  saleProceeds?: number;
  disposalCost?: number;
  buyer?: string;
  reason: string;
}

/** Fixed-asset disposals: request, approval by another user, completion. */
@Injectable()
export class AssetDisposalService {
  constructor(private readonly dataSource: DataSource) {}

  private actor() {
    return TenantContext.current()?.username ?? 'system';
  }

  list(status?: string) {
    return this.dataSource.getRepository(AssetDisposal).find({
      where: status ? { status: status as DisposalStatus } : {},
      order: { createdAt: 'DESC' },
    });
  }

  async get(id: string) {
    const d = await this.dataSource.getRepository(AssetDisposal).findOne({ where: { id } });
    if (!d) throw new NotFoundException('Disposal not found');
    return d;
  }

  async request(input: DisposalInput) {
    if (!Object.values(DisposalMethod).includes(input.disposalMethod)) {
      throw new BadRequestException('Unknown disposal method');
    }
    if (!input.reason?.trim()) throw new BadRequestException('Give the reason for the disposal');
    if (!input.disposalDate) throw new BadRequestException('Give the disposal date');
    const proceeds = round2(input.saleProceeds ?? 0);
    const cost = round2(input.disposalCost ?? 0);
    if (proceeds < 0 || cost < 0) throw new BadRequestException('Amounts cannot be negative');
    if ([DisposalMethod.DONATION, DisposalMethod.WRITE_OFF].includes(input.disposalMethod) && proceeds > 0) {
      throw new BadRequestException('A donation or write-off has no sale proceeds');
    }
    return this.dataSource.transaction(async (m) => {
      const asset = await m.findOne(FixedAsset, { where: { id: input.assetId }, lock: { mode: 'pessimistic_write' } });
      if (!asset) throw new NotFoundException('Asset not found');
      if (asset.status !== AssetStatus.ACTIVE && asset.status !== AssetStatus.UNDER_MAINTENANCE) {
        throw new BadRequestException(`${asset.assetCode} is ${asset.status.toLowerCase()}`);
      }
      if (asset.acquisitionDate && input.disposalDate < String(asset.acquisitionDate).slice(0, 10)) {
        throw new BadRequestException('The disposal date is before the asset was acquired');
      }
      const open = await m.findOne(AssetDisposal, {
        where: { assetId: asset.id, status: In([DisposalStatus.PENDING, DisposalStatus.APPROVED]) },
      });
      if (open) throw new ConflictException(`Disposal ${open.disposalNumber} for ${asset.assetCode} is already open`);
      const disposalNumber = await nextDocumentNumber(m, AssetDisposal, 'disposalNumber', {
        prefix: `AD-${input.disposalDate.slice(0, 4)}-`,
        width: 5,
      });
      return m.save(
        m.create(AssetDisposal, {
          disposalNumber,
          assetId: asset.id,
          assetCode: asset.assetCode,
          assetName: asset.assetName,
          disposalMethod: input.disposalMethod,
          disposalDate: input.disposalDate,
          saleProceeds: proceeds,
          disposalCost: cost,
          buyer: input.buyer?.trim() || null,
          reason: input.reason.trim(),
          status: DisposalStatus.PENDING,
          requestedBy: this.actor(),
        }),
      );
    });
  }

  async approve(id: string) {
    return this.dataSource.transaction(async (m) => {
      const d = await m.findOne(AssetDisposal, { where: { id }, lock: { mode: 'pessimistic_write' } });
      if (!d) throw new NotFoundException('Disposal not found');
      if (d.status !== DisposalStatus.PENDING) throw new BadRequestException(`Disposal ${d.disposalNumber} is ${d.status}`);
      assertNotOwnRecord({ requestedBy: d.requestedBy });
      await m.update(AssetDisposal, { id }, { status: DisposalStatus.APPROVED, approvedBy: this.actor(), approvedAt: new Date() });
      return m.findOneOrFail(AssetDisposal, { where: { id } });
    });
  }

  async cancel(id: string, notes?: string) {
    return this.dataSource.transaction(async (m) => {
      const d = await m.findOne(AssetDisposal, { where: { id }, lock: { mode: 'pessimistic_write' } });
      if (!d) throw new NotFoundException('Disposal not found');
      if (![DisposalStatus.PENDING, DisposalStatus.APPROVED].includes(d.status)) {
        throw new BadRequestException(`Disposal ${d.disposalNumber} is ${d.status}`);
      }
      await m.update(AssetDisposal, { id }, { status: DisposalStatus.CANCELLED, notes: notes?.trim() || d.notes });
      return m.findOneOrFail(AssetDisposal, { where: { id } });
    });
  }

  /** Takes the asset out of service: gain or loss = proceeds − disposal cost − book value. */
  async complete(id: string) {
    return this.dataSource.transaction(async (m) => {
      const d = await m.findOne(AssetDisposal, { where: { id }, lock: { mode: 'pessimistic_write' } });
      if (!d) throw new NotFoundException('Disposal not found');
      if (d.status !== DisposalStatus.APPROVED) {
        throw new BadRequestException(`Only an approved disposal can be completed (${d.disposalNumber} is ${d.status})`);
      }
      const asset = await m.findOne(FixedAsset, { where: { id: d.assetId }, lock: { mode: 'pessimistic_write' } });
      if (!asset) throw new NotFoundException('Asset not found');
      const cost = round2(Number(asset.acquisitionCost));
      const accumulated = round2(Number(asset.accumulatedDepreciation));
      const bookValue = round2(cost - accumulated);
      const gainLoss = round2(Number(d.saleProceeds) - Number(d.disposalCost) - bookValue);
      await m.update(FixedAsset, { id: asset.id }, {
        status: FINAL_STATUS[d.disposalMethod],
        disposalDate: d.disposalDate as any,
        disposalAmount: Number(d.saleProceeds),
        gainLossOnDisposal: gainLoss,
        disposalReason: d.reason,
        netBookValue: 0,
        nextDepreciationDate: null as any,
      });
      await m.update(AssetDisposal, { id }, {
        status: DisposalStatus.COMPLETED,
        originalCost: cost,
        accumulatedDepreciation: accumulated,
        bookValue,
        gainLoss,
        completedBy: this.actor(),
        completedAt: new Date(),
      });
      return m.findOneOrFail(AssetDisposal, { where: { id } });
    });
  }
}
