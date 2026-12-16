import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { TenantContext, companyOr } from '../../../common/tenancy/tenant-context';
import { CollabChannel } from '../entities/collab-channel.entity';
import { CollabMessage } from '../entities/collab-message.entity';

/**
 * Resilient read service for collaboration features (files, folders, channels,
 * messages). Uses parameterized raw queries against the additive tables and
 * always resolves to an array — returning [] if a table is missing or empty,
 * so the UI degrades gracefully before the additive DDL has been applied.
 */
@Injectable()
export class CollaborationService {
  private readonly logger = new Logger(CollaborationService.name);

  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
  ) {}

  private async safeQuery<T = any>(sql: string, params: any[]): Promise<T[]> {
    try {
      const rows = await this.dataSource.query(sql, params);
      return Array.isArray(rows) ? rows : [];
    } catch (err) {
      this.logger.warn(
        `collaboration read fell back to []: ${(err as Error).message}`,
      );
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

  async findChannels(companyId?: string): Promise<any[]> {
    const cid = companyOr(companyId, 'test');
    return this.safeQuery(
      `SELECT * FROM collab_channels WHERE "companyId" = $1 ORDER BY "lastMessageAt" DESC NULLS LAST, "updatedAt" DESC LIMIT 500`,
      [cid],
    );
  }

  async findMessages(companyId?: string, channelId?: string): Promise<any[]> {
    const cid = companyOr(companyId, 'test');
    if (channelId) {
      return this.safeQuery(
        `SELECT * FROM collab_messages WHERE "companyId" = $1 AND "channelId" = $2 ORDER BY "sentAt" ASC, "createdAt" ASC LIMIT 500`,
        [cid, channelId],
      );
    }
    return this.safeQuery(
      `SELECT * FROM collab_messages WHERE "companyId" = $1 ORDER BY "sentAt" ASC, "createdAt" ASC LIMIT 500`,
      [cid],
    );
  }

  /** Creates a channel in the caller's company. Names are unique per company. */
  async createChannel(
    companyId: string | undefined,
    input: { name: string; channelType?: string },
  ): Promise<CollabChannel> {
    const cid = companyOr(companyId, 'test');
    const name = input.name.trim();
    if (!name) throw new BadRequestException('Channel name is required');
    const repo = this.dataSource.getRepository(CollabChannel);
    const existing = await repo
      .createQueryBuilder('c')
      .where('c.companyId = :cid', { cid })
      .andWhere('LOWER(c.name) = LOWER(:name)', { name })
      .getOne();
    if (existing) throw new BadRequestException(`A channel named "${name}" already exists`);
    const actor = TenantContext.current();
    return repo.save(
      repo.create({
        companyId: cid,
        name,
        channelType: input.channelType ?? 'channel',
        memberCount: 1,
        unreadCount: 0,
        meta: { createdBy: actor?.userId ?? null, createdByName: actor?.username ?? null },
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
      if (!channel) throw new NotFoundException('Channel not found');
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
