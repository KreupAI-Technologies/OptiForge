import { BadRequestException, Body, Controller, ForbiddenException, Get, Optional, Post, Request, Res } from '@nestjs/common';
import { ScopedSettingsService } from '../it-admin/services/scoped-settings.service';
import { BRANDING_KEY, parseBranding } from '../it-admin/services/branding';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Response } from 'express';
import { DataSource } from 'typeorm';
import { Company } from '../core/entities/company.entity';
import { TenantContext } from '../../common/tenancy/tenant-context';
import { COMPANY_COOKIE, authCookieSettings, clearCookieOptions, companyCookieOptions } from './auth-cookies';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Which company a system admin works in. The choice is an HttpOnly cookie,
 * so every request from the app carries it without each screen sending a
 * header. Ordinary users always work in their own company.
 */
@ApiTags('Authentication')
@Controller('auth/active-company')
export class ActiveCompanyController {
    private readonly cookies = authCookieSettings();

    constructor(
        private readonly dataSource: DataSource,
        @Optional() private readonly settings?: ScopedSettingsService,
    ) {}

    private companies() {
        return this.dataSource.getRepository(Company);
    }

    @Get()
    @ApiOperation({ summary: 'The company requests act on, and (for system admins) the ones to choose from' })
    async current(@Request() req: any) {
        const companyId = TenantContext.current()?.companyId ?? null;
        const company = companyId
            ? await this.companies().findOne({ where: { id: companyId }, select: ['id', 'name'] })
            : null;
        const canSwitch = !!req.user?.isSystemAdmin;
        const choices = canSwitch
            ? await this.companies().find({
                  where: { isActive: true },
                  select: ['id', 'name'],
                  order: { name: 'ASC' },
              })
            : [];
        return {
            companyId,
            company: company ? this.view(company) : null,
            canSwitch,
            companies: choices.map((c) => this.view(c)),
        };
    }

    @Get('branding')
    @ApiOperation({ summary: "The company's colours and header logo, for every signed-in user" })
    async branding() {
        const companyId = TenantContext.current()?.companyId ?? null;
        const none = { primaryColor: null, accentColor: null, showLogoInHeader: false, logo: null, companyName: null };
        if (!companyId) return none;
        const branding = parseBranding(this.settings ? await this.settings.readForCompany(companyId, BRANDING_KEY) : null);
        const c = await this.companies().findOne({ where: { id: companyId }, select: ['id', 'name', 'logoUrl'] });
        return {
            ...branding,
            showLogoInHeader: branding.showLogoInHeader && Boolean(c?.logoUrl),
            logo: c?.logoUrl ?? null,
            companyName: c?.name ?? null,
        };
    }

    @Get('letterhead')
    @ApiOperation({ summary: 'Letterhead of the company requests act on (for printed documents)' })
    async letterhead() {
        const companyId = TenantContext.current()?.companyId ?? null;
        if (!companyId) return null;
        const c = await this.companies().findOne({ where: { id: companyId } });
        if (!c) return null;
        const address = (c.address ?? '')
            .split(/\r?\n/)
            .map((l) => l.trim())
            .filter(Boolean);
        return {
            name: c.name,
            logo: c.logoUrl || undefined,
            address,
            phone: c.phone || undefined,
            email: c.email || undefined,
            taxId: c.taxId || undefined,
        };
    }

    @Post()
    @ApiOperation({ summary: 'System admins: choose the company to work in (null to clear)' })
    async choose(@Request() req: any, @Body() body: { companyId?: string | null }, @Res({ passthrough: true }) res: Response) {
        if (!req.user?.isSystemAdmin) {
            throw new ForbiddenException('Only system administrators can switch company');
        }
        const companyId = body?.companyId ?? null;
        if (companyId === null || companyId === '') {
            res.clearCookie(COMPANY_COOKIE, clearCookieOptions(this.cookies));
            return { companyId: null };
        }
        if (!UUID_RE.test(companyId)) throw new BadRequestException('companyId must be a company id');
        const company = await this.companies().findOne({ where: { id: companyId } });
        if (!company) throw new BadRequestException('No such company');
        res.cookie(COMPANY_COOKIE, company.id, companyCookieOptions(this.cookies));
        return { companyId: company.id, company: this.view(company) };
    }

    private view(c: Pick<Company, 'id' | 'name'>) {
        return { id: c.id, name: c.name };
    }
}
