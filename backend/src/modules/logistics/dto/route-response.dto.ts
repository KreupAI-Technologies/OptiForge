import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Route, RouteStatus, RouteType } from '../entities/route.entity';

export class RouteResponseDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  routeCode: string;

  @ApiProperty()
  routeName: string;

  @ApiProperty({ enum: RouteType })
  routeType: RouteType;

  @ApiProperty({ enum: RouteStatus })
  status: RouteStatus;

  @ApiProperty()
  originName: string;

  @ApiProperty()
  destinationName: string;

  @ApiPropertyOptional()
  description?: string;

  @ApiPropertyOptional()
  originCity?: string;

  @ApiPropertyOptional()
  originState?: string;

  @ApiPropertyOptional()
  destinationCity?: string;

  @ApiPropertyOptional()
  destinationState?: string;

  @ApiPropertyOptional()
  estimatedTollCharges?: number;

  @ApiPropertyOptional()
  estimatedFuelCost?: number;

  @ApiPropertyOptional()
  stops?: Route['stops'];

  @ApiProperty()
  totalDistance: number;

  @ApiPropertyOptional()
  distanceUnit?: string;

  @ApiProperty()
  estimatedDurationMinutes: number;

  @ApiPropertyOptional()
  numberOfStops?: number;

  @ApiPropertyOptional()
  totalTripsCompleted?: number;

  @ApiProperty()
  createdAt: Date;

  @ApiProperty()
  updatedAt: Date;
}
