import { BadRequestException, Injectable, NotFoundException, Logger } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { Prisma } from '@prisma/client';
import { nextDocumentNumberPrisma } from '../../../common/numbering';

/** What the forms ask for beyond the columns. */
export interface ItilDetails {
  contactEmail?: string;
  contactPhone?: string;
  businessImpact?: string;
  workaround?: string;
  symptoms?: string;
  estimatedResolutionTime?: string;
  [key: string]: string | undefined;
}

const DETAIL_KEYS = [
  'contactEmail',
  'contactPhone',
  'businessImpact',
  'workaround',
  'symptoms',
  'estimatedResolutionTime',
] as const;

function keptDetails(details?: ItilDetails): ItilDetails | undefined {
  if (!details || typeof details !== 'object') return undefined;
  const out: ItilDetails = {};
  for (const key of DETAIL_KEYS) {
    if (typeof details[key] === 'string') out[key] = details[key]!.slice(0, 5000);
  }
  return out;
}

function wholeNumber(value: number | undefined | null, label: string): number | undefined {
  if (value === undefined || value === null) return undefined;
  if (!Number.isInteger(value) || value < 0 || value > 2_000_000_000) {
    throw new BadRequestException(`${label} must be a whole number of 0 or more`);
  }
  return value;
}

@Injectable()
export class ITILService {
  private readonly logger = new Logger(ITILService.name);

  constructor(private readonly prisma: PrismaService) {}

  // ============================================================================
  // Incidents
  // ============================================================================

  async createIncident(data: {
    title: string;
    description: string;
    impact?: string;
    urgency?: string;
    category?: string;
    subcategory?: string;
    affectedService?: string;
    affectedCI?: string;
    reportedBy?: string;
    relatedTicketId?: string;
    isMajorIncident?: boolean;
    affectedUsers?: number;
    downtimeMinutes?: number;
    details?: ItilDetails;
    /** The priority the user chose; worked out from impact and urgency when left out. */
    priority?: string;
    /** 'pending' keeps the incident as a draft. */
    status?: string;
    companyId: string;
  }) {
    // Generate incident number
    const incidentNumber = await nextDocumentNumberPrisma(
      this.prisma,
      'ITILIncident',
      'incidentNumber',
      {
        companyId: data.companyId,
        format: (next) => `INC${String(next).padStart(6, '0')}`,
      },
    );

    // Calculate priority based on impact and urgency
    const priority =
      this.chosenPriority(data.priority) ??
      this.calculatePriority(data.impact || 'medium', data.urgency || 'medium');

    return this.prisma.iTILIncident.create({
      data: {
        incidentNumber,
        title: data.title,
        description: data.description,
        impact: data.impact || 'medium',
        urgency: data.urgency || 'medium',
        priority,
        category: data.category,
        subcategory: data.subcategory,
        affectedService: data.affectedService,
        affectedCI: data.affectedCI,
        reportedBy: data.reportedBy,
        relatedTicketId: data.relatedTicketId,
        isMajorIncident: data.isMajorIncident || false,
        affectedUsers: wholeNumber(data.affectedUsers, 'Affected users'),
        downtimeMinutes: wholeNumber(data.downtimeMinutes, 'Downtime'),
        details: keptDetails(data.details),
        status: data.status === 'pending' ? 'pending' : 'new',
        companyId: data.companyId,
      },
    });
  }

  /** 'P0' to 'P5' as is; the words some forms use become their P number. */
  private chosenPriority(priority?: string): string | undefined {
    if (!priority) return undefined;
    if (/^P[0-5]$/.test(priority)) return priority;
    const words: Record<string, string> = { critical: 'P0', high: 'P1', medium: 'P2', low: 'P3' };
    return words[priority];
  }

  private calculatePriority(impact: string, urgency: string): string {
    const matrix: Record<string, Record<string, string>> = {
      high: { high: 'P1', medium: 'P2', low: 'P3' },
      medium: { high: 'P2', medium: 'P3', low: 'P4' },
      low: { high: 'P3', medium: 'P4', low: 'P5' },
    };
    const level = (value: string) => (value === 'critical' ? 'high' : value);
    return matrix[level(impact)]?.[level(urgency)] || 'P3';
  }

  async getIncidents(
    companyId: string,
    options?: {
      status?: string;
      priority?: string;
      assignedTo?: string;
      assignedGroup?: string;
      isMajorIncident?: boolean;
      fromDate?: Date;
      toDate?: Date;
      page?: number;
      limit?: number;
    },
  ) {
    const where: Prisma.ITILIncidentWhereInput = {
      companyId,
      isActive: true,
    };

    if (options?.status) where.status = options.status;
    if (options?.priority) where.priority = options.priority;
    if (options?.assignedTo) where.assignedTo = options.assignedTo;
    if (options?.assignedGroup) where.assignedGroup = options.assignedGroup;
    if (options?.isMajorIncident !== undefined) where.isMajorIncident = options.isMajorIncident;
    if (options?.fromDate || options?.toDate) {
      where.reportedAt = {};
      if (options.fromDate) where.reportedAt.gte = options.fromDate;
      if (options.toDate) where.reportedAt.lte = options.toDate;
    }

    const page = options?.page || 1;
    const limit = options?.limit || 20;

    const [data, total] = await Promise.all([
      this.prisma.iTILIncident.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        orderBy: [{ priority: 'asc' }, { reportedAt: 'desc' }],
      }),
      this.prisma.iTILIncident.count({ where }),
    ]);

    return { data, total, page, limit };
  }

  async getIncidentById(id: string) {
    const incident = await this.prisma.iTILIncident.findUnique({
      where: { id },
    });
    if (!incident) {
      throw new NotFoundException(`Incident ${id} not found`);
    }
    return incident;
  }

  async updateIncident(
    id: string,
    data: Partial<{
      title: string;
      description: string;
      impact: string;
      urgency: string;
      category: string;
      subcategory: string;
      affectedService: string;
      affectedCI: string;
      status: string;
      assignedGroup: string;
      assignedTo: string;
      resolutionCode: string;
      resolutionNotes: string;
      rootCause: string;
      relatedProblemId: string;
      relatedChangeId: string;
      isMajorIncident: boolean;
      majorIncidentManager: string;
      priority: string;
      affectedUsers: number | null;
      downtimeMinutes: number | null;
      details: ItilDetails;
    }>,
  ) {
    if (data.affectedUsers != null) wholeNumber(data.affectedUsers, 'Affected users');
    if (data.downtimeMinutes != null) wholeNumber(data.downtimeMinutes, 'Downtime');
    if (data.details) {
      const kept = await this.prisma.iTILIncident.findUnique({
        where: { id },
        select: { details: true },
      });
      data = { ...data, details: keptDetails({ ...(kept?.details as object), ...data.details }) };
    }
    const { priority: asked, ...fields } = data;
    const chosen = this.chosenPriority(asked);
    data = chosen ? { ...fields, priority: chosen } : fields;
    // Without a chosen priority it follows impact and urgency.
    if (!chosen && (data.impact || data.urgency)) {
      const current = await this.prisma.iTILIncident.findUnique({
        where: { id },
        select: { impact: true, urgency: true },
      });
      if (current) {
        data = {
          ...data,
          priority: this.calculatePriority(
            data.impact || current.impact,
            data.urgency || current.urgency,
          ),
        } as typeof data;
      }
    }

    // Set timestamps based on status
    const timestamps: Record<string, unknown> = {};
    if (data.status === 'assigned' && !data.assignedTo) {
      timestamps.acknowledgedAt = new Date();
    }
    if (data.status === 'resolved') {
      timestamps.resolvedAt = new Date();
    }
    if (data.status === 'closed') {
      timestamps.closedAt = new Date();
    }

    return this.prisma.iTILIncident.update({
      where: { id },
      data: { ...data, ...timestamps },
    });
  }

  async assignIncident(id: string, assignedGroup: string, assignedTo?: string) {
    return this.prisma.iTILIncident.update({
      where: { id },
      data: {
        assignedGroup,
        assignedTo,
        status: 'assigned',
        acknowledgedAt: new Date(),
      },
    });
  }

  async resolveIncident(
    id: string,
    resolutionCode: string,
    resolutionNotes: string,
    rootCause?: string,
  ) {
    return this.prisma.iTILIncident.update({
      where: { id },
      data: {
        status: 'resolved',
        resolutionCode,
        resolutionNotes,
        rootCause,
        resolvedAt: new Date(),
      },
    });
  }

  async closeIncident(id: string) {
    return this.prisma.iTILIncident.update({
      where: { id },
      data: {
        status: 'closed',
        closedAt: new Date(),
      },
    });
  }

  // ============================================================================
  // Problems
  // ============================================================================

  async createProblem(data: {
    title: string;
    description: string;
    impact?: string;
    urgency?: string;
    category?: string;
    affectedService?: string;
    affectedCIs?: string[];
    loggedBy?: string;
    relatedIncidents?: string[];
    priority?: string;
    rootCause?: string;
    workaround?: string;
    assignedTo?: string;
    assignedGroup?: string;
    details?: ItilDetails;
    companyId: string;
  }) {
    const problemNumber = await nextDocumentNumberPrisma(
      this.prisma,
      'ITILProblem',
      'problemNumber',
      {
        companyId: data.companyId,
        format: (next) => `PRB${String(next).padStart(6, '0')}`,
      },
    );

    const priority =
      this.chosenPriority(data.priority) ??
      this.calculatePriority(data.impact || 'medium', data.urgency || 'medium');

    return this.prisma.iTILProblem.create({
      data: {
        problemNumber,
        title: data.title,
        description: data.description,
        impact: data.impact || 'medium',
        urgency: data.urgency || 'medium',
        priority,
        category: data.category,
        affectedService: data.affectedService,
        affectedCIs: data.affectedCIs || [],
        loggedBy: data.loggedBy,
        rootCause: data.rootCause,
        workaround: data.workaround,
        assignedTo: data.assignedTo,
        assignedGroup: data.assignedGroup,
        relatedIncidents: data.relatedIncidents || [],
        incidentCount: data.relatedIncidents?.length || 0,
        details: keptDetails(data.details),
        status: 'logged',
        companyId: data.companyId,
      },
    });
  }

  async getProblems(
    companyId: string,
    options?: {
      status?: string;
      priority?: string;
      assignedTo?: string;
      page?: number;
      limit?: number;
    },
  ) {
    const where: Prisma.ITILProblemWhereInput = {
      companyId,
      isActive: true,
    };

    if (options?.status) where.status = options.status;
    if (options?.priority) where.priority = options.priority;
    if (options?.assignedTo) where.assignedTo = options.assignedTo;

    const page = options?.page || 1;
    const limit = options?.limit || 20;

    const [data, total] = await Promise.all([
      this.prisma.iTILProblem.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        orderBy: [{ priority: 'asc' }, { loggedAt: 'desc' }],
      }),
      this.prisma.iTILProblem.count({ where }),
    ]);

    return { data, total, page, limit };
  }

  async getProblemById(id: string) {
    const problem = await this.prisma.iTILProblem.findUnique({
      where: { id },
    });
    if (!problem) {
      throw new NotFoundException(`Problem ${id} not found`);
    }
    return problem;
  }

  async updateProblem(
    id: string,
    data: Partial<{
      title: string;
      description: string;
      impact: string;
      urgency: string;
      category: string;
      affectedService: string;
      affectedCIs: string[];
      status: string;
      assignedGroup: string;
      assignedTo: string;
      rootCause: string;
      workaround: string;
      knownErrorId: string;
      relatedIncidents: string[];
      priority: string;
      details: ItilDetails;
    }>,
  ) {
    if (data.details) {
      const kept = await this.prisma.iTILProblem.findUnique({
        where: { id },
        select: { details: true },
      });
      data = { ...data, details: keptDetails({ ...(kept?.details as object), ...data.details }) };
    }
    if (data.priority) {
      const { priority, ...fields } = data;
      const chosen = this.chosenPriority(priority);
      data = chosen ? { ...fields, priority: chosen } : fields;
    }
    if (data.relatedIncidents) {
      data = { ...data, incidentCount: data.relatedIncidents.length } as typeof data;
    }

    const timestamps: Record<string, unknown> = {};
    if (data.status === 'investigating') {
      timestamps.investigationStarted = new Date();
    }
    if (data.status === 'resolved') {
      timestamps.resolvedAt = new Date();
    }
    if (data.status === 'closed') {
      timestamps.closedAt = new Date();
    }

    return this.prisma.iTILProblem.update({
      where: { id },
      data: { ...data, ...timestamps },
    });
  }

  async linkIncidentToProblem(problemId: string, incidentId: string) {
    const problem = await this.prisma.iTILProblem.findUnique({
      where: { id: problemId },
      select: { relatedIncidents: true },
    });

    if (!problem) {
      throw new NotFoundException(`Problem ${problemId} not found`);
    }

    const incidents = [...problem.relatedIncidents, incidentId];

    await Promise.all([
      this.prisma.iTILProblem.update({
        where: { id: problemId },
        data: {
          relatedIncidents: incidents,
          incidentCount: incidents.length,
        },
      }),
      this.prisma.iTILIncident.update({
        where: { id: incidentId },
        data: { relatedProblemId: problemId },
      }),
    ]);
  }

  // ============================================================================
  // Changes
  // ============================================================================

  async createChange(data: {
    title: string;
    description: string;
    justification?: string;
    changeType?: string;
    category?: string;
    riskLevel?: string;
    impact?: string;
    plannedStartDate?: Date;
    plannedEndDate?: Date;
    requestedBy?: string;
    implementationPlan?: string;
    backoutPlan?: string;
    testPlan?: string;
    relatedProblemId?: string;
    relatedIncidents?: string[];
    affectedCIs?: string[];
    companyId: string;
  }) {
    const changeNumber = await nextDocumentNumberPrisma(this.prisma, 'ITILChange', 'changeNumber', {
      companyId: data.companyId,
      format: (next) => `CHG${String(next).padStart(6, '0')}`,
    });

    return this.prisma.iTILChange.create({
      data: {
        changeNumber,
        title: data.title,
        description: data.description,
        justification: data.justification,
        changeType: data.changeType || 'normal',
        category: data.category,
        riskLevel: data.riskLevel || 'medium',
        impact: data.impact || 'medium',
        plannedStartDate: data.plannedStartDate,
        plannedEndDate: data.plannedEndDate,
        requestedBy: data.requestedBy,
        implementationPlan: data.implementationPlan,
        backoutPlan: data.backoutPlan,
        testPlan: data.testPlan,
        relatedProblemId: data.relatedProblemId,
        relatedIncidents: data.relatedIncidents || [],
        affectedCIs: data.affectedCIs || [],
        status: 'draft',
        companyId: data.companyId,
      },
    });
  }

  async getChanges(
    companyId: string,
    options?: {
      status?: string;
      changeType?: string;
      riskLevel?: string;
      assignedTo?: string;
      fromDate?: Date;
      toDate?: Date;
      page?: number;
      limit?: number;
    },
  ) {
    const where: Prisma.ITILChangeWhereInput = {
      companyId,
      isActive: true,
    };

    if (options?.status) where.status = options.status;
    if (options?.changeType) where.changeType = options.changeType;
    if (options?.riskLevel) where.riskLevel = options.riskLevel;
    if (options?.assignedTo) where.assignedTo = options.assignedTo;
    if (options?.fromDate || options?.toDate) {
      where.plannedStartDate = {};
      if (options.fromDate) where.plannedStartDate.gte = options.fromDate;
      if (options.toDate) where.plannedStartDate.lte = options.toDate;
    }

    const page = options?.page || 1;
    const limit = options?.limit || 20;

    const [data, total] = await Promise.all([
      this.prisma.iTILChange.findMany({
        where,
        include: { approvals: true },
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { plannedStartDate: 'asc' },
      }),
      this.prisma.iTILChange.count({ where }),
    ]);

    return { data, total, page, limit };
  }

  async getChangeById(id: string) {
    const change = await this.prisma.iTILChange.findUnique({
      where: { id },
      include: { approvals: true },
    });
    if (!change) {
      throw new NotFoundException(`Change ${id} not found`);
    }
    return change;
  }

  async updateChange(
    id: string,
    data: Partial<{
      title: string;
      description: string;
      justification: string;
      changeType: string;
      category: string;
      riskLevel: string;
      impact: string;
      status: string;
      plannedStartDate: Date;
      plannedEndDate: Date;
      actualStartDate: Date;
      actualEndDate: Date;
      assignedGroup: string;
      assignedTo: string;
      changeManager: string;
      implementationPlan: string;
      backoutPlan: string;
      testPlan: string;
      reviewNotes: string;
      reviewedBy: string;
    }>,
  ) {
    const timestamps: Record<string, unknown> = {};
    if (data.reviewedBy) {
      timestamps.reviewedAt = new Date();
    }

    return this.prisma.iTILChange.update({
      where: { id },
      data: { ...data, ...timestamps },
    });
  }

  async submitChange(id: string) {
    return this.prisma.iTILChange.update({
      where: { id },
      data: { status: 'submitted' },
    });
  }

  async requestApproval(
    changeId: string,
    approvers: Array<{
      approverId: string;
      approverName?: string;
      approverRole?: string;
    }>,
    companyId: string,
  ) {
    const approvalData = approvers.map((a) => ({
      changeId,
      approverId: a.approverId,
      approverName: a.approverName,
      approverRole: a.approverRole,
      decision: 'pending',
      companyId,
    }));

    await Promise.all([
      this.prisma.iTILChangeApproval.createMany({ data: approvalData }),
      this.prisma.iTILChange.update({
        where: { id: changeId },
        data: { status: 'approval' },
      }),
    ]);
  }

  async recordApprovalDecision(
    approvalId: string,
    decision: 'approved' | 'rejected' | 'abstained',
    comments?: string,
  ) {
    const approval = await this.prisma.iTILChangeApproval.update({
      where: { id: approvalId },
      data: {
        decision,
        comments,
        decidedAt: new Date(),
      },
    });

    // Check if all approvals are complete
    const allApprovals = await this.prisma.iTILChangeApproval.findMany({
      where: { changeId: approval.changeId },
    });

    const pending = allApprovals.filter((a) => a.decision === 'pending');
    const rejected = allApprovals.filter((a) => a.decision === 'rejected');

    if (pending.length === 0) {
      const newStatus = rejected.length > 0 ? 'cancelled' : 'scheduled';
      await this.prisma.iTILChange.update({
        where: { id: approval.changeId },
        data: { status: newStatus },
      });
    }

    return approval;
  }

  // ============================================================================
  // ITIL Analytics
  // ============================================================================

  async getITILDashboard(companyId: string) {
    const [incidents, problems, changes] = await Promise.all([
      this.prisma.iTILIncident.groupBy({
        by: ['status'],
        where: { companyId, isActive: true },
        _count: true,
      }),
      this.prisma.iTILProblem.groupBy({
        by: ['status'],
        where: { companyId, isActive: true },
        _count: true,
      }),
      this.prisma.iTILChange.groupBy({
        by: ['status'],
        where: { companyId, isActive: true },
        _count: true,
      }),
    ]);

    const openIncidents = incidents
      .filter((i) => !['resolved', 'closed'].includes(i.status))
      .reduce((sum, i) => sum + i._count, 0);

    const majorIncidents = await this.prisma.iTILIncident.count({
      where: {
        companyId,
        isActive: true,
        isMajorIncident: true,
        status: { notIn: ['resolved', 'closed'] },
      },
    });

    const openProblems = problems
      .filter((p) => !['resolved', 'closed'].includes(p.status))
      .reduce((sum, p) => sum + p._count, 0);

    const pendingChanges = changes
      .filter((c) => ['submitted', 'assessment', 'approval'].includes(c.status))
      .reduce((sum, c) => sum + c._count, 0);

    return {
      incidents: {
        open: openIncidents,
        major: majorIncidents,
        byStatus: incidents.reduce((acc, i) => ({ ...acc, [i.status]: i._count }), {}),
      },
      problems: {
        open: openProblems,
        byStatus: problems.reduce((acc, p) => ({ ...acc, [p.status]: p._count }), {}),
      },
      changes: {
        pending: pendingChanges,
        byStatus: changes.reduce((acc, c) => ({ ...acc, [c.status]: c._count }), {}),
      },
    };
  }
}
