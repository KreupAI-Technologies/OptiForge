import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';

export enum InstallationToolStatus {
    AVAILABLE = 'available',
    ISSUED = 'issued',
    MAINTENANCE = 'maintenance',
    MISSING = 'missing',
}

/**
 * Register of installation tools and kits held in stores. A tool is issued
 * to one project site at a time (a ToolDeployment row, keyed by the tool
 * code) and comes back available, to maintenance when damaged, or missing.
 */
@Entity('installation_tools')
@Index('UQ_installation_tools_company_code', ['companyId', 'code'], { unique: true })
export class InstallationTool {
    /** Owning company; set from the signed-in user, filtered on every read (GAP-32). */
    @Index('IDX_installation_tools_companyId')
    @Column({ type: 'varchar', length: 36, nullable: true })
    companyId: string | null;

    @PrimaryGeneratedColumn('uuid')
    id: string;

    /** Asset tag / barcode, unique per company. */
    @Column({ type: 'varchar', length: 60 })
    code: string;

    @Column({ type: 'varchar', length: 200 })
    name: string;

    @Column({ type: 'varchar', length: 60, default: 'Hand Tool' })
    category: string;

    @Column({ type: 'varchar', length: 20, default: 'Good' })
    condition: string;

    @Column({ type: 'varchar', length: 20, default: InstallationToolStatus.AVAILABLE })
    status: InstallationToolStatus;

    /** Project the tool is currently issued to. */
    @Column({ name: 'current_project_id', type: 'varchar', nullable: true })
    currentProjectId: string | null;

    @Column({ name: 'last_checked_at', type: 'timestamp', nullable: true })
    lastCheckedAt: Date | null;

    @Column({ type: 'text', nullable: true })
    notes: string | null;

    @CreateDateColumn({ name: 'created_at' })
    createdAt: Date;

    @UpdateDateColumn({ name: 'updated_at' })
    updatedAt: Date;
}
