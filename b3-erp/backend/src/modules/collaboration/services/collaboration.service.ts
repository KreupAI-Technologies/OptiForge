import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { TenantContext, companyOr } from '../../../common/tenancy/tenant-context';
import { CollabChannel } from '../entities/collab-channel.entity';
import { CollabMessage } from '../entities/collab-message.entity';

/** Direct and group conversations are private to their members; plain channels are company-wide. */
export const PRIVATE_CHANNEL_TYPES = ['direct', 'group'];

export function channelMembers(c: { meta?: Record<string, any> | null }): string[] {
  const ids = c?.meta?.memberIds;
  return Array.isArray(ids) ? ids.map(String) : [];
}

/** Whether a user may read and post in a channel. */
export function canUseChannel(
  c: { channelType?: string | null; meta?: Record<string, any> | null },
  userId?: string | null,
): boolean {
  if (!PRIVATE_CHANNEL_TYPES.includes(String(c?.channelType ?? 'channel'))) return true;
  return !!userId && channelMembers(c).includes(userId);
}

/**
 * Resilient read service for collaboration features (files, folders, channels,
 * messages). Uses parameterized raw queries against the additive tables and
 * always resolves to an array — returning [] if a table is missing or empty,
 * so the UI degrades gracefully before the additive DDL has been applied.
 */
@Injectable()
export class CollaborationService {
  private readonly logger = new Logger(CollaborationService.name);

  constructor(@InjectDataSource() private readonly dataSource: DataSource) {}

  private async safeQuery<T = any>(sql: string, params: any[]): Promise<T[]> {
    try {
      const rows = await this.dataSource.query(sql, params);
      return Array.isArray(rows) ? rows : [];
    } catch (err) {
      this.logger.warn(`collaboration read fell back to []: ${(err as Error).message}`);
      return [];
    }
  }

  async findFolders(companyId?: string): Promise<any[]> {
    const cid = companyOr(companyId, 'test');
    return this.safeQuery(
      `SELECT * FROM collab_folders WHERE "companyId" = $1 ORDER BY "updatedAt" DESC LIMIT 500`,
      [cid],
    );
  }

  async findFiles(companyId?: string): Promise<any[]> {
    const cid = companyOr(companyId, 'test');
    return this.safeQuery(
      `SELECT * FROM collab_files WHERE "companyId" = $1 ORDER BY "updatedAt" DESC LIMIT 500`,
      [cid],
    );
  }

  /** Channels the signed-in user may see: company channels plus their own direct and group conversations. */
  async findChannels(companyId?: string): Promise<any[]> {
    const cid = companyOr(companyId, 'test');
    const me = TenantContext.current()?.userId;
    const rows = await this.safeQuery(
      `SELECT * FROM collab_channels WHERE "companyId" = $1 ORDER BY "lastMessageAt" DESC NULLS LAST, "updatedAt" DESC LIMIT 500`,
      [cid],
    );
    return rows.filter((c) => canUseChannel(c, me));
  }

  /** Messages of one channel, or of every channel the user may see. */
  async findMessages(companyId?: string, channelId?: string): Promise<any[]> {
    const cid = companyOr(companyId, 'test');
    const me = TenantContext.current()?.userId;
    const channels = await this.safeQuery<any>(
      `SELECT id, "channelType", meta FROM collab_channels WHERE "companyId" = $1`,
      [cid],
    );
    const visible = new Set(channels.filter((c) => canUseChannel(c, me)).map((c) => String(c.id)));
    if (channelId) {
      if (!visible.has(String(channelId))) throw new NotFoundException('Channel not found');
      return this.safeQuery(
        `SELECT * FROM collab_messages WHERE "companyId" = $1 AND "channelId" = $2 ORDER BY "sentAt" ASC, "createdAt" ASC LIMIT 500`,
        [cid, channelId],
      );
    }
    const rows = await this.safeQuery(
      `SELECT * FROM collab_messages WHERE "companyId" = $1 ORDER BY "sentAt" ASC, "createdAt" ASC LIMIT 2000`,
      [cid],
    );
    return rows.filter((m: any) => !m.channelId || visible.has(String(m.channelId))).slice(-500);
  }

  /** Creates a channel in the caller's company. Names are unique per company. */
  async createChannel(
    companyId: string | undefined,
    input: { name: string; channelType?: string; memberIds?: string[] },
  ): Promise<CollabChannel> {
    const cid = companyOr(companyId, 'test');
    const name = input.name.trim();
    if (!name) throw new BadRequestException('Channel name is required');
    const repo = this.dataSource.getRepository(CollabChannel);
    // Company channel names are unique; private conversations may share a name.
    if (!PRIVATE_CHANNEL_TYPES.includes(input.channelType ?? 'channel')) {
      const existing = await repo
        .createQueryBuilder('c')
        .where('c.companyId = :cid', { cid })
        .andWhere('LOWER(c.name) = LOWER(:name)', { name })
        .andWhere('c.channelType NOT IN (:...priv)', { priv: PRIVATE_CHANNEL_TYPES })
        .getOne();
      if (existing) throw new BadRequestException(`A channel named "${name}" already exists`);
    }
    const actor = TenantContext.current();
    const channelType = input.channelType ?? 'channel';
    let memberIds: string[] = [];
    if (PRIVATE_CHANNEL_TYPES.includes(channelType)) {
      if (!actor?.userId) throw new BadRequestException('Sign in to start a conversation');
      memberIds = [...new Set([actor.userId, ...(input.memberIds ?? [])])];
      if (memberIds.length < 2) throw new BadRequestException('Add who the conversation is with');
      if (channelType === 'direct' && memberIds.length !== 2)
        throw new BadRequestException('A direct conversation is between two people');
      // Members must be users of this company.
      const found: Array<{ id: string }> = await this.dataSource.query(
        `SELECT id FROM it_users WHERE id = ANY($1::uuid[]) AND "companyId" = $2`,
        [memberIds, cid],
      );
      if (found.length !== memberIds.length)
        throw new BadRequestException('Some members are not users of this company');
    }
    return repo.save(
      repo.create({
        companyId: cid,
        name,
        channelType,
        memberCount: memberIds.length || 1,
        unreadCount: 0,
        meta: {
          createdBy: actor?.userId ?? null,
          createdByName: actor?.username ?? null,
          ...(memberIds.length ? { memberIds } : {}),
        },
      }),
    );
  }

  /**
   * Posts a message to a channel of the caller's company. The sender is the
   * authenticated user, never the request body; the channel's last-message
   * preview is updated in the same transaction.
   */
  async sendMessage(
    companyId: string | undefined,
    input: { channelId: string; content: string },
  ): Promise<CollabMessage> {
    const cid = companyOr(companyId, 'test');
    const content = input.content.trim();
    if (!content) throw new BadRequestException('Message cannot be empty');
    const actor = TenantContext.current();
    return this.dataSource.transaction(async (em) => {
      const channel = await em.findOne(CollabChannel, {
        where: { id: input.channelId, companyId: cid },
      });
      if (!channel || !canUseChannel(channel, actor?.userId))
        throw new NotFoundException('Channel not found');
      const now = new Date();
      const message = await em.save(
        em.create(CollabMessage, {
          companyId: cid,
          channelId: channel.id,
          senderId: actor?.userId ?? null,
          senderName: actor?.username ?? 'Unknown',
          content,
          messageType: 'text',
          status: 'sent',
          sentAt: now,
        } as Partial<CollabMessage>),
      );
      channel.lastMessage = content.slice(0, 500);
      channel.lastMessageAt = now;
      await em.save(channel);
      return message;
    });
  }
}
