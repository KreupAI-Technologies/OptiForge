import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

/** A contact (crm contact id) on a static contact list. Dynamic lists are computed from their criteria. */
@Entity('crm_contact_list_members')
@Index('IDX_crm_contact_list_members_list_contact', ['contactListId', 'contactId'], {
  unique: true,
})
export class ContactListMember {
  @PrimaryGeneratedColumn('uuid', { primaryKeyConstraintName: 'PK_crm_contact_list_members' })
  id: string;

  @Index('IDX_crm_contact_list_members_companyId')
  @Column({ type: 'varchar', length: 36, nullable: true })
  companyId: string | null;

  @Column({ type: 'uuid' })
  contactListId: string;

  @Column({ type: 'varchar', length: 36 })
  contactId: string;

  /** subscribed | unsubscribed | bounced */
  @Column({ type: 'varchar', length: 20, default: 'subscribed' })
  status: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
