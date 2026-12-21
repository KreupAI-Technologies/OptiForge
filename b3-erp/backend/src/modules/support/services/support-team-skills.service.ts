import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { companyOr } from '../../../common/tenancy/tenant-context';
import { SupportAgent } from '../entities/support-agent.entity';
import { SupportAgentSkill } from '../entities/support-agent-skill.entity';
import { SupportSkillRequirement } from '../entities/support-skill-requirement.entity';
import { SupportTrainingPlan } from '../entities/support-training-plan.entity';
import {
  AgentSkillDto,
  SKILL_LEVELS,
  SkillRequirementDto,
  TrainingPlanDto,
} from '../dto/support-team-skills.dto';

type Skill = SupportAgentSkill['skills'][number];

const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join('');
const rank = (level: string) => SKILL_LEVELS.indexOf(level);
const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** Totals the matrix row shows, from its skills. */
export function matrixTotals(skills: Skill[]) {
  return {
    totalSkills: skills.length,
    expertLevel: skills.filter((s) => s.level === 'Expert').length,
    certifications: skills.reduce((n, s) => n + (s.certifications?.length ?? 0), 0),
  };
}

/** Adds the skill, or raises it to the level and adds the certification. Never lowers a level. */
export function applyTraining(
  skills: Skill[],
  t: { skill: string; category: string | null; targetLevel: string; certification?: string | null },
  today: string,
): Skill[] {
  const existing = skills.find((s) => same(s.skillName, t.skill));
  const certs = (c: string[]) =>
    t.certification && !c.includes(t.certification) ? [...c, t.certification] : c;
  if (!existing) {
    return [
      ...skills,
      {
        skillName: t.skill,
        category: t.category ?? 'General',
        level: t.targetLevel,
        yearsExperience: 0,
        certifications: certs([]),
        lastUpdated: today,
      },
    ];
  }
  return skills.map((s) =>
    s === existing
      ? {
          ...s,
          level: rank(t.targetLevel) > rank(s.level) ? t.targetLevel : s.level,
          certifications: certs(s.certifications ?? []),
          lastUpdated: today,
        }
      : s,
  );
}

/**
 * The skills matrix per agent, skill requirements (gap analysis) and
 * training plans that feed back into the matrix.
 */
@Injectable()
export class SupportTeamSkillsService {
  constructor(
    @InjectRepository(SupportAgent) private readonly agents: Repository<SupportAgent>,
    @InjectRepository(SupportAgentSkill) private readonly matrix: Repository<SupportAgentSkill>,
    @InjectRepository(SupportSkillRequirement)
    private readonly requirements: Repository<SupportSkillRequirement>,
    @InjectRepository(SupportTrainingPlan) private readonly plans: Repository<SupportTrainingPlan>,
  ) {}

  private company() {
    return companyOr(undefined, 'company-1');
  }

  private async agent(id: string) {
    const a = await this.agents.findOne({ where: { id } });
    if (!a) throw new NotFoundException('The agent was not found');
    return a;
  }

  /** Every agent with their matrix row (an empty one when they have none yet). */
  async listMatrix() {
    const [agents, rows] = await Promise.all([
      this.agents.find({ order: { name: 'ASC' } }),
      this.matrix.find(),
    ]);
    return agents.map((a) => {
      const row = rows.find((r) => r.agentId === a.id);
      const skills = row?.skills ?? [];
      return {
        id: row?.id ?? null,
        agentId: a.id,
        agentName: a.name,
        team: a.team ?? '',
        avatar: initials(a.name),
        skills,
        ...matrixTotals(skills),
      };
    });
  }

  async setSkills(agentId: string, skills: AgentSkillDto[]) {
    const a = await this.agent(agentId);
    const names = skills.map((s) => s.skillName.trim().toLowerCase());
    if (new Set(names).size !== names.length)
      throw new BadRequestException('A skill is listed twice');
    const row =
      (await this.matrix.findOne({ where: { agentId } })) ??
      this.matrix.create({ companyId: a.companyId ?? this.company(), agentId });
    const today = new Date().toISOString().slice(0, 10);
    const previous = row.skills ?? [];
    const next: Skill[] = skills.map((s) => {
      const old = previous.find((p) => same(p.skillName, s.skillName));
      const changed =
        !old ||
        old.level !== s.level ||
        old.yearsExperience !== s.yearsExperience ||
        old.category !== s.category ||
        JSON.stringify(old.certifications ?? []) !== JSON.stringify(s.certifications);
      return {
        ...s,
        skillName: s.skillName.trim(),
        lastUpdated: changed ? today : old!.lastUpdated,
      };
    });
    Object.assign(row, {
      agentName: a.name,
      team: a.team ?? '',
      avatar: initials(a.name),
      skills: next,
      ...matrixTotals(next),
    });
    return this.matrix.save(row);
  }

  // ─── Requirements ──
  listRequirements() {
    return this.requirements.find({ order: { priority: 'ASC', skill: 'ASC' } });
  }

  async saveRequirement(id: string | null, dto: SkillRequirementDto) {
    const row = id
      ? await this.requirements.findOne({ where: { id } })
      : this.requirements.create({ companyId: this.company() });
    if (!row) throw new NotFoundException('The requirement was not found');
    Object.assign(row, { ...dto, skill: dto.skill.trim(), category: dto.category ?? null });
    return this.requirements.save(row);
  }

  async removeRequirement(id: string) {
    const row = await this.requirements.findOne({ where: { id } });
    if (!row) throw new NotFoundException('The requirement was not found');
    await this.requirements.remove(row);
    return { success: true };
  }

  // ─── Training ──
  listPlans() {
    return this.plans.find({ order: { createdAt: 'DESC' } });
  }

  async planTraining(dto: TrainingPlanDto) {
    if (!dto.agentIds.length) throw new BadRequestException('Choose at least one agent');
    const agents = await Promise.all(dto.agentIds.map((id) => this.agent(id)));
    return this.plans.save(
      agents.map((a) =>
        this.plans.create({
          companyId: a.companyId ?? this.company(),
          agentId: a.id,
          agentName: a.name,
          skill: dto.skill.trim(),
          category: dto.category ?? null,
          targetLevel: dto.targetLevel ?? 'Intermediate',
          dueDate: dto.dueDate ?? null,
          notes: dto.notes ?? null,
          status: 'Planned',
        }),
      ),
    );
  }

  async setPlanStatus(id: string, status: string, certification?: string) {
    const plan = await this.plans.findOne({ where: { id } });
    if (!plan) throw new NotFoundException('The training plan was not found');
    if (['Completed', 'Cancelled'].includes(plan.status))
      throw new BadRequestException(`The training is already ${plan.status.toLowerCase()}`);
    plan.status = status;
    if (certification) plan.certification = certification;
    if (status === 'Completed') {
      plan.completedAt = new Date();
      const row = await this.matrix.findOne({ where: { agentId: plan.agentId } });
      const skills = applyTraining(row?.skills ?? [], plan, new Date().toISOString().slice(0, 10));
      await this.setSkills(
        plan.agentId,
        skills.map(({ lastUpdated: _l, ...s }) => s as AgentSkillDto),
      );
    }
    return this.plans.save(plan);
  }
}
