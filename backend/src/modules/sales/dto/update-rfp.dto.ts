import { PartialType } from '@nestjs/mapped-types';
import { CreateRFPDto } from './create-rfp.dto';

export class UpdateRFPDto extends PartialType(CreateRFPDto) {}
