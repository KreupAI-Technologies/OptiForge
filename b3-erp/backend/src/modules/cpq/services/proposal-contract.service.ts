import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository, LessThanOrEqual, MoreThanOrEqual } from 'typeorm';
import {
  ContentLibraryItem,
  Contract,
  ContractClause,
  ContractStatus,
  ContractTemplate,
  Proposal,
  ProposalStatus,
  ProposalTemplate,
} from '../entities/proposal-contract.entity';
import { nextDocumentNumber } from '../../../common/numbering';
import { TenantContext } from '../../../common/tenancy/tenant-context';
import { assertNotOwnRecord } from '../../../common/approvals/segregation-of-duties';
import { CPQSettings } from '../entities/cpq-settings.entity';
import { CPQApprovalItem } from '../entities/cpq-approval-item.entity';
import { closeApprovalItems, openApprovalItem } from './approval-inbox';
import { numberFormat } from './cpq-numbering';

const actor = (): string => TenantContext.current()?.username ?? 'system';

@Injectable()
export class ProposalContractService {
  constructor(
    @InjectRepository(Proposal)
    private proposalRepository: Repository<Proposal>,
    @InjectRepository(ProposalTemplate)
    private proposalTemplateRepository: Repository<ProposalTemplate>,
    @InjectRepository(ContentLibraryItem)
    private contentLibraryRepository: Repository<ContentLibraryItem>,
    @InjectRepository(Contract)
    private contractRepository: Repository<Contract>,
    @InjectRepository(ContractTemplate)
    private contractTemplateRepository: Repository<ContractTemplate>,
    @InjectRepository(ContractClause)
    private clauseRepository: Repository<ContractClause>,
    @Optional()
    @InjectRepository(CPQSettings)
    private settingsRepository?: Repository<CPQSettings>,
    @Optional()
    @InjectRepository(CPQApprovalItem)
    private approvalItems?: Repository<CPQApprovalItem>,
  ) {}

  // Proposals
  async createProposal(companyId: string, data: Partial<Proposal>): Promise<Proposal> {
    const proposalNumber = await this.generateProposalNumber(companyId);
    const proposal = this.proposalRepository.create({
      ...data,
      companyId,
      proposalNumber,
      status: ProposalStatus.DRAFT,
      createdBy: TenantContext.current()?.username ?? data.createdBy,
      proposalDate: data.proposalDate || new Date(),
    });
    return this.proposalRepository.save(proposal);
  }

  async findAllProposals(
    companyId: string,
    filters?: {
      status?: ProposalStatus;
      customerId?: string;
      fromDate?: string;
      toDate?: string;
    },
  ): Promise<Proposal[]> {
    const query = this.proposalRepository
      .createQueryBuilder('proposal')
      .where('proposal.companyId = :companyId', { companyId })
      .orderBy('proposal.createdAt', 'DESC');

    if (filters?.status) {
      query.andWhere('proposal.status = :status', { status: filters.status });
    }
    if (filters?.customerId) {
      query.andWhere('proposal.customerId = :customerId', {
        customerId: filters.customerId,
      });
    }
    if (filters?.fromDate) {
      query.andWhere('proposal.proposalDate >= :fromDate', {
        fromDate: filters.fromDate,
      });
    }
    if (filters?.toDate) {
      query.andWhere('proposal.proposalDate <= :toDate', {
        toDate: filters.toDate,
      });
    }

    return query.getMany();
  }

  async findProposalById(companyId: string, id: string): Promise<Proposal> {
    const proposal = await this.proposalRepository.findOne({
      where: { id, companyId },
    });
    if (!proposal) {
      throw new NotFoundException(`Proposal with ID ${id} not found`);
    }
    return proposal;
  }

  async updateProposal(companyId: string, id: string, data: Partial<Proposal>): Promise<Proposal> {
    const proposal = await this.findProposalById(companyId, id);
    if (proposal.status !== ProposalStatus.DRAFT) {
      throw new BadRequestException(
        `Proposal ${proposal.proposalNumber} is ${proposal.status}; only drafts can be edited`,
      );
    }
    const {
      status: _s,
      proposalNumber: _n,
      companyId: _c,
      approvedBy: _a,
      approvedAt: _aa,
      sentAt: _sa,
      sentBy: _sb,
      signedAt: _si,
      signedBy: _sg,
      createdBy: _cb,
      ...editable
    } = data;
    Object.assign(proposal, editable);
    return this.proposalRepository.save(proposal);
  }

  async deleteProposal(companyId: string, id: string): Promise<void> {
    const proposal = await this.findProposalById(companyId, id);
    if (proposal.status !== ProposalStatus.DRAFT) {
      throw new BadRequestException('Only draft proposals can be deleted');
    }
    await this.proposalRepository.remove(proposal);
  }

  // Proposal workflow: Draft -> In Review -> Approved (or back to Draft when
  // turned down) -> Sent -> Viewed -> Accepted | Rejected. Each step is one
  // UPDATE guarded on the expected status; the actor comes from the session.
  async submitProposalForApproval(companyId: string, id: string): Promise<Proposal> {
    const p = await this.findProposalById(companyId, id);
    const moved = await this.moveProposal(
      companyId,
      p,
      [ProposalStatus.DRAFT],
      ProposalStatus.IN_REVIEW,
      'submit',
    );
    await openApprovalItem(this.approvalItems, companyId, {
      category: 'proposal',
      reference: p.proposalNumber,
      recordId: p.id,
      title: p.name,
      customerName: p.customerName,
      value: Number(p.totalValue) || 0,
    });
    return moved;
  }

  async approveProposal(companyId: string, id: string): Promise<Proposal> {
    const p = await this.findProposalById(companyId, id);
    assertNotOwnRecord(p as unknown as Record<string, unknown>);
    const moved = await this.moveProposal(
      companyId,
      p,
      [ProposalStatus.IN_REVIEW],
      ProposalStatus.APPROVED,
      'approve',
      {
        approvedBy: actor(),
        approvedAt: new Date(),
      },
    );
    await closeApprovalItems(
      this.approvalItems,
      companyId,
      ['proposal'],
      p.proposalNumber,
      'approved',
    );
    return moved;
  }

  /** Sends the proposal back to its author as a draft, with the reason. */
  async returnProposal(companyId: string, id: string, reason: string): Promise<Proposal> {
    if (!reason?.trim()) throw new BadRequestException('Give the reason for returning it');
    const p = await this.findProposalById(companyId, id);
    assertNotOwnRecord(p as unknown as Record<string, unknown>);
    const moved = await this.moveProposal(
      companyId,
      p,
      [ProposalStatus.IN_REVIEW],
      ProposalStatus.DRAFT,
      'return',
      {
        customerFeedback: `Returned for changes: ${reason.trim()}`,
      },
    );
    await closeApprovalItems(
      this.approvalItems,
      companyId,
      ['proposal'],
      p.proposalNumber,
      'rejected',
    );
    return moved;
  }

  async sendProposal(companyId: string, id: string): Promise<Proposal> {
    const p = await this.findProposalById(companyId, id);
    const settings = await this.settingsRepository?.findOne({ where: { companyId } });
    const from = settings?.requireProposalApproval
      ? [ProposalStatus.APPROVED]
      : [ProposalStatus.DRAFT, ProposalStatus.APPROVED];
    if (!from.includes(p.status)) {
      throw new BadRequestException(
        p.status === ProposalStatus.DRAFT
          ? `Proposal ${p.proposalNumber} needs approval before it is sent`
          : `Proposal ${p.proposalNumber} is ${p.status}; you cannot send it now`,
      );
    }
    const sentAt = new Date();
    return this.moveProposal(companyId, p, from, ProposalStatus.SENT, 'send', {
      sentAt,
      sentBy: actor(),
      expirationDate:
        p.expirationDate ??
        new Date(sentAt.getTime() + (Number(p.validityDays) || 30) * 86_400_000),
    });
  }

  async recordProposalView(companyId: string, id: string): Promise<void> {
    const p = await this.findProposalById(companyId, id);
    if (![ProposalStatus.SENT, ProposalStatus.VIEWED].includes(p.status)) {
      throw new BadRequestException(`Proposal ${p.proposalNumber} has not been sent`);
    }
    await this.proposalRepository.update(
      { id, companyId, status: In([ProposalStatus.SENT, ProposalStatus.VIEWED]) },
      {
        viewCount: () => '"viewCount" + 1',
        lastViewedAt: new Date(),
        status: ProposalStatus.VIEWED,
      },
    );
  }

  async recordProposalResponse(
    companyId: string,
    id: string,
    accepted: boolean,
    feedback?: string,
  ): Promise<Proposal> {
    if (!accepted && !feedback?.trim())
      throw new BadRequestException('Record why the customer declined');
    const p = await this.findProposalById(companyId, id);
    return this.moveProposal(
      companyId,
      p,
      [ProposalStatus.SENT, ProposalStatus.VIEWED],
      accepted ? ProposalStatus.ACCEPTED : ProposalStatus.REJECTED,
      accepted ? 'accept' : 'decline',
      {
        customerResponseAt: new Date(),
        ...(feedback?.trim() ? { customerFeedback: feedback.trim() } : {}),
      },
    );
  }

  /** The customer signed an accepted (or sent) proposal that requires a signature. */
  async signProposal(companyId: string, id: string, signedBy: string): Promise<Proposal> {
    if (!signedBy?.trim()) throw new BadRequestException('Give who signed');
    const p = await this.findProposalById(companyId, id);
    if (p.signedAt) throw new BadRequestException(`Proposal ${p.proposalNumber} is already signed`);
    return this.moveProposal(
      companyId,
      p,
      [ProposalStatus.SENT, ProposalStatus.VIEWED, ProposalStatus.ACCEPTED],
      ProposalStatus.ACCEPTED,
      'sign',
      {
        signedAt: new Date(),
        signedBy: signedBy.trim(),
        customerResponseAt: p.customerResponseAt ?? new Date(),
      },
    );
  }

  private async moveProposal(
    companyId: string,
    p: Proposal,
    from: ProposalStatus[],
    to: ProposalStatus,
    action: string,
    patch: Partial<Proposal> = {},
  ): Promise<Proposal> {
    if (!from.includes(p.status)) {
      throw new BadRequestException(
        `Proposal ${p.proposalNumber} is ${p.status}; you cannot ${action} it now`,
      );
    }
    const moved = await this.proposalRepository.update({ id: p.id, companyId, status: In(from) }, {
      ...patch,
      status: to,
    } as never);
    if (!moved.affected)
      throw new ConflictException(`Proposal ${p.proposalNumber} changed meanwhile; reload`);
    return this.findProposalById(companyId, p.id);
  }

  // Proposal Templates
  async createProposalTemplate(
    companyId: string,
    data: Partial<ProposalTemplate>,
  ): Promise<ProposalTemplate> {
    if (data.isDefault) {
      await this.proposalTemplateRepository.update(
        { companyId, isDefault: true },
        { isDefault: false },
      );
    }
    const template = this.proposalTemplateRepository.create({
      ...data,
      companyId,
    });
    return this.proposalTemplateRepository.save(template);
  }

  async findAllProposalTemplates(
    companyId: string,
    filters?: { category?: string; isActive?: boolean },
  ): Promise<ProposalTemplate[]> {
    const query = this.proposalTemplateRepository
      .createQueryBuilder('template')
      .where('template.companyId = :companyId', { companyId })
      .orderBy('template.isDefault', 'DESC')
      .addOrderBy('template.name', 'ASC');

    if (filters?.category) {
      query.andWhere('template.category = :category', { category: filters.category });
    }
    if (filters?.isActive !== undefined) {
      query.andWhere('template.isActive = :isActive', { isActive: filters.isActive });
    }

    return query.getMany();
  }

  async updateProposalTemplate(
    companyId: string,
    id: string,
    data: Partial<ProposalTemplate>,
  ): Promise<ProposalTemplate> {
    const template = await this.proposalTemplateRepository.findOne({ where: { id, companyId } });
    if (!template) throw new NotFoundException(`Template with ID ${id} not found`);
    if (data.isDefault && !template.isDefault) {
      await this.proposalTemplateRepository.update(
        { companyId, isDefault: true },
        { isDefault: false },
      );
    }
    const { id: _i, companyId: _c, usageCount: _u, createdBy: _cb, ...editable } = data;
    Object.assign(template, editable);
    return this.proposalTemplateRepository.save(template);
  }

  async deleteProposalTemplate(companyId: string, id: string): Promise<void> {
    const template = await this.proposalTemplateRepository.findOne({ where: { id, companyId } });
    if (!template) throw new NotFoundException(`Template with ID ${id} not found`);
    const used = await this.proposalRepository.count({ where: { companyId, templateId: id } });
    if (used) {
      throw new BadRequestException(
        `${used} proposal(s) were built from this template; deactivate it instead`,
      );
    }
    await this.proposalTemplateRepository.remove(template);
  }

  async createProposalFromTemplate(
    companyId: string,
    templateId: string,
    data: Partial<Proposal>,
  ): Promise<Proposal> {
    const template = await this.proposalTemplateRepository.findOne({
      where: { id: templateId, companyId },
    });
    if (!template) {
      throw new NotFoundException(`Template with ID ${templateId} not found`);
    }

    await this.proposalTemplateRepository.update(
      { id: templateId },
      { usageCount: () => '"usageCount" + 1' },
    );

    return this.createProposal(companyId, {
      ...data,
      templateId,
      sections: (template.sections ?? []).map((s) => ({
        sectionId: s.sectionId,
        title: s.title,
        content: s.defaultContent,
        order: s.order,
        isVisible: true,
      })),
      coverLetter: data.coverLetter || template.defaultCoverLetter,
    });
  }

  // Content Library
  async createContentLibraryItem(
    companyId: string,
    data: Partial<ContentLibraryItem>,
  ): Promise<ContentLibraryItem> {
    const item = this.contentLibraryRepository.create({
      ...data,
      companyId,
    });
    return this.contentLibraryRepository.save(item);
  }

  async findAllContentLibraryItems(
    companyId: string,
    filters?: {
      contentType?: string;
      category?: string;
      tags?: string[];
      isActive?: boolean;
    },
  ): Promise<ContentLibraryItem[]> {
    const query = this.contentLibraryRepository
      .createQueryBuilder('item')
      .where('item.companyId = :companyId', { companyId })
      .orderBy('item.name', 'ASC');

    if (filters?.contentType) {
      query.andWhere('item.contentType = :contentType', {
        contentType: filters.contentType,
      });
    }
    if (filters?.category) {
      query.andWhere('item.category = :category', { category: filters.category });
    }
    if (filters?.isActive !== undefined) {
      query.andWhere('item.isActive = :isActive', { isActive: filters.isActive });
    }

    return query.getMany();
  }

  async updateContentLibraryItem(
    companyId: string,
    id: string,
    data: Partial<ContentLibraryItem>,
  ): Promise<ContentLibraryItem> {
    const item = await this.contentLibraryRepository.findOne({
      where: { id, companyId },
    });
    if (!item) {
      throw new NotFoundException(`Content item with ID ${id} not found`);
    }
    Object.assign(item, data);
    return this.contentLibraryRepository.save(item);
  }

  async useContentLibraryItem(companyId: string, id: string): Promise<ContentLibraryItem> {
    const moved = await this.contentLibraryRepository.update(
      { id, companyId },
      { usageCount: () => '"usageCount" + 1' },
    );
    if (!moved.affected) throw new NotFoundException(`Content item with ID ${id} not found`);
    return this.contentLibraryRepository.findOneOrFail({ where: { id, companyId } });
  }

  async deleteContentLibraryItem(companyId: string, id: string): Promise<void> {
    const item = await this.contentLibraryRepository.findOne({
      where: { id, companyId },
    });
    if (!item) {
      throw new NotFoundException(`Content item with ID ${id} not found`);
    }
    await this.contentLibraryRepository.remove(item);
  }

  // Contracts
  async createContract(companyId: string, data: Partial<Contract>): Promise<Contract> {
    const contractNumber = await this.generateContractNumber(companyId);
    // Term: as given, else the company's default contract term (CPQ settings).
    let termMonths = data.termMonths;
    if (!termMonths) {
      const settings = await this.settingsRepository?.findOne({ where: { companyId } });
      termMonths = Number(settings?.defaultContractTermMonths) || 12;
    }
    let endDate = data.endDate;
    if (!endDate && data.startDate) {
      endDate = new Date(data.startDate);
      endDate.setMonth(endDate.getMonth() + termMonths);
    }
    const contract = this.contractRepository.create({
      ...data,
      termMonths,
      ...(endDate ? { endDate } : {}),
      companyId,
      contractNumber,
      status: ContractStatus.DRAFT,
      createdBy: TenantContext.current()?.username ?? data.createdBy,
    });
    return this.contractRepository.save(contract);
  }

  async findAllContracts(
    companyId: string,
    filters?: {
      status?: ContractStatus;
      customerId?: string;
      contractType?: string;
      fromDate?: string;
      toDate?: string;
    },
  ): Promise<Contract[]> {
    const query = this.contractRepository
      .createQueryBuilder('contract')
      .where('contract.companyId = :companyId', { companyId })
      .orderBy('contract.createdAt', 'DESC');

    if (filters?.status) {
      query.andWhere('contract.status = :status', { status: filters.status });
    }
    if (filters?.customerId) {
      query.andWhere('contract.customerId = :customerId', {
        customerId: filters.customerId,
      });
    }
    if (filters?.contractType) {
      query.andWhere('contract.contractType = :contractType', {
        contractType: filters.contractType,
      });
    }
    if (filters?.fromDate) {
      query.andWhere('contract.startDate >= :fromDate', {
        fromDate: filters.fromDate,
      });
    }
    if (filters?.toDate) {
      query.andWhere('contract.endDate <= :toDate', { toDate: filters.toDate });
    }

    return query.getMany();
  }

  async findContractById(companyId: string, id: string): Promise<Contract> {
    const contract = await this.contractRepository.findOne({
      where: { id, companyId },
    });
    if (!contract) {
      throw new NotFoundException(`Contract with ID ${id} not found`);
    }
    return contract;
  }

  async updateContract(companyId: string, id: string, data: Partial<Contract>): Promise<Contract> {
    const contract = await this.findContractById(companyId, id);
    if (contract.status !== ContractStatus.DRAFT) {
      throw new BadRequestException(
        `Contract ${contract.contractNumber} is ${contract.status}; only drafts can be edited`,
      );
    }
    const {
      status: _s,
      contractNumber: _n,
      companyId: _c,
      approvedBy: _a,
      approvedAt: _aa,
      approvalNotes: _an,
      createdBy: _cb,
      ...editable
    } = data;
    Object.assign(contract, editable);
    return this.contractRepository.save(contract);
  }

  async deleteContract(companyId: string, id: string): Promise<void> {
    const contract = await this.findContractById(companyId, id);
    if (contract.status !== ContractStatus.DRAFT) {
      throw new BadRequestException('Only draft contracts can be deleted');
    }
    await this.contractRepository.remove(contract);
  }

  // Contract workflow: Draft -> Pending Approval -> Approved (or back to
  // Draft) -> Sent for Signature -> Partially / Fully Signed -> Active ->
  // Terminated | Renewed (a new draft). Guarded on the expected status.
  async submitContractForApproval(companyId: string, id: string): Promise<Contract> {
    const c = await this.findContractById(companyId, id);
    if (!c.startDate || !c.endDate)
      throw new BadRequestException('Set the start and end dates first');
    const moved = await this.moveContract(
      companyId,
      c,
      [ContractStatus.DRAFT],
      ContractStatus.PENDING_APPROVAL,
      'submit',
    );
    await openApprovalItem(this.approvalItems, companyId, {
      category: 'contract',
      reference: c.contractNumber,
      recordId: c.id,
      title: c.name,
      customerName: c.customerName,
      value: Number(c.totalValue) || 0,
      priority: c.contractType === 'master_agreement' ? 'high' : 'medium',
    });
    return moved;
  }

  async approveContract(companyId: string, id: string, notes?: string): Promise<Contract> {
    const c = await this.findContractById(companyId, id);
    assertNotOwnRecord(c as unknown as Record<string, unknown>);
    const moved = await this.moveContract(
      companyId,
      c,
      [ContractStatus.PENDING_APPROVAL],
      ContractStatus.APPROVED,
      'approve',
      {
        approvedBy: actor(),
        approvedAt: new Date(),
        ...(notes?.trim() ? { approvalNotes: notes.trim() } : {}),
      },
    );
    await closeApprovalItems(
      this.approvalItems,
      companyId,
      ['contract', 'legal', 'executive'],
      c.contractNumber,
      'approved',
    );
    return moved;
  }

  async rejectContract(companyId: string, id: string, reason: string): Promise<Contract> {
    if (!reason?.trim()) throw new BadRequestException('Give the reason for rejecting');
    const c = await this.findContractById(companyId, id);
    assertNotOwnRecord(c as unknown as Record<string, unknown>);
    const moved = await this.moveContract(
      companyId,
      c,
      [ContractStatus.PENDING_APPROVAL],
      ContractStatus.DRAFT,
      'reject',
      {
        approvalNotes: `Rejected: ${reason.trim()}`,
      },
    );
    await closeApprovalItems(
      this.approvalItems,
      companyId,
      ['contract', 'legal', 'executive'],
      c.contractNumber,
      'rejected',
    );
    return moved;
  }

  async sendContractForSignature(companyId: string, id: string): Promise<Contract> {
    const c = await this.findContractById(companyId, id);
    if (!c.signatories?.length) throw new BadRequestException('Add at least one signatory first');
    const settings = await this.settingsRepository?.findOne({ where: { companyId } });
    const from =
      settings?.requireContractApproval === false
        ? [ContractStatus.DRAFT, ContractStatus.APPROVED]
        : [ContractStatus.APPROVED];
    if (!from.includes(c.status) && c.status === ContractStatus.DRAFT) {
      throw new BadRequestException(
        `Contract ${c.contractNumber} needs approval before it is sent for signature`,
      );
    }
    return this.moveContract(companyId, c, from, ContractStatus.SENT, 'send for signature', {
      signatories: c.signatories.map((s) => ({
        ...s,
        signatureStatus: 'pending' as const,
        signedAt: undefined,
        signatureData: undefined,
      })),
    });
  }

  async recordSignature(
    companyId: string,
    id: string,
    signatoryEmail: string,
    signatureData: string,
    declined = false,
  ): Promise<Contract> {
    const c = await this.findContractById(companyId, id);
    const from = [ContractStatus.SENT, ContractStatus.PARTIALLY_SIGNED];
    if (!from.includes(c.status)) {
      throw new BadRequestException(
        `Contract ${c.contractNumber} is ${c.status}; it is not out for signature`,
      );
    }
    const idx = (c.signatories ?? []).findIndex(
      (s) => s.email?.toLowerCase() === signatoryEmail?.trim().toLowerCase(),
    );
    if (idx < 0)
      throw new BadRequestException(`${signatoryEmail} is not a signatory of ${c.contractNumber}`);
    if (c.signatories[idx].signatureStatus !== 'pending') {
      throw new BadRequestException(
        `${signatoryEmail} has already ${c.signatories[idx].signatureStatus}`,
      );
    }
    const signatories = c.signatories.map((s, i) =>
      i === idx
        ? {
            ...s,
            signedAt: new Date(),
            signatureData,
            signatureStatus: (declined ? 'declined' : 'signed') as 'declined' | 'signed',
          }
        : s,
    );
    const allSigned = signatories.every((s) => s.signatureStatus === 'signed');
    // A decline sends it back to draft for renegotiation.
    const to = declined
      ? ContractStatus.DRAFT
      : allSigned
        ? ContractStatus.FULLY_SIGNED
        : ContractStatus.PARTIALLY_SIGNED;
    return this.moveContract(companyId, c, [c.status], to, 'sign', {
      signatories,
      ...(declined ? { approvalNotes: `Signature declined by ${signatoryEmail}` } : {}),
    });
  }

  /** Appends a library clause to a draft contract and counts the use. */
  async addClauseToContract(companyId: string, id: string, clauseId: string): Promise<Contract> {
    const c = await this.findContractById(companyId, id);
    if (c.status !== ContractStatus.DRAFT) {
      throw new BadRequestException(
        `Contract ${c.contractNumber} is ${c.status}; clauses can only be added to drafts`,
      );
    }
    const clause = await this.clauseRepository.findOne({ where: { id: clauseId, companyId } });
    if (!clause) throw new NotFoundException(`Clause with ID ${clauseId} not found`);
    if (!clause.isActive) throw new BadRequestException(`Clause "${clause.name}" is inactive`);
    const clauses = c.clauses ?? [];
    if (clauses.some((x) => x.clauseId === clauseId)) {
      throw new BadRequestException(`"${clause.name}" is already in ${c.contractNumber}`);
    }
    const moved = await this.contractRepository.update(
      { id, companyId, status: ContractStatus.DRAFT },
      {
        clauses: [
          ...clauses,
          {
            clauseId,
            title: clause.name,
            content: clause.content,
            order: clauses.length + 1,
            isModified: false,
            isRequired: clause.clauseType === 'legal_required',
          },
        ],
      } as never,
    );
    if (!moved.affected)
      throw new ConflictException(`Contract ${c.contractNumber} changed meanwhile; reload`);
    await this.clauseRepository.update(
      { id: clauseId, companyId },
      { usageCount: () => '"usageCount" + 1' },
    );
    return this.findContractById(companyId, id);
  }

  async activateContract(companyId: string, id: string): Promise<Contract> {
    const c = await this.findContractById(companyId, id);
    return this.moveContract(
      companyId,
      c,
      [ContractStatus.FULLY_SIGNED],
      ContractStatus.ACTIVE,
      'activate',
    );
  }

  async terminateContract(companyId: string, id: string, reason: string): Promise<Contract> {
    if (!reason?.trim()) throw new BadRequestException('Give the reason for terminating');
    const c = await this.findContractById(companyId, id);
    return this.moveContract(
      companyId,
      c,
      [ContractStatus.ACTIVE],
      ContractStatus.TERMINATED,
      'terminate',
      {
        approvalNotes: [c.approvalNotes, `Terminated by ${actor()}: ${reason.trim()}`]
          .filter(Boolean)
          .join('\n'),
      },
    );
  }

  async getExpiringContracts(companyId: string, daysUntilExpiration: number): Promise<Contract[]> {
    const today = new Date();
    const expirationDate = new Date();
    expirationDate.setDate(today.getDate() + daysUntilExpiration);

    return this.contractRepository.find({
      where: {
        companyId,
        status: ContractStatus.ACTIVE,
        endDate: LessThanOrEqual(expirationDate),
      },
      order: { endDate: 'ASC' },
    });
  }

  async renewContract(companyId: string, id: string, newEndDate: Date): Promise<Contract> {
    const original = await this.findContractById(companyId, id);
    if (!(newEndDate instanceof Date) || isNaN(newEndDate.getTime())) {
      throw new BadRequestException('Give the new end date');
    }
    if (original.endDate && newEndDate <= new Date(original.endDate)) {
      throw new BadRequestException('The new end date must be after the current end date');
    }
    await this.moveContract(
      companyId,
      original,
      [ContractStatus.ACTIVE, ContractStatus.EXPIRED],
      ContractStatus.RENEWED,
      'renew',
    );
    const {
      id: _,
      contractNumber: _n,
      version,
      status: _s,
      approvedBy: _a,
      approvedAt: _aa,
      approvalNotes: _an,
      createdAt: _c,
      updatedAt: _u,
      createdBy: _cb,
      ...contractData
    } = original;
    return this.createContract(companyId, {
      ...contractData,
      parentContractId: id,
      version: version + 1,
      startDate: original.endDate,
      endDate: newEndDate,
      status: ContractStatus.DRAFT,
      contractType: 'renewal',
      signatories: (original.signatories ?? []).map((s) => ({
        ...s,
        signatureStatus: 'pending' as const,
        signedAt: undefined,
        signatureData: undefined,
      })),
    });
  }

  private async moveContract(
    companyId: string,
    c: Contract,
    from: ContractStatus[],
    to: ContractStatus,
    action: string,
    patch: Partial<Contract> = {},
  ): Promise<Contract> {
    if (!from.includes(c.status)) {
      throw new BadRequestException(
        `Contract ${c.contractNumber} is ${c.status}; you cannot ${action} it now`,
      );
    }
    const moved = await this.contractRepository.update({ id: c.id, companyId, status: In(from) }, {
      ...patch,
      status: to,
    } as never);
    if (!moved.affected)
      throw new ConflictException(`Contract ${c.contractNumber} changed meanwhile; reload`);
    return this.findContractById(companyId, c.id);
  }

  // Contract Templates
  async createContractTemplate(
    companyId: string,
    data: Partial<ContractTemplate>,
  ): Promise<ContractTemplate> {
    if (data.isDefault) {
      await this.contractTemplateRepository.update(
        { companyId, contractType: data.contractType, isDefault: true },
        { isDefault: false },
      );
    }
    const template = this.contractTemplateRepository.create({
      ...data,
      companyId,
    });
    return this.contractTemplateRepository.save(template);
  }

  async findAllContractTemplates(
    companyId: string,
    filters?: { contractType?: string; isActive?: boolean },
  ): Promise<ContractTemplate[]> {
    const query = this.contractTemplateRepository
      .createQueryBuilder('template')
      .where('template.companyId = :companyId', { companyId })
      .orderBy('template.isDefault', 'DESC')
      .addOrderBy('template.name', 'ASC');

    if (filters?.contractType) {
      query.andWhere('template.contractType = :contractType', {
        contractType: filters.contractType,
      });
    }
    if (filters?.isActive !== undefined) {
      query.andWhere('template.isActive = :isActive', { isActive: filters.isActive });
    }

    return query.getMany();
  }

  async updateContractTemplate(
    companyId: string,
    id: string,
    data: Partial<ContractTemplate>,
  ): Promise<ContractTemplate> {
    const template = await this.contractTemplateRepository.findOne({ where: { id, companyId } });
    if (!template) throw new NotFoundException(`Template with ID ${id} not found`);
    if (data.isDefault && !template.isDefault) {
      await this.contractTemplateRepository.update(
        { companyId, contractType: data.contractType ?? template.contractType, isDefault: true },
        { isDefault: false },
      );
    }
    const { id: _i, companyId: _c, usageCount: _u, createdBy: _cb, ...editable } = data;
    Object.assign(template, editable);
    return this.contractTemplateRepository.save(template);
  }

  async deleteContractTemplate(companyId: string, id: string): Promise<void> {
    const template = await this.contractTemplateRepository.findOne({ where: { id, companyId } });
    if (!template) throw new NotFoundException(`Template with ID ${id} not found`);
    const used = await this.contractRepository.count({ where: { companyId, templateId: id } });
    if (used) {
      throw new BadRequestException(
        `${used} contract(s) were built from this template; deactivate it instead`,
      );
    }
    await this.contractTemplateRepository.remove(template);
  }

  async createContractFromTemplate(
    companyId: string,
    templateId: string,
    data: Partial<Contract>,
  ): Promise<Contract> {
    const template = await this.contractTemplateRepository.findOne({
      where: { id: templateId, companyId },
    });
    if (!template) {
      throw new NotFoundException(`Template with ID ${templateId} not found`);
    }

    await this.contractTemplateRepository.update(
      { id: templateId },
      { usageCount: () => '"usageCount" + 1' },
    );

    const startDate = data.startDate || new Date();
    const endDate = data.endDate || new Date();
    if (!data.endDate) {
      endDate.setMonth(endDate.getMonth() + template.defaultTermMonths);
    }

    return this.createContract(companyId, {
      ...data,
      templateId,
      contractType: template.contractType,
      clauses: (template.clauses ?? []).map((c) => ({
        ...c,
        isModified: false,
      })),
      startDate,
      endDate,
      termMonths: template.defaultTermMonths,
    });
  }

  // Contract Clauses Library
  async createClause(companyId: string, data: Partial<ContractClause>): Promise<ContractClause> {
    const clause = this.clauseRepository.create({
      ...data,
      companyId,
    });
    return this.clauseRepository.save(clause);
  }

  async findAllClauses(
    companyId: string,
    filters?: { category?: string; clauseType?: string; isActive?: boolean },
  ): Promise<ContractClause[]> {
    const query = this.clauseRepository
      .createQueryBuilder('clause')
      .where('clause.companyId = :companyId', { companyId })
      .orderBy('clause.name', 'ASC');

    if (filters?.category) {
      query.andWhere('clause.category = :category', { category: filters.category });
    }
    if (filters?.clauseType) {
      query.andWhere('clause.clauseType = :clauseType', {
        clauseType: filters.clauseType,
      });
    }
    if (filters?.isActive !== undefined) {
      query.andWhere('clause.isActive = :isActive', { isActive: filters.isActive });
    }

    return query.getMany();
  }

  async updateClause(
    companyId: string,
    id: string,
    data: Partial<ContractClause>,
  ): Promise<ContractClause> {
    const clause = await this.clauseRepository.findOne({
      where: { id, companyId },
    });
    if (!clause) {
      throw new NotFoundException(`Clause with ID ${id} not found`);
    }
    Object.assign(clause, data);
    return this.clauseRepository.save(clause);
  }

  async deleteClause(companyId: string, id: string): Promise<void> {
    const clause = await this.clauseRepository.findOne({
      where: { id, companyId },
    });
    if (!clause) {
      throw new NotFoundException(`Clause with ID ${id} not found`);
    }
    await this.clauseRepository.remove(clause);
  }

  // Helpers
  private async generateProposalNumber(companyId: string): Promise<string> {
    const settings = await this.settingsRepository?.findOne({ where: { companyId } });
    return nextDocumentNumber(this.proposalRepository, 'proposalNumber', {
      companyId,
      format: numberFormat(settings?.numberingSchemes, 'proposal', settings?.proposalNumberPrefix),
    });
  }

  private async generateContractNumber(companyId: string): Promise<string> {
    const settings = await this.settingsRepository?.findOne({ where: { companyId } });
    return nextDocumentNumber(this.contractRepository, 'contractNumber', {
      companyId,
      format: numberFormat(settings?.numberingSchemes, 'contract', settings?.contractNumberPrefix),
    });
  }
}
