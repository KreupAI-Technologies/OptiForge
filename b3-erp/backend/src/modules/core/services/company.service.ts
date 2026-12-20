import { BadRequestException, ForbiddenException, Injectable, NotFoundException, Optional } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, Like } from 'typeorm';
import { Company } from '../entities/company.entity';
import { CompanyProvisioningService } from '../../../common/seeding/company-provisioning.service';
import { TenantContext } from '../../../common/tenancy/tenant-context';
import { AttachmentsService, UploadedFileLike } from '../../attachments/services/attachments.service';

/**
 * Fields a company's own administrator may change on its record. Base
 * currency, fiscal year start, active/elimination flags and the record's
 * existence are set by a system administrator: they drive the ledger and
 * every company's isolation.
 */
export const COMPANY_PROFILE_FIELDS = [
    'name',
    'legalName',
    'taxId',
    'registrationNumber',
    'address',
    'email',
    'phone',
    'website',
] as const;

export const COMPANY_LOGO_ATTACHMENT_TYPE = 'company-logo';

const MAX_LENGTH: Record<string, number> = {
    name: 255, legalName: 255, taxId: 50, registrationNumber: 50, address: 2000, email: 100, phone: 20, website: 255,
};

function isSystemAdmin(): boolean {
    return TenantContext.current()?.isSystemAdmin === true;
}

/** Only a system administrator manages the list of companies. */
export function assertSystemAdmin(action: string): void {
    if (!isSystemAdmin()) {
        throw new ForbiddenException(`Only a system administrator can ${action}`);
    }
}

@Injectable()
export class CompanyService {
    constructor(
        @InjectRepository(Company)
        private readonly companyRepository: Repository<Company>,
        @Optional() private readonly provisioning?: CompanyProvisioningService,
        @Optional() private readonly attachments?: AttachmentsService,
    ) { }

    /** The company the caller works in (a system admin's chosen company). */
    currentId(): string {
        const id = TenantContext.companyId();
        if (!id) throw new BadRequestException('No company selected');
        return id;
    }

    /** Company records are readable by their own users and by system admins. */
    private assertCanSee(id: string): void {
        if (isSystemAdmin()) return;
        if (TenantContext.companyId() !== id) {
            // Same answer as a missing record: don't confirm other tenants exist.
            throw new NotFoundException(`Company with ID ${id} not found`);
        }
    }

    /** A company administrator edits the profile fields of its own company. */
    async updateProfile(id: string, input: Record<string, unknown>): Promise<Company> {
        this.assertCanSee(id);
        const company = await this.findOne(id);
        const allowed = isSystemAdmin()
            ? [...COMPANY_PROFILE_FIELDS, 'baseCurrency', 'baseCurrencyId', 'fiscalYearStart', 'isActive', 'isEliminationEntity', 'logoUrl']
            : [...COMPANY_PROFILE_FIELDS];
        const refused = Object.keys(input ?? {}).filter(
            (k) => !allowed.includes(k as any) && !['id', 'createdAt', 'updatedAt'].includes(k)
                && (input as any)[k] !== (company as any)[k],
        );
        if (refused.length) {
            throw new ForbiddenException(`Only a system administrator can change: ${refused.join(', ')}`);
        }
        for (const key of allowed) {
            if (!(key in (input ?? {}))) continue;
            let value = (input as any)[key];
            if (typeof value === 'string') {
                value = value.trim();
                const max = MAX_LENGTH[key];
                if (max && value.length > max) throw new BadRequestException(`${key} is longer than ${max} characters`);
            }
            if ((key === 'name' || key === 'taxId') && !value) {
                throw new BadRequestException(`${key === 'name' ? 'Company name' : 'Tax ID'} is required`);
            }
            if (key === 'email' && value && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
                throw new BadRequestException('Email is not a valid address');
            }
            if (key === 'website' && value && !/^https?:\/\//i.test(value)) value = `https://${value}`;
            (company as any)[key] = value === '' ? null : value;
        }
        try {
            return await this.companyRepository.save(company);
        } catch (err: any) {
            if (err?.code === '23505') throw new BadRequestException('Another company already uses this name or tax ID');
            throw err;
        }
    }

    /** Stores an uploaded logo as an attachment and points logoUrl at it. */
    async setLogo(id: string, file: UploadedFileLike | undefined): Promise<Company> {
        this.assertCanSee(id);
        if (!this.attachments) throw new BadRequestException('File storage is not available');
        if (!file || !/^image\/(png|jpeg)$/.test(String((file as any).mimetype))) {
            throw new BadRequestException('Choose a PNG or JPG image');
        }
        const company = await this.findOne(id);
        const { fileUrl } = await this.attachments.storeForRecord(
            file,
            COMPANY_LOGO_ATTACHMENT_TYPE,
            id,
            TenantContext.current()?.username ?? null,
        );
        company.logoUrl = fileUrl;
        return this.companyRepository.save(company);
    }

    async removeLogo(id: string): Promise<Company> {
        this.assertCanSee(id);
        const company = await this.findOne(id);
        company.logoUrl = null as any;
        return this.companyRepository.save(company);
    }

    async findVisible(id: string): Promise<Company> {
        this.assertCanSee(id);
        return this.findOne(id);
    }

    /** Creates the company and gives it its own default data (chart of accounts, taxes, statuses...). */
    async create(createCompanyDto: any): Promise<Company> {
        const company = await this.companyRepository.save(
            this.companyRepository.create(createCompanyDto as object),
        ) as unknown as Company;
        await this.provisioning?.provision(company.id);
        return company;
    }

    async findAll(query: any = {}): Promise<Company[]> {
        const where: any = {};

        if (query.search) {
            where.name = Like(`%${query.search}%`);
        }

        if (query.status && query.status !== 'all') {
            where.isActive = query.status === 'active';
        }

        return this.companyRepository.find({
            where,
            order: {
                createdAt: 'DESC',
            },
        });
    }

    async findOne(id: string): Promise<Company> {
        const company = await this.companyRepository.findOne({ where: { id } });
        if (!company) {
            throw new NotFoundException(`Company with ID ${id} not found`);
        }
        return company;
    }

    async update(id: string, updateCompanyDto: any): Promise<Company> {
        const company = await this.findOne(id);
        Object.assign(company, updateCompanyDto);
        return this.companyRepository.save(company);
    }

    async remove(id: string): Promise<void> {
        const company = await this.findOne(id);
        await this.companyRepository.remove(company);
    }
}
