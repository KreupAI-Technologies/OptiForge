import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource } from 'typeorm';
import { Project } from '../../project/entities/project.entity';
import { Invoice } from '../../finance/entities/invoice.entity';
import { PurchaseOrder } from '../../procurement/entities/purchase-order.entity';
import { TimeLog } from '../entities/time-log.entity';
import { GeneralLedger } from '../../finance/entities/general-ledger.entity';
import { ProjectBudget } from '../entities/project-budget.entity';
import { ExpenseClaim } from '../../hr/entities/expense-claim.entity';
import { In, Not } from 'typeorm';
import { InvoiceStatus, InvoiceType } from '../../finance/entities/invoice.entity';
import { POStatus } from '../../procurement/entities/purchase-order.entity';
import { ProjectResource } from '../entities/project-resource.entity';
import { laborCost } from './labor-cost';
import { PurchaseInvoice } from '../../procurement/entities/purchase-invoice.entity';
import { vendorPayables } from './vendor-payables';

@Injectable()
export class ProjectFinancialsService {
    constructor(
        @InjectRepository(Project)
        private projectRepository: Repository<Project>,
        @InjectRepository(Invoice)
        private invoiceRepository: Repository<Invoice>,
        @InjectRepository(PurchaseOrder)
        private poRepository: Repository<PurchaseOrder>,
        @InjectRepository(TimeLog)
        private timeLogRepository: Repository<TimeLog>,
        @InjectRepository(GeneralLedger)
        private ledgerRepository: Repository<GeneralLedger>,
        @InjectRepository(ProjectBudget)
        private budgetRepository: Repository<ProjectBudget>,
        @InjectRepository(ExpenseClaim)
        private claimRepository: Repository<ExpenseClaim>,
        private dataSource: DataSource,
    ) { }

    async trackExpense(projectId: string, amount: number, category: string, description?: string): Promise<Project> {
        const project = await this.projectRepository.findOne({ where: { id: projectId } });
        if (!project) {
            throw new NotFoundException(`Project with ID ${projectId} not found`);
        }

        project.budgetSpent = (Number(project.budgetSpent) || 0) + amount;
        // this.calculateFinancials(project); // Disabled until fields exist

        return this.projectRepository.save(project);
    }

    async trackIncome(projectId: string, amount: number, source: string, description?: string): Promise<Project> {
        const project = await this.projectRepository.findOne({ where: { id: projectId } });
        if (!project) {
            throw new NotFoundException(`Project with ID ${projectId} not found`);
        }

        // project.totalIncome += amount; // Field does not exist
        // this.calculateFinancials(project);

        return project; // No-op for now
    }

    async syncProjectFinancials(projectId: string): Promise<Project> {
        const project = await this.projectRepository.findOne({ where: { id: projectId } });
        if (!project) throw new NotFoundException('Project not found');

        const { totalIncome, materialExpenditure, laborExpenditure, miscExpenditure, travelExpenditure } =
            await this.collect(project);

        project.totalIncome = totalIncome;
        project.totalExpenditure = materialExpenditure + laborExpenditure + miscExpenditure + travelExpenditure;
        project.netProfit = project.totalIncome - project.totalExpenditure;
        project.profitMargin = project.totalIncome > 0 ? (project.netProfit / project.totalIncome) * 100 : 0;
        project.budgetSpent = project.totalExpenditure;

        return await this.projectRepository.save(project);
    }

    /**
     * Everything the project's income and cost come from:
     * - income: sales invoices minus credit notes (draft, cancelled and void ones left out);
     * - materials: purchase orders for the project (draft, rejected and cancelled left out);
     * - labour: logged hours x the person's hourly rate on the project
     *   (project_resources.hourlyRate), else PROJECT_DEFAULT_HOURLY_RATE;
     * - misc: ledger lines tagged with the project; travel: approved/paid claims.
     */
    private async collect(project: Project) {
        const projectId = project.id;
        const invoices = await this.invoiceRepository.find({
            where: {
                projectId,
                invoiceType: In([InvoiceType.SALES_INVOICE, InvoiceType.CREDIT_NOTE]),
                status: Not(In([InvoiceStatus.DRAFT, InvoiceStatus.CANCELLED, InvoiceStatus.VOID])),
            },
        });
        const totalIncome = invoices.reduce((sum, inv) => sum + signedInvoice(inv), 0);

        const pos = await this.poRepository.find({
            where: { project: project.projectCode, status: Not(In([POStatus.DRAFT, POStatus.REJECTED, POStatus.CANCELLED])) },
        });
        const materialExpenditure = pos.reduce((sum, po) => sum + Number(po.totalAmount || 0), 0);

        const timeLogs = await this.timeLogRepository.find({ where: { projectId } });
        const resources = timeLogs.length
            ? await this.dataSource.getRepository(ProjectResource).find({ where: { projectId } })
            : [];
        const { cost: laborExpenditure, unpricedHours } = laborCost(
            timeLogs.map((l) => ({ userId: l.userId, hours: Number(l.hours) || 0 })),
            new Map(resources.filter((r) => Number(r.hourlyRate) > 0).map((r) => [r.userId, Number(r.hourlyRate)])),
            Number(process.env.PROJECT_DEFAULT_HOURLY_RATE) || 0,
        );

        const ledgerEntries = await this.ledgerRepository.find({ where: { project: project.projectCode } });
        const miscExpenditure = ledgerEntries.reduce((sum, entry) => sum + (Number(entry.debitAmount) - Number(entry.creditAmount)), 0);

        const claims = await this.claimRepository.find({ where: { projectId, status: In(['approved', 'paid']) } });
        const travelExpenditure = claims.reduce((sum, c) => sum + Number(c.amount || 0), 0);

        return { invoices, pos, ledgerEntries, totalIncome, materialExpenditure, laborExpenditure, unpricedHours, miscExpenditure, travelExpenditure };
    }

    async calculateIoE(projectId: string): Promise<{ income: number; expenditure: number; margin: number; status: string }> {
        const project = await this.syncProjectFinancials(projectId);

        return {
            income: Number(project.totalIncome),
            expenditure: Number(project.totalExpenditure),
            margin: Number(project.netProfit),
            status: project.netProfit >= 0 ? 'Profitable' : 'Loss',
        };
    }

    /**
     * Rich financial breakdown for the Project Financials dashboard.
     * Reuses the same real repos/aggregation as syncProjectFinancials, and additionally
     * exposes per-category sub-totals, a monthly income/expense trend and recent transactions.
     * All values are derived from existing rows only; missing data degrades to 0 / [].
     */
    async getFinancialBreakdown(projectId: string, opts: { allTransactions?: boolean } = {}): Promise<{
        budget: number;
        totalIncome: number;
        totalExpenditure: number;
        margin: number;
        materialExpenditure: number;
        laborExpenditure: number;
        miscExpenditure: number;
        travelExpenditure: number;
        /** Logged hours with no hourly rate (no project resource rate, no PROJECT_DEFAULT_HOURLY_RATE). */
        unpricedHours: number;
        expensesByCategory: { name: string; value: number; color: string }[];
        monthlyTrend: { name: string; income: number; expense: number; cashFlow: number }[];
        recentTransactions: { id: string; date: string; description: string; category: string; amount: number; status: string }[];
    }> {
        const project = await this.projectRepository.findOne({ where: { id: projectId } });
        if (!project) throw new NotFoundException('Project not found');

        // --- Same aggregation as syncProjectFinancials ---
        const { invoices, pos, ledgerEntries, totalIncome, materialExpenditure, laborExpenditure, miscExpenditure, travelExpenditure, unpricedHours } =
            await this.collect(project);
        const totalExpenditure = materialExpenditure + laborExpenditure + miscExpenditure + travelExpenditure;
        const margin = totalIncome - totalExpenditure;

        // --- Budget ---
        // Prefer the project-level allocation; fall back to the sum of ProjectBudget rows.
        let budget = Number(project.budgetAllocated || 0);
        if (!budget) {
            const budgets = await this.budgetRepository.find({ where: { projectId } });
            budget = budgets.reduce((sum, b) => sum + Number(b.budgetAllocated || 0), 0);
        }

        // --- Expenses by category (real sub-totals, component's hex colors) ---
        const expensesByCategory = [
            { name: 'Materials', value: materialExpenditure, color: '#0088FE' },
            { name: 'Labor', value: laborExpenditure, color: '#00C49F' },
            { name: 'Misc/Overhead', value: miscExpenditure, color: '#FFBB28' },
            { name: 'Travel', value: travelExpenditure, color: '#FF8042' },
        ];

        // --- Monthly trend: aggregate invoices (income) & POs (expense) by month ---
        const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
        const monthlyMap = new Map<string, { key: string; year: number; month: number; name: string; income: number; expense: number }>();

        const bucketFor = (raw: any) => {
            if (!raw) return null;
            const d = new Date(raw);
            if (isNaN(d.getTime())) return null;
            const year = d.getFullYear();
            const month = d.getMonth();
            const key = `${year}-${String(month).padStart(2, '0')}`;
            let bucket = monthlyMap.get(key);
            if (!bucket) {
                bucket = { key, year, month, name: monthNames[month], income: 0, expense: 0 };
                monthlyMap.set(key, bucket);
            }
            return bucket;
        };

        for (const inv of invoices) {
            const bucket = bucketFor(inv.invoiceDate);
            if (bucket) bucket.income += signedInvoice(inv);
        }
        for (const po of pos) {
            const bucket = bucketFor(po.poDate);
            if (bucket) bucket.expense += Number(po.totalAmount || 0);
        }

        const monthlyTrend = Array.from(monthlyMap.values())
            .sort((a, b) => (a.year - b.year) || (a.month - b.month))
            .slice(-7)
            .map((b) => ({ name: b.name, income: b.income, expense: b.expense, cashFlow: b.income - b.expense }));

        // --- Recent transactions: real invoices (+) and POs/ledger (-) ---
        const txns: { id: string; date: string; sortDate: number; description: string; category: string; amount: number; status: string }[] = [];

        for (const inv of invoices) {
            const d = inv.invoiceDate ? new Date(inv.invoiceDate) : null;
            txns.push({
                id: inv.id,
                date: d && !isNaN(d.getTime()) ? d.toISOString().slice(0, 10) : '',
                sortDate: d && !isNaN(d.getTime()) ? d.getTime() : 0,
                description: inv.invoiceNumber
                    ? `${inv.invoiceType === InvoiceType.CREDIT_NOTE ? 'Credit note' : 'Invoice'} ${inv.invoiceNumber}`
                    : 'Sales Invoice',
                category: 'Income',
                amount: signedInvoice(inv),
                status: inv.status || 'Draft',
            });
        }
        for (const po of pos) {
            const d = po.poDate ? new Date(po.poDate) : null;
            txns.push({
                id: po.id,
                date: d && !isNaN(d.getTime()) ? d.toISOString().slice(0, 10) : '',
                sortDate: d && !isNaN(d.getTime()) ? d.getTime() : 0,
                description: po.poNumber ? `PO ${po.poNumber} - ${po.vendorName || ''}`.trim() : 'Purchase Order',
                category: 'Materials',
                amount: -Number(po.totalAmount || 0),
                status: po.status || 'Draft',
            });
        }
        for (const entry of ledgerEntries) {
            const d = entry.postingDate ? new Date(entry.postingDate) : null;
            const net = Number(entry.debitAmount) - Number(entry.creditAmount);
            txns.push({
                id: entry.id,
                date: d && !isNaN(d.getTime()) ? d.toISOString().slice(0, 10) : '',
                sortDate: d && !isNaN(d.getTime()) ? d.getTime() : 0,
                description: entry.description || 'Ledger Entry',
                category: 'Misc/Overhead',
                amount: -net,
                status: entry.status || 'Draft',
            });
        }

        const recentTransactions = txns
            .sort((a, b) => b.sortDate - a.sortDate)
            .slice(0, opts.allTransactions ? 500 : 5)
            .map(({ sortDate, ...rest }) => rest);

        return {
            budget,
            totalIncome,
            totalExpenditure,
            margin,
            materialExpenditure,
            laborExpenditure,
            miscExpenditure,
            travelExpenditure,
            unpricedHours,
            expensesByCategory,
            monthlyTrend,
            recentTransactions,
        };
    }

    /** Supplier payables of the project: its committed POs and their invoices. */
    async getVendorPayables(projectId: string) {
        const project = await this.projectRepository.findOne({ where: { id: projectId } });
        if (!project) throw new NotFoundException(`Project with ID ${projectId} not found`);
        const pos = await this.poRepository.find({
            where: { project: project.projectCode, status: Not(In([POStatus.DRAFT, POStatus.REJECTED, POStatus.CANCELLED])) },
            order: { poDate: 'DESC' },
        });
        const invoices = pos.length
            ? await this.dataSource.getRepository(PurchaseInvoice).find({ where: { purchaseOrderId: In(pos.map((p) => p.id)) } })
            : [];
        return vendorPayables(pos, invoices);
    }
}

/** A credit note reduces income. */
function signedInvoice(inv: Invoice): number {
    const amount = Number(inv.totalAmount || 0);
    return inv.invoiceType === InvoiceType.CREDIT_NOTE ? -amount : amount;
}
