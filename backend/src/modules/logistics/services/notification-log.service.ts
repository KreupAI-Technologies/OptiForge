import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { IsArray, IsIn, IsOptional, IsString, MaxLength } from 'class-validator';
import { NotificationLog } from '../entities/notification-log.entity';
import { Shipment } from '../entities/shipment.entity';
import { TransportCompany } from '../entities/transport-company.entity';
import { Driver } from '../entities/driver.entity';
import { DeliveryCoordination } from '../entities/delivery-coordination.entity';
import { InstallationTeamAssignment } from '../../project-management/entities/installation-team-assignment.entity';
import { Employee } from '../../hr/entities/employee.entity';
import { EmailService } from '../../notifications/services/email.service';
import { TenantContext } from '../../../common/tenancy/tenant-context';
import {
  DeliveryResult,
  NotifyRecipient,
  deliveryStatus,
  escapeHtml,
  isEmail,
  normalizeRecipients,
} from './notify-recipients';

export class NotifyRequest {
  @IsIn(['transporter', 'site', 'customer', 'other'])
  audience: string;

  /** Only email is delivered; there is no SMS/WhatsApp provider. */
  @IsOptional()
  @IsIn(['email'])
  channel?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  projectId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(50)
  woNumber?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  coordinationId?: string;

  @IsString()
  @MaxLength(200)
  subject: string;

  @IsString()
  @MaxLength(5000)
  message: string;

  @IsArray()
  recipients: Array<Record<string, unknown>>;
}

/**
 * Logistics notifications: suggests who to tell (from the project's
 * shipments, carriers, drivers, installation team and site contact), emails
 * them, and keeps a log with the outcome per recipient.
 */
@Injectable()
export class NotificationLogService {
  private readonly logger = new Logger(NotificationLogService.name);

  constructor(
    @InjectRepository(NotificationLog)
    private readonly repo: Repository<NotificationLog>,
    private readonly email: EmailService,
  ) {}

  /** People who can be told about a project's delivery, from the records. */
  async recipients(
    projectId: string,
    audience: string,
    woNumber?: string,
  ): Promise<NotifyRecipient[]> {
    const em = this.repo.manager;
    const out: NotifyRecipient[] = [];
    const shipments = await em.find(Shipment, {
      where: { projectId },
      select: ['id', 'transportCompanyId', 'driverId'],
      order: { createdAt: 'DESC' },
      take: 50,
    });

    if (audience === 'transporter') {
      const carrierIds = [...new Set(shipments.map((s) => s.transportCompanyId).filter(Boolean))];
      const driverIds = [...new Set(shipments.map((s) => s.driverId).filter(Boolean))];
      const [carriers, drivers] = await Promise.all([
        carrierIds.length ? em.find(TransportCompany, { where: { id: In(carrierIds) } }) : [],
        driverIds.length ? em.find(Driver, { where: { id: In(driverIds) } }) : [],
      ]);
      for (const c of carriers) {
        out.push({
          name: c.companyName,
          role: 'Transporter',
          phone: c.phone || undefined,
          email: c.email || undefined,
          source: 'carrier',
        });
      }
      for (const d of drivers) {
        out.push({
          name: [d.firstName, d.lastName].filter(Boolean).join(' '),
          role: 'Driver',
          phone: d.mobileNumber || undefined,
          email: d.email || undefined,
          source: 'driver',
        });
      }
    }

    if (audience === 'site') {
      const team = await em.find(InstallationTeamAssignment, {
        where: { projectId, isActive: true },
      });
      const ids = team.map((t) => t.installerId).filter(Boolean);
      const employees = ids.length
        ? await em.find(Employee, {
            where: [{ id: In(ids.filter(isUuid)) }, { employeeCode: In(ids) }],
          })
        : [];
      for (const t of team) {
        const e = employees.find((x) => x.id === t.installerId || x.employeeCode === t.installerId);
        out.push({
          name:
            t.installerName || e?.fullName || [e?.firstName, e?.lastName].filter(Boolean).join(' '),
          role: t.role ? `Installation ${t.role}` : 'Installer',
          phone: e?.mobileNumber || undefined,
          email: e?.companyEmail || e?.personalEmail || undefined,
          source: 'installer',
        });
      }
    }

    const coordination = await em.findOne(DeliveryCoordination, {
      where: [{ woNumber: woNumber || projectId }, { woNumber: projectId }],
      order: { createdAt: 'DESC' },
    });
    if (audience === 'site' && coordination?.contactName) {
      out.push({
        name: coordination.contactName,
        role: coordination.contactRole || 'Site contact',
        phone: coordination.contactPhone || undefined,
        email: coordination.contactEmail || undefined,
        source: 'site contact',
      });
    }
    return normalizeRecipients(out);
  }

  /** Emails every recipient with an address and logs the outcome. */
  async notify(req: NotifyRequest): Promise<NotificationLog> {
    const recipients = normalizeRecipients(req.recipients);
    if (!recipients.some((r) => isEmail(r.email))) {
      throw new BadRequestException('Choose at least one recipient with an email address');
    }
    const html = `<p>${escapeHtml(req.message).replace(/\n/g, '<br/>')}</p>`;
    const results: DeliveryResult[] = [];
    for (const r of recipients) {
      if (!r.email) {
        results.push({ ...r, delivered: false, reason: 'No email address' });
        continue;
      }
      const ok = await this.email.sendMail(r.email, req.subject, html, req.message);
      results.push({
        ...r,
        delivered: ok,
        reason: ok ? undefined : 'Mail server refused or unreachable',
      });
    }
    const ctx = TenantContext.current();
    const entity = this.repo.create({
      audience: req.audience,
      channel: 'email',
      projectId: req.projectId,
      woNumber: req.woNumber,
      coordinationId: req.coordinationId,
      subject: req.subject,
      message: req.message,
      recipients: JSON.stringify(results),
      recipientCount: results.filter((r) => r.delivered).length,
      status: deliveryStatus(results),
      createdBy: ctx?.username ?? ctx?.userId,
    });
    const saved = await this.repo.save(entity);
    if (saved.status !== 'sent')
      this.logger.warn(`Logistics notification ${saved.id}: ${saved.status}`);
    return saved;
  }

  async findAll(filters?: {
    audience?: string;
    projectId?: string;
    coordinationId?: string;
  }): Promise<NotificationLog[]> {
    const query = this.repo.createQueryBuilder('log');
    if (filters?.audience) {
      query.andWhere('log.audience = :audience', { audience: filters.audience });
    }
    if (filters?.projectId) {
      query.andWhere('log.projectId = :projectId', {
        projectId: filters.projectId,
      });
    }
    if (filters?.coordinationId) {
      query.andWhere('log.coordinationId = :coordinationId', {
        coordinationId: filters.coordinationId,
      });
    }
    query.orderBy('log.createdAt', 'DESC');
    return query.getMany();
  }
}

function isUuid(v: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
}
