import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { PrismaService } from '../../prisma/prisma.service';
import { roleMembers } from '../engines/contact-role-members';
import { ContactRole } from '../entities/contact-role.entity';

@Injectable()
export class ContactRoleService {
  constructor(
    @InjectRepository(ContactRole)
    private readonly repo: Repository<ContactRole>,
    private readonly prisma: PrismaService,
  ) {}

  private async members(roles: ContactRole[]) {
    // The Prisma client limits every query to the signed-in user's company.
    const [contacts, deals] = await Promise.all([
      this.prisma.crmContact.findMany({ where: { isActive: true } }),
      this.prisma.crmOpportunity.findMany({
        where: { isActive: true, contactId: { not: null } },
        select: { contactId: true, stage: true, amount: true, currency: true },
      }),
    ]);
    return roles.map((role) => ({ ...role, ...roleMembers(role.name, contacts, deals) }));
  }

  /** The roles with the number of contacts that have each and the results of their deals. */
  async findAll(companyId?: string) {
    const where = companyId ? { companyId } : {};
    const roles = await this.members(await this.repo.find({ where, order: { createdAt: 'DESC' } }));
    return roles.map(({ contacts: _contacts, ...role }) => role);
  }

  /** One role with its contacts. */
  async findWithContacts(id: string) {
    return (await this.members([await this.findOne(id)]))[0];
  }

  async findOne(id: string): Promise<ContactRole> {
    const row = await this.repo.findOne({ where: { id } });
    if (!row) throw new NotFoundException(`Contact role ${id} not found`);
    return row;
  }

  async create(data: Partial<ContactRole>): Promise<ContactRole> {
    return this.repo.save(this.repo.create(data));
  }

  async update(id: string, data: Partial<ContactRole>) {
    const row = await this.findOne(id);
    const before = row.name;
    Object.assign(row, data);
    await this.repo.save(row);
    if (row.name !== before) await this.renameOnContacts(before, row.name);
    return this.findWithContacts(id);
  }

  /** Contacts keep the name of their role, so a renamed role is renamed there too. */
  private async renameOnContacts(before: string, after: string) {
    const contacts = await this.prisma.crmContact.findMany({ select: { id: true, roles: true } });
    for (const { id, roles } of contacts) {
      if (!Array.isArray(roles)) continue;
      const given = roles as Array<Record<string, any>>;
      if (!given.some((r) => r?.role === before)) continue;
      await this.prisma.crmContact.update({
        where: { id },
        data: { roles: given.map((r) => (r?.role === before ? { ...r, role: after } : r)) },
      });
    }
  }

  async remove(id: string): Promise<void> {
    const row = await this.findOne(id);
    await this.repo.remove(row);
  }
}
