import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ServiceRequestRecord } from '../entities/service-request-record.entity';
import { ServiceRequestsService } from '../service-requests/service-requests.service';

const OPEN = ['open', 'acknowledged', 'in_progress', 'on_hold'];

/**
 * KPI tiles and recent tickets of the after-sales landing page, worked out
 * from the company's service requests (service_requests).
 */
@Injectable()
export class AfterSalesOverviewService {
  constructor(
    @InjectRepository(ServiceRequestRecord) private readonly repo: Repository<ServiceRequestRecord>,
    private readonly requests: ServiceRequestsService,
  ) {}

  async getOverview() {
    const all = await this.repo.find({ where: { isActive: true }, order: { createdAt: 'DESC' } });
    const now = new Date();
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
    const open = all.filter((r) => OPEN.includes(r.status));
    const done = all.filter((r) => r.completedAt);
    const rated = all.filter((r) => r.customerRating != null);
    const avg = (xs: number[]) => (xs.length ? Math.round((xs.reduce((s, x) => s + x, 0) / xs.length) * 10) / 10 : 0);
    const stats = {
      totalTickets: all.length,
      openTickets: open.length,
      resolvedTickets: all.filter((r) => ['resolved', 'closed'].includes(r.status)).length,
      avgResolutionTime: avg(
        done.map((r) => (new Date(r.completedAt!).getTime() - new Date(r.createdAt).getTime()) / 3_600_000),
      ),
      customerSatisfaction: avg(rated.map((r) => r.customerRating!)),
      activeServiceCalls: all.filter((r) => r.status === 'in_progress').length,
      warrantyClaimsThisMonth: all.filter((r) => r.warrantyApplicable && new Date(r.createdAt) >= monthStart).length,
      /** Share of open requests that have a technician. */
      technicianUtilization: open.length
        ? Math.round((open.filter((r) => r.assignedTechnician).length / open.length) * 1000) / 10
        : 0,
      pendingParts: all.filter((r) => r.status === 'on_hold').length,
      scheduledVisits: open.filter((r) => r.scheduledDate && new Date(r.scheduledDate) >= now).length,
    };
    const recentTickets = all.slice(0, 10).map((r) => {
      const v = this.requests.view(r);
      return {
        id: r.id,
        requestNumber: r.requestNumber,
        customer: r.customerName,
        product: [r.productName, r.serialNumber ? `(SN: ${r.serialNumber})` : null].filter(Boolean).join(' ') || '-',
        issue: r.problemReported ?? r.issueDescription,
        status: r.status,
        priority: r.priority,
        assignedTo: r.assignedTechnician ?? 'Not assigned',
        createdDate: new Date(r.createdAt).toISOString().slice(0, 10),
        estimatedResolution: r.slaResolutionDue ? new Date(r.slaResolutionDue).toISOString().slice(0, 10) : '',
        satisfaction: r.customerRating,
        slaStatus: v.slaStatus,
        responseDeadline: r.slaResponseDue ? new Date(r.slaResponseDue).toISOString() : '',
        resolutionDeadline: r.slaResolutionDue ? new Date(r.slaResolutionDue).toISOString() : '',
      };
    });
    return { stats, recentTickets };
  }

  /** Open requests with their SLA clock, for the live SLA view. */
  async getSlaLive() {
    const dash = await this.requests.slaDashboard();
    const open = await this.requests.findAll({ status: OPEN.join(',') });
    return {
      tickets: open.map((r) => ({
        id: r.id,
        ticketNumber: r.requestNumber,
        customer: r.customerName,
        priority: r.priority,
        status: r.slaStatus,
        responseDeadline: r.slaResponseDue,
        resolutionDeadline: r.slaResolutionDue,
        timeRemaining: r.hoursToResolutionDue != null ? Math.round(r.hoursToResolutionDue * 60) : null,
        assignedTo: r.assignedTechnician,
        issueType: r.subject,
      })),
      stats: {
        compliance: dash.slaComplianceRate,
        metSLA: open.filter((r) => r.slaStatus === 'on_track').length,
        atRisk: dash.atRisk,
        breached: dash.breachedOpen,
        avgResponse: dash.averageResponseHours,
      },
    };
  }
}
