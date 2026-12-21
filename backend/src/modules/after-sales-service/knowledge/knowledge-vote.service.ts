import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, Repository } from 'typeorm';
import { KnowledgeBase } from '../entities/knowledge-base.entity';
import { KnowledgeFaq } from '../entities/knowledge-faq.entity';
import { KnowledgeVote } from '../entities/knowledge-vote.entity';
import { TroubleshootingGuide } from '../entities/troubleshooting-guide.entity';

export type KnowledgeItemType = 'article' | 'faq' | 'guide';

const ITEM_ENTITIES = {
  article: KnowledgeBase,
  faq: KnowledgeFaq,
  guide: TroubleshootingGuide,
} as const;

export interface VoteResult {
  itemId: string;
  helpful: number;
  unhelpful: number;
  myVote: boolean;
}

/**
 * "Was this helpful?" votes on after-sales knowledge items. A reader has one
 * vote per item (voting again changes it); the item's helpful / unhelpful
 * counters are recounted from the votes in the same transaction, so they
 * can't drift or be inflated by clicking repeatedly.
 */
@Injectable()
export class KnowledgeVoteService {
  constructor(
    @InjectRepository(KnowledgeVote)
    private readonly votes: Repository<KnowledgeVote>,
  ) {}

  async vote(
    itemType: KnowledgeItemType,
    itemId: string,
    user: { id?: string; companyId?: string | null } | undefined,
    helpful: boolean,
  ): Promise<VoteResult> {
    if (!user?.id) {
      throw new ForbiddenException('Sign in to vote');
    }
    const entity = ITEM_ENTITIES[itemType];
    return this.votes.manager.transaction(async (m: EntityManager) => {
      const item = await m.getRepository(entity).findOne({ where: { id: itemId } as any });
      if (!item) {
        throw new NotFoundException('Knowledge item not found');
      }
      const repo = m.getRepository(KnowledgeVote);
      const existing = await repo.findOne({
        where: { itemType, itemId, userId: user.id },
      });
      if (existing) {
        existing.helpful = helpful;
        await repo.save(existing);
      } else {
        await repo.save(
          repo.create({
            itemType,
            itemId,
            userId: user.id,
            helpful,
            companyId: (item as any).companyId ?? user.companyId ?? null,
          }),
        );
      }
      const counts = await this.count(m, itemType, itemId);
      await m.getRepository(entity).update({ id: itemId } as any, counts as any);
      return { itemId, ...counts, myVote: helpful };
    });
  }

  /** The signed-in user's votes for a set of items: itemId -> helpful. */
  async myVotes(
    itemType: KnowledgeItemType,
    userId: string | undefined,
  ): Promise<Record<string, boolean>> {
    if (!userId) return {};
    const rows = await this.votes.find({ where: { itemType, userId } });
    return Object.fromEntries(rows.map((r) => [r.itemId, r.helpful]));
  }

  private async count(
    m: EntityManager,
    itemType: KnowledgeItemType,
    itemId: string,
  ): Promise<{ helpful: number; unhelpful: number }> {
    const rows = await m.getRepository(KnowledgeVote).find({ where: { itemType, itemId } });
    const helpful = rows.filter((r) => r.helpful).length;
    return { helpful, unhelpful: rows.length - helpful };
  }
}
