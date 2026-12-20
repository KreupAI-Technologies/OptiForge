import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, UpdateDateColumn, Index, Unique } from 'typeorm';

export enum NCRSeverity {
    CRITICAL = 'critical',
    MAJOR = 'major',
    MINOR = 'minor',
}

/**
 * NCR workflow stages. 'in-progress' is the original catch-all stage kept for
 * older rows; new work moves through review, containment, root cause,
 * disposition and CAPA before verification and closure.
 */
export enum NCRStatus {
    OPEN = 'open',
    IN_PROGRESS = 'in-progress',
    UNDER_REVIEW = 'under_review',
    CONTAINMENT = 'containment',
    ROOT_CAUSE = 'root_cause',
    DISPOSITION = 'disposition',
    CAPA_REQUIRED = 'capa_required',
    CAPA_IN_PROGRESS = 'capa_in_progress',
    VERIFICATION = 'verification',
    CLOSED = 'closed',
    REJECTED = 'rejected',
}

@Unique('UQ_ncrs_company_ncrNumber', ['companyId', 'ncrNumber'])
@Index('UQ_ncrs_company_inspection', ['companyId', 'inspectionId'], { unique: true, where: '"inspectionId" IS NOT NULL' })
@Entity('ncrs')
export class NCR {
  /** Owning company; set from the signed-in user, filtered on every read (GAP-32). */
  @Index()
  @Column({ type: 'varchar', length: 36, nullable: true })
  companyId: string | null;

    @PrimaryGeneratedColumn('uuid')
    id: string;

    @Column({ length: 50 })
    ncrNumber: string;

    @Column({ length: 255 })
    title: string;

    @Column({ length: 100 })
    source: string;

    /** The quality inspection this NCR was raised for (one NCR per failed inspection). */
    @Column({ type: 'varchar', length: 36, nullable: true })
    inspectionId: string | null;

    @Column({ type: 'enum', enum: NCRSeverity, default: NCRSeverity.MINOR })
    severity: NCRSeverity;

    @Column({ type: 'enum', enum: NCRStatus, default: NCRStatus.OPEN })
    status: NCRStatus;

    @Column({ type: 'text' })
    description: string;

    @Column({ length: 100 })
    reportedBy: string;

    @Column({ type: 'date' })
    reportedDate: Date;

    @Column({ length: 100, nullable: true })
    assignedTo: string;

    @Column({ type: 'text', nullable: true })
    resolution: string;

    @Column({ type: 'text', nullable: true })
    containmentAction: string;

    @Column({ type: 'text', nullable: true })
    rootCause: string;

    @Column({ type: 'text', nullable: true })
    correctiveAction: string;

    @Column({ type: 'text', nullable: true })
    preventiveAction: string;

    @Column({ type: 'date', nullable: true })
    closedDate: Date;

    @Column({ length: 100, nullable: true })
    closedBy: string;

    @Column({ type: 'json', nullable: true })
    attachments: {
        fileName: string;
        fileUrl: string;
        uploadedBy: string;
        uploadedAt: Date;
    }[];

    @CreateDateColumn()
    createdAt: Date;

    @UpdateDateColumn()
    updatedAt: Date;
}
