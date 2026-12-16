import { Injectable, NotFoundException, BadRequestException, Optional } from '@nestjs/common';
import { DataSource, In } from 'typeorm';
import { PrismaService } from '../../prisma/prisma.service';
import { Employee, EmployeeStatus } from '../entities/employee.entity';
import { TenantContext } from '../../../common/tenancy/tenant-context';
import { assertNotOwnRecord } from '../../../common/approvals/segregation-of-duties';

const round2 = (n: number) => Math.round((Number(n) || 0) * 100) / 100;
/** Months of pay a bonus of each frequency is computed on. */
const FREQUENCY_MONTHS: Record<string, number> = { Annual: 12, Quarterly: 3, Monthly: 1, OneTime: 1 };
/** Payment of Bonus Act: eligibility ceiling and calculation ceiling (monthly basic). */
export const STATUTORY_BONUS = { eligibilityCeiling: 21000, calculationCeiling: 7000, minPercent: 8.33, maxPercent: 20 };

/** Bonus for one employee under a bonus type; 0 when not eligible. */
export function bonusFor(
    type: { calculationType: string; defaultPercent?: number | null; defaultAmount?: number | null; frequency: string; isStatutory: boolean },
    pay: { basic: number; gross: number; ctc: number },
): { bonusable: number; amount: number } {
    const months = FREQUENCY_MONTHS[type.frequency] ?? 12;
    const pct = Number(type.defaultPercent) || 0;
    if (type.isStatutory) {
        if (pay.basic > STATUTORY_BONUS.eligibilityCeiling) return { bonusable: 0, amount: 0 };
        const rate = Math.min(Math.max(pct || STATUTORY_BONUS.minPercent, STATUTORY_BONUS.minPercent), STATUTORY_BONUS.maxPercent);
        const bonusable = Math.min(pay.basic, STATUTORY_BONUS.calculationCeiling) * months;
        return { bonusable: round2(bonusable), amount: round2((bonusable * rate) / 100) };
    }
    switch (type.calculationType) {
        case 'Fixed':
            return { bonusable: 0, amount: round2(Number(type.defaultAmount) || 0) };
        case 'PercentageOfBasic':
            return { bonusable: round2(pay.basic * months), amount: round2((pay.basic * months * pct) / 100) };
        case 'PercentageOfGross':
            return { bonusable: round2(pay.gross * months), amount: round2((pay.gross * months * pct) / 100) };
        case 'PercentageOfCTC':
            return { bonusable: round2((pay.ctc * months) / 12), amount: round2((pay.ctc * months * pct) / 1200) };
        default:
            return { bonusable: 0, amount: 0 };
    }
}

@Injectable()
export class BonusService {
    constructor(
        private prisma: PrismaService,
        @Optional() private readonly dataSource?: DataSource,
    ) {}

    /**
     * Compute a draft bonus for every payable employee under a bonus type for
     * a financial year (and quarter); employees who already have one are skipped.
     */
    async generateBonuses(bonusTypeId: string, financialYear: string, period?: string) {
        if (!this.dataSource) throw new BadRequestException('Employee data is not available');
        const type = await this.findBonusTypeById(bonusTypeId);
        if (!/^\d{4}-\d{2}$/.test(financialYear)) throw new BadRequestException('Financial year looks like 2025-26');
        const employees = await this.dataSource.getRepository(Employee).find({
            where: { status: In([EmployeeStatus.ACTIVE, EmployeeStatus.ON_PROBATION, EmployeeStatus.ON_LEAVE]) },
        });
        const existing = new Set(
            (
                await this.prisma.bonusCalculation.findMany({
                    where: { bonusTypeId, financialYear, period: period ?? null, status: { not: 'Cancelled' } },
                    select: { employeeId: true },
                })
            ).map((r) => r.employeeId),
        );
        let created = 0;
        let ineligible = 0;
        for (const e of employees) {
            if (existing.has(e.id)) continue;
            const pay = { basic: Number(e.basicSalary) || 0, gross: Number(e.grossSalary) || 0, ctc: Number(e.ctc) || 0 };
            const { bonusable, amount } = bonusFor(type as any, pay);
            if (amount <= 0) {
                ineligible++;
                continue;
            }
            await this.prisma.bonusCalculation.create({
                data: {
                    bonusTypeId,
                    employeeId: e.id,
                    financialYear,
                    period: period ?? null,
                    eligibleDays: (FREQUENCY_MONTHS[type.frequency] ?? 12) * 30,
                    bonusableAmount: bonusable,
                    calculatedAmount: amount,
                    adjustments: 0,
                    finalAmount: amount,
                    taxDeducted: 0,
                    netAmount: amount,
                    status: 'Draft',
                    companyId: e.companyId ?? TenantContext.companyId() ?? '',
                } as any,
            });
            created++;
        }
        return { created, skippedExisting: existing.size, ineligible };
    }

    // ============================================================================
    // BONUS TYPES
    // ============================================================================

    async findAllBonusTypes(companyId: string, filters?: {
        isActive?: boolean;
        frequency?: string;
        search?: string;
    }) {
        const where: any = { companyId };

        if (filters?.isActive !== undefined) where.isActive = filters.isActive;
        if (filters?.frequency) where.frequency = filters.frequency;
        if (filters?.search) {
            where.OR = [
                { code: { contains: filters.search, mode: 'insensitive' } },
                { name: { contains: filters.search, mode: 'insensitive' } },
            ];
        }

        return this.prisma.bonusType.findMany({
            where,
            orderBy: { name: 'asc' },
        });
    }

    async findBonusTypeById(id: string) {
        const bonusType = await this.prisma.bonusType.findUnique({ where: { id } });
        if (!bonusType) throw new NotFoundException('Bonus type not found');
        return bonusType;
    }

    async createBonusType(data: any) {
        const existing = await this.prisma.bonusType.findFirst({
            where: { code: data.code, companyId: data.companyId },
        });
        if (existing) throw new BadRequestException('Bonus type code already exists');

        return this.prisma.bonusType.create({ data });
    }

    async updateBonusType(id: string, data: any) {
        await this.findBonusTypeById(id);
        return this.prisma.bonusType.update({ where: { id }, data });
    }

    async deleteBonusType(id: string) {
        await this.findBonusTypeById(id);
        if (await this.prisma.bonusCalculation.count({ where: { bonusTypeId: id } })) {
            throw new BadRequestException('This scheme has bonuses; deactivate it instead of deleting');
        }
        return this.prisma.bonusType.delete({ where: { id } });
    }

    // ============================================================================
    // BONUS CALCULATIONS
    // ============================================================================

    async findAllBonusCalculations(companyId: string, filters?: {
        employeeId?: string;
        bonusTypeId?: string;
        financialYear?: string;
        status?: string;
        page?: number;
        limit?: number;
    }) {
        const where: any = { companyId };

        if (filters?.employeeId) where.employeeId = filters.employeeId;
        if (filters?.bonusTypeId) where.bonusTypeId = filters.bonusTypeId;
        if (filters?.financialYear) where.financialYear = filters.financialYear;
        if (filters?.status) where.status = filters.status;

        const page = filters?.page || 1;
        const limit = filters?.limit || 20;
        const skip = (page - 1) * limit;

        const [data, total] = await Promise.all([
            this.prisma.bonusCalculation.findMany({
                where,
                include: { bonusType: true },
                orderBy: { createdAt: 'desc' },
                skip,
                take: limit,
            }),
            this.prisma.bonusCalculation.count({ where }),
        ]);

        return { data, total, page, limit };
    }

    async findBonusCalculationById(id: string) {
        const calculation = await this.prisma.bonusCalculation.findUnique({
            where: { id },
            include: { bonusType: true },
        });
        if (!calculation) throw new NotFoundException('Bonus calculation not found');
        return calculation;
    }

    async createBonusCalculation(data: any) {
        // Calculate bonus based on type
        const bonusType = await this.findBonusTypeById(data.bonusTypeId);

        let calculatedAmount = data.calculatedAmount || 0;
        if (bonusType.calculationType === 'Fixed') {
            calculatedAmount = bonusType.defaultAmount || 0;
        } else if (bonusType.calculationType === 'PercentageOfBasic') {
            calculatedAmount = (data.bonusableAmount || 0) * (bonusType.defaultPercent || 0) / 100;
        }

        const finalAmount = calculatedAmount + (data.adjustments || 0);
        const netAmount = finalAmount - (data.taxDeducted || 0);

        return this.prisma.bonusCalculation.create({
            data: {
                ...data,
                calculatedAmount,
                finalAmount,
                netAmount,
            },
        });
    }

    async updateBonusCalculation(id: string, data: any) {
        const before = await this.findBonusCalculationById(id);
        if (before.status !== 'Draft') throw new BadRequestException('Only a draft bonus can be changed');
        delete data.status;
        delete data.approvedBy;
        delete data.approvedAt;
        delete data.payslipId;

        if (data.calculatedAmount !== undefined || data.adjustments !== undefined || data.taxDeducted !== undefined) {
            const current = await this.findBonusCalculationById(id);
            const calculatedAmount = data.calculatedAmount ?? current.calculatedAmount;
            const adjustments = data.adjustments ?? current.adjustments;
            const taxDeducted = data.taxDeducted ?? current.taxDeducted;
            data.finalAmount = calculatedAmount + adjustments;
            data.netAmount = data.finalAmount - taxDeducted;
        }

        return this.prisma.bonusCalculation.update({ where: { id }, data });
    }

    async approveBonusCalculation(id: string, approvedBy: string) {
        const calc = await this.findBonusCalculationById(id);
        if (calc.status !== 'Draft') throw new BadRequestException(`Bonus is ${calc.status}, not a draft`);
        assertNotOwnRecord({ employeeId: calc.employeeId });
        return this.prisma.bonusCalculation.update({
            where: { id },
            data: {
                status: 'Approved',
                approvedBy,
                approvedAt: new Date(),
            },
        });
    }

    async markBonusPaid(id: string) {
        const calc = await this.findBonusCalculationById(id);
        if (calc.status !== 'Approved') throw new BadRequestException('Only an approved bonus can be paid');
        return this.prisma.bonusCalculation.update({
            where: { id },
            data: {
                status: 'Paid',
                paidOn: new Date(),
            },
        });
    }

    async deleteBonusCalculation(id: string) {
        const calculation = await this.findBonusCalculationById(id);
        if (calculation.status === 'Paid') {
            throw new BadRequestException('Cannot delete paid bonus');
        }
        return this.prisma.bonusCalculation.delete({ where: { id } });
    }

    // ============================================================================
    // BONUS REPORTS
    // ============================================================================

    async getBonusSummary(companyId: string, financialYear: string) {
        const calculations = await this.prisma.bonusCalculation.findMany({
            where: { companyId, financialYear },
            include: { bonusType: true },
        });

        const byType = calculations.reduce((acc: any, calc) => {
            const typeName = calc.bonusType.name;
            if (!acc[typeName]) {
                acc[typeName] = { count: 0, totalAmount: 0, paidAmount: 0 };
            }
            acc[typeName].count++;
            acc[typeName].totalAmount += calc.finalAmount;
            if (calc.status === 'Paid') {
                acc[typeName].paidAmount += calc.netAmount;
            }
            return acc;
        }, {});

        const totalAmount = calculations.reduce((sum, c) => sum + c.finalAmount, 0);
        const totalPaid = calculations.filter(c => c.status === 'Paid').reduce((sum, c) => sum + c.netAmount, 0);
        const totalPending = calculations.filter(c => c.status !== 'Paid').reduce((sum, c) => sum + c.netAmount, 0);

        return {
            financialYear,
            totalEmployees: new Set(calculations.map(c => c.employeeId)).size,
            totalCalculations: calculations.length,
            totalAmount,
            totalPaid,
            totalPending,
            byType,
        };
    }
}
