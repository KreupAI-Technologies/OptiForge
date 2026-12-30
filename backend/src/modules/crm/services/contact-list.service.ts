import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { ContactList } from '../entities/contact-list.entity';
import { ContactListMember } from '../entities/contact-list-member.entity';
import { CrmEmailCampaign } from '../entities/crm-email-campaign.entity';
import { PrismaService } from '../../prisma/prisma.service';
import { EmailService } from '../../notifications/services/email.service';
import {
  contactMatches,
  criteriaConditions,
  fillContactTemplate,
} from '../engines/contact-list-criteria';

export interface ListMemberView {
  id: string;
  name: string;
  firstName: string;
  lastName: string;
  email: string | null;
  phone: string | null;
  company: string | null;
  title: string | null;
  addedDate: string | null;
  lastEngagement: string | null;
  status: string;
}

const MAX_CONTACTS = 20000;

@Injectable()
export class ContactListService {
  constructor(
    @InjectRepository(ContactList)
    private readonly repo: Repository<ContactList>,
    @InjectRepository(ContactListMember)
    private readonly members: Repository<ContactListMember>,
    @InjectRepository(CrmEmailCampaign)
    private readonly campaigns: Repository<CrmEmailCampaign>,
    private readonly prisma: PrismaService,
    private readonly email: EmailService,
  ) {}

  async findAll(companyId?: string): Promise<ContactList[]> {
    const where = companyId ? { companyId } : {};
    const [lists, members, contacts] = await Promise.all([
      this.repo.find({ where, order: { createdAt: 'DESC' } }),
      this.members.find(),
      this.prisma.crmContact.findMany({ where: { isActive: true }, take: MAX_CONTACTS }),
    ]);
    // Counted when read: contacts change without the lists knowing.
    return lists.map((list) => {
      const conditions = criteriaConditions(list.criteria);
      list.contactCount = this.isDynamic(list)
        ? contacts.filter((c: any) => contactMatches(c, conditions)).length
        : members.filter((m) => m.contactListId === list.id).length;
      return list;
    });
  }

  async findOne(id: string): Promise<ContactList> {
    const row = await this.repo.findOne({ where: { id } });
    if (!row) throw new NotFoundException(`Contact list ${id} not found`);
    return row;
  }

  async create(data: Partial<ContactList>): Promise<ContactList> {
    return this.repo.save(this.repo.create(data));
  }

  async update(id: string, data: Partial<ContactList>): Promise<ContactList> {
    const row = await this.findOne(id);
    Object.assign(row, data);
    if (this.isDynamic(row)) row.contactCount = (await this.dynamicContacts(row)).length;
    return this.repo.save(row);
  }

  async remove(id: string): Promise<void> {
    const row = await this.findOne(id);
    await this.members.delete({ contactListId: row.id });
    await this.repo.remove(row);
  }

  /** dynamic / smart lists with criteria are computed; everything else is a static list of members. */
  isDynamic(list: ContactList): boolean {
    return list.type !== 'static' && criteriaConditions(list.criteria).length > 0;
  }

  private async dynamicContacts(list: ContactList): Promise<any[]> {
    const contacts = await this.prisma.crmContact.findMany({
      where: { isActive: true },
      take: MAX_CONTACTS,
    });
    const conditions = criteriaConditions(list.criteria);
    return contacts.filter((c: any) => contactMatches(c, conditions));
  }

  private view(contact: any, status: string, added: Date | null): ListMemberView {
    return {
      id: contact.id,
      name: `${contact.firstName ?? ''} ${contact.lastName ?? ''}`.trim(),
      firstName: contact.firstName ?? '',
      lastName: contact.lastName ?? '',
      email: contact.email ?? null,
      phone: contact.phone ?? contact.mobile ?? null,
      company: contact.customerName ?? null,
      title: contact.position ?? null,
      addedDate: added ? added.toISOString() : null,
      lastEngagement: contact.lastContactDate
        ? new Date(contact.lastContactDate).toISOString()
        : null,
      status,
    };
  }

  /** The contacts on the list, with their subscription status. */
  async listMembers(id: string): Promise<ListMemberView[]> {
    const list = await this.findOne(id);
    const rows = await this.members.find({
      where: { contactListId: list.id },
      order: { createdAt: 'ASC' },
    });
    const byContact = new Map(rows.map((r) => [r.contactId, r]));
    if (this.isDynamic(list)) {
      // Rows on a dynamic list only record unsubscribes / bounces.
      return (await this.dynamicContacts(list)).map((c) =>
        this.view(c, byContact.get(c.id)?.status ?? 'subscribed', null),
      );
    }
    if (!rows.length) return [];
    const contacts = await this.prisma.crmContact.findMany({
      where: { id: { in: rows.map((r) => r.contactId) } },
    });
    const found = new Map(contacts.map((c: any) => [c.id, c]));
    return rows
      .filter((r) => found.has(r.contactId))
      .map((r) => this.view(found.get(r.contactId), r.status, r.createdAt));
  }

  private async syncCount(list: ContactList): Promise<ContactList> {
    list.contactCount = this.isDynamic(list)
      ? (await this.dynamicContacts(list)).length
      : await this.members.count({ where: { contactListId: list.id } });
    return this.repo.save(list);
  }

  async addMembers(id: string, contactIds: string[]): Promise<ContactList> {
    const list = await this.findOne(id);
    if (this.isDynamic(list)) {
      throw new BadRequestException(
        'This list is dynamic: its contacts come from its criteria. Edit the criteria instead.',
      );
    }
    const ids = Array.from(new Set(contactIds));
    const contacts = await this.prisma.crmContact.findMany({
      where: { id: { in: ids } },
      select: { id: true },
    });
    const valid = new Set(contacts.map((c: any) => c.id));
    const missing = ids.filter((x) => !valid.has(x));
    if (missing.length)
      throw new BadRequestException(`Unknown contact(s): ${missing.slice(0, 5).join(', ')}`);
    const existing = await this.members.find({
      where: { contactListId: list.id, contactId: In(ids) },
    });
    const have = new Set(existing.map((m) => m.contactId));
    const fresh = ids.filter((x) => !have.has(x));
    if (fresh.length) {
      await this.members.save(
        fresh.map((contactId) => this.members.create({ contactListId: list.id, contactId })),
      );
    }
    return this.syncCount(list);
  }

  async removeMember(id: string, contactId: string): Promise<ContactList> {
    const list = await this.findOne(id);
    if (this.isDynamic(list)) {
      throw new BadRequestException('This list is dynamic: its contacts come from its criteria.');
    }
    await this.members.delete({ contactListId: list.id, contactId });
    return this.syncCount(list);
  }

  async setMemberStatus(id: string, contactId: string, status: string): Promise<ListMemberView[]> {
    const list = await this.findOne(id);
    const row = await this.members.findOne({ where: { contactListId: list.id, contactId } });
    if (row) {
      row.status = status;
      await this.members.save(row);
    } else if (this.isDynamic(list)) {
      await this.members.save(this.members.create({ contactListId: list.id, contactId, status }));
    } else {
      throw new NotFoundException('That contact is not on this list');
    }
    return this.listMembers(id);
  }

  /** Copies the list, its criteria and its members. */
  async duplicate(id: string, owner?: string | null): Promise<ContactList> {
    const list = await this.findOne(id);
    const copy = await this.repo.save(
      this.repo.create({
        name: `${list.name} (copy)`,
        description: list.description,
        type: list.type,
        criteria: list.criteria,
        tags: list.tags,
        owner: owner || list.owner,
        status: list.status === 'archived' ? 'draft' : list.status,
        isShared: list.isShared,
        contactCount: list.contactCount,
      }),
    );
    const rows = await this.members.find({ where: { contactListId: list.id } });
    if (rows.length) {
      await this.members.save(
        rows.map((r) =>
          this.members.create({ contactListId: copy.id, contactId: r.contactId, status: r.status }),
        ),
      );
    }
    return copy;
  }

  /**
   * Emails every subscribed contact on the list (placeholders filled per
   * contact) and records the send as an email campaign.
   */
  async sendEmail(
    id: string,
    subject: string,
    body: string,
  ): Promise<{
    campaignId: string;
    audience: number;
    sent: number;
    skipped: number;
    failed: number;
  }> {
    const list = await this.findOne(id);
    if (list.status === 'archived')
      throw new BadRequestException('Archived lists cannot be mailed');
    const members = await this.listMembers(id);
    const subscribed = members.filter((m) => m.status === 'subscribed');
    const reachable = subscribed.filter((m) => m.email);
    if (!reachable.length)
      throw new BadRequestException('No subscribed contact on this list has an email address');
    let sent = 0;
    for (const m of reachable) {
      const text = fillContactTemplate(body, m as any);
      const html = text
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/\n/g, '<br>');
      if (await this.email.sendMail(m.email!, fillContactTemplate(subject, m as any), html, text))
        sent += 1;
    }
    const now = new Date().toISOString();
    const campaign = await this.campaigns.save(
      this.campaigns.create({
        name: `${list.name}: ${subject}`.slice(0, 250),
        subject,
        status: sent ? 'sent' : 'failed',
        audience: reachable.length,
        sent,
        sentDate: now,
      }),
    );
    list.lastUsed = now;
    await this.repo.save(list);
    return {
      campaignId: campaign.id,
      audience: reachable.length,
      sent,
      skipped: members.length - reachable.length,
      failed: reachable.length - sent,
    };
  }
}
