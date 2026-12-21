import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  Unique,
  UpdateDateColumn,
} from 'typeorm';
import { WorkflowDefinition } from './workflow-definition.entity';

export type ConditionOperator =
  | 'equals'
  | 'not_equals'
  | 'greater_than'
  | 'less_than'
  | 'contains'
  | 'not_contains'
  | 'starts_with'
  | 'ends_with'
  | 'is_empty'
  | 'is_not_empty';
export type LogicOperator = 'AND' | 'OR';

export interface BranchCondition {
  id: string;
  field: string;
  fieldType: 'string' | 'number' | 'boolean' | 'date';
  operator: ConditionOperator;
  value?: unknown;
  description?: string;
}

export interface BranchConditionGroup {
  id: string;
  logicOperator: LogicOperator;
  conditions: BranchCondition[];
}

export interface Branch {
  id: string;
  name: string;
  priority: number;
  groupLogicOperator: LogicOperator;
  conditionGroups: BranchConditionGroup[];
  thenActions: string[];
  elseActions?: string[];
}

/**
 * IF / THEN / ELSE routing: branches are tried in priority order and the
 * first whose condition groups hold decides the actions; otherwise the
 * default action applies.
 */
@Unique('UQ_workflow_branch_rules_company_name', ['companyId', 'name'])
@Entity('workflow_branch_rules')
export class WorkflowBranchRule {
  @PrimaryGeneratedColumn('uuid', { primaryKeyConstraintName: 'PK_workflow_branch_rules' })
  id: string;

  @Index('IDX_workflow_branch_rules_companyId')
  @Column({ type: 'varchar', length: 36, nullable: true })
  companyId: string | null;

  @Column({ type: 'varchar', length: 200 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string | null;

  /** draft | active | inactive */
  @Column({ type: 'varchar', length: 20, default: 'draft' })
  status: string;

  @Column({ type: 'jsonb', default: () => "'[]'" })
  branches: Branch[];

  @Column({ type: 'varchar', length: 200, nullable: true })
  defaultAction: string | null;

  @Column({ type: 'varchar', length: 100, nullable: true })
  createdBy: string | null;

  @Column({ type: 'varchar', length: 100, nullable: true })
  updatedBy: string | null;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}

/** Sample data run through a branch rule, with the branch it should take. */
@Entity('workflow_test_scenarios')
export class WorkflowTestScenario {
  @PrimaryGeneratedColumn('uuid', { primaryKeyConstraintName: 'PK_workflow_test_scenarios' })
  id: string;

  @Index('IDX_workflow_test_scenarios_companyId')
  @Column({ type: 'varchar', length: 36, nullable: true })
  companyId: string | null;

  @Index('IDX_workflow_test_scenarios_ruleId')
  @Column({ type: 'uuid' })
  ruleId: string;

  @ManyToOne(() => WorkflowBranchRule, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'ruleId', foreignKeyConstraintName: 'FK_workflow_test_scenarios_rule' })
  rule: WorkflowBranchRule;

  @Column({ type: 'varchar', length: 200 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string | null;

  @Column({ type: 'jsonb', default: () => "'{}'" })
  mockData: Record<string, unknown>;

  /** Name of the branch the data should match, or "default". */
  @Column({ type: 'varchar', length: 200 })
  expectedBranch: string;

  /** idle | success | warning | failed */
  @Column({ type: 'varchar', length: 20, default: 'idle' })
  lastStatus: string;

  @Column({ type: 'timestamp', nullable: true })
  lastRunAt: Date | null;

  @Column({ type: 'jsonb', nullable: true })
  lastResult: Record<string, unknown> | null;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}

/** How a failed workflow step is recovered when its error matches the pattern. */
@Unique('UQ_workflow_error_policies_company_name', ['companyId', 'name'])
@Entity('workflow_error_policies')
export class WorkflowErrorPolicy {
  @PrimaryGeneratedColumn('uuid', { primaryKeyConstraintName: 'PK_workflow_error_policies' })
  id: string;

  @Index('IDX_workflow_error_policies_companyId')
  @Column({ type: 'varchar', length: 36, nullable: true })
  companyId: string | null;

  @Column({ type: 'varchar', length: 200 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string | null;

  /** Regular expression matched (case-insensitive) against the error message. */
  @Column({ type: 'varchar', length: 500 })
  errorPattern: string;

  /** critical | high | medium | low */
  @Column({ type: 'varchar', length: 20, default: 'medium' })
  severity: string;

  @Column({ type: 'int', default: 3 })
  maxRetries: number;

  @Column({ type: 'int', default: 5000 })
  retryDelayMs: number;

  /** retry | skip | fallback | notify | manual */
  @Column({ type: 'jsonb', default: () => "'[]'" })
  recoveryActions: string[];

  @Column({ type: 'varchar', length: 200, nullable: true })
  fallbackWorkflow: string | null;

  @Column({ type: 'jsonb', default: () => "'[]'" })
  notificationChannels: string[];

  @Column({ type: 'boolean', default: true })
  enabled: boolean;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}

export interface DefinitionSnapshot {
  name: string;
  description: string | null;
  type: string;
  triggers: unknown[] | null;
  steps: Array<{ id: string; name: string; [k: string]: unknown }> | null;
  metadata: Record<string, unknown> | null;
}

export interface ChangelogEntry {
  type: 'added' | 'modified' | 'removed';
  component: string;
  description: string;
  impact: 'breaking' | 'non-breaking';
}

/**
 * A saved version of a workflow definition. Deploying one copies its
 * snapshot onto the definition; the version deployed before it becomes
 * superseded and can be rolled back to.
 */
@Unique('UQ_workflow_definition_versions_definition_version', ['definitionId', 'version'])
@Entity('workflow_definition_versions')
export class WorkflowDefinitionVersion {
  @PrimaryGeneratedColumn('uuid', { primaryKeyConstraintName: 'PK_workflow_definition_versions' })
  id: string;

  @Index('IDX_workflow_definition_versions_companyId')
  @Column({ type: 'varchar', length: 36, nullable: true })
  companyId: string | null;

  @Column({ type: 'uuid' })
  definitionId: string;

  @ManyToOne(() => WorkflowDefinition, { onDelete: 'CASCADE' })
  @JoinColumn({
    name: 'definitionId',
    foreignKeyConstraintName: 'FK_workflow_definition_versions_definition',
  })
  definition: WorkflowDefinition;

  @Column({ type: 'int' })
  version: number;

  /** draft | deployed | superseded | rolled_back */
  @Column({ type: 'varchar', length: 20, default: 'draft' })
  status: string;

  @Column({ type: 'jsonb' })
  snapshot: DefinitionSnapshot;

  @Column({ type: 'text' })
  changeDescription: string;

  @Column({ type: 'jsonb', default: () => "'[]'" })
  changelog: ChangelogEntry[];

  @Column({ type: 'varchar', length: 100, nullable: true })
  createdBy: string | null;

  @Column({ type: 'timestamp', nullable: true })
  deployedAt: Date | null;

  @Column({ type: 'varchar', length: 100, nullable: true })
  deployedBy: string | null;

  @CreateDateColumn()
  createdAt: Date;
}
