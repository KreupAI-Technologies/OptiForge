import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  BranchRuleDto,
  CreateVersionDto,
  ErrorPolicyDto,
  ResolveFailureDto,
  TestDataDto,
  TestScenarioDto,
  UpdateBranchRuleDto,
  UpdateErrorPolicyDto,
  UpdateTestScenarioDto,
} from '../dto/workflow-logic.dto';
import { WorkflowLogicService } from '../services/workflow-logic.service';

/** Conditional branching rules, their sample-data scenarios, error policies and definition versions. */
@ApiTags('Workflow - Logic')
@Controller('workflow')
export class WorkflowLogicController {
  constructor(private readonly logic: WorkflowLogicService) {}

  // Branch rules
  @Get('branch-rules')
  listRules() {
    return this.logic.listRules();
  }

  @Get('branch-rules/:id')
  getRule(@Param('id', ParseUUIDPipe) id: string) {
    return this.logic.getRule(id);
  }

  @Post('branch-rules')
  @ApiOperation({ summary: 'Create a branch rule (draft)' })
  createRule(@Body() dto: BranchRuleDto) {
    return this.logic.createRule(dto);
  }

  @Put('branch-rules/:id')
  @ApiOperation({
    summary: 'Edit a rule or change its status (activation needs its scenarios to pass)',
  })
  updateRule(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateBranchRuleDto) {
    return this.logic.updateRule(id, dto);
  }

  @Delete('branch-rules/:id')
  deleteRule(@Param('id', ParseUUIDPipe) id: string) {
    return this.logic.deleteRule(id);
  }

  @Post('branch-rules/:id/test')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Evaluate sample data against the rule (nothing is saved)' })
  testRule(@Param('id', ParseUUIDPipe) id: string, @Body() dto: TestDataDto) {
    return this.logic.testRule(id, dto.data);
  }

  // Test scenarios
  @Get('test-scenarios')
  listScenarios(@Query('ruleId') ruleId?: string) {
    return this.logic.listScenarios(ruleId);
  }

  @Post('test-scenarios')
  createScenario(@Body() dto: TestScenarioDto) {
    return this.logic.createScenario(dto);
  }

  @Post('test-scenarios/run-all')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Run every scenario (optionally of one rule) and store the results' })
  runAll(@Query('ruleId') ruleId?: string) {
    return this.logic.runAll(ruleId);
  }

  @Put('test-scenarios/:id')
  updateScenario(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateTestScenarioDto) {
    return this.logic.updateScenario(id, dto);
  }

  @Delete('test-scenarios/:id')
  deleteScenario(@Param('id', ParseUUIDPipe) id: string) {
    return this.logic.deleteScenario(id);
  }

  @Post('test-scenarios/:id/run')
  @HttpCode(HttpStatus.OK)
  runScenario(@Param('id', ParseUUIDPipe) id: string) {
    return this.logic.runScenario(id);
  }

  // Error handling
  @Get('error-policies')
  listPolicies() {
    return this.logic.listPolicies();
  }

  @Post('error-policies')
  createPolicy(@Body() dto: ErrorPolicyDto) {
    return this.logic.createPolicy(dto);
  }

  @Put('error-policies/:id')
  updatePolicy(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateErrorPolicyDto) {
    return this.logic.updatePolicy(id, dto);
  }

  @Delete('error-policies/:id')
  deletePolicy(@Param('id', ParseUUIDPipe) id: string) {
    return this.logic.deletePolicy(id);
  }

  @Get('failures')
  @ApiOperation({ summary: 'Failed workflow executions with the policy that covers each' })
  failures() {
    return this.logic.failures();
  }

  @Post('failures/:id/retry')
  @HttpCode(HttpStatus.OK)
  retry(@Param('id', ParseUUIDPipe) id: string) {
    return this.logic.retry(id);
  }

  @Post('failures/:id/resolve')
  @HttpCode(HttpStatus.OK)
  resolve(@Param('id', ParseUUIDPipe) id: string, @Body() dto: ResolveFailureDto) {
    return this.logic.resolve(id, dto.resolution);
  }

  // Versions
  @Get('versions')
  listVersions(@Query('definitionId') definitionId?: string) {
    return this.logic.listVersions(definitionId);
  }

  @Post('definitions/:id/versions')
  @ApiOperation({ summary: 'Save the definition as it is now as the next draft version' })
  createVersion(@Param('id', ParseUUIDPipe) id: string, @Body() dto: CreateVersionDto) {
    return this.logic.createVersion(id, dto.changeDescription);
  }

  @Post('versions/:id/deploy')
  @HttpCode(HttpStatus.OK)
  deploy(@Param('id', ParseUUIDPipe) id: string) {
    return this.logic.deploy(id);
  }

  @Post('versions/:id/rollback')
  @HttpCode(HttpStatus.OK)
  rollback(@Param('id', ParseUUIDPipe) id: string) {
    return this.logic.rollback(id);
  }
}
