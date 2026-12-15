import { Injectable, NotFoundException } from '@nestjs/common';
import { CreateRFPDto } from './dto/create-rfp.dto';
import { UpdateRFPDto } from './dto/update-rfp.dto';
import { RFP, RFPStatus } from './entities/rfp.entity';
import { v4 as uuidv4 } from 'uuid';
import { EventBusService } from '../workflow/services/event-bus.service';
import { DocumentCollection, DocumentStore } from '../../common/persistence/document-store';

@Injectable()
export class RFPService {
  // Stored in app_documents (was a process-memory Map, lost on restart). The
  // mock RFPs that used to be created on every boot are gone.
  private readonly rfps: DocumentCollection<RFP>;

  constructor(
    private readonly eventBus: EventBusService,
    store: DocumentStore,
  ) {
    this.rfps = store.collection<RFP>('sales.rfps');
  }

  async create(createRFPDto: CreateRFPDto): Promise<RFP> {
    const rfpNumber = await this.generateRFPNumber();
    const now = new Date().toISOString();

    const rfp: RFP = {
      id: uuidv4(),
      rfpNumber,
      ...createRFPDto,
      status: createRFPDto.status || RFPStatus.DRAFT,
      currency: createRFPDto.currency || 'USD',
      items: createRFPDto.items.map((item) => ({
        ...item,
        id: uuidv4(),
      })),
      requirements: createRFPDto.requirements?.map((req) => ({
        ...req,
        id: uuidv4(),
      })) || [],
      timeline: createRFPDto.timeline || [],
      attachments: [],
      createdAt: now,
      updatedAt: now,
      updatedBy: createRFPDto.createdBy,
    };

    await this.rfps.insert(rfp);

    // Emit RFP created event
    this.eventBus.emitRFPCreated({
      rfpId: rfp.id,
      rfpNumber: rfp.rfpNumber,
      customerId: rfp.customerId || '',
      customerName: rfp.customerName,
      totalAmount: rfp.estimatedBudget,
      items: rfp.items.map(item => ({
        itemId: item.id,
        itemName: item.itemName,
        quantity: item.quantity,
        unit: item.unit,
      })),
      deliveryDate: rfp.expectedCompletionDate ? new Date(rfp.expectedCompletionDate) : undefined,
      status: rfp.status,
      userId: rfp.createdBy,
    });

    return rfp;
  }

  async findAll(filters?: {
    status?: RFPStatus;
    priority?: string;
    type?: string;
    customerId?: string;
    assignedTo?: string;
    fromDate?: string;
    toDate?: string;
    search?: string;
  }): Promise<RFP[]> {
    let rfps = (await this.rfps.all());

    if (filters) {
      if (filters.status) {
        rfps = rfps.filter((rfp) => rfp.status === filters.status);
      }
      if (filters.priority) {
        rfps = rfps.filter((rfp) => rfp.priority === filters.priority);
      }
      if (filters.type) {
        rfps = rfps.filter((rfp) => rfp.type === filters.type);
      }
      if (filters.customerId) {
        rfps = rfps.filter((rfp) => rfp.customerId === filters.customerId);
      }
      if (filters.assignedTo) {
        rfps = rfps.filter((rfp) => rfp.assignedTo === filters.assignedTo);
      }
      if (filters.fromDate) {
        const fromDate = new Date(filters.fromDate);
        rfps = rfps.filter(
          (rfp) => new Date(rfp.issueDate) >= fromDate,
        );
      }
      if (filters.toDate) {
        const toDate = new Date(filters.toDate);
        rfps = rfps.filter(
          (rfp) => new Date(rfp.issueDate) <= toDate,
        );
      }
      if (filters.search) {
        const searchLower = filters.search.toLowerCase();
        rfps = rfps.filter(
          (rfp) =>
            rfp.title.toLowerCase().includes(searchLower) ||
            rfp.description.toLowerCase().includes(searchLower) ||
            rfp.rfpNumber.toLowerCase().includes(searchLower) ||
            rfp.customerName.toLowerCase().includes(searchLower),
        );
      }
    }

    return rfps.sort(
      (a, b) =>
        new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
    );
  }

  async findOne(id: string): Promise<RFP> {
    const rfp = await this.rfps.get(id);
    if (!rfp) {
      throw new NotFoundException(`RFP with ID ${id} not found`);
    }
    return rfp;
  }

  async findByNumber(rfpNumber: string): Promise<RFP | undefined> {
    return (await this.rfps.all()).find(
      (rfp) => rfp.rfpNumber === rfpNumber,
    );
  }

  async update(id: string, updateRFPDto: UpdateRFPDto): Promise<RFP> {
    const rfp = await this.findOne(id);

    const updatedRFP: RFP = {
      ...rfp,
      ...updateRFPDto,
      id: rfp.id,
      rfpNumber: rfp.rfpNumber,
      createdAt: rfp.createdAt,
      createdBy: rfp.createdBy,
      updatedAt: new Date().toISOString(),
      items: updateRFPDto.items
        ? updateRFPDto.items.map((item: any) => ({
            ...item,
            id: item.id || uuidv4(),
          }))
        : rfp.items,
      requirements: updateRFPDto.requirements
        ? updateRFPDto.requirements.map((req: any) => ({
            ...req,
            id: req.id || uuidv4(),
          }))
        : rfp.requirements,
    };

    await this.rfps.save(updatedRFP);
    return updatedRFP;
  }

  async remove(id: string): Promise<void> {
    await this.findOne(id);
    await this.rfps.remove(id);
  }

  async updateStatus(
    id: string,
    status: RFPStatus,
    updatedBy: string,
    comments?: string,
  ): Promise<RFP> {
    const rfp = await this.findOne(id);
    const updatedRFP: RFP = {
      ...rfp,
      status,
      updatedAt: new Date().toISOString(),
      updatedBy,
      notes: comments ? `${rfp.notes || ''}\n${comments}` : rfp.notes,
    };

    await this.rfps.save(updatedRFP);
    return updatedRFP;
  }

  async addAttachment(id: string, attachment: any, uploadedBy: string): Promise<RFP> {
    const rfp = await this.findOne(id);

    const newAttachment = {
      id: uuidv4(),
      fileName: attachment.fileName,
      fileType: attachment.fileType,
      fileSize: attachment.fileSize,
      fileUrl: attachment.fileUrl,
      uploadedAt: new Date().toISOString(),
      uploadedBy,
    };

    const updatedRFP: RFP = {
      ...rfp,
      attachments: [...rfp.attachments, newAttachment],
      updatedAt: new Date().toISOString(),
      updatedBy: uploadedBy,
    };

    await this.rfps.save(updatedRFP);
    return updatedRFP;
  }

  async removeAttachment(id: string, attachmentId: string, updatedBy: string): Promise<RFP> {
    const rfp = await this.findOne(id);

    const updatedRFP: RFP = {
      ...rfp,
      attachments: rfp.attachments.filter((att) => att.id !== attachmentId),
      updatedAt: new Date().toISOString(),
      updatedBy,
    };

    await this.rfps.save(updatedRFP);
    return updatedRFP;
  }

  async addEvaluation(id: string, evaluation: any): Promise<RFP> {
    const rfp = await this.findOne(id);

    const newEvaluation = {
      ...evaluation,
      evaluationDate: new Date().toISOString(),
    };

    const updatedRFP: RFP = {
      ...rfp,
      evaluations: [...(rfp.evaluations || []), newEvaluation],
      updatedAt: new Date().toISOString(),
      updatedBy: evaluation.evaluatedBy,
    };

    await this.rfps.save(updatedRFP);
    return updatedRFP;
  }

  async approve(id: string, approver: string, comments?: string): Promise<RFP> {
    const rfp = await this.findOne(id);

    const approval = {
      approver,
      action: 'approved' as const,
      date: new Date().toISOString(),
      comments,
    };

    const updatedRFP: RFP = {
      ...rfp,
      status: RFPStatus.APPROVED,
      approvalHistory: [...(rfp.approvalHistory || []), approval],
      updatedAt: new Date().toISOString(),
      updatedBy: approver,
    };

    await this.rfps.save(updatedRFP);

    // Emit RFP approved event - triggers workflow to create sales order
    this.eventBus.emitRFPApproved({
      rfpId: updatedRFP.id,
      rfpNumber: updatedRFP.rfpNumber,
      customerId: updatedRFP.customerId || '',
      customerName: updatedRFP.customerName,
      totalAmount: updatedRFP.estimatedBudget || updatedRFP.proposalValue,
      items: updatedRFP.items.map(item => ({
        itemId: item.id,
        itemName: item.itemName,
        quantity: item.quantity,
        unit: item.unit,
      })),
      deliveryDate: updatedRFP.expectedCompletionDate ? new Date(updatedRFP.expectedCompletionDate) : undefined,
      status: updatedRFP.status,
      userId: approver,
    });

    return updatedRFP;
  }

  async reject(id: string, approver: string, comments: string): Promise<RFP> {
    const rfp = await this.findOne(id);

    const rejection = {
      approver,
      action: 'rejected' as const,
      date: new Date().toISOString(),
      comments,
    };

    const updatedRFP: RFP = {
      ...rfp,
      status: RFPStatus.REJECTED,
      approvalHistory: [...(rfp.approvalHistory || []), rejection],
      updatedAt: new Date().toISOString(),
      updatedBy: approver,
    };

    await this.rfps.save(updatedRFP);
    return updatedRFP;
  }

  async getStatistics(): Promise<any> {
    const rfps = (await this.rfps.all());

    const stats = {
      total: rfps.length,
      byStatus: {} as Record<RFPStatus, number>,
      byPriority: {} as Record<string, number>,
      byType: {} as Record<string, number>,
      totalEstimatedValue: 0,
      totalProposalValue: 0,
      averageWinProbability: 0,
      upcoming: 0,
      overdue: 0,
    };

    // Initialize counters
    Object.values(RFPStatus).forEach((status) => {
      stats.byStatus[status] = 0;
    });

    const now = new Date();
    let totalWinProb = 0;
    let winProbCount = 0;

    rfps.forEach((rfp) => {
      stats.byStatus[rfp.status]++;
      stats.byPriority[rfp.priority] = (stats.byPriority[rfp.priority] || 0) + 1;
      stats.byType[rfp.type] = (stats.byType[rfp.type] || 0) + 1;

      if (rfp.estimatedBudget) {
        stats.totalEstimatedValue += rfp.estimatedBudget;
      }
      if (rfp.proposalValue) {
        stats.totalProposalValue += rfp.proposalValue;
      }

      if (rfp.winProbability !== undefined) {
        totalWinProb += rfp.winProbability;
        winProbCount++;
      }

      const deadline = new Date(rfp.submissionDeadline);
      const daysUntilDeadline = Math.ceil(
        (deadline.getTime() - now.getTime()) / (1000 * 60 * 60 * 24),
      );

      if (
        daysUntilDeadline > 0 &&
        daysUntilDeadline <= 7 &&
        rfp.status !== RFPStatus.APPROVED &&
        rfp.status !== RFPStatus.REJECTED
      ) {
        stats.upcoming++;
      }

      if (
        daysUntilDeadline < 0 &&
        rfp.status !== RFPStatus.APPROVED &&
        rfp.status !== RFPStatus.REJECTED
      ) {
        stats.overdue++;
      }
    });

    if (winProbCount > 0) {
      stats.averageWinProbability = totalWinProb / winProbCount;
    }

    return stats;
  }

  async getDashboard(): Promise<any> {
    const stats = this.getStatistics();
    const rfps = (await this.rfps.all());

    const recentRFPs = rfps
      .sort(
        (a, b) =>
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
      )
      .slice(0, 10);

    const highPriorityRFPs = rfps
      .filter((rfp) => rfp.priority === 'urgent' || rfp.priority === 'high')
      .filter(
        (rfp) =>
          rfp.status !== RFPStatus.APPROVED &&
          rfp.status !== RFPStatus.REJECTED,
      );

    const upcomingDeadlines = rfps
      .filter((rfp) => {
        const deadline = new Date(rfp.submissionDeadline);
        const now = new Date();
        const daysUntil = Math.ceil(
          (deadline.getTime() - now.getTime()) / (1000 * 60 * 60 * 24),
        );
        return (
          daysUntil > 0 &&
          daysUntil <= 14 &&
          rfp.status !== RFPStatus.APPROVED &&
          rfp.status !== RFPStatus.REJECTED
        );
      })
      .sort(
        (a, b) =>
          new Date(a.submissionDeadline).getTime() -
          new Date(b.submissionDeadline).getTime(),
      );

    return {
      statistics: stats,
      recentRFPs,
      highPriorityRFPs,
      upcomingDeadlines,
    };
  }

  private async generateRFPNumber(): Promise<string> {
    const date = new Date();
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const count = await this.rfps.nextNumber();
    return `RFP-${year}${month}-${String(count).padStart(4, '0')}`;
  }
}
