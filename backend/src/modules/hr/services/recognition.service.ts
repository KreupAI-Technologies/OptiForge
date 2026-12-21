import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { TenantContext } from '../../../common/tenancy/tenant-context';
import { CreateRecognitionDto, RecognitionCommentDto } from '../dto/recognition.dto';
import { Employee } from '../entities/employee.entity';
import { Recognition } from '../entities/recognition.entity';
import { RecognitionComment } from '../entities/recognition-comment.entity';
import { sessionEmployee } from './session-employee';

const nameOf = (e: Pick<Employee, 'fullName' | 'firstName' | 'lastName' | 'employeeCode'>) =>
  e.fullName || [e.firstName, e.lastName].filter(Boolean).join(' ') || e.employeeCode;

export interface Actor {
  userId: string | null;
  employeeId: string | null;
  name: string;
}

/** What the signed-in user sees of a recognition: no liker ids, whether they liked it. */
export function recognitionView(r: Recognition, actor: Actor) {
  const { likedBy, ...rest } = r;
  const likers = Array.isArray(likedBy) ? likedBy : [];
  return {
    ...rest,
    likes: likers.length,
    likedByMe: !!actor.userId && likers.includes(actor.userId),
    mine: !!actor.employeeId && r.fromEmployeeId === actor.employeeId,
  };
}

/** Private recognitions are shown only to their sender and recipient. */
export function canSee(
  r: Pick<Recognition, 'visibility' | 'fromEmployeeId' | 'toEmployeeId'>,
  actor: Actor,
): boolean {
  if (r.visibility !== 'private') return true;
  return (
    !!actor.employeeId &&
    (r.fromEmployeeId === actor.employeeId || r.toEmployeeId === actor.employeeId)
  );
}

/**
 * Peer recognition. The sender, liker and comment author are always the
 * signed-in user (never taken from the request body); likes are one per
 * user and toggle; private recognitions stay between sender and recipient.
 */
@Injectable()
export class RecognitionService {
  constructor(
    @InjectRepository(Recognition)
    private readonly repo: Repository<Recognition>,
    @InjectRepository(RecognitionComment)
    private readonly commentRepo: Repository<RecognitionComment>,
    @InjectRepository(Employee)
    private readonly employees: Repository<Employee>,
    private readonly dataSource: DataSource,
  ) {}

  async actor(): Promise<Actor> {
    const ctx = TenantContext.current();
    const e = ctx?.employeeId ? await sessionEmployee(this.dataSource) : null;
    return {
      userId: ctx?.userId ?? null,
      employeeId: e?.id ?? null,
      name: e ? nameOf(e as Employee) : (ctx?.username ?? 'system'),
    };
  }

  async findAll(companyId: string, filters?: { toEmployeeId?: string; fromEmployeeId?: string }) {
    const where: Record<string, any> = { companyId };
    if (filters?.toEmployeeId) where.toEmployeeId = filters.toEmployeeId;
    if (filters?.fromEmployeeId) where.fromEmployeeId = filters.fromEmployeeId;
    const actor = await this.actor();
    const rows = await this.repo.find({ where, order: { createdAt: 'DESC' } });
    return rows.filter((r) => canSee(r, actor)).map((r) => recognitionView(r, actor));
  }

  private async visible(id: string, actor: Actor): Promise<Recognition> {
    const entity = await this.repo.findOne({ where: { id } });
    if (!entity || !canSee(entity, actor))
      throw new NotFoundException(`Recognition ${id} not found`);
    return entity;
  }

  async findOne(id: string) {
    const actor = await this.actor();
    return recognitionView(await this.visible(id, actor), actor);
  }

  async create(companyId: string, dto: CreateRecognitionDto) {
    const actor = await this.actor();
    if (actor.employeeId && actor.employeeId === dto.toEmployeeId)
      throw new BadRequestException('You cannot recognise yourself');
    const to = await this.employees.findOne({ where: { id: dto.toEmployeeId } });
    if (!to) throw new NotFoundException('Employee not found');
    const saved = await this.repo.save(
      this.repo.create({
        companyId,
        fromEmployeeId: actor.employeeId as any,
        fromEmployeeName: actor.name,
        toEmployeeId: to.id,
        toEmployeeName: nameOf(to),
        recognitionType: dto.recognitionType ?? 'kudos',
        category: dto.category,
        title: dto.title.trim(),
        message: dto.message.trim(),
        visibility: dto.visibility ?? 'public',
        likes: 0,
        likedBy: [],
      }),
    );
    return recognitionView(saved, actor);
  }

  /** Only the sender may withdraw a recognition. */
  async remove(id: string): Promise<void> {
    const actor = await this.actor();
    const entity = await this.visible(id, actor);
    if (!actor.employeeId || entity.fromEmployeeId !== actor.employeeId)
      throw new ForbiddenException('Only the sender can remove a recognition');
    await this.commentRepo.delete({ recognitionId: id });
    await this.repo.remove(entity);
  }

  /** Like or unlike, once per signed-in user, under a row lock. */
  async toggleLike(id: string) {
    const actor = await this.actor();
    if (!actor.userId) throw new BadRequestException('Sign in to like');
    const saved = await this.dataSource.transaction(async (m) => {
      const repo = m.getRepository(Recognition);
      const entity = await repo.findOne({ where: { id }, lock: { mode: 'pessimistic_write' } });
      if (!entity || !canSee(entity, actor))
        throw new NotFoundException(`Recognition ${id} not found`);
      const likers = new Set(Array.isArray(entity.likedBy) ? entity.likedBy : []);
      if (likers.has(actor.userId!)) likers.delete(actor.userId!);
      else likers.add(actor.userId!);
      entity.likedBy = Array.from(likers);
      entity.likes = entity.likedBy.length;
      return repo.save(entity);
    });
    return recognitionView(saved, actor);
  }

  async findComments(recognitionId: string): Promise<RecognitionComment[]> {
    await this.visible(recognitionId, await this.actor());
    return this.commentRepo.find({ where: { recognitionId }, order: { createdAt: 'ASC' } });
  }

  async addComment(recognitionId: string, dto: RecognitionCommentDto): Promise<RecognitionComment> {
    const actor = await this.actor();
    await this.visible(recognitionId, actor);
    return this.commentRepo.save(
      this.commentRepo.create({
        recognitionId,
        authorId: actor.employeeId ?? actor.userId ?? undefined,
        authorName: actor.name,
        body: dto.body.trim(),
      }),
    );
  }
}
