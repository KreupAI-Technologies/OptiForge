import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { nextDocumentNumber } from '../../../common/numbering';
import { SupportHardwareAsset } from '../entities/support-hardware-asset.entity';
import { SupportSoftwareAsset } from '../entities/support-software-asset.entity';
import { SupportAssetMaintenance } from '../entities/support-asset-maintenance.entity';
import { SupportAssetMovement } from '../entities/support-asset-movement.entity';
import {
  CompleteMaintenanceDto,
  CreateMovementDto,
  RenewSoftwareDto,
  RetireAssetDto,
  ScheduleMaintenanceDto,
  SetLicensesDto,
  UpdateMaintenanceDto,
} from '../dto/support-asset.dto';

const OPEN_MAINTENANCE = ['Scheduled', 'In Progress'];
const OPEN_MOVEMENT = ['Pending', 'In Transit'];

/** ISO date (yyyy-mm-dd) of `from` moved on by one period of `frequency`; null for one-time work. */
export function nextDueDate(from: string, frequency: string): string | null {
  const d = new Date(`${from.slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return null;
  const months: Record<string, number> = { Monthly: 1, Quarterly: 3, 'Semi-Annual': 6, Annual: 12 };
  if (frequency === 'Weekly') {
    d.setUTCDate(d.getUTCDate() + 7);
  } else if (months[frequency]) {
    // Stay on the same day of the month, or its last day when shorter (31 Jan -> 28 Feb).
    const day = d.getUTCDate();
    d.setUTCDate(1);
    d.setUTCMonth(d.getUTCMonth() + months[frequency]);
    const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
    d.setUTCDate(Math.min(day, last));
  } else {
    return null;
  }
  return d.toISOString().slice(0, 10);
}

const today = () => new Date().toISOString().slice(0, 10);

/**
 * Lifecycle of support (CMDB) assets: maintenance jobs, movements between
 * places and people, retirement of hardware, licence counts and renewal of
 * software contracts.
 */
@Injectable()
export class SupportAssetLifecycleService {
  constructor(
    @InjectRepository(SupportHardwareAsset)
    private readonly hardware: Repository<SupportHardwareAsset>,
    @InjectRepository(SupportSoftwareAsset)
    private readonly software: Repository<SupportSoftwareAsset>,
    @InjectRepository(SupportAssetMaintenance)
    private readonly maintenance: Repository<SupportAssetMaintenance>,
    @InjectRepository(SupportAssetMovement)
    private readonly movements: Repository<SupportAssetMovement>,
  ) {}

  private async asset(id: string): Promise<SupportHardwareAsset> {
    const a = await this.hardware.findOne({ where: { id } });
    if (!a) throw new NotFoundException(`Asset ${id} not found`);
    return a;
  }

  // ─── Maintenance ─────────────────────────────────────────────────────────

  listMaintenance(assetId?: string): Promise<SupportAssetMaintenance[]> {
    return this.maintenance.find({
      where: assetId ? { assetId } : {},
      order: { dueDate: 'ASC', createdAt: 'DESC' },
    });
  }

  async getMaintenance(id: string): Promise<SupportAssetMaintenance> {
    const m = await this.maintenance.findOne({ where: { id } });
    if (!m) throw new NotFoundException(`Maintenance ${id} not found`);
    return m;
  }

  async scheduleMaintenance(
    dto: ScheduleMaintenanceDto,
    companyId: string,
  ): Promise<SupportAssetMaintenance> {
    const asset = await this.asset(dto.assetId);
    if (['Retired', 'Disposed'].includes(asset.status)) {
      throw new BadRequestException(`Asset ${asset.assetTag} is ${asset.status.toLowerCase()}`);
    }
    const maintenanceNumber = await nextDocumentNumber(this.maintenance, 'maintenanceNumber', {
      companyId,
      format: (n) => `MNT-${new Date().getFullYear()}-${String(n).padStart(4, '0')}`,
    });
    const saved = await this.maintenance.save(
      this.maintenance.create({
        ...dto,
        companyId: asset.companyId ?? companyId,
        maintenanceNumber,
        assetTag: asset.assetTag,
        assetName: asset.name,
        assetCategory: asset.category,
        status: 'Scheduled',
      }),
    );
    await this.setNextService(asset);
    return saved;
  }

  async updateMaintenance(id: string, dto: UpdateMaintenanceDto): Promise<SupportAssetMaintenance> {
    const m = await this.getMaintenance(id);
    if (!OPEN_MAINTENANCE.includes(m.status)) {
      throw new BadRequestException(
        `Maintenance ${m.maintenanceNumber} is ${m.status.toLowerCase()}`,
      );
    }
    Object.assign(m, dto);
    const saved = await this.maintenance.save(m);
    await this.setNextService(await this.asset(m.assetId));
    return saved;
  }

  async startMaintenance(id: string): Promise<SupportAssetMaintenance> {
    const m = await this.getMaintenance(id);
    if (m.status !== 'Scheduled') {
      throw new BadRequestException(
        `Only scheduled work can start (this is ${m.status.toLowerCase()})`,
      );
    }
    const asset = await this.asset(m.assetId);
    m.status = 'In Progress';
    m.startedAt = new Date();
    m.assetPreviousStatus =
      asset.status === 'Under Maintenance' ? m.assetPreviousStatus : asset.status;
    asset.status = 'Under Maintenance';
    await this.hardware.save(asset);
    return this.maintenance.save(m);
  }

  async completeMaintenance(
    id: string,
    dto: CompleteMaintenanceDto,
  ): Promise<SupportAssetMaintenance> {
    const m = await this.getMaintenance(id);
    if (!OPEN_MAINTENANCE.includes(m.status)) {
      throw new BadRequestException(
        `Maintenance ${m.maintenanceNumber} is already ${m.status.toLowerCase()}`,
      );
    }
    const asset = await this.asset(m.assetId);
    const now = new Date();
    m.status = 'Completed';
    m.startedAt = m.startedAt ?? now;
    m.completedAt = now;
    m.actualCost = dto.actualCost ?? m.actualCost ?? m.estimatedCost;
    m.downtimeMinutes =
      dto.downtimeMinutes ??
      Math.max(0, Math.round((now.getTime() - m.startedAt.getTime()) / 60000));
    if (dto.notes) m.notes = m.notes ? `${m.notes}\n${dto.notes}` : dto.notes;
    const saved = await this.maintenance.save(m);

    if (asset.status === 'Under Maintenance') asset.status = m.assetPreviousStatus || 'Active';
    asset.maintenance = {
      lastService: today(),
      nextService: asset.maintenance?.nextService ?? '',
      serviceCount: (asset.maintenance?.serviceCount ?? 0) + 1,
    };
    await this.hardware.save(asset);

    const next = nextDueDate(m.dueDate, m.frequency);
    if (next) {
      await this.scheduleMaintenance(
        {
          assetId: m.assetId,
          maintenanceType: m.maintenanceType,
          priority: m.priority,
          frequency: m.frequency,
          dueDate: next,
          description: m.description ?? undefined,
          estimatedDuration: m.estimatedDuration ?? undefined,
          estimatedCost: m.estimatedCost,
          technician: m.technician ?? undefined,
          team: m.team ?? undefined,
          contactEmail: m.contactEmail ?? undefined,
        },
        m.companyId,
      );
    } else {
      await this.setNextService(await this.asset(m.assetId));
    }
    return saved;
  }

  async cancelMaintenance(id: string, reason?: string): Promise<SupportAssetMaintenance> {
    const m = await this.getMaintenance(id);
    if (!OPEN_MAINTENANCE.includes(m.status)) {
      throw new BadRequestException(
        `Maintenance ${m.maintenanceNumber} is already ${m.status.toLowerCase()}`,
      );
    }
    const asset = await this.asset(m.assetId);
    if (m.status === 'In Progress' && asset.status === 'Under Maintenance') {
      asset.status = m.assetPreviousStatus || 'Active';
      await this.hardware.save(asset);
    }
    m.status = 'Cancelled';
    if (reason) m.notes = m.notes ? `${m.notes}\nCancelled: ${reason}` : `Cancelled: ${reason}`;
    const saved = await this.maintenance.save(m);
    await this.setNextService(await this.asset(m.assetId));
    return saved;
  }

  /** The asset's "next service" is the earliest open maintenance job. */
  private async setNextService(asset: SupportHardwareAsset): Promise<void> {
    const open = await this.maintenance.find({
      where: { assetId: asset.id, status: In(OPEN_MAINTENANCE) },
      order: { dueDate: 'ASC' },
      take: 1,
    });
    asset.maintenance = {
      lastService: asset.maintenance?.lastService ?? '',
      serviceCount: asset.maintenance?.serviceCount ?? 0,
      nextService: open[0]?.dueDate ?? '',
    };
    await this.hardware.save(asset);
  }

  // ─── Movements ───────────────────────────────────────────────────────────

  listMovements(assetId?: string): Promise<SupportAssetMovement[]> {
    return this.movements.find({ where: assetId ? { assetId } : {}, order: { createdAt: 'DESC' } });
  }

  async getMovement(id: string): Promise<SupportAssetMovement> {
    const m = await this.movements.findOne({ where: { id } });
    if (!m) throw new NotFoundException(`Movement ${id} not found`);
    return m;
  }

  async createMovement(dto: CreateMovementDto, companyId: string): Promise<SupportAssetMovement> {
    const asset = await this.asset(dto.assetId);
    if (asset.status === 'Disposed')
      throw new BadRequestException(`Asset ${asset.assetTag} is disposed`);
    const open = await this.movements.count({
      where: { assetId: asset.id, status: In(OPEN_MOVEMENT) },
    });
    if (open)
      throw new BadRequestException(`Asset ${asset.assetTag} already has a movement in progress`);
    const movementNumber = await nextDocumentNumber(this.movements, 'movementNumber', {
      companyId,
      format: (n) => `MOV-${new Date().getFullYear()}-${String(n).padStart(4, '0')}`,
    });
    return this.movements.save(
      this.movements.create({
        ...dto,
        companyId: asset.companyId ?? companyId,
        movementNumber,
        assetTag: asset.assetTag,
        assetName: asset.name,
        status: 'Pending',
        fromPlace: {
          location: asset.location?.building,
          building: asset.location?.building,
          floor: asset.location?.floor,
          room: asset.location?.room,
          person: asset.assignedTo?.name,
          department: asset.assignedTo?.department,
          email: asset.assignedTo?.email,
        },
        scheduledDate: dto.scheduledDate ?? today(),
      }),
    );
  }

  async startMovement(id: string): Promise<SupportAssetMovement> {
    const m = await this.getMovement(id);
    if (m.status !== 'Pending')
      throw new BadRequestException(`Movement ${m.movementNumber} is ${m.status.toLowerCase()}`);
    m.status = 'In Transit';
    m.startedAt = new Date();
    return this.movements.save(m);
  }

  async completeMovement(id: string): Promise<SupportAssetMovement> {
    const m = await this.getMovement(id);
    if (!OPEN_MOVEMENT.includes(m.status)) {
      throw new BadRequestException(
        `Movement ${m.movementNumber} is already ${m.status.toLowerCase()}`,
      );
    }
    const asset = await this.asset(m.assetId);
    const to = m.toPlace ?? {};
    asset.location = {
      building: to.building || to.location || asset.location?.building || '',
      floor: to.floor ?? asset.location?.floor ?? '',
      room: to.room ?? asset.location?.room ?? '',
    };
    switch (m.movementType) {
      case 'Assignment':
      case 'Transfer':
        asset.assignedTo = to.person
          ? { name: to.person, department: to.department ?? '', email: to.email ?? '' }
          : asset.assignedTo;
        if (to.person) asset.status = 'In Use';
        break;
      case 'Return':
      case 'Storage':
        asset.assignedTo = null;
        asset.status = 'In Storage';
        break;
      case 'Disposal':
        asset.assignedTo = null;
        asset.status = 'Disposed';
        break;
    }
    await this.hardware.save(asset);
    m.status = 'Completed';
    m.startedAt = m.startedAt ?? new Date();
    m.completedAt = new Date();
    return this.movements.save(m);
  }

  async cancelMovement(id: string, reason?: string): Promise<SupportAssetMovement> {
    const m = await this.getMovement(id);
    if (!OPEN_MOVEMENT.includes(m.status)) {
      throw new BadRequestException(
        `Movement ${m.movementNumber} is already ${m.status.toLowerCase()}`,
      );
    }
    m.status = 'Cancelled';
    m.cancelledAt = new Date();
    m.cancelReason = reason ?? null;
    return this.movements.save(m);
  }

  // ─── Hardware retirement ─────────────────────────────────────────────────

  async retireHardware(id: string, dto: RetireAssetDto): Promise<SupportHardwareAsset> {
    const asset = await this.asset(id);
    if (
      ['Retired', 'Disposed'].includes(asset.status) &&
      asset.status === (dto.status ?? 'Retired')
    ) {
      throw new BadRequestException(
        `Asset ${asset.assetTag} is already ${asset.status.toLowerCase()}`,
      );
    }
    const open = await this.maintenance.find({
      where: { assetId: id, status: In(OPEN_MAINTENANCE) },
    });
    for (const m of open) {
      m.status = 'Cancelled';
      m.notes = `${m.notes ? `${m.notes}\n` : ''}Cancelled: asset retired`;
    }
    if (open.length) await this.maintenance.save(open);
    const moves = await this.movements.find({ where: { assetId: id, status: In(OPEN_MOVEMENT) } });
    for (const mv of moves) {
      mv.status = 'Cancelled';
      mv.cancelledAt = new Date();
      mv.cancelReason = 'Asset retired';
    }
    if (moves.length) await this.movements.save(moves);

    asset.status = dto.status ?? 'Retired';
    asset.assignedTo = null;
    asset.maintenance = {
      ...(asset.maintenance ?? { lastService: '', serviceCount: 0 }),
      nextService: '',
    };
    asset.lifecycle = {
      ...(asset.lifecycle ?? { age: '', expectedLife: '', remainingLife: '', depreciation: 0 }),
      remainingLife: '0 years',
      retiredOn: today(),
      retirementReason: dto.reason ?? '',
    };
    return this.hardware.save(asset);
  }

  // ─── Software licences and contracts ─────────────────────────────────────

  private async softwareAsset(id: string): Promise<SupportSoftwareAsset> {
    const s = await this.software.findOne({ where: { id } });
    if (!s) throw new NotFoundException(`Software ${id} not found`);
    return s;
  }

  async setLicenses(id: string, dto: SetLicensesDto): Promise<SupportSoftwareAsset> {
    if (dto.used > dto.total)
      throw new BadRequestException('Licences in use cannot exceed the total');
    const s = await this.softwareAsset(id);
    s.licenses = { total: dto.total, used: dto.used, available: dto.total - dto.used };
    if (s.cost)
      s.cost = {
        ...s.cost,
        totalAnnual: Math.round((s.cost.perLicense ?? 0) * dto.total * 100) / 100,
      };
    if (s.compliance) {
      s.compliance = {
        ...s.compliance,
        status: dto.used > dto.total ? 'Non-Compliant' : s.compliance.status,
      };
    }
    return this.software.save(s);
  }

  /** Extends the contract (and support) by `months` from the later of today and the current renewal date. */
  async renewSoftware(id: string, dto: RenewSoftwareDto): Promise<SupportSoftwareAsset> {
    const s = await this.softwareAsset(id);
    const current = s.contract?.renewalDate?.slice(0, 10);
    const base = current && current > today() ? current : today();
    const d = new Date(`${base}T00:00:00Z`);
    d.setUTCMonth(d.getUTCMonth() + dto.months);
    const renewalDate = d.toISOString().slice(0, 10);
    s.contract = {
      ...(s.contract ?? {
        vendor: s.vendor ?? '',
        contactPerson: '',
        contactEmail: '',
        startDate: '',
      }),
      startDate: base,
      renewalDate,
    };
    if (s.support) s.support = { ...s.support, expiryDate: renewalDate };
    if (dto.costPerLicense !== undefined) {
      const total = s.licenses?.total ?? 0;
      s.cost = {
        ...(s.cost ?? { billingCycle: 'Annual', perLicense: 0, totalAnnual: 0 }),
        perLicense: dto.costPerLicense,
        totalAnnual: Math.round(dto.costPerLicense * total * 100) / 100,
      };
    }
    return this.software.save(s);
  }
}
