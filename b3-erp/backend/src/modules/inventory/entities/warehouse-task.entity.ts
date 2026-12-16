import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  Unique,
  UpdateDateColumn,
} from 'typeorm';

export enum WarehouseTaskType {
  /** Move received goods from the receiving area into a storage bin. */
  PUTAWAY = 'PUTAWAY',
  /** Move goods from a storage bin to a staging or dispatch area. */
  PICK = 'PICK',
}

export enum WarehouseTaskStatus {
  OPEN = 'OPEN',
  ASSIGNED = 'ASSIGNED',
  IN_PROGRESS = 'IN_PROGRESS',
  COMPLETED = 'COMPLETED',
  CANCELLED = 'CANCELLED',
}

export enum WarehouseTaskPriority {
  LOW = 'LOW',
  MEDIUM = 'MEDIUM',
  HIGH = 'HIGH',
  URGENT = 'URGENT',
}

export const OPEN_TASK_STATUSES = [
  WarehouseTaskStatus.OPEN,
  WarehouseTaskStatus.ASSIGNED,
  WarehouseTaskStatus.IN_PROGRESS,
];

/**
 * A move inside one warehouse a warehouse worker carries out: a putaway
 * (receiving area -> bin, created when a goods receipt lands in stock) or a
 * pick (bin -> staging/dispatch). Confirming it posts a stock transfer entry
 * and moves the bin quantities (warehouse_bin_stock).
 */
@Unique('UQ_warehouse_tasks_company_number', ['companyId', 'taskNumber'])
@Unique('UQ_warehouse_tasks_source_line', ['companyId', 'sourceType', 'sourceLineId'])
@Index('IDX_warehouse_tasks_status', ['companyId', 'status'])
@Entity('warehouse_tasks')
export class WarehouseTask {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  /** Owning company; set from the signed-in user, filtered on every read. */
  @Index('IDX_warehouse_tasks_company')
  @Column({ type: 'varchar', length: 36, nullable: true })
  companyId: string | null;

  @Column({ type: 'varchar', length: 30 })
  taskNumber: string;

  @Column({ type: 'varchar', length: 20 })
  taskType: WarehouseTaskType;

  @Column({ type: 'varchar', length: 20, default: WarehouseTaskStatus.OPEN })
  status: WarehouseTaskStatus;

  @Column({ type: 'varchar', length: 10, default: WarehouseTaskPriority.MEDIUM })
  priority: WarehouseTaskPriority;

  @Column({ type: 'varchar', length: 36 })
  warehouseId: string;

  @Column({ type: 'varchar', length: 36 })
  itemId: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  itemCode: string | null;

  @Column({ type: 'varchar', length: 255, nullable: true })
  itemName: string | null;

  @Column({ type: 'varchar', length: 30, nullable: true })
  uom: string | null;

  @Column({ type: 'decimal', precision: 15, scale: 4 })
  quantity: number;

  /** Where the goods are now (receiving area for a putaway, the bin for a pick). */
  @Column({ type: 'varchar', length: 36, nullable: true })
  fromLocationId: string | null;

  @Column({ type: 'varchar', length: 100, nullable: true })
  fromLocationCode: string | null;

  /** Where they went; set when the task is confirmed. */
  @Column({ type: 'varchar', length: 36, nullable: true })
  toLocationId: string | null;

  @Column({ type: 'varchar', length: 100, nullable: true })
  toLocationCode: string | null;

  /** The bin the system proposed (putaway: target bin, pick: source bin). */
  @Column({ type: 'varchar', length: 36, nullable: true })
  suggestedLocationId: string | null;

  @Column({ type: 'varchar', length: 100, nullable: true })
  suggestedLocationCode: string | null;

  @Column({ type: 'varchar', length: 255, nullable: true })
  suggestionReason: string | null;

  /** What created it, e.g. "Goods Receipt" + the receipt's stock entry line. */
  @Column({ type: 'varchar', length: 50, nullable: true })
  sourceType: string | null;

  @Column({ type: 'varchar', length: 36, nullable: true })
  sourceId: string | null;

  @Column({ type: 'varchar', length: 36, nullable: true })
  sourceLineId: string | null;

  @Column({ type: 'varchar', length: 100, nullable: true })
  sourceReference: string | null;

  /** The transfer entry posted when the task was confirmed. */
  @Column({ type: 'varchar', length: 36, nullable: true })
  stockEntryId: string | null;

  @Column({ type: 'varchar', length: 100, nullable: true })
  assignedTo: string | null;

  @Column({ type: 'timestamptz', nullable: true })
  dueAt: Date | null;

  @Column({ type: 'timestamptz', nullable: true })
  startedAt: Date | null;

  @Column({ type: 'timestamptz', nullable: true })
  completedAt: Date | null;

  @Column({ type: 'varchar', length: 100, nullable: true })
  completedBy: string | null;

  @Column({ type: 'text', nullable: true })
  remarks: string | null;

  @Column({ type: 'varchar', length: 100, nullable: true })
  createdBy: string | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;
}

/**
 * Quantity of an item in one storage location (bin) of a warehouse. The
 * warehouse-level balance (stock_balances) stays the stock of record; this
 * says where in the warehouse it sits. Moved only by warehouse tasks.
 */
@Unique('UQ_warehouse_bin_stock_location_item', ['companyId', 'locationId', 'itemId'])
@Index('IDX_warehouse_bin_stock_warehouse', ['companyId', 'warehouseId'])
@Entity('warehouse_bin_stock')
export class WarehouseBinStock {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index('IDX_warehouse_bin_stock_company')
  @Column({ type: 'varchar', length: 36, nullable: true })
  companyId: string | null;

  @Column({ type: 'varchar', length: 36 })
  warehouseId: string;

  @Column({ type: 'varchar', length: 36 })
  locationId: string;

  @Column({ type: 'varchar', length: 36 })
  itemId: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  itemCode: string | null;

  @Column({ type: 'varchar', length: 255, nullable: true })
  itemName: string | null;

  @Column({ type: 'varchar', length: 30, nullable: true })
  uom: string | null;

  @Column({ type: 'decimal', precision: 15, scale: 4, default: 0 })
  quantity: number;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;
}
