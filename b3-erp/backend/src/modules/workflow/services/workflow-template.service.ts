import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Not, Repository } from 'typeorm';
import { WorkflowConfigTemplate } from '../entities/workflow-config-template.entity';
import { CompanySeeder } from '../../../common/seeding';
import { companyOr } from '../../../common/tenancy/tenant-context';

export interface WorkflowTemplate {
    id: string;
    name: string;
    description: string;
    category: string;
    type: 'sequential' | 'parallel' | 'conditional';
    steps: WorkflowTemplateStep[];
    isActive: boolean;
    /** active | draft | inactive | archived (deleted templates are archived). */
    status: string;
    triggerType?: string;
    createdAt: Date;
    updatedAt: Date;
    /** Any other field the client sent (code, version, entityType, slaSettings...). */
    [extra: string]: unknown;
}

export interface WorkflowTemplateStep {
    stepNumber: number;
    name: string;
    approverRole?: string;
    approverId?: string;
    condition?: string;
    actions?: string[];
    slaHours?: number;
    [extra: string]: unknown;
}

const WORKFLOW_TYPES = ['sequential', 'parallel', 'conditional'] as const;
/** Fields stored in their own columns; everything else the client sends goes to metadata. */
const COLUMN_FIELDS = new Set([
    'id', 'companyId', 'name', 'description', 'category', 'triggerType', 'status', 'isActive',
    'steps', 'stepDetails', 'activeInstances', 'createdAt', 'updatedAt', 'metadata',
]);

/** The approval templates every company starts with. */
interface DefaultTemplate {
    key: string;
    name: string;
    description: string;
    category: string;
    type: WorkflowTemplate['type'];
    steps: WorkflowTemplateStep[];
}

const DEFAULT_TEMPLATES: DefaultTemplate[] = [
    {
        key: 'pr-approval',
        name: 'Purchase Requisition Approval',
        description: 'Standard approval workflow for purchase requisitions',
        category: 'procurement',
        type: 'sequential',
        steps: [
            { stepNumber: 1, name: 'Department Head Approval', approverRole: 'DEPARTMENT_HEAD', slaHours: 24 },
            { stepNumber: 2, name: 'Finance Approval', approverRole: 'FINANCE_MANAGER', condition: 'amount > 10000', slaHours: 48 },
            { stepNumber: 3, name: 'CEO Approval', approverRole: 'CEO', condition: 'amount > 100000', slaHours: 72 },
        ],
    },
    {
        key: 'leave-approval',
        name: 'Leave Request Approval',
        description: 'Employee leave request workflow',
        category: 'hr',
        type: 'sequential',
        steps: [
            { stepNumber: 1, name: 'Manager Approval', approverRole: 'MANAGER', slaHours: 24 },
            { stepNumber: 2, name: 'HR Approval', approverRole: 'HR_MANAGER', condition: 'days > 5', slaHours: 48 },
        ],
    },
    {
        key: 'sales-order-approval',
        name: 'Sales Order Approval',
        description: 'Approval workflow for sales orders',
        category: 'sales',
        type: 'sequential',
        steps: [
            { stepNumber: 1, name: 'Sales Manager Approval', approverRole: 'SALES_MANAGER', slaHours: 24 },
            { stepNumber: 2, name: 'Finance Approval', approverRole: 'FINANCE_MANAGER', condition: 'totalAmount > 50000', slaHours: 48 },
        ],
    },
    {
        key: 'project-approval',
        name: 'Project Initiation Approval',
        description: 'Multi-level project approval workflow',
        category: 'project',
        type: 'sequential',
        steps: [
            { stepNumber: 1, name: 'Project Manager Review', approverRole: 'PROJECT_MANAGER', slaHours: 48 },
            { stepNumber: 2, name: 'Technical Review', approverRole: 'TECHNICAL_HEAD', slaHours: 72 },
            { stepNumber: 3, name: 'Finance Review', approverRole: 'FINANCE_MANAGER', slaHours: 48 },
            { stepNumber: 4, name: 'Executive Approval', approverRole: 'CEO', condition: 'budget > 500000', slaHours: 96 },
        ],
    },
    {
        key: 'emergency-spare-approval',
        name: 'Emergency Spare Request',
        description: 'Maker-checker workflow for emergency spare parts',
        category: 'project',
        type: 'sequential',
        steps: [
            { stepNumber: 1, name: 'Checker Approval', approverRole: 'INVENTORY_MANAGER', slaHours: 4 },
            { stepNumber: 2, name: 'Procurement Approval', approverRole: 'PROCUREMENT_HEAD', condition: 'urgency === "critical"', slaHours: 8 },
        ],
    },
];

/**
 * Approval workflow templates (`/api/workflow/templates`), stored in
 * workflow_config_templates (the same templates the workflow dashboard lists
 * through /workflow/config-templates), one set per company. Template steps are
 * kept in `stepDetails`, the approval type and any other client fields in
 * `metadata`. Deleting archives the template.
 */
@CompanySeeder('reference', 20)
@Injectable()
export class WorkflowTemplateService {
    private readonly logger = new Logger(WorkflowTemplateService.name);

    constructor(
        @InjectRepository(WorkflowConfigTemplate)
        private readonly repository: Repository<WorkflowConfigTemplate>,
    ) { }

    /** Gives the company the default approval templates it does not have yet (matched by name). */
    async seedCompany(): Promise<void> {
        for (const { key, ...template } of DEFAULT_TEMPLATES) {
            if (await this.repository.exists({ where: { name: template.name } })) continue;
            await this.createTemplate({ ...template, key, status: 'active' });
            this.logger.log(`Seeded workflow template ${template.name}`);
        }
    }

    async createTemplate(template: Record<string, any>): Promise<WorkflowTemplate> {
        if (!template?.name || typeof template.name !== 'string') {
            throw new BadRequestException('A workflow template needs a name');
        }
        const row = this.repository.create({ companyId: companyOr(null, 'default') });
        this.apply(row, template);
        return this.toTemplate(await this.repository.save(row));
    }

    async getAllTemplates(): Promise<WorkflowTemplate[]> {
        const rows = await this.repository.find({ where: { status: Not('archived') }, order: { name: 'ASC' } });
        return rows.map(r => this.toTemplate(r));
    }

    async getTemplatesByCategory(category: string): Promise<WorkflowTemplate[]> {
        const rows = await this.repository.find({
            where: { status: Not('archived'), category },
            order: { name: 'ASC' },
        });
        return rows.map(r => this.toTemplate(r));
    }

    async getTemplateById(id: string): Promise<WorkflowTemplate> {
        return this.toTemplate(await this.findRow(id));
    }

    async updateTemplate(id: string, updates: Record<string, any>): Promise<WorkflowTemplate> {
        const row = await this.findRow(id);
        this.apply(row, updates ?? {});
        return this.toTemplate(await this.repository.save(row));
    }

    async deleteTemplate(id: string): Promise<void> {
        const row = await this.findRow(id);
        row.status = 'archived';
        await this.repository.save(row);
    }

    async instantiateTemplate(
        templateId: string,
        context: Record<string, any>,
    ): Promise<{
        workflowType: 'sequential' | 'parallel' | 'conditional';
        steps: Array<{ approverId?: string; approverRole: string; stepNumber: number; slaHours?: number }>;
    }> {
        const template = await this.getTemplateById(templateId);

        const applicableSteps = template.steps.filter(
            step => !step.condition || evaluateCondition(step.condition, context ?? {}),
        );

        return {
            workflowType: template.type,
            steps: applicableSteps.map(step => ({
                approverId: step.approverId,
                approverRole: step.approverRole || 'APPROVER',
                stepNumber: step.stepNumber,
                slaHours: step.slaHours,
            })),
        };
    }

    private async findRow(id: string): Promise<WorkflowConfigTemplate> {
        const row = UUID_RE.test(id)
            ? await this.repository.findOne({ where: { id } })
            // The built-in templates used to have fixed ids ('pr-approval', ...).
            : await this.repository
                .createQueryBuilder('t')
                .where(`t.metadata ->> 'key' = :id`, { id })
                .getOne();
        if (!row) {
            throw new NotFoundException(`Workflow template ${id} not found`);
        }
        return row;
    }

    /** Copies a client template body onto the row. */
    private apply(row: WorkflowConfigTemplate, body: Record<string, any>): void {
        if (body.name !== undefined) row.name = String(body.name);
        if (body.description !== undefined) row.description = body.description;
        if (body.category !== undefined) row.category = body.category;
        if (body.triggerType !== undefined) row.triggerType = body.triggerType;
        if (body.status !== undefined) {
            row.status = String(body.status);
        } else if (body.isActive !== undefined) {
            row.status = body.isActive ? 'active' : 'inactive';
        } else if (!row.status) {
            row.status = 'active';
        }
        if (body.steps !== undefined) {
            if (!Array.isArray(body.steps)) {
                throw new BadRequestException('steps must be an array');
            }
            row.stepDetails = body.steps;
            row.steps = body.steps.length;
        }
        if (body.type !== undefined && !WORKFLOW_TYPES.includes(body.type)) {
            throw new BadRequestException(`type must be one of ${WORKFLOW_TYPES.join(', ')}`);
        }
        const extra = Object.fromEntries(Object.entries(body).filter(([k]) => !COLUMN_FIELDS.has(k)));
        row.metadata = { ...(row.metadata ?? {}), ...extra };
    }

    private toTemplate(row: WorkflowConfigTemplate): WorkflowTemplate {
        const metadata = row.metadata ?? {};
        return {
            ...metadata,
            id: row.id,
            name: row.name,
            description: row.description ?? '',
            category: row.category ?? '',
            type: WORKFLOW_TYPES.includes(metadata.type as any) ? (metadata.type as WorkflowTemplate['type']) : 'sequential',
            triggerType: row.triggerType ?? undefined,
            status: row.status,
            isActive: row.status === 'active',
            steps: (row.stepDetails ?? []) as WorkflowTemplateStep[],
            instanceCount: row.activeInstances ?? 0,
            createdAt: row.createdAt,
            updatedAt: row.updatedAt,
        };
    }
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Evaluates a step condition such as `amount > 10000`, `urgency === "critical"`
 * or `amount > 10000 && region == 'EU'` against the instantiation context.
 * Only `<field> <op> <literal>` comparisons joined by && / || are understood
 * (&& binds tighter); anything else is false. Conditions used to run through
 * `new Function`, which executed whatever a template author wrote.
 */
export function evaluateCondition(condition: string, context: Record<string, any>): boolean {
    return condition.split('||').some(any =>
        any.split('&&').every(part => evaluateComparison(part.trim(), context)),
    );
}

const COMPARISON_RE = /^([A-Za-z_$][\w$]*(?:\.[A-Za-z_$][\w$]*)*)\s*(===|!==|==|!=|>=|<=|>|<)\s*(.+)$/;

function evaluateComparison(expr: string, context: Record<string, any>): boolean {
    const m = COMPARISON_RE.exec(expr);
    if (!m) return false;
    const [, path, op, rawLiteral] = m;
    const literal = parseLiteral(rawLiteral.trim());
    if (literal === UNPARSEABLE) return false;
    let actual: any = context;
    for (const key of path.split('.')) {
        if (actual === null || typeof actual !== 'object' || !Object.prototype.hasOwnProperty.call(actual, key)) {
            actual = undefined;
            break;
        }
        actual = actual[key];
    }
    if (typeof literal === 'number' && typeof actual === 'string' && actual.trim() !== '' && !Number.isNaN(Number(actual))) {
        actual = Number(actual);
    }
    switch (op) {
        case '===':
        case '==':
            return actual === literal;
        case '!==':
        case '!=':
            return actual !== literal;
        case '>':
            return typeof actual === typeof literal && actual > (literal as any);
        case '>=':
            return typeof actual === typeof literal && actual >= (literal as any);
        case '<':
            return typeof actual === typeof literal && actual < (literal as any);
        case '<=':
            return typeof actual === typeof literal && actual <= (literal as any);
        default:
            return false;
    }
}

const UNPARSEABLE = Symbol('unparseable');

function parseLiteral(raw: string): string | number | boolean | null | typeof UNPARSEABLE {
    if (/^-?\d+(\.\d+)?$/.test(raw)) return Number(raw);
    if (raw === 'true') return true;
    if (raw === 'false') return false;
    if (raw === 'null') return null;
    const quoted = /^(['"])(.*)\1$/.exec(raw);
    return quoted ? quoted[2] : UNPARSEABLE;
}
