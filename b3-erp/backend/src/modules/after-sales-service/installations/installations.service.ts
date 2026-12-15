import { Injectable } from '@nestjs/common';
import { DocumentCollection, DocumentStore } from '../../../common/persistence/document-store';
import { CreateInstallationJobDto } from '../dto/create-installation-job.dto';
import { UpdateInstallationJobDto } from '../dto/update-installation-job.dto';
import {
  Installation as InstallationJob,
  InstallationStatus,
} from '../entities/installation.entity';

@Injectable()
export class InstallationsService {
  // Stored in app_documents (was a process-memory array, lost on restart).
  private readonly jobs: DocumentCollection<InstallationJob>;

  constructor(store: DocumentStore) {
    this.jobs = store.collection<InstallationJob>('after-sales.installations');
  }

  async create(createInstallationJobDto: CreateInstallationJobDto): Promise<InstallationJob> {
    const seq = await this.jobs.nextNumber();
    const job: InstallationJob = {
      id: `INSTALL-${String(seq).padStart(6, '0')}`,
      installationNumber: `INS-${new Date().getFullYear()}-${String(seq).padStart(5, '0')}`,
      status: InstallationStatus.SCHEDULED,
      ...createInstallationJobDto,
      teamMembers: (createInstallationJobDto.teamMembers as any[]).map(m => typeof m === 'string' ? { engineerId: m, engineerName: 'Unknown', role: 'member' } : m),
      siteSurveyCompleted: false,
      siteReadiness: InstallationStatus.SCHEDULED as any, // Placeholder
      electricalReady: false,
      waterSupplyReady: false,
      gasSupplyReady: false,
      spaceReady: false,
      ventilationReady: false,
      drainageReady: false,
      siteSurveyRequired: true,
      unpackingCompleted: false,
      positioningCompleted: false,
      levelingCompleted: false,
      electricalConnectionCompleted: false,
      waterConnectionCompleted: false,
      gasConnectionCompleted: false,
      drainageConnectionCompleted: false,
      ventilationCompleted: false,
      functionalTestCompleted: false,
      performanceTestCompleted: false,
      safetyTestCompleted: false,
      trainingProvided: false,
      demonstrationCompleted: false,
      customerAcceptance: false,
      handoverCompleted: false,
      warrantyActivated: false,
      supportPeriod: 0,
      installationCost: 0,
      totalCost: 0,
      rescheduledCount: 0,
      createdBy: 'system',
      installationProgress: 0,
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    return this.jobs.insert(job);
  }

  async findAll(filters?: {
    status?: string;
    customerId?: string;
    teamLeaderId?: string;
  }): Promise<InstallationJob[]> {
    const allJobs = await this.jobs.all();
    let filtered = allJobs;

    if (filters?.status) {
      filtered = filtered.filter((j) => j.status === filters.status);
    }
    if (filters?.customerId) {
      filtered = filtered.filter((j) => j.customerId === filters.customerId);
    }
    if (filters?.teamLeaderId) {
      filtered = filtered.filter(
        (j) => j.teamLeaderId === filters.teamLeaderId,
      );
    }

    return filtered;
  }

  findOne(id: string): Promise<InstallationJob | null> {
    return this.jobs.get(id);
  }

  async update(
    id: string,
    updateInstallationJobDto: UpdateInstallationJobDto,
  ): Promise<InstallationJob | null> {
    const existing = await this.jobs.get(id);
    if (!existing) return null;

    return this.jobs.save({
      ...existing,
      ...updateInstallationJobDto,
      id: existing.id,
      teamMembers: updateInstallationJobDto.teamMembers
        ? (updateInstallationJobDto.teamMembers as any[]).map((m) =>
            typeof m === 'string' ? { engineerId: m, engineerName: 'Unknown', role: 'member' } : m,
          )
        : existing.teamMembers,
      updatedAt: new Date(),
    } as InstallationJob);
  }

  async completeSiteSurvey(
    id: string,
    surveyedBy: string,
    siteReadiness: Record<string, any>,
    recommendations: string[],
  ): Promise<InstallationJob | null> {
    const job = await this.findOne(id);
    if (!job) return null;

    job.siteSurveyCompleted = true;
    job.siteSurveyDate = new Date();
    job.siteSurveyedBy = surveyedBy;
    job.siteReadiness = siteReadiness;
    job.sitePreparationRecommendations = recommendations;
    job.updatedAt = new Date();

    return this.jobs.save(job);
  }

  async scheduleInstallation(
    id: string,
    scheduledDate: Date,
    estimatedDuration: number,
    teamLeaderId: string,
    teamLeaderName: string,
    teamMembers: string[],
    updatedBy: string,
  ): Promise<InstallationJob | null> {
    const job = await this.findOne(id);
    if (!job) return null;

    job.status = InstallationStatus.SCHEDULED;
    job.scheduledDate = scheduledDate;
    job.estimatedDuration = estimatedDuration;
    job.teamLeaderId = teamLeaderId;
    job.teamLeaderName = teamLeaderName;
    job.teamMembers = teamMembers.map(m => ({ engineerId: m, engineerName: 'Unknown', role: 'member' }));
    job.updatedBy = updatedBy;
    job.updatedAt = new Date();

    return this.jobs.save(job);
  }

  async startInstallation(id: string, startedBy: string): Promise<InstallationJob | null> {
    const job = await this.findOne(id);
    if (!job) return null;

    job.status = InstallationStatus.IN_PROGRESS;
    job.actualStartDate = new Date();
    job.updatedBy = startedBy;
    job.updatedAt = new Date();

    return this.jobs.save(job);
  }

  async completeInstallation(
    id: string,
    completedBy: string,
    testResults?: Record<string, any>,
    commissioningNotes?: string,
    trainingProvided?: boolean,
    documentationHandedOver?: string[],
  ): Promise<InstallationJob | null> {
    const job = await this.findOne(id);
    if (!job) return null;

    const now = new Date();
    job.status = InstallationStatus.COMPLETED;
    job.actualCompletionDate = now;
    job.installationProgress = 100;
    job.testResults = testResults;
    job.commissioningDate = now;
    job.commissioningNotes = commissioningNotes;
    job.trainingProvided = trainingProvided ?? false;
    job.documentationHandedOver = documentationHandedOver;
    job.updatedBy = completedBy;
    job.updatedAt = now;

    // Calculate actual duration
    if (job.actualStartDate) {
      const duration =
        (now.getTime() - job.actualStartDate.getTime()) / (1000 * 60 * 60); // in hours
      job.actualDuration = duration;
    }

    return this.jobs.save(job);
  }

  async handoverToCustomer(
    id: string,
    customerSignature: string,
    customerFeedback?: string,
    handedOverBy?: string,
  ): Promise<InstallationJob | null> {
    const job = await this.findOne(id);
    if (!job) return null;

    job.status = InstallationStatus.HANDED_OVER;
    job.handoverDate = new Date();
    job.customerSignature = customerSignature;
    job.customerFeedback = customerFeedback;
    job.handedOverBy = handedOverBy;
    job.updatedAt = new Date();

    return this.jobs.save(job);
  }

  async cancelInstallation(
    id: string,
    cancellationReason: string,
    cancelledBy: string,
  ): Promise<InstallationJob | null> {
    const job = await this.findOne(id);
    if (!job) return null;

    job.status = InstallationStatus.CANCELLED;
    job.cancellationDate = new Date();
    job.cancellationReason = cancellationReason;
    job.updatedBy = cancelledBy;
    job.updatedAt = new Date();

    return this.jobs.save(job);
  }

  async getScheduledJobs(startDate?: Date, endDate?: Date): Promise<InstallationJob[]> {
    const allJobs = await this.jobs.all();
    let filtered = allJobs.filter(
      (job) =>
        job.status === InstallationStatus.SCHEDULED && job.scheduledDate,
    );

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

  async getStatistics() {
    const allJobs = await this.jobs.all();
    const total = allJobs.length;
    const scheduled = allJobs.filter(
      (j) => j.status === InstallationStatus.SCHEDULED,
    ).length;
    const inProgress = allJobs.filter(
      (j) => j.status === InstallationStatus.IN_PROGRESS,
    ).length;
    const completed = allJobs.filter(
      (j) => j.status === InstallationStatus.COMPLETED,
    ).length;
    const handedOver = allJobs.filter(
      (j) => j.status === InstallationStatus.HANDED_OVER,
    ).length;

    // Calculate average installation time
    const completedJobs = allJobs.filter(
      (j) => j.actualDuration !== undefined,
    );
    const averageInstallationTime =
      completedJobs.length > 0
        ? completedJobs.reduce((sum, j) => sum + (j.actualDuration || 0), 0) /
        completedJobs.length
        : 0;

    // Calculate on-time completion rate
    const jobsWithSchedule = allJobs.filter(
      (j) =>
        j.scheduledDate &&
        j.actualCompletionDate &&
        j.status === InstallationStatus.COMPLETED,
    );
    const onTimeJobs = jobsWithSchedule.filter((j) => {
      if (!j.scheduledDate || !j.actualCompletionDate) return false;
      const scheduledEnd = new Date(j.scheduledDate);
      scheduledEnd.setHours(
        scheduledEnd.getHours() + (j.estimatedDuration || 0),
      );
      return new Date(j.actualCompletionDate) <= scheduledEnd;
    });

    return {
      totalJobs: total,
      scheduledJobs: scheduled,
      inProgressJobs: inProgress,
      completedJobs: completed,
      handedOverJobs: handedOver,
      completionRate: total > 0 ? (completed / total) * 100 : 0,
      onTimeCompletionRate:
        jobsWithSchedule.length > 0
          ? (onTimeJobs.length / jobsWithSchedule.length) * 100
          : 0,
      averageInstallationTime,
      siteSurveyCompletionRate:
        total > 0
          ? (allJobs.filter((j) => j.siteSurveyCompleted).length / total) *
          100
          : 0,
    };
  }

  async remove(id: string): Promise<{ message: string }> {
    if (!(await this.jobs.remove(id))) {
      return { message: 'Installation job not found' };
    }
    return { message: 'Installation job deleted successfully' };
  }
}
