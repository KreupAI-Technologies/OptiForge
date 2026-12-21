import { Body, Controller, Delete, Get, Param, Post, Put, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { AlumniService } from '../services/alumni.service';
import { Alumni } from '../entities/alumni.entity';

import { EntityBodyPipe } from '../../../common/validation/entity-body.pipe';
import { companyOr } from '../../../common/tenancy/tenant-context';
import { CreateAlumniOpportunityDto, CreateAlumniPostDto } from '../dto/alumni-network.dto';
@ApiTags('HR - Alumni')
@Controller('hr/alumni')
export class AlumniController {
  constructor(private readonly service: AlumniService) {}

  @Get()
  findAll(
    @Query('companyId') companyId: string,
    @Query('kind') kind?: string,
    @Query('status') status?: string,
  ): Promise<Alumni[]> {
    return this.service.findAll(companyOr(companyId, 'company-1'), { kind, status });
  }

  @Post('network/posts')
  createPost(@Body() body: CreateAlumniPostDto): Promise<Alumni> {
    return this.service.createNetworkItem('post', {
      content: body.content.trim(),
      type: body.type ?? 'update',
    });
  }

  @Post('network/opportunities')
  createOpportunity(@Body() body: CreateAlumniOpportunityDto): Promise<Alumni> {
    const skills = (body.skills ?? '')
      .split(',')
      .map((x) => x.trim())
      .filter(Boolean);
    return this.service.createNetworkItem('opportunity', { ...body, skills });
  }

  @Post(':id/like')
  like(@Param('id') id: string): Promise<Alumni> {
    return this.service.toggleLike(id);
  }

  @Post(':id/register')
  register(@Param('id') id: string): Promise<Alumni> {
    return this.service.registerForEvent(id);
  }

  @Get(':id')
  findOne(@Param('id') id: string): Promise<Alumni> {
    return this.service.findOne(id);
  }

  @Post()
  create(
    @Body(new EntityBodyPipe(Alumni)) body: Partial<Alumni> & { companyId: string },
  ): Promise<Alumni> {
    return this.service.create({
      ...body,
      companyId: companyOr(body.companyId, 'company-1'),
    });
  }

  @Put(':id')
  update(
    @Param('id') id: string,
    @Body(new EntityBodyPipe(Alumni)) body: Partial<Alumni>,
  ): Promise<Alumni> {
    return this.service.update(id, body);
  }

  @Delete(':id')
  async remove(@Param('id') id: string): Promise<{ success: boolean }> {
    await this.service.remove(id);
    return { success: true };
  }
}
