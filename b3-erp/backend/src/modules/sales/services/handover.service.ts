import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
  Optional,
  forwardRef,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { assertNotOwnRecord } from '../../../common/approvals/segregation-of-duties';
import { nextDocumentNumber } from '../../../common/numbering/document-sequence';
import { TenantContext } from '../../../common/tenancy/tenant-context';
import { HandoverStatus as ProjectHandoverStatus } from '../../project/entities/project.entity';
import { ProjectService } from '../../project-management/project.service';
import { Handover, HandoverStatusName } from '../entities/handover.entity';
import { HandoverPackageDocument } from '../entities/handover-package-document.entity';
import { OrderStatus, SalesOrder } from '../entities/order.entity';
import { OrderService } from './order.service';
import { WorkOrderService } from '../../production/services/work-order.service';

const actor = () => TenantContext.current()?.username ?? 'system';
const today = () => new Date().toISOString().slice(0, 10);

/** The package every handover starts with; sales can add more documents. */
export const STANDARD_PACKAGE: Array<{ name: string; type: string }> = [
  { name: 'Signed contract or customer PO', type: 'Commercial' },
  { name: 'Accepted quotation and payment terms', type: 'Commercial' },
  { name: 'Approved BOQ', type: 'Technical' },
  { name: 'Approved layout drawings', type: 'Technical' },
  { name: 'Technical specifications', type: 'Technical' },
  { name: 'Site and client contact details', type: 'Site' },
];

/** Orders that can be handed over: approved and not yet in production. */
const HANDOVER_ORDER: string[] = [OrderStatus.APPROVED];

export interface CreateHandoverInput {
  orderId: string;
  projectName?: string;
  projectManager?: string;
  clientRequestDate?: string;
  notes?: string;
}

export interface AcceptHandoverInput {
  projectManager?: string;
  projectType?: string;
  location?: string;
  startDate: string;
  endDate: string;
  remarks?: string;
}

/**
 * Sales-to-project handover of an approved sales order.
 *
 *   Pending (sales attaches the package) -> Submitted (order: handover pending)
 *   Submitted -> Accepted by the project team, another user than the submitter:
 *     the project is created and the order is handed to production
 *   Submitted -> Rejected with a reason (order back to approved), then
 *     reworked and submitted again.
 *
 * Status changes update only from the expected status, so two people acting
 * on the same handover can't both succeed.
 */
@Injectable()
export class HandoverService {
  constructor(
    @InjectRepository(Handover)
    private readonly repo: Repository<Handover>,
    @InjectRepository(HandoverPackageDocument)
    private readonly docs: Repository<HandoverPackageDocument>,
    private readonly orders: OrderService,
    @Optional()
    @Inject(forwardRef(() => ProjectService))
    private readonly projects?: ProjectService,
    @Optional()
    @Inject(forwardRef(() => WorkOrderService))
    private readonly workOrders?: WorkOrderService,
  ) {}

  async findAll(filters?: { status?: string }): Promise<Handover[]> {
    const statuses = (filters?.status ?? '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    return this.repo.find({
      where: statuses.length ? { status: In(statuses) } : {},
      order: { createdAt: 'DESC' },
    });
  }

  async findOne(id: string): Promise<Handover> {
    const row = await this.repo.findOne({ where: { id } });
    if (!row) throw new NotFoundException(`Handover ${id} not found`);
    return row;
  }

  /** Approved orders that have no handover yet. */
  async eligibleOrders(): Promise<SalesOrder[]> {
    const [approved, taken] = await Promise.all([
      this.orders.findAll({ status: OrderStatus.APPROVED }),
      this.repo.find({ select: { orderId: true } as any }),
    ]);
    const used = new Set(taken.map((h) => h.orderId).filter(Boolean));
    return approved.filter((o) => !used.has(o.id));
  }

  async create(input: CreateHandoverInput): Promise<Handover> {
    if (!input?.orderId) throw new BadRequestException('Choose the sales order to hand over');
    const order = await this.orders.findOne(input.orderId);
    if (!HANDOVER_ORDER.includes(order.status)) {
      throw new BadRequestException(
        `Only an approved order can be handed over (order ${order.orderNumber} is ${order.status})`,
      );
    }
    if (await this.repo.findOne({ where: { orderId: order.id } })) {
      throw new ConflictException(`Order ${order.orderNumber} already has a handover`);
    }
    const handoverNumber = await nextDocumentNumber(this.repo, 'handoverNumber', {
      prefix: `HO-${new Date().getFullYear()}-`,
      width: 4,
    });
    const saved = await this.repo.save(
      this.repo.create({
        handoverNumber,
        orderId: order.id,
        orderNumber: order.orderNumber,
        projectName: input.projectName?.trim() || `${order.customerName} — ${order.orderNumber}`,
        customer: order.customerName,
        salesPerson: order.salesPersonName || undefined,
        projectManager: input.projectManager?.trim() || undefined,
        clientRequestDate: (input.clientRequestDate ||
          order.requestedDeliveryDate ||
          undefined) as any,
        contractValue: Number(order.totalAmount) || 0,
        notes: input.notes?.trim() || undefined,
        status: 'Pending',
        createdBy: actor(),
      }),
    );
    await this.docs.save(
      STANDARD_PACKAGE.map((d, i) =>
        this.docs.create({
          handoverId: saved.id,
          projectName: saved.projectName,
          customer: saved.customer,
          name: d.name,
          type: d.type,
          status: 'Missing',
          required: true,
          sortOrder: i + 1,
        }),
      ),
    );
    return this.refreshCounts(saved.id);
  }

  /** Edits the header while sales still owns the handover. */
  async update(
    id: string,
    data: {
      projectName?: string;
      projectManager?: string;
      clientRequestDate?: string;
      notes?: string;
    },
  ): Promise<Handover> {
    const row = await this.findOne(id);
    this.assertEditable(row);
    const patch: Partial<Handover> = {};
    if (data.projectName !== undefined) {
      if (!data.projectName.trim())
        throw new BadRequestException('The project name cannot be empty');
      patch.projectName = data.projectName.trim();
    }
    if (data.projectManager !== undefined)
      patch.projectManager = data.projectManager.trim() || (null as any);
    if (data.clientRequestDate !== undefined)
      patch.clientRequestDate = (data.clientRequestDate || null) as any;
    if (data.notes !== undefined) patch.notes = data.notes.trim() || (null as any);
    await this.repo.update({ id }, patch);
    return this.findOne(id);
  }

  async remove(id: string): Promise<{ deleted: boolean }> {
    const row = await this.findOne(id);
    if (row.status !== 'Pending') {
      throw new BadRequestException('Only a handover that has not been submitted can be deleted');
    }
    await this.docs.delete({ handoverId: id });
    await this.repo.delete({ id });
    return { deleted: true };
  }

  // ---------------------------------------------------------------- documents

  async documents(id: string): Promise<HandoverPackageDocument[]> {
    await this.findOne(id);
    return this.docs.find({
      where: { handoverId: id },
      order: { sortOrder: 'ASC', createdAt: 'ASC' },
    });
  }

  async addDocument(
    id: string,
    input: { name: string; type?: string; required?: boolean },
  ): Promise<HandoverPackageDocument> {
    const row = await this.findOne(id);
    this.assertEditable(row);
    if (!input?.name?.trim()) throw new BadRequestException('Name the document');
    const last = await this.docs.findOne({
      where: { handoverId: id },
      order: { sortOrder: 'DESC' },
    });
    const doc = await this.docs.save(
      this.docs.create({
        handoverId: id,
        projectName: row.projectName,
        customer: row.customer,
        name: input.name.trim(),
        type: input.type?.trim() || 'Other',
        status: 'Missing',
        required: input.required !== false,
        sortOrder: (last?.sortOrder ?? 0) + 1,
      }),
    );
    await this.refreshCounts(id);
    return doc;
  }

  /**
   * Marks a document as provided: an uploaded file (attachment id) and/or a
   * note with its content or where it is kept.
   */
  async provideDocument(
    id: string,
    docId: string,
    input: { attachmentId?: string; fileName?: string; content?: string },
  ): Promise<HandoverPackageDocument> {
    const row = await this.findOne(id);
    this.assertEditable(row);
    const doc = await this.doc(id, docId);
    const attachmentId = input?.attachmentId?.trim() || undefined;
    const content = input?.content?.trim() || undefined;
    if (!attachmentId && !content && !doc.attachmentId) {
      throw new BadRequestException('Upload the file or write a note for this document');
    }
    await this.docs.update(
      { id: doc.id },
      {
        status: 'Uploaded',
        attachmentId: attachmentId ?? doc.attachmentId,
        fileName: attachmentId ? input.fileName?.trim() || doc.fileName : doc.fileName,
        content: content ?? doc.content,
        uploadDate: today() as any,
        uploadedBy: actor(),
      },
    );
    await this.refreshCounts(id);
    return this.doc(id, docId);
  }

  /** Clears a document back to missing, or removes an optional one. */
  async clearDocument(id: string, docId: string): Promise<{ removed: boolean }> {
    const row = await this.findOne(id);
    this.assertEditable(row);
    const doc = await this.doc(id, docId);
    if (!doc.required && doc.status === 'Missing') {
      await this.docs.delete({ id: doc.id });
      await this.refreshCounts(id);
      return { removed: true };
    }
    await this.docs.update(
      { id: doc.id },
      {
        status: 'Missing',
        attachmentId: null as any,
        fileName: null as any,
        content: null as any,
        uploadDate: null as any,
        uploadedBy: null as any,
      },
    );
    await this.refreshCounts(id);
    return { removed: false };
  }

  // ---------------------------------------------------------------- workflow

  async submit(id: string): Promise<Handover> {
    const row = await this.findOne(id);
    if (!['Pending', 'Rejected'].includes(row.status)) {
      throw new BadRequestException(
        `This handover is ${row.status}; only a pending or rejected one can be submitted`,
      );
    }
    const missing = (
      await this.docs.find({ where: { handoverId: id, required: true, status: 'Missing' } })
    ).map((d) => d.name);
    if (missing.length) {
      throw new BadRequestException(`Attach the required documents first: ${missing.join(', ')}`);
    }
    if (row.orderId) {
      const order = await this.orders.findOne(row.orderId);
      if (order.status === OrderStatus.APPROVED) {
        await this.orders.createHandoverPackage(order.id, actor());
      } else if (order.status !== OrderStatus.HANDOVER_PENDING) {
        throw new BadRequestException(
          `Order ${order.orderNumber} is ${order.status}; it can no longer be handed over`,
        );
      }
    }
    await this.transition(id, ['Pending', 'Rejected'], 'Submitted', {
      submittedAt: new Date(),
      submittedBy: actor(),
      rejectedAt: null as any,
      rejectedBy: null as any,
      rejectionReason: null as any,
    });
    return this.findOne(id);
  }

  async reject(id: string, reason: string): Promise<Handover> {
    if (!reason?.trim())
      throw new BadRequestException('Say what the package is missing or what must change');
    const row = await this.findOne(id);
    if (row.status !== 'Submitted') {
      throw new BadRequestException(
        `Only a submitted handover can be rejected (this one is ${row.status})`,
      );
    }
    await this.transition(id, ['Submitted'], 'Rejected', {
      rejectedAt: new Date(),
      rejectedBy: actor(),
      rejectionReason: reason.trim(),
    });
    if (row.orderId) {
      const order = await this.orders.findOne(row.orderId);
      if (order.status === OrderStatus.HANDOVER_PENDING) {
        await this.orders.update(order.id, {
          status: OrderStatus.APPROVED,
          updatedBy: actor(),
        } as any);
      }
    }
    return this.findOne(id);
  }

  /**
   * The project team accepts the package: the project is created from the
   * order and the order moves to production (handover accepted).
   */
  async accept(id: string, input: AcceptHandoverInput): Promise<Handover> {
    const row = await this.findOne(id);
    if (row.status !== 'Submitted') {
      throw new BadRequestException(
        `Only a submitted handover can be accepted (this one is ${row.status})`,
      );
    }
    assertNotOwnRecord({ submittedBy: row.submittedBy, createdBy: row.createdBy });
    if (!input?.startDate || !input?.endDate) {
      throw new BadRequestException('Give the planned project start and end dates');
    }
    if (input.endDate < input.startDate) {
      throw new BadRequestException('The project cannot end before it starts');
    }
    if (!this.projects) throw new BadRequestException('The projects module is not available');

    // Claim the handover first so a second acceptance fails before anything is created.
    await this.transition(id, ['Submitted'], 'Accepted', {
      approvedAt: new Date(),
      approvedBy: actor(),
      handoverDate: today() as any,
      projectManager: input.projectManager?.trim() || row.projectManager,
    });
    try {
      const order = row.orderId ? await this.orders.findOne(row.orderId) : undefined;
      const project = await this.projects.create({
        projectName: row.projectName,
        projectType: input.projectType?.trim() || 'Installation Project',
        customer: row.customer || order?.customerName || '',
        location: input.location?.trim() || this.siteOf(order) || '',
        salesOrderNumber: row.orderNumber || undefined,
        projectManager: input.projectManager?.trim() || row.projectManager || undefined,
        startDate: input.startDate,
        endDate: input.endDate,
        budget: Number(row.contractValue) || Number(order?.totalAmount) || 0,
        awardDate: order?.orderDate ? String(order.orderDate).slice(0, 10) : undefined,
        clientContactPerson: order?.contactPerson || undefined,
        clientContactEmail: order?.contactEmail || undefined,
      });
      await this.projects.updateHandoverStatus(project.id, ProjectHandoverStatus.APPROVED);
      await this.repo.update({ id }, { projectId: project.id, projectNumber: project.projectCode });
      await this.docs.update(
        { handoverId: id },
        { projectId: project.id, projectNumber: project.projectCode },
      );
      if (order && order.status === OrderStatus.HANDOVER_PENDING) {
        await this.orders.handoverToProduction(
          order.id,
          actor(),
          input.remarks?.trim() || undefined,
          {
            projectId: project.id,
            projectCode: project.projectCode,
          },
        );
      }
    } catch (e) {
      // Give the handover back to the project team rather than leave it accepted with no project.
      await this.repo.update(
        { id, status: 'Accepted' },
        {
          status: 'Submitted',
          approvedAt: null as any,
          approvedBy: null as any,
          handoverDate: null as any,
        },
      );
      throw e;
    }
    return this.findOne(id);
  }

  /**
   * The production work orders of an accepted handover. Accepting creates them
   * (production's SalesHandoverListener); calling this again creates them if
   * that failed and otherwise returns the existing ones, never duplicates.
   */
  async workOrdersFor(id: string) {
    const row = await this.findOne(id);
    if (row.status !== 'Accepted') {
      throw new BadRequestException(
        `This handover is ${row.status}; work orders come from an accepted handover`,
      );
    }
    if (!row.orderId) throw new BadRequestException('This handover has no sales order');
    if (!this.workOrders) throw new BadRequestException('The production module is not available');
    const order = await this.orders.findOne(row.orderId);
    return this.workOrders.createForSalesOrder({
      orderId: order.id,
      orderNumber: order.orderNumber,
      customerId: order.customerId,
      customerName: order.customerName,
      requestedDeliveryDate: order.requestedDeliveryDate,
      items: order.items ?? [],
      projectId: row.projectId || undefined,
      projectCode: row.projectNumber || undefined,
      createdBy: actor(),
    });
  }

  // ---------------------------------------------------------------- helpers

  private siteOf(order?: SalesOrder): string | undefined {
    const a = order?.shippingAddress as any;
    if (!a) return undefined;
    return (
      [a.city, a.state].filter((v) => typeof v === 'string' && v.trim()).join(', ') || undefined
    );
  }

  private assertEditable(row: Handover) {
    if (!['Pending', 'Rejected'].includes(row.status)) {
      throw new BadRequestException(
        `This handover is ${row.status}; the package can only change before it is submitted`,
      );
    }
  }

  private async doc(id: string, docId: string): Promise<HandoverPackageDocument> {
    const doc = await this.docs.findOne({ where: { id: docId, handoverId: id } });
    if (!doc) throw new NotFoundException('Document not found in this handover');
    return doc;
  }

  private async transition(
    id: string,
    from: HandoverStatusName[],
    to: HandoverStatusName,
    patch: Partial<Handover>,
  ): Promise<void> {
    const r = await this.repo.update({ id, status: In(from) }, { ...patch, status: to });
    if (!r.affected) {
      throw new ConflictException(
        'Someone else changed this handover just now; reload and try again',
      );
    }
  }

  private async refreshCounts(id: string): Promise<Handover> {
    const all = await this.docs.find({ where: { handoverId: id } });
    const required = all.filter((d) => d.required);
    const attached = all.filter((d) => d.status === 'Uploaded');
    const requiredDone = required.filter((d) => d.status === 'Uploaded').length;
    await this.repo.update(
      { id },
      {
        documentsAttached: attached.length,
        requiredDocuments: required.length,
        completionPercentage: required.length
          ? Math.round((requiredDone / required.length) * 100)
          : 100,
      },
    );
    return this.findOne(id);
  }
}
