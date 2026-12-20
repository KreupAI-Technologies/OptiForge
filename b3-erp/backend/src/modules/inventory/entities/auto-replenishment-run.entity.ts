import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

export type AutoReplenishmentTrigger = 'schedule' | 'low-stock' | 'manual';

/** What one run did for one item. */
export interface AutoReplenishmentRunLine {
  itemId: string;
  itemCode: string;
  itemName: string;
  quantity: number;
  uom?: string;
  totalCost?: number;
  action: 'raised' | 'submitted' | 'skipped' | 'failed';
  prId?: string;
  prNumber?: string;
  reason: string;
}

/** One run of an auto-replenishment configuration and the requisitions it raised. */
@Entity('auto_replenishment_runs')
@Index('IDX_auto_replenishment_runs_config', ['companyId', 'configId', 'ranAt'])
export class AutoReplenishmentRun {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 36 })
  companyId: string;

  @Column({ type: 'uuid' })
  configId: string;

  @Column({ type: 'varchar', length: 255 })
  configName: string;

  @Column({ type: 'varchar', length: 20 })
  trigger: AutoReplenishmentTrigger;

  @Column({ type: 'timestamp' })
  ranAt: Date;

  /** New draft requisitions (submitted ones included). */
  @Column({ type: 'int', default: 0 })
  raised: number;

  /** Of those, sent straight for approval (auto-submit within the value cap). */
  @Column({ type: 'int', default: 0 })
  submitted: number;

  /** Items already on an open replenishment requisition. */
  @Column({ type: 'int', default: 0 })
  skipped: number;

  @Column({ type: 'int', default: 0 })
  failed: number;

  @Column({ type: 'jsonb', default: () => "'[]'" })
  lines: AutoReplenishmentRunLine[];

  @CreateDateColumn()
  createdAt: Date;
}
