import { ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { IsEnum, IsOptional } from 'class-validator';
import { CreateDriverDto } from './create-driver.dto';
import { DriverStatus } from '../entities/driver.entity';

export class UpdateDriverDto extends PartialType(CreateDriverDto) {
  /** Set by the driver master (On Leave, Suspended, ...); trips use mark-on-trip / mark-available. */
  @ApiPropertyOptional({ enum: DriverStatus })
  @IsOptional()
  @IsEnum(DriverStatus)
  status?: DriverStatus;
}
