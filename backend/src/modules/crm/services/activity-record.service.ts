import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ActivityRecord } from '../entities/activity-record.entity';
import { CrmActivityLike } from '../entities/crm-activity-like.entity';

@Injectable()
export class ActivityRecordService {
  constructor(
    @InjectRepository(ActivityRecord)
    private readonly repo: Repository<ActivityRecord>,
    @InjectRepository(CrmActivityLike)
    private readonly likeRepo: Repository<CrmActivityLike>,
  ) {}

  async findAll(filters?: {
    companyId?: string;
    type?: string;
    status?: string;
    relatedType?: string;
    relatedId?: string;
    contactId?: string;
    customerId?: string;
  }): Promise<ActivityRecord[]> {
    const where: Record<string, any> = {};
    if (filters?.relatedType) where.relatedType = filters.relatedType;
    if (filters?.relatedId) where.relatedId = filters.relatedId;
    if (filters?.companyId) where.companyId = filters.companyId;
    if (filters?.type) where.type = filters.type;
    if (filters?.status) where.status = filters.status;
    if (filters?.contactId) where.contactId = filters.contactId;
    if (filters?.customerId) {
      // A customer's activities: linked through customerId, or logged on the customer itself.
      return this.repo.find({
        where: [
          { ...where, customerId: filters.customerId },
          { ...where, relatedType: 'customer', relatedId: filters.customerId },
        ],
        order: { createdAt: 'DESC' },
      });
    }
    return this.repo.find({ where, order: { createdAt: 'DESC' } });
  }

  async findOne(id: string): Promise<ActivityRecord> {
    const row = await this.repo.findOne({ where: { id } });
    if (!row) throw new NotFoundException(`Activity ${id} not found`);
    return row;
  }

  async create(data: Partial<ActivityRecord>): Promise<ActivityRecord> {
    return this.repo.save(this.repo.create(data));
  }

  async update(id: string, data: Partial<ActivityRecord>): Promise<ActivityRecord> {
    const row = await this.findOne(id);
    Object.assign(row, data);
    return this.repo.save(row);
  }

  /** Marks an activity done: status `completed` and completedAt now (kept if already set). */
  async complete(id: string): Promise<ActivityRecord> {
    const row = await this.findOne(id);
    row.status = 'completed';
    row.completedAt = row.completedAt ?? new Date();
    return this.repo.save(row);
  }

  /**
   * Timeline entries for one record (e.g. a lead), newest first, in the shape
   * the lead detail timeline renders.
   */
  async timelineFor(relatedType: string, relatedId: string) {
    const rows = await this.repo.find({
      where: { relatedType, relatedId },
      order: { createdAt: 'DESC' },
    });
    return rows.map((r) => ({
      id: r.id,
      leadId: relatedId,
      type: r.type,
      title: r.subject,
      description: r.description ?? '',
      performedBy: r.assignedTo ?? '',
      timestamp: (r.completedAt ?? r.scheduledAt ?? r.createdAt)?.toISOString?.() ?? '',
      metadata: {
        duration: r.durationMinutes != null ? `${r.durationMinutes} min` : undefined,
        outcome: r.outcome ?? undefined,
        status: r.status,
      },
    }));
  }

  async remove(id: string): Promise<void> {
    const row = await this.findOne(id);
    await this.likeRepo.delete({ activityId: id });
    await this.repo.remove(row);
  }

  /** User ids that liked each activity, so a list needs one request, not one per row. */
  async likersByActivity(): Promise<Record<string, string[]>> {
    const byActivity: Record<string, string[]> = {};
    for (const like of await this.likeRepo.find())
      (byActivity[like.activityId] ??= []).push(like.userId);
    return byActivity;
  }

  /** User IDs that have liked a given activity. */
  async getLikers(id: string): Promise<string[]> {
    const likes = await this.likeRepo.find({ where: { activityId: id } });
    return likes.map((l) => l.userId);
  }

  /**
   * Toggle a like for a user on an activity. Inserts the like if absent,
   * removes it if present, then re-syncs the cached `likeCount`.
   */
  async toggleLike(
    id: string,
    userId: string,
  ): Promise<{ liked: boolean; likeCount: number; likes: string[] }> {
    const activity = await this.findOne(id);
    const existing = await this.likeRepo.findOne({
      where: { activityId: id, userId },
    });
    let liked: boolean;
    if (existing) {
      await this.likeRepo.remove(existing);
      liked = false;
    } else {
      await this.likeRepo.save(this.likeRepo.create({ activityId: id, userId }));
      liked = true;
    }
    const likes = await this.getLikers(id);
    activity.likeCount = likes.length;
    await this.repo.save(activity);
    return { liked, likeCount: likes.length, likes };
  }
}
