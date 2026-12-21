import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { EntityBodyPipe } from '../../../common/validation/entity-body.pipe';
import { PoshCommitteeMember } from '../entities/posh-committee-member.entity';

const ROLES = ['Presiding Officer', 'Member', 'External Member'];

/** POSH Internal Committee roster of the caller's company (tenant-filtered repository). */
@ApiTags('HR - POSH Committee')
@Controller('hr/posh-committee')
export class PoshCommitteeController {
  constructor(
    @InjectRepository(PoshCommitteeMember)
    private readonly members: Repository<PoshCommitteeMember>,
  ) {}

  @Get()
  @ApiOperation({ summary: 'Internal Committee members' })
  findAll(): Promise<PoshCommitteeMember[]> {
    return this.members.find({ order: { role: 'DESC', name: 'ASC' } });
  }

  @Post()
  @ApiOperation({ summary: 'Add a committee member' })
  create(
    @Body(new EntityBodyPipe(PoshCommitteeMember)) body: Partial<PoshCommitteeMember>,
  ): Promise<PoshCommitteeMember> {
    this.check(body, true);
    return this.members.save(this.members.create(body));
  }

  @Put(':id')
  @ApiOperation({ summary: 'Update a committee member' })
  async update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new EntityBodyPipe(PoshCommitteeMember)) body: Partial<PoshCommitteeMember>,
  ): Promise<PoshCommitteeMember> {
    const member = await this.members.findOne({ where: { id } });
    if (!member) throw new NotFoundException(`Committee member ${id} not found`);
    this.check(body, false);
    return this.members.save(Object.assign(member, body));
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Remove a committee member' })
  async remove(@Param('id', ParseUUIDPipe) id: string): Promise<{ success: boolean }> {
    const member = await this.members.findOne({ where: { id } });
    if (!member) throw new NotFoundException(`Committee member ${id} not found`);
    await this.members.remove(member);
    return { success: true };
  }

  private check(body: Partial<PoshCommitteeMember>, creating: boolean) {
    if (creating && !body.name?.trim()) throw new BadRequestException('name is required');
    if (body.role !== undefined && !ROLES.includes(body.role)) {
      throw new BadRequestException(`role must be one of ${ROLES.join(', ')}`);
    }
    if (body.termFrom && body.termTo && body.termTo < body.termFrom) {
      throw new BadRequestException('termTo is before termFrom');
    }
  }
}
