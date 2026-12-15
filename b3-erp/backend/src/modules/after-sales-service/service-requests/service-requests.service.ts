import { Injectable } from '@nestjs/common';
import { DocumentCollection, DocumentStore } from '../../../common/persistence/document-store';
import { CreateServiceRequestDto } from '../dto/create-service-request.dto';
import { UpdateServiceRequestDto } from '../dto/update-service-request.dto';
import {
  ServiceRequest,
  ServiceRequestStatus,
  ServiceRequestPriority,
} from '../entities/service-request.entity';

@Injectable()
export class ServiceRequestsService {
  // Stored in app_documents (was a process-memory array, lost on restart).
  private readonly requests: DocumentCollection<ServiceRequest>;

  constructor(store: DocumentStore) {
    this.requests = store.collection<ServiceRequest>('after-sales.service-requests');
  }

  // SLA times in hours based on priority
  private readonly SLA_RESPONSE_TIMES = {
    [ServiceRequestPriority.P1_CRITICAL]: 2,
    [ServiceRequestPriority.P2_HIGH]: 4,
    [ServiceRequestPriority.P3_MEDIUM]: 8,
    [ServiceRequestPriority.P4_LOW]: 24,
  };

  private readonly SLA_RESOLUTION_TIMES = {
    [ServiceRequestPriority.P1_CRITICAL]: 6,
    [ServiceRequestPriority.P2_HIGH]: 24,
    [ServiceRequestPriority.P3_MEDIUM]: 48,
    [ServiceRequestPriority.P4_LOW]: 72,
  };

  async create(createServiceRequestDto: CreateServiceRequestDto): Promise<ServiceRequest> {
    const now = new Date();
    const seq = await this.requests.nextNumber();
    const priority =
      (createServiceRequestDto.priority as ServiceRequestPriority) || ServiceRequestPriority.P3_MEDIUM;

    // Calculate SLA deadlines
    const responseDeadline = new Date(now);
    responseDeadline.setHours(
      responseDeadline.getHours() + this.SLA_RESPONSE_TIMES[priority],
    );

    const resolutionDeadline = new Date(now);
    resolutionDeadline.setHours(
      resolutionDeadline.getHours() + this.SLA_RESOLUTION_TIMES[priority],
    );

    const request: ServiceRequest = {
      ...createServiceRequestDto,
      id: `SR-${String(seq).padStart(6, '0')}`,
      requestNumber: `SR-${now.getFullYear()}-${String(seq).padStart(6, '0')}`,
      status: ServiceRequestStatus.OPEN,
      priority,
      responseDeadline,
      resolutionDeadline,
      slaStatus: 'on_track',
      escalationLevel: 0,
      isOverdue: false,
      createdAt: now,
      updatedAt: now,
      responseTimeSLA: this.SLA_RESPONSE_TIMES[priority],
      resolutionTimeSLA: this.SLA_RESOLUTION_TIMES[priority],
      slaBreached: false,
      assignmentMethod: 'manual',
      escalated: false,
      customerConfirmed: false,
      billable: false,
      underWarranty: false,
      underContract: false,
      subject: createServiceRequestDto.description || 'Service Request',
      description: createServiceRequestDto.description || '',
      channel: createServiceRequestDto.channel as any || 'web_portal', // Cast or default
      serviceType: createServiceRequestDto.serviceType as any || 'repair', // Cast or default
      customerId: createServiceRequestDto.customerId || 'unknown',
      customerName: 'Unknown', // Should fetch customer
      contactPerson: 'Unknown',
      contactPhone: 'Unknown',
      serviceAddress: 'Unknown',
      requestedDate: now,
    };

    this.checkAndUpdateSLAStatus(request);
    return this.requests.insert(request);
  }

  async findAll(filters?: {
    status?: string;
    priority?: string;
    customerId?: string;
    assignedTo?: string;
  }): Promise<ServiceRequest[]> {
    let filtered = await this.requests.all();

    if (filters?.status) {
      filtered = filtered.filter((r) => r.status === filters.status);
    }
    if (filters?.priority) {
      filtered = filtered.filter((r) => r.priority === filters.priority);
    }
    if (filters?.customerId) {
      filtered = filtered.filter((r) => r.customerId === filters.customerId);
    }
    if (filters?.assignedTo) {
      filtered = filtered.filter((r) => r.assignedTo === filters.assignedTo);
    }

    // Update SLA status for all filtered requests
    filtered.forEach((r) => this.checkAndUpdateSLAStatus(r));

    return filtered;
  }

  async findOne(id: string): Promise<ServiceRequest | null> {
    const request = await this.requests.get(id);
    if (request) {
      this.checkAndUpdateSLAStatus(request);
    }
    return request;
  }

  async update(
    id: string,
    updateServiceRequestDto: UpdateServiceRequestDto,
  ): Promise<ServiceRequest | null> {
    const existing = await this.requests.get(id);
    if (!existing) return null;

    const updated: ServiceRequest = {
      ...existing,
      ...updateServiceRequestDto,
      id: existing.id,
      priority: (updateServiceRequestDto.priority as ServiceRequestPriority) || existing.priority,
      updatedAt: new Date(),
    } as ServiceRequest;

    this.checkAndUpdateSLAStatus(updated);
    return this.requests.save(updated);
  }

  async assignRequest(
    id: string,
    assignedTo: string,
    assignedToName: string,
    assignedBy: string,
  ): Promise<ServiceRequest | null> {
    const request = await this.findOne(id);
    if (!request) return null;

    request.assignedTo = assignedTo;
    request.assignedToName = assignedToName;
    request.assignmentDate = new Date();
    request.updatedBy = assignedBy;
    request.updatedAt = new Date();

    this.checkAndUpdateSLAStatus(request);
    return this.requests.save(request);
  }

  async acknowledgeRequest(
    id: string,
    acknowledgedBy: string,
  ): Promise<ServiceRequest | null> {
    const request = await this.findOne(id);
    if (!request) return null;

    const now = new Date();
    request.status = ServiceRequestStatus.ACKNOWLEDGED;
    request.acknowledgedDate = now;
    request.updatedBy = acknowledgedBy;
    request.updatedAt = now;

    // Calculate response time
    const responseTime =
      (now.getTime() - request.createdAt.getTime()) / (1000 * 60 * 60); // in hours
    request.responseTime = responseTime;

    // Check if response SLA was met
    if (now <= request.responseDeadline) {
      request.slaStatus = 'on_track';
    } else {
      request.slaStatus = 'breached';
    }

    this.checkAndUpdateSLAStatus(request);
    return this.requests.save(request);
  }

  async startWork(id: string, startedBy: string): Promise<ServiceRequest | null> {
    const request = await this.findOne(id);
    if (!request) return null;

    request.status = ServiceRequestStatus.IN_PROGRESS;
    request.workStartDate = new Date();
    request.updatedBy = startedBy;
    request.updatedAt = new Date();

    this.checkAndUpdateSLAStatus(request);
    return this.requests.save(request);
  }

  async resolveRequest(
    id: string,
    resolution: string,
    resolvedBy: string,
    rootCause?: string,
    partsUsed?: string[],
  ): Promise<ServiceRequest | null> {
    const request = await this.findOne(id);
    if (!request) return null;

    const now = new Date();
    request.status = ServiceRequestStatus.RESOLVED;
    request.resolutionDate = now;
    request.resolution = resolution;
    request.rootCause = rootCause;
    request.partsUsed = partsUsed;
    request.updatedBy = resolvedBy;
    request.updatedAt = now;

    // Calculate resolution time
    const resolutionTime =
      (now.getTime() - request.createdAt.getTime()) / (1000 * 60 * 60); // in hours
    request.resolutionTime = resolutionTime;

    // Check if resolution SLA was met
    if (now <= request.resolutionDeadline) {
      if (request.slaStatus !== 'breached') {
        request.slaStatus = 'met';
      }
    } else {
      request.slaStatus = 'breached';
    }

    this.checkAndUpdateSLAStatus(request);
    return this.requests.save(request);
  }

  async closeRequest(
    id: string,
    closedBy: string,
    closureNotes?: string,
  ): Promise<ServiceRequest | null> {
    const request = await this.findOne(id);
    if (!request) return null;

    request.status = ServiceRequestStatus.CLOSED;
    request.closureDate = new Date();
    request.closureNotes = closureNotes;
    request.updatedBy = closedBy;
    request.updatedAt = new Date();

    return this.requests.save(request);
  }

  async escalateRequest(
    id: string,
    escalationLevel: number,
    escalationReason: string,
    escalatedBy: string,
    escalatedTo?: string,
  ): Promise<ServiceRequest | null> {
    const request = await this.findOne(id);
    if (!request) return null;

    request.escalationLevel = escalationLevel;
    request.escalationDate = new Date();
    request.escalationReason = escalationReason;
    request.escalatedTo = escalatedTo ? [escalatedTo] : [];
    request.updatedBy = escalatedBy;
    request.updatedAt = new Date();

    return this.requests.save(request);
  }

  async cancelRequest(
    id: string,
    cancellationReason: string,
    cancelledBy: string,
  ): Promise<ServiceRequest | null> {
    const request = await this.findOne(id);
    if (!request) return null;

    request.status = ServiceRequestStatus.CANCELLED;
    request.cancellationDate = new Date();
    request.cancellationReason = cancellationReason;
    request.updatedBy = cancelledBy;
    request.updatedAt = new Date();

    return this.requests.save(request);
  }

  async getOverdueRequests(): Promise<ServiceRequest[]> {
    const now = new Date();
    return (await this.requests.all()).filter((request) => {
      const isOpen = [
        ServiceRequestStatus.OPEN,
        ServiceRequestStatus.ACKNOWLEDGED,
        ServiceRequestStatus.IN_PROGRESS,
      ].includes(request.status);

      const isPastDeadline = request.resolutionDeadline < now;

      return isOpen && isPastDeadline;
    });
  }

  private checkAndUpdateSLAStatus(request: ServiceRequest): void {
    const now = new Date();

    // Check if request is overdue
    if (
      [
        ServiceRequestStatus.OPEN,
        ServiceRequestStatus.ACKNOWLEDGED,
        ServiceRequestStatus.IN_PROGRESS,
      ].includes(request.status)
    ) {
      if (now > request.resolutionDeadline) {
        request.isOverdue = true;
        request.slaStatus = 'breached';
      } else if (now > request.responseDeadline && !request.acknowledgedDate) {
        request.slaStatus = 'at_risk';
      }
    }
  }

  async getSLADashboard() {
    const allRequests = await this.requests.all();
    const openRequests = allRequests.filter(
      (r) => r.status === ServiceRequestStatus.OPEN,
    );
    const overdueRequests = await this.getOverdueRequests();

    const totalClosed = allRequests.filter(
      (r) => r.status === ServiceRequestStatus.CLOSED,
    ).length;
    const slaMetCount = allRequests.filter((r) => r.slaStatus === 'met').length;

    return {
      totalRequests: allRequests.length,
      openRequests: openRequests.length,
      overdueRequests: overdueRequests.length,
      slaComplianceRate: totalClosed > 0 ? (slaMetCount / totalClosed) * 100 : 0,
      averageResponseTime:
        this.calculateAverageTime('responseTime', allRequests),
      averageResolutionTime: this.calculateAverageTime(
        'resolutionTime',
        allRequests,
      ),
      byPriority: this.getRequestsByPriority(allRequests),
      byStatus: this.getRequestsByStatus(allRequests),
    };
  }

  private calculateAverageTime(
    field: 'responseTime' | 'resolutionTime',
    requests: ServiceRequest[],
  ): number {
    const validRequests = requests.filter((r) => r[field] !== undefined);
    if (validRequests.length === 0) return 0;

    const total = validRequests.reduce((sum, r) => sum + (r[field] || 0), 0);
    return total / validRequests.length;
  }

  private getRequestsByPriority(requests: ServiceRequest[]) {
    return {
      p1_critical: requests.filter(
        (r) => r.priority === ServiceRequestPriority.P1_CRITICAL,
      ).length,
      p2_high: requests.filter(
        (r) => r.priority === ServiceRequestPriority.P2_HIGH,
      ).length,
      p3_medium: requests.filter(
        (r) => r.priority === ServiceRequestPriority.P3_MEDIUM,
      ).length,
      p4_low: requests.filter(
        (r) => r.priority === ServiceRequestPriority.P4_LOW,
      ).length,
    };
  }

  private getRequestsByStatus(requests: ServiceRequest[]) {
    return {
      open: requests.filter(
        (r) => r.status === ServiceRequestStatus.OPEN,
      ).length,
      acknowledged: requests.filter(
        (r) => r.status === ServiceRequestStatus.ACKNOWLEDGED,
      ).length,
      in_progress: requests.filter(
        (r) => r.status === ServiceRequestStatus.IN_PROGRESS,
      ).length,
      resolved: requests.filter(
        (r) => r.status === ServiceRequestStatus.RESOLVED,
      ).length,
      closed: requests.filter(
        (r) => r.status === ServiceRequestStatus.CLOSED,
      ).length,
      cancelled: requests.filter(
        (r) => r.status === ServiceRequestStatus.CANCELLED,
      ).length,
    };
  }

  async getStatistics() {
    return this.getSLADashboard();
  }

  async remove(id: string): Promise<{ message: string }> {
    if (!(await this.requests.remove(id))) {
      return { message: 'Service request not found' };
    }
    return { message: 'Service request deleted successfully' };
  }
  async checkSpareAvailability(partId: string, siteId: string): Promise<{
    available: boolean;
    source: 'site' | 'factory' | 'oem' | 'none';
    quantity: number;
    leadTime: number; // in hours
  }> {
    // 1. Check Site Inventory
    // Mock: 30% chance available at site
    if (Math.random() > 0.7) {
      return { available: true, source: 'site', quantity: 5, leadTime: 0 };
    }

    // 2. Check Factory Store
    // Mock: 50% chance available at factory
    if (Math.random() > 0.5) {
      return { available: true, source: 'factory', quantity: 20, leadTime: 24 }; // 24h shipping
    }

    // 3. Check OEM Procurement (or assume available to order)
    return { available: true, source: 'oem', quantity: 100, leadTime: 168 }; // 7 days
  }
}
