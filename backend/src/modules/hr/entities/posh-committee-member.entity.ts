import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

/**
 * Member of the company's POSH Internal Committee (Sexual Harassment of
 * Women at Workplace Act 2013, s.4): presiding officer, employee members and
 * the external member, with the term they serve.
 */
@Entity('hr_posh_committee_members')
@Index('IDX_hr_posh_committee_members_companyId', ['companyId'])
export class PoshCommitteeMember {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 36 })
  companyId: string;

  /** HR employee when the member is staff; null for the external member. */
  @Column({ type: 'varchar', length: 36, nullable: true })
  employeeId: string | null;

  @Column({ type: 'varchar', length: 200 })
  name: string;

  @Column({ type: 'varchar', length: 200, nullable: true })
  designation: string | null;

  /** Presiding Officer | Member | External Member */
  @Column({ type: 'varchar', length: 40, default: 'Member' })
  role: string;

  @Column({ type: 'varchar', length: 20, nullable: true })
  gender: string | null;

  @Column({ type: 'date', nullable: true })
  termFrom: string | null;

  @Column({ type: 'date', nullable: true })
  termTo: string | null;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
