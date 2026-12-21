import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { TrainingAssessment } from '../entities/training-assessment.entity';
import { TrainingAssessmentAttempt } from '../entities/training-assessment-attempt.entity';
import { gradeAttempt, keepAnswerKeys } from './assessment-grading';
import { Employee } from '../entities/employee.entity';
import { TenantContext } from '../../../common/tenancy';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

@Injectable()
export class TrainingAssessmentService {
  constructor(
    @InjectRepository(TrainingAssessment)
    private readonly repo: Repository<TrainingAssessment>,
    @InjectRepository(Employee)
    private readonly employees: Repository<Employee>,
    @InjectRepository(TrainingAssessmentAttempt)
    private readonly attemptRepo: Repository<TrainingAssessmentAttempt>,
  ) {}

  // ===== Assessments =====

  async findAll(
    companyId: string,
    filters?: { programId?: string; scheduleId?: string; assessmentType?: string },
  ): Promise<TrainingAssessment[]> {
    const where: Record<string, any> = { companyId };
    if (filters?.programId) where.programId = filters.programId;
    if (filters?.scheduleId) where.scheduleId = filters.scheduleId;
    if (filters?.assessmentType) where.assessmentType = filters.assessmentType;
    return this.repo.find({ where, order: { createdAt: 'DESC' } });
  }

  async findOne(id: string): Promise<TrainingAssessment> {
    const entity = await this.repo.findOne({ where: { id } });
    if (!entity)
      throw new NotFoundException(`Training assessment ${id} not found`);
    return entity;
  }

  async create(
    data: Partial<TrainingAssessment> & { companyId: string },
  ): Promise<TrainingAssessment> {
    return this.repo.save(this.repo.create(data));
  }

  async update(
    id: string,
    data: Partial<TrainingAssessment>,
  ): Promise<TrainingAssessment> {
    const entity = await this.findOne(id);
    const patch = Array.isArray(data.questions)
      ? { ...data, questions: keepAnswerKeys(entity.questions, data.questions) }
      : data;
    Object.assign(entity, patch);
    return this.repo.save(entity);
  }

  async remove(id: string): Promise<void> {
    const entity = await this.findOne(id);
    await this.repo.remove(entity);
  }

  // ===== Attempts =====

  /**
   * Starts an attempt for the signed-in user's own employee record (the JWT
   * names it by id or employee code); attempts are never started on behalf of
   * someone named in the request.
   */
  async startAttempt(
    assessmentId: string,
    data: { companyId: string; enrollmentId?: string },
  ): Promise<TrainingAssessmentAttempt> {
    const assessment = await this.findOne(assessmentId);
    const employee = await this.signedInEmployee();
    const priorCount = await this.attemptRepo.count({
      where: { assessmentId, employeeId: employee.id },
    });
    if (assessment.attemptsAllowed && priorCount >= assessment.attemptsAllowed) {
      throw new BadRequestException(
        `You have used all ${assessment.attemptsAllowed} attempt(s) allowed for this assessment`,
      );
    }
    const attempt = this.attemptRepo.create({
      companyId: data.companyId,
      assessmentId,
      enrollmentId: data.enrollmentId,
      employeeId: employee.id,
      employeeName: employee.name,
      attemptNumber: priorCount + 1,
      startTime: new Date(),
      status: 'in_progress',
      totalMarks: assessment.totalMarks ?? 0,
      obtainedMarks: 0,
      percentage: 0,
      isPassed: false,
    });
    return this.attemptRepo.save(attempt);
  }

  private async signedInEmployee(): Promise<{ id: string; name: string }> {
    const ref = TenantContext.current()?.employeeId;
    if (!ref) throw new BadRequestException('Your sign-in is not linked to an employee record');
    const employee = await this.employees.findOne({
      where: UUID.test(ref) ? [{ id: ref }, { employeeCode: ref }] : { employeeCode: ref },
    });
    if (!employee) throw new BadRequestException('Your sign-in is not linked to an employee record');
    const name = employee.fullName || [employee.firstName, employee.lastName].filter(Boolean).join(' ');
    return { id: employee.id, name: name || employee.employeeCode };
  }

  async findAttempt(id: string): Promise<TrainingAssessmentAttempt> {
    const entity = await this.attemptRepo.findOne({ where: { id } });
    if (!entity)
      throw new NotFoundException(`Assessment attempt ${id} not found`);
    return entity;
  }

  /**
   * Submit an attempt's answers (FE submitAssessmentAttempt). Graded on the
   * server against the assessment's questions (assessment-grading.ts); marks
   * sent with the answers are ignored. An answered question without an answer
   * key leaves the attempt pending review instead of passing or failing it.
   */
  async submitAttempt(
    id: string,
    answers: Array<Record<string, unknown>>,
  ): Promise<TrainingAssessmentAttempt> {
    const attempt = await this.findAttempt(id);
    if (attempt.status !== 'in_progress') {
      throw new BadRequestException('This attempt has already been submitted');
    }
    const assessment = attempt.assessmentId
      ? await this.repo.findOne({ where: { id: attempt.assessmentId } })
      : null;
    const totalMarks = assessment?.totalMarks ?? attempt.totalMarks ?? 0;
    const result = gradeAttempt(assessment?.questions, answers);
    attempt.answers = result.answers as unknown as Record<string, unknown>[];
    attempt.endTime = new Date();
    attempt.status = result.pendingReview ? 'pending_review' : 'completed';
    attempt.totalMarks = totalMarks;
    attempt.obtainedMarks = result.obtained;
    attempt.percentage = totalMarks > 0 ? (result.obtained / totalMarks) * 100 : 0;
    attempt.isPassed = !result.pendingReview && result.obtained >= (assessment?.passingMarks ?? 0);
    return this.attemptRepo.save(attempt);
  }
}
