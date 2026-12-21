import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Post, Put } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { SupportTeamSkillsService } from '../services/support-team-skills.service';
import {
  AgentSkillsDto,
  SkillRequirementDto,
  TrainingPlanDto,
  TrainingStatusDto,
} from '../dto/support-team-skills.dto';

/** Skills matrix per agent, skill requirements and training plans. */
@ApiTags('Support Team Skills')
@Controller('support/team/skill-matrix')
export class SupportTeamSkillsController {
  constructor(private readonly skills: SupportTeamSkillsService) {}

  @Get()
  matrix() {
    return this.skills.listMatrix();
  }

  @Put('agents/:agentId')
  setSkills(@Param('agentId') agentId: string, @Body() dto: AgentSkillsDto) {
    return this.skills.setSkills(agentId, dto.skills);
  }

  @Get('requirements')
  requirements() {
    return this.skills.listRequirements();
  }

  @Post('requirements')
  addRequirement(@Body() dto: SkillRequirementDto) {
    return this.skills.saveRequirement(null, dto);
  }

  @Put('requirements/:id')
  updateRequirement(@Param('id', ParseUUIDPipe) id: string, @Body() dto: SkillRequirementDto) {
    return this.skills.saveRequirement(id, dto);
  }

  @Delete('requirements/:id')
  removeRequirement(@Param('id', ParseUUIDPipe) id: string) {
    return this.skills.removeRequirement(id);
  }

  @Get('training')
  training() {
    return this.skills.listPlans();
  }

  @Post('training')
  plan(@Body() dto: TrainingPlanDto) {
    return this.skills.planTraining(dto);
  }

  @Post('training/:id/status')
  status(@Param('id', ParseUUIDPipe) id: string, @Body() dto: TrainingStatusDto) {
    return this.skills.setPlanStatus(id, dto.status, dto.certification);
  }
}
