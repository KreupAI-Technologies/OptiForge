import { Type } from 'class-transformer';
import {
  IsDateString,
  IsEnum,
  IsIn,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';
import {
  WarehouseTaskPriority,
  WarehouseTaskStatus,
  WarehouseTaskType,
} from '../entities/warehouse-task.entity';

export class CreateWarehouseTaskDto {
  @IsEnum(WarehouseTaskType)
  taskType: WarehouseTaskType;

  @IsString()
  @IsNotEmpty()
  warehouseId: string;

  @IsString()
  @IsNotEmpty()
  itemId: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  itemCode?: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  itemName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(30)
  uom?: string;

  @Type(() => Number)
  @IsNumber()
  @Min(0.0001)
  quantity: number;

  @IsOptional()
  @IsString()
  fromLocationId?: string;

  @IsOptional()
  @IsString()
  toLocationId?: string;

  @IsOptional()
  @IsEnum(WarehouseTaskPriority)
  priority?: WarehouseTaskPriority;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  assignedTo?: string;

  @IsOptional()
  @IsDateString()
  dueAt?: string;

  @IsOptional()
  @IsString()
  @MaxLength(50)
  sourceType?: string;

  @IsOptional()
  @IsString()
  @MaxLength(36)
  sourceId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  sourceReference?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  remarks?: string;
}

export class WarehouseTaskQueryDto {
  @IsOptional()
  @IsEnum(WarehouseTaskType)
  taskType?: WarehouseTaskType;

  /** A status, or ACTIVE for open, assigned and in-progress tasks. */
  @IsOptional()
  @IsIn([...Object.values(WarehouseTaskStatus), 'ACTIVE'])
  status?: WarehouseTaskStatus | 'ACTIVE';

  @IsOptional()
  @IsString()
  warehouseId?: string;

  @IsOptional()
  @IsString()
  assignedTo?: string;
}

export class AssignWarehouseTaskDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  assignedTo: string;
}

export class ConfirmWarehouseTaskDto {
  /** Putaway: the bin to put into (defaults to the suggestion). Pick: the bin to pick from. */
  @IsOptional()
  @IsString()
  locationId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  remarks?: string;
}

export class CancelWarehouseTaskDto {
  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string;
}
