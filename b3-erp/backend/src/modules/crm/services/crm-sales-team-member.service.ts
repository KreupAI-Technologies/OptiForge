import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { CrmSalesTeamMember } from '../entities/crm-sales-team-member.entity';
import { Lead } from '../entities/lead.entity';
import { ActivityRecord } from '../entities/activity-record.entity';
import { memberPerformance, teamSummary } from '../engines/sales-performance';

@Injectable()
export class CrmSalesTeamMemberService {
  constructor(
    @InjectRepository(CrmSalesTeamMember)
    private readonly repo: Repository<CrmSalesTeamMember>,
    @InjectRepository(Lead)
    private readonly leads: Repository<Lead>,
    @InjectRepository(ActivityRecord)
    private readonly activities: Repository<ActivityRecord>,
  ) {}

  /** Members (optionally of one team) with performance computed from leads and activities. */
  async findAll(teamId?: string) {
    const members = await this.repo.find({
      where: teamId ? { teamId } : {},
      order: { name: 'ASC' },
    });
    if (members.length === 0) return [];
    const [leads, activities] = await Promise.all([
      this.leads.find({
        select: ['id', 'assignedTo', 'status', 'estimatedValue', 'createdAt', 'updatedAt'],
      }),
      this.activities.find({ select: ['id', 'assignedTo', 'type'] }),
    ]);
    return members.map((m) => ({
      ...m,
      quota: Number(m.quota),
      performance: memberPerformance(m, leads, activities),
    }));
  }

  /** Per team: member count and summed performance. Keyed by team id. */
  async teamSummaries() {
    const members = await this.findAll();
    const byTeam = new Map<string, typeof members>();
    for (const m of members) {
      if (!m.teamId) continue;
      byTeam.set(m.teamId, [...(byTeam.get(m.teamId) ?? []), m]);
    }
    return Object.fromEntries([...byTeam].map(([teamId, rows]) => [teamId, teamSummary(rows)]));
  }

  async findOne(id: string): Promise<CrmSalesTeamMember> {
    const row = await this.repo.findOne({ where: { id } });
    if (!row) throw new NotFoundException(`Team member ${id} not found`);
    return row;
  }

  async create(data: Partial<CrmSalesTeamMember>): Promise<CrmSalesTeamMember> {
    return this.repo.save(this.repo.create(data));
  }

  async update(id: string, data: Partial<CrmSalesTeamMember>): Promise<CrmSalesTeamMember> {
    const row = await this.findOne(id);
    Object.assign(row, data);
    return this.repo.save(row);
  }

  async remove(id: string): Promise<void> {
    await this.repo.remove(await this.findOne(id));
  }
}
