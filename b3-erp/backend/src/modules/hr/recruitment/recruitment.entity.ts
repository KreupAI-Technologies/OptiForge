import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

/**
 * Recruitment: a job requisition (an approved opening) collects candidates,
 * who move through screening and interviews to an offer; an accepted offer
 * is turned into an employee record on hire.
 *
 *   Requisition: Draft -> Pending Approval -> Open (approved by someone else)
 *                -> On Hold <-> Open; Open -> Filled (all positions hired)
 *                or Cancelled; Pending Approval -> Rejected -> Draft (edit, resubmit)
 *   Candidate:   Applied -> Screening -> Interview -> Offer -> Hired
 *                any open stage -> Rejected / Withdrawn
 *   Offer:       Draft -> Sent -> Accepted / Declined; Draft or Sent -> Withdrawn;
 *                Sent past its expiry date counts as Expired
 */
export const REQUISITION_STATUSES = [
  'Draft',
  'Pending Approval',
  'Rejected',
  'Open',
  'On Hold',
  'Filled',
  'Cancelled',
] as const;
export type RequisitionStatus = (typeof REQUISITION_STATUSES)[number];

export const CANDIDATE_STAGES = [
  'Applied',
  'Screening',
  'Interview',
  'Offer',
  'Hired',
  'Rejected',
  'Withdrawn',
] as const;
export type CandidateStage = (typeof CANDIDATE_STAGES)[number];

export const INTERVIEW_STATUSES = ['Scheduled', 'Completed', 'Cancelled', 'No Show'] as const;
export type InterviewStatus = (typeof INTERVIEW_STATUSES)[number];

export const INTERVIEW_RECOMMENDATIONS = ['Strong Hire', 'Hire', 'Hold', 'No Hire'] as const;
export type InterviewRecommendation = (typeof INTERVIEW_RECOMMENDATIONS)[number];

export const OFFER_STATUSES = ['Draft', 'Sent', 'Accepted', 'Declined', 'Withdrawn'] as const;
export type OfferStatus = (typeof OFFER_STATUSES)[number];

const money = {
  type: 'numeric' as const,
  precision: 15,
  scale: 2,
  nullable: true,
  transformer: {
    to: (v?: number | null) => v,
    from: (v?: string | null) => (v === null || v === undefined ? null : Number(v)),
  },
};

@Index('UQ_hr_job_requisitions_company_number', ['companyId', 'requisitionNumber'], {
  unique: true,
})
@Check('CHK_hr_job_requisitions_filled', '"filled" >= 0 AND "openings" >= 1')
@Entity('hr_job_requisitions')
export class JobRequisition {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', nullable: true })
  companyId: string;

  @Column({ type: 'varchar' })
  requisitionNumber: string;

  @Column({ type: 'varchar' })
  title: string;

  @Column({ type: 'varchar', nullable: true })
  departmentId: string | null;

  @Column({ type: 'varchar', nullable: true })
  departmentName: string | null;

  @Column({ type: 'varchar', nullable: true })
  designationId: string | null;

  @Column({ type: 'varchar', nullable: true })
  designationName: string | null;

  @Column({ type: 'varchar', default: 'Full Time' })
  employmentType: string;

  @Column({ type: 'varchar', nullable: true })
  location: string | null;

  @Column({ type: 'int', default: 1 })
  openings: number;

  @Column({ type: 'int', default: 0 })
  filled: number;

  @Column(money)
  minSalary: number | null;

  @Column(money)
  maxSalary: number | null;

  @Column({ type: 'int', nullable: true })
  minExperienceYears: number | null;

  @Column({ type: 'text', nullable: true })
  description: string | null;

  @Column({ type: 'text', nullable: true })
  requirements: string | null;

  @Column({ type: 'varchar', default: 'Medium' })
  priority: string;

  @Column({ type: 'date', nullable: true })
  targetDate: string | null;

  @Column({ type: 'varchar', nullable: true })
  hiringManager: string | null;

  @Column({ type: 'varchar', default: 'Draft' })
  status: RequisitionStatus;

  @Column({ type: 'varchar', nullable: true })
  requestedBy: string | null;

  @Column({ type: 'timestamp', nullable: true })
  submittedAt: Date | null;

  @Column({ type: 'varchar', nullable: true })
  approvedBy: string | null;

  @Column({ type: 'timestamp', nullable: true })
  approvedAt: Date | null;

  @Column({ type: 'text', nullable: true })
  rejectionReason: string | null;

  @Column({ type: 'text', nullable: true })
  closeReason: string | null;

  @Column({ type: 'timestamp', nullable: true })
  closedAt: Date | null;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}

@Index('UQ_hr_job_candidates_company_number', ['companyId', 'candidateNumber'], { unique: true })
@Index('IDX_hr_job_candidates_requisition', ['requisitionId'])
@Entity('hr_job_candidates')
export class JobCandidate {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', nullable: true })
  companyId: string;

  @Column({ type: 'varchar' })
  candidateNumber: string;

  @Column({ type: 'varchar' })
  requisitionId: string;

  @Column({ type: 'varchar' })
  firstName: string;

  @Column({ type: 'varchar' })
  lastName: string;

  @Column({ type: 'varchar' })
  email: string;

  @Column({ type: 'varchar', nullable: true })
  phone: string | null;

  @Column({ type: 'varchar', default: 'Direct' })
  source: string;

  @Column({ type: 'varchar', nullable: true })
  referredBy: string | null;

  @Column({ type: 'varchar', nullable: true })
  currentCompany: string | null;

  @Column({ type: 'varchar', nullable: true })
  currentDesignation: string | null;

  @Column({
    type: 'numeric',
    precision: 5,
    scale: 1,
    nullable: true,
    transformer: money.transformer,
  })
  experienceYears: number | null;

  @Column(money)
  currentSalary: number | null;

  @Column(money)
  expectedSalary: number | null;

  @Column({ type: 'int', nullable: true })
  noticePeriodDays: number | null;

  @Column({ type: 'varchar', nullable: true })
  location: string | null;

  @Column({ type: 'text', nullable: true })
  skills: string | null;

  @Column({ type: 'varchar', nullable: true })
  resumeAttachmentId: string | null;

  @Column({ type: 'varchar', nullable: true })
  resumeUrl: string | null;

  @Column({ type: 'varchar', default: 'Applied' })
  stage: CandidateStage;

  @Column({ type: 'int', nullable: true })
  rating: number | null;

  @Column({ type: 'text', nullable: true })
  notes: string | null;

  @Column({ type: 'text', nullable: true })
  rejectionReason: string | null;

  @Column({ type: 'varchar', nullable: true })
  employeeId: string | null;

  @Column({ type: 'varchar', nullable: true })
  employeeCode: string | null;

  @Column({ type: 'timestamp', nullable: true })
  hiredAt: Date | null;

  @Column({ type: 'varchar', nullable: true })
  createdBy: string | null;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}

@Index('IDX_hr_candidate_interviews_candidate', ['candidateId'])
@Entity('hr_candidate_interviews')
export class CandidateInterview {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', nullable: true })
  companyId: string;

  @Column({ type: 'varchar' })
  candidateId: string;

  @Column({ type: 'varchar' })
  requisitionId: string;

  @Column({ type: 'int', default: 1 })
  round: number;

  @Column({ type: 'varchar', default: 'Technical' })
  interviewType: string;

  @Column({ type: 'timestamp' })
  scheduledAt: Date;

  @Column({ type: 'int', default: 60 })
  durationMinutes: number;

  @Column({ type: 'varchar', default: 'In Person' })
  mode: string;

  @Column({ type: 'varchar', nullable: true })
  location: string | null;

  @Column({ type: 'varchar' })
  interviewer: string;

  @Column({ type: 'varchar', default: 'Scheduled' })
  status: InterviewStatus;

  @Column({ type: 'int', nullable: true })
  rating: number | null;

  @Column({ type: 'varchar', nullable: true })
  recommendation: InterviewRecommendation | null;

  @Column({ type: 'text', nullable: true })
  feedback: string | null;

  @Column({ type: 'timestamp', nullable: true })
  completedAt: Date | null;

  @Column({ type: 'varchar', nullable: true })
  createdBy: string | null;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}

@Index('UQ_hr_job_offers_company_number', ['companyId', 'offerNumber'], { unique: true })
@Index('IDX_hr_job_offers_candidate', ['candidateId'])
@Index('UQ_hr_job_offers_live', ['candidateId'], {
  unique: true,
  where: `"status" IN ('Draft', 'Sent', 'Accepted')`,
})
@Entity('hr_job_offers')
export class JobOffer {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', nullable: true })
  companyId: string;

  @Column({ type: 'varchar' })
  offerNumber: string;

  @Column({ type: 'varchar' })
  candidateId: string;

  @Column({ type: 'varchar' })
  requisitionId: string;

  @Column({ type: 'varchar' })
  positionTitle: string;

  @Column({ type: 'varchar', nullable: true })
  departmentId: string | null;

  @Column({ type: 'varchar', nullable: true })
  designationId: string | null;

  @Column({ type: 'varchar', default: 'Full Time' })
  employmentType: string;

  @Column(money)
  annualCtc: number | null;

  @Column(money)
  joiningBonus: number | null;

  @Column({ type: 'date' })
  joiningDate: string;

  @Column({ type: 'date' })
  expiryDate: string;

  @Column({ type: 'int', nullable: true })
  probationMonths: number | null;

  @Column({ type: 'varchar', nullable: true })
  workLocation: string | null;

  @Column({ type: 'text', nullable: true })
  terms: string | null;

  @Column({ type: 'varchar', default: 'Draft' })
  status: OfferStatus;

  @Column({ type: 'varchar', nullable: true })
  createdBy: string | null;

  @Column({ type: 'timestamp', nullable: true })
  sentAt: Date | null;

  @Column({ type: 'varchar', nullable: true })
  sentBy: string | null;

  @Column({ type: 'timestamp', nullable: true })
  respondedAt: Date | null;

  @Column({ type: 'text', nullable: true })
  declineReason: string | null;

  @Column({ type: 'text', nullable: true })
  withdrawReason: string | null;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
