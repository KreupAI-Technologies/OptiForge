import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, IsNull, Repository } from 'typeorm';
import { PmWbsNodeEntity } from '../entities/pm-wbs-node.entity';
import { companyOr } from '../../../common/tenancy/tenant-context';
import { PmWbsNodeDto, WbsProgressDto } from '../dto/pm-wbs.dto';

type TemplateNode = { name: string; type: string; hours?: number; children?: TemplateNode[] };

/** Standard work breakdowns a project can start from. */
export const WBS_TEMPLATES: Record<string, { name: string; nodes: TemplateNode[] }> = {
  'commercial-kitchen': {
    name: 'Commercial Kitchen Installation',
    nodes: [
      {
        name: 'Project Initiation',
        type: 'Phase',
        children: [
          { name: 'Site Survey', type: 'Activity', hours: 24 },
          { name: 'Requirements Analysis', type: 'Activity', hours: 32 },
          { name: 'Project Planning', type: 'Activity', hours: 24 },
        ],
      },
      {
        name: 'Design & Engineering',
        type: 'Phase',
        children: [
          { name: 'Layout Design', type: 'Activity', hours: 60 },
          { name: 'MEP Drawings', type: 'Activity', hours: 48 },
          { name: 'Client Design Approval', type: 'Milestone', hours: 8 },
        ],
      },
      {
        name: 'Procurement & Fabrication',
        type: 'Phase',
        children: [
          { name: 'Equipment Procurement', type: 'Activity', hours: 40 },
          { name: 'Custom Fabrication', type: 'Activity', hours: 160 },
          { name: 'Quality Inspection', type: 'Activity', hours: 24 },
        ],
      },
      {
        name: 'Installation',
        type: 'Phase',
        children: [
          { name: 'Site Preparation', type: 'Activity', hours: 40 },
          { name: 'Equipment Installation', type: 'Activity', hours: 120 },
          { name: 'Gas, Water & Electrical Hook-up', type: 'Activity', hours: 60 },
        ],
      },
      {
        name: 'Commissioning & Handover',
        type: 'Phase',
        children: [
          { name: 'Testing & Commissioning', type: 'Activity', hours: 40 },
          { name: 'Staff Training', type: 'Activity', hours: 16 },
          { name: 'Documentation Handover', type: 'Deliverable', hours: 16 },
        ],
      },
    ],
  },
  'cold-room': {
    name: 'Cold Room Setup',
    nodes: [
      {
        name: 'Design',
        type: 'Phase',
        children: [
          { name: 'Heat Load Calculation', type: 'Activity', hours: 16 },
          { name: 'Panel Layout', type: 'Activity', hours: 24 },
        ],
      },
      {
        name: 'Supply',
        type: 'Phase',
        children: [
          { name: 'PUF Panels', type: 'Activity', hours: 40 },
          { name: 'Refrigeration Unit', type: 'Activity', hours: 24 },
        ],
      },
      {
        name: 'Installation',
        type: 'Phase',
        children: [
          { name: 'Panel Erection', type: 'Activity', hours: 60 },
          { name: 'Refrigeration Piping', type: 'Activity', hours: 40 },
          { name: 'Electrical & Controls', type: 'Activity', hours: 24 },
        ],
      },
      {
        name: 'Commissioning',
        type: 'Phase',
        children: [
          { name: 'Pull-down Test', type: 'Activity', hours: 16 },
          { name: 'Handover', type: 'Milestone', hours: 8 },
        ],
      },
    ],
  },
  switchgear: {
    name: 'Switchgear Manufacturing',
    nodes: [
      {
        name: 'Engineering',
        type: 'Phase',
        children: [
          { name: 'Single Line Diagram', type: 'Activity', hours: 24 },
          { name: 'GA Drawings', type: 'Activity', hours: 32 },
        ],
      },
      {
        name: 'Manufacturing',
        type: 'Phase',
        children: [
          { name: 'Sheet Metal Fabrication', type: 'Activity', hours: 80 },
          { name: 'Busbar & Wiring', type: 'Activity', hours: 60 },
        ],
      },
      {
        name: 'Testing',
        type: 'Phase',
        children: [
          { name: 'Routine Tests', type: 'Activity', hours: 24 },
          { name: 'Factory Acceptance Test', type: 'Milestone', hours: 8 },
        ],
      },
    ],
  },
};

const statusFor = (progress: number) =>
  progress >= 100 ? 'Completed' : progress > 0 ? 'In Progress' : 'Not Started';

/**
 * Work breakdown structure: a tree of phases, activities and tasks per
 * project. Progress is entered on a node and rolled up to its parents
 * (weighted by estimated hours); moves keep the tree acyclic and re-level the
 * subtree; dependencies must point at other existing nodes without a cycle.
 */
@Injectable()
export class PmWbsService {
  constructor(
    @InjectRepository(PmWbsNodeEntity)
    private readonly repo: Repository<PmWbsNodeEntity>,
  ) {}

  async findAll(
    companyId = companyOr(undefined, 'default'),
    status?: string,
    projectId?: string,
  ): Promise<PmWbsNodeEntity[]> {
    const where: any = { companyId: companyOr(companyId, 'default') };
    if (status) where.status = status;
    if (projectId) where.projectId = projectId;
    return this.repo.find({ where, order: { code: 'ASC', createdAt: 'ASC' } });
  }

  async findOne(id: string): Promise<PmWbsNodeEntity> {
    const row = await this.repo.findOne({ where: { id } });
    if (!row) throw new NotFoundException(`WBS node ${id} not found`);
    return row;
  }

  templates() {
    const count = (ns: TemplateNode[]): number =>
      ns.reduce((n, x) => n + 1 + count(x.children ?? []), 0);
    return Object.entries(WBS_TEMPLATES).map(([id, t]) => ({
      id,
      name: t.name,
      packages: count(t.nodes),
    }));
  }

  /** Next child code under a parent: "1.2" -> "1.2.3"; top level "1.0" style "N". */
  private async nextCode(
    em: EntityManager,
    parent: PmWbsNodeEntity | null,
    projectId?: string | null,
  ) {
    const siblings = await em.find(PmWbsNodeEntity, {
      where: parent
        ? { parentId: parent.id }
        : { parentId: IsNull(), ...(projectId ? { projectId } : {}) },
    });
    // Continue after the highest suffix in use rather than counting siblings:
    // after deleting or moving out "1.2", "1.1" and "1.3" remain and a count
    // would hand out "1.3" again.
    const prefix = parent ? `${parent.code ?? ''}.`.replace(/^\./, '') : '';
    const codeOf = (n: number) => `${prefix}${n}`;
    const used = new Set(siblings.map((x) => x.code));
    let n =
      siblings.reduce((max, x) => {
        const code = x.code ?? '';
        if (!code.startsWith(prefix)) return max;
        const tail = code.slice(prefix.length);
        return /^\d+$/.test(tail) ? Math.max(max, Number(tail)) : max;
      }, 0) + 1;
    while (used.has(codeOf(n))) n++;
    return codeOf(n);
  }

  async create(
    data: PmWbsNodeDto,
    em: EntityManager = this.repo.manager,
  ): Promise<PmWbsNodeEntity> {
    if (!data.name?.trim()) throw new BadRequestException('name is required');
    const parent = data.parentId
      ? await em.findOne(PmWbsNodeEntity, { where: { id: data.parentId } })
      : null;
    if (data.parentId && !parent) throw new BadRequestException('Parent WBS node not found');
    const projectId = data.projectId ?? parent?.projectId;
    const row = em.create(PmWbsNodeEntity, {
      ...data,
      companyId: companyOr(undefined, 'default'),
      parentId: parent?.id ?? (null as any),
      projectId,
      level: parent ? parent.level + 1 : 0,
      code: data.code?.trim() || (await this.nextCode(em, parent, projectId)),
      type: data.type ?? (parent ? 'Activity' : 'Phase'),
      status: data.status ?? statusFor(data.progress ?? 0),
    });
    const saved = await em.save(row);
    if (parent) await this.rollUp(em, parent.id);
    return saved;
  }

  async update(id: string, data: PmWbsNodeDto): Promise<PmWbsNodeEntity> {
    const { parentId, ...rest } = data;
    const row = await this.findOne(id);
    if (parentId !== undefined && (parentId || null) !== (row.parentId || null)) {
      await this.move(id, parentId);
      Object.assign(row, await this.findOne(id));
    }
    Object.assign(row, rest);
    if (rest.progress !== undefined && rest.status === undefined)
      row.status = statusFor(rest.progress);
    const saved = await this.repo.save(row);
    if (saved.parentId && (rest.progress !== undefined || rest.estimatedHours !== undefined)) {
      await this.rollUp(this.repo.manager, saved.parentId);
    }
    return saved;
  }

  async remove(id: string): Promise<void> {
    const row = await this.findOne(id);
    const children = await this.repo.count({ where: { parentId: id } });
    if (children) throw new BadRequestException('Remove or move its children first');
    await this.repo.remove(row);
    if (row.parentId) await this.rollUp(this.repo.manager, row.parentId);
  }

  private async descendants(em: EntityManager, id: string): Promise<PmWbsNodeEntity[]> {
    const out: PmWbsNodeEntity[] = [];
    let frontier = [id];
    while (frontier.length) {
      const kids = await em.find(PmWbsNodeEntity, {
        where: frontier.map((p) => ({ parentId: p })),
      });
      out.push(...kids);
      frontier = kids.map((k) => k.id);
    }
    return out;
  }

  /** Re-parent a node (and its subtree). */
  async move(id: string, parentId?: string | null): Promise<PmWbsNodeEntity> {
    return this.repo.manager.transaction(async (em) => {
      const row = await em.findOne(PmWbsNodeEntity, { where: { id } });
      if (!row) throw new NotFoundException(`WBS node ${id} not found`);
      const oldParent = row.parentId;
      let parent: PmWbsNodeEntity | null = null;
      if (parentId) {
        if (parentId === id) throw new BadRequestException('A node cannot be its own parent');
        parent = await em.findOne(PmWbsNodeEntity, { where: { id: parentId } });
        if (!parent) throw new BadRequestException('Target parent not found');
        const below = await this.descendants(em, id);
        if (below.some((d) => d.id === parentId)) {
          throw new BadRequestException('Cannot move a node under one of its own children');
        }
      }
      const delta = (parent ? parent.level + 1 : 0) - row.level;
      row.parentId = parent?.id ?? (null as any);
      row.level += delta;
      row.code = await this.nextCode(em, parent, row.projectId);
      if (parent?.projectId) row.projectId = parent.projectId;
      const saved = await em.save(row);
      // The whole subtree moves with the node, into the parent's project too.
      const below = await this.descendants(em, id);
      for (const d of below) {
        d.level += delta;
        if (parent?.projectId) d.projectId = parent.projectId;
      }
      if (below.length) await em.save(below);
      if (oldParent) await this.rollUp(em, oldParent);
      if (parent) await this.rollUp(em, parent.id);
      return saved;
    });
  }

  /** Break a node down into child tasks. */
  async decompose(
    id: string,
    subtasks: Array<{ name: string; hours?: number }>,
  ): Promise<PmWbsNodeEntity[]> {
    const items = subtasks.filter((s) => s.name?.trim());
    if (!items.length) throw new BadRequestException('Give at least one subtask name');
    return this.repo.manager.transaction(async (em) => {
      const out: PmWbsNodeEntity[] = [];
      for (const s of items) {
        out.push(
          await this.create(
            { name: s.name.trim(), type: 'Task', parentId: id, estimatedHours: s.hours ?? 0 },
            em,
          ),
        );
      }
      return out;
    });
  }

  async recordProgress(id: string, dto: WbsProgressDto): Promise<PmWbsNodeEntity> {
    const row = await this.findOne(id);
    row.progress = Math.round(dto.progress);
    row.status = statusFor(row.progress);
    if (dto.actualHours !== undefined) row.actualHours = dto.actualHours;
    if (dto.notes !== undefined) row.progressNotes = dto.notes;
    const saved = await this.repo.save(row);
    if (saved.parentId) await this.rollUp(this.repo.manager, saved.parentId);
    return this.findOne(id);
  }

  /** Parent progress = children's progress weighted by estimated hours (equal weights when none). */
  private async rollUp(em: EntityManager, parentId: string): Promise<void> {
    let id: string | null = parentId;
    const seen = new Set<string>();
    while (id && !seen.has(id)) {
      seen.add(id);
      const parent: PmWbsNodeEntity | null = await em.findOne(PmWbsNodeEntity, { where: { id } });
      if (!parent) return;
      const kids = await em.find(PmWbsNodeEntity, { where: { parentId: id } });
      if (kids.length) {
        const weights = kids.map((k) => Number(k.estimatedHours) || 0);
        const total = weights.reduce((a, b) => a + b, 0);
        const progress = total
          ? kids.reduce((sum, k, i) => sum + k.progress * weights[i], 0) / total
          : kids.reduce((sum, k) => sum + k.progress, 0) / kids.length;
        parent.progress = Math.round(progress);
        if (parent.status !== 'On Hold') parent.status = statusFor(parent.progress);
        parent.actualHours = kids.reduce((s, k) => s + (Number(k.actualHours) || 0), 0);
        await em.save(parent);
      }
      id = parent.parentId || null;
    }
  }

  async setDependencies(id: string, dependencies: string[]): Promise<PmWbsNodeEntity> {
    const row = await this.findOne(id);
    const ids = Array.from(new Set(dependencies.filter(Boolean)));
    if (ids.includes(id)) throw new BadRequestException('A node cannot depend on itself');
    if (ids.length) {
      const found = await this.repo.find({ where: ids.map((d) => ({ id: d })) });
      if (found.length !== ids.length) throw new BadRequestException('Unknown dependency');
      // No cycle: walking the predecessors of the new predecessors must not reach this node.
      const all = await this.repo.find({ where: { companyId: row.companyId } });
      const deps = new Map(all.map((n) => [n.id, n.dependencies ?? []]));
      const stack = [...ids];
      const seen = new Set<string>();
      while (stack.length) {
        const cur = stack.pop()!;
        if (cur === id) throw new BadRequestException('These dependencies would create a cycle');
        if (seen.has(cur)) continue;
        seen.add(cur);
        stack.push(...(deps.get(cur) ?? []));
      }
    }
    row.dependencies = ids;
    return this.repo.save(row);
  }

  async assign(id: string, resources: string[]): Promise<PmWbsNodeEntity> {
    const row = await this.findOne(id);
    row.assignedTo = resources
      .map((r) => r.trim())
      .filter(Boolean)
      .join(', ');
    return this.repo.save(row);
  }

  /** Create a template's tree (under a project, when given). */
  async importTemplate(templateId: string, projectId?: string): Promise<PmWbsNodeEntity[]> {
    const t = WBS_TEMPLATES[templateId];
    if (!t) throw new BadRequestException(`Unknown WBS template ${templateId}`);
    return this.repo.manager.transaction(async (em) => {
      const out: PmWbsNodeEntity[] = [];
      const add = async (nodes: TemplateNode[], parentId?: string) => {
        for (const n of nodes) {
          const row = await this.create(
            { name: n.name, type: n.type, parentId, projectId, estimatedHours: n.hours ?? 0 },
            em,
          );
          out.push(row);
          if (n.children?.length) await add(n.children, row.id);
        }
      };
      await add(t.nodes);
      return out;
    });
  }
}
