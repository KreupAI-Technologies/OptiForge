import { Injectable } from '@nestjs/common';
import { DocumentCollection, DocumentStore } from '../../../common/persistence/document-store';
import { CreateFieldServiceJobDto } from '../dto/create-field-service-job.dto';
import { UpdateFieldServiceJobDto } from '../dto/update-field-service-job.dto';
import {
  FieldServiceJob,
  FieldServiceJobStatus,
  ServiceReport,
} from '../entities/field-service.entity';

@Injectable()
export class FieldServiceService {
  // Stored in app_documents (were process-memory arrays, lost on restart).
  private readonly jobs: DocumentCollection<FieldServiceJob>;
  private readonly reports: DocumentCollection<ServiceReport>;

  constructor(store: DocumentStore) {
    this.jobs = store.collection<FieldServiceJob>('after-sales.field-service-jobs');
    this.reports = store.collection<ServiceReport>('after-sales.service-reports');
  }

  async createJob(createFieldServiceJobDto: CreateFieldServiceJobDto): Promise<FieldServiceJob> {
    const seq = await this.jobs.nextNumber();
    const job: FieldServiceJob = {
      id: `FSJ-${String(seq).padStart(6, '0')}`,
      jobNumber: `FS-${new Date().getFullYear()}-${String(seq).padStart(6, '0')}`,
      status: FieldServiceJobStatus.SCHEDULED,
      ...createFieldServiceJobDto,
      travelDistance: 0,
      laborHours: 0,
      diagnosisCompleted: false,
      customerPresent: false,
      customerDemonstration: false,
      customerTraining: false,
      customerSatisfied: false,
      workPerformed: '',
      issueResolved: false,
      followUpRequired: false,
      partsCost: 0,
      laborCost: 0,
      totalCost: 0,
      billable: false,
      firstTimeFix: false,
      repeatVisit: false,
      serviceReport: {
        problemStatement: createFieldServiceJobDto.problemDescription,
        diagnosis: '',
        workPerformed: '',
      },
      createdBy: 'system',
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    return this.jobs.insert(job);
  }

  async findAllJobs(filters?: {
    status?: string;
    engineerId?: string;
    customerId?: string;
  }): Promise<FieldServiceJob[]> {
    const allJobs = await this.jobs.all();
    let filtered = allJobs;

    if (filters?.status) {
      filtered = filtered.filter((j) => j.status === filters.status);
    }
    if (filters?.engineerId) {
      filtered = filtered.filter((j) => j.assignedEngineerId === filters.engineerId);
    }
    if (filters?.customerId) {
      filtered = filtered.filter((j) => j.customerId === filters.customerId);
    }

    return filtered;
  }

  findOneJob(id: string): Promise<FieldServiceJob | null> {
    return this.jobs.get(id);
  }

  async updateJob(
    id: string,
    updateFieldServiceJobDto: UpdateFieldServiceJobDto,
  ): Promise<FieldServiceJob | null> {
    const existing = await this.jobs.get(id);
    if (!existing) return null;

    return this.jobs.save({
      ...existing,
      ...updateFieldServiceJobDto,
      id: existing.id,
      updatedAt: new Date(),
    } as FieldServiceJob);
  }

  async assignEngineer(
    id: string,
    engineerId: string,
    engineerName: string,
    assignedBy: string,
  ): Promise<FieldServiceJob | null> {
    const job = await this.findOneJob(id);
    if (!job) return null;

    job.assignedEngineerId = engineerId;
    job.assignedEngineerName = engineerName;
    job.updatedBy = assignedBy;
    job.updatedAt = new Date();

    return this.jobs.save(job);
  }

  async dispatchJob(id: string, dispatchedBy: string): Promise<FieldServiceJob | null> {
    const job = await this.findOneJob(id);
    if (!job) return null;

    job.status = FieldServiceJobStatus.DISPATCHED;
    job.dispatchedAt = new Date();
    job.dispatchedBy = dispatchedBy;
    job.updatedBy = dispatchedBy;
    job.updatedAt = new Date();

    return this.jobs.save(job);
  }

  async checkIn(
    id: string,
    engineerId: string,
    location?: { latitude: number; longitude: number },
    notes?: string,
  ): Promise<FieldServiceJob | null> {
    const job = await this.findOneJob(id);
    if (!job) return null;

    if (job.assignedEngineerId !== engineerId) {
      throw new Error('Only assigned engineer can check in');
    }

    const now = new Date();
    job.status = FieldServiceJobStatus.IN_PROGRESS;
    job.checkInTime = now;
    job.checkInLocation = location;
    job.actualStartTime = now;
    job.updatedAt = now;

    return this.jobs.save(job);
  }

  async checkOut(
    id: string,
    engineerId: string,
    location?: { latitude: number; longitude: number },
    workSummary?: string,
  ): Promise<FieldServiceJob | null> {
    const job = await this.findOneJob(id);
    if (!job) return null;

    if (job.assignedEngineerId !== engineerId) {
      throw new Error('Only assigned engineer can check out');
    }

    const now = new Date();
    job.checkOutTime = now;
    job.checkOutLocation = location;
    job.actualEndTime = now;
    job.updatedAt = now;

    // Calculate actual duration
    if (job.actualStartTime) {
      const duration =
        (now.getTime() - job.actualStartTime.getTime()) / (1000 * 60 * 60); // in hours
      job.actualDuration = duration;
    }

    return this.jobs.save(job);
  }

  async recordPartsConsumed(
    id: string,
    parts: Array<{
      partId: string;
      partName: string;
      quantity: number;
      cost: number;
    }>,
    recordedBy: string,
  ): Promise<FieldServiceJob | null> {
    const job = await this.findOneJob(id);
    if (!job) return null;

    job.partsUsed = parts.map(p => ({
      ...p,
      serialNumbers: []
    }));
    job.updatedBy = recordedBy;
    job.updatedAt = new Date();

    return this.jobs.save(job);
  }

  async submitServiceReport(
    id: string,
    reportData: {
      workPerformed: string;
      partsReplaced?: string[];
      issuesFound?: string[];
      recommendations?: string[];
      customerSignature?: string;
      customerFeedback?: string;
      photos?: string[];
      submittedBy: string;
    },
  ): Promise<ServiceReport> {
    const job = await this.findOneJob(id);
    if (!job) {
      throw new Error('Job not found');
    }

    const seq = await this.reports.nextNumber();
    const report: ServiceReport = {
      id: `SR-${String(seq).padStart(6, '0')}`,
      reportNumber: `SRPT-${new Date().getFullYear()}-${String(seq).padStart(6, '0')}`,
      fieldServiceJobId: id,
      engineerId: job.assignedEngineerId,
      engineerName: job.assignedEngineerName,
      customerId: job.customerId,
      customerName: job.customerName,
      equipmentId: job.equipmentId || 'unknown',
      equipmentModel: job.equipmentModel || 'unknown',
      equipmentSerialNumber: job.equipmentSerialNumber || 'unknown',
      problemReported: job.problemDescription,
      symptomsObserved: job.symptomsReported || [],
      diagnosis: job.diagnosisNotes || '',
      rootCause: job.rootCause || '',
      workDescription: reportData.workPerformed,
      actionTaken: job.actionTaken || '',
      laborHours: job.laborHours,
      laborCost: job.laborCost,
      partsCost: job.partsCost,
      otherCosts: job.otherCosts || 0,
      totalCost: job.totalCost,
      issueResolved: job.issueResolved,
      resolutionStatus: job.issueResolved ? 'resolved' : 'pending',
      followUpRequired: job.followUpRequired,
      customerPresent: job.customerPresent,
      customerSignature: reportData.customerSignature || '',
      signedDate: new Date(),
      qualityCheckCompleted: false,
      createdBy: 'system',
      serviceDate: job.actualStartTime || new Date(),
      ...reportData,
      partsReplaced: reportData.partsReplaced ? (reportData.partsReplaced as any[]).map(p => typeof p === 'string' ? { partNumber: p, partName: 'Unknown', quantity: 1 } : p) : [],
      reportStatus: 'submitted',
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    await this.reports.insert(report);

    // Update job with service report
    job.serviceReport = {
      problemStatement: reportData.issuesFound?.join(', ') || '',
      diagnosis: '',
      workPerformed: reportData.workPerformed,
      partsReplaced: reportData.partsReplaced,
      recommendations: reportData.recommendations?.join(', ')
    };
    job.updatedAt = new Date();
    await this.jobs.save(job);

    return report;
  }

  async completeJob(
    id: string,
    completedBy: string,
    completionNotes?: string,
  ): Promise<FieldServiceJob | null> {
    const job = await this.findOneJob(id);
    if (!job) return null;

    job.status = FieldServiceJobStatus.COMPLETED;
    job.completedAt = new Date();
    job.completedBy = completedBy;
    job.updatedBy = completedBy;
    job.updatedAt = new Date();

    return this.jobs.save(job);
  }

  async cancelJob(
    id: string,
    cancellationReason: string,
    cancelledBy: string,
  ): Promise<FieldServiceJob | null> {
    const job = await this.findOneJob(id);
    if (!job) return null;

    job.status = FieldServiceJobStatus.CANCELLED;
    job.cancellationDate = new Date();
    job.cancellationReason = cancellationReason;
    job.updatedBy = cancelledBy;
    job.updatedAt = new Date();

    return this.jobs.save(job);
  }

  async getScheduledJobs(engineerId?: string, date?: Date): Promise<FieldServiceJob[]> {
    const allJobs = await this.jobs.all();
    let filtered = allJobs.filter(
      (job) =>
        job.status === FieldServiceJobStatus.SCHEDULED ||
        job.status === FieldServiceJobStatus.DISPATCHED,
    );

    if (engineerId) {
      filtered = filtered.filter((job) => job.assignedEngineerId === engineerId);
    }

    if (date) {
      const targetDate = new Date(date);
      targetDate.setHours(0, 0, 0, 0);
      const nextDay = new Date(targetDate);
      nextDay.setDate(nextDay.getDate() + 1);

      filtered = filtered.filter((job) => {
        if (!job.scheduledDate) return false;
        const jobDate = new Date(job.scheduledDate);
        jobDate.setHours(0, 0, 0, 0);
        return jobDate >= targetDate && jobDate < nextDay;
      });
    }

    return filtered.sort(
      (a, b) =>
        (a.scheduledDate ? new Date(a.scheduledDate).getTime() : 0) - (b.scheduledDate ? new Date(b.scheduledDate).getTime() : 0),
    );
  }

  async getEngineerSchedule(
    engineerId: string,
    startDate?: Date,
    endDate?: Date,
  ): Promise<FieldServiceJob[]> {
    const allJobs = await this.jobs.all();
    let filtered = allJobs.filter((job) => job.assignedEngineerId === engineerId);

    if (startDate) {
      filtered = filtered.filter(
        (job) => job.scheduledDate && new Date(job.scheduledDate) >= startDate,
      );
    }

    if (endDate) {
      filtered = filtered.filter(
        (job) => job.scheduledDate && new Date(job.scheduledDate) <= endDate,
      );
    }

    return filtered.sort(
      (a, b) =>
        (a.scheduledDate ? new Date(a.scheduledDate).getTime() : 0) - (b.scheduledDate ? new Date(b.scheduledDate).getTime() : 0),
    );
  }

  async getEngineerPerformance(engineerId: string) {
    const allReports = await this.reports.all();
    const allJobs = await this.jobs.all();
    const engineerJobs = allJobs.filter((job) => job.assignedEngineerId === engineerId);
    const completedJobs = engineerJobs.filter(
      (job) => job.status === FieldServiceJobStatus.COMPLETED,
    );

    // Calculate average job duration
    const jobsWithDuration = completedJobs.filter(
      (job) => job.actualDuration !== undefined,
    );
    const averageJobDuration =
      jobsWithDuration.length > 0
        ? jobsWithDuration.reduce((sum, job) => sum + (job.actualDuration || 0), 0) /
        jobsWithDuration.length
        : 0;

    // Calculate on-time completion rate
    const onTimeJobs = completedJobs.filter((job) => {
      if (!job.scheduledDate || !job.completedAt) return false;
      const scheduledEnd = new Date(job.scheduledDate);
      scheduledEnd.setHours(
        scheduledEnd.getHours() + (job.estimatedDuration || 0),
      );
      return new Date(job.completedAt) <= scheduledEnd;
    });

    // Get engineer's service reports
    const engineerReports = allReports.filter(
      (report) => report.engineerId === engineerId,
    );

    return {
      totalJobs: engineerJobs.length,
      completedJobs: completedJobs.length,
      inProgressJobs: engineerJobs.filter(
        (job) => job.status === FieldServiceJobStatus.IN_PROGRESS,
      ).length,
      scheduledJobs: engineerJobs.filter(
        (job) => job.status === FieldServiceJobStatus.SCHEDULED,
      ).length,
      completionRate:
        engineerJobs.length > 0
          ? (completedJobs.length / engineerJobs.length) * 100
          : 0,
      onTimeCompletionRate:
        completedJobs.length > 0
          ? (onTimeJobs.length / completedJobs.length) * 100
          : 0,
      averageJobDuration,
      totalReports: engineerReports.length,
    };
  }

  async getStatistics() {
    const allReports = await this.reports.all();
    const allJobs = await this.jobs.all();
    const total = allJobs.length;
    const scheduled = allJobs.filter(
      (j) => j.status === FieldServiceJobStatus.SCHEDULED,
    ).length;
    const dispatched = allJobs.filter(
      (j) => j.status === FieldServiceJobStatus.DISPATCHED,
    ).length;
    const inProgress = allJobs.filter(
      (j) => j.status === FieldServiceJobStatus.IN_PROGRESS,
    ).length;
    const completed = allJobs.filter(
      (j) => j.status === FieldServiceJobStatus.COMPLETED,
    ).length;

    // Calculate average job duration
    const jobsWithDuration = allJobs.filter(
      (j) => j.actualDuration !== undefined,
    );
    const averageJobDuration =
      jobsWithDuration.length > 0
        ? jobsWithDuration.reduce((sum, j) => sum + (j.actualDuration || 0), 0) /
        jobsWithDuration.length
        : 0;

    // Total parts value
    const totalPartsValue = allJobs.reduce(
      (sum, j) => sum + (j.partsUsed || []).reduce((partSum, part) => partSum + part.cost, 0),
      0,
    );

    return {
      totalJobs: total,
      scheduledJobs: scheduled,
      dispatchedJobs: dispatched,
      inProgressJobs: inProgress,
      completedJobs: completed,
      completionRate: total > 0 ? (completed / total) * 100 : 0,
      averageJobDuration,
      totalServiceReports: allReports.length,
      totalPartsValue,
    };
  }

  async removeJob(id: string): Promise<{ message: string }> {
    if (!(await this.jobs.remove(id))) {
      return { message: 'Field service job not found' };
    }
    return { message: 'Field service job deleted successfully' };
  }
}
