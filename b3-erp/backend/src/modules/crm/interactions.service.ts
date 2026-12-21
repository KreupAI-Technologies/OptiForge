import { Injectable, NotFoundException } from '@nestjs/common';
import { CreateInteractionDto } from './dto/create-interaction.dto';
import { UpdateInteractionDto } from './dto/update-interaction.dto';
import { Interaction } from './entities/interaction.entity';
import { DocumentCollection, DocumentStore } from '../../common/persistence/document-store';

@Injectable()
export class InteractionsService {
  // Stored in app_documents (was a process-memory Map, lost on restart).
  private readonly interactions: DocumentCollection<Interaction>;

  constructor(store: DocumentStore) {
    this.interactions = store.collection<Interaction>('crm.interactions');
  }

  async create(createInteractionDto: CreateInteractionDto): Promise<Interaction> {
    const id = String(await this.interactions.nextNumber());
    const interaction: Interaction = {
      id,
      ...createInteractionDto,
      dateTime: createInteractionDto.dateTime
        ? new Date(createInteractionDto.dateTime)
        : new Date(),
      followUpDate: createInteractionDto.followUpDate
        ? new Date(createInteractionDto.followUpDate)
        : undefined,
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    return this.interactions.insert(interaction);
  }

  async findAll(): Promise<Interaction[]> {
    return (await this.interactions.all()).sort(
      (a, b) => new Date(b.dateTime).getTime() - new Date(a.dateTime).getTime(),
    );
  }

  async findOne(id: string): Promise<Interaction> {
    const interaction = await this.interactions.get(id);
    if (!interaction) {
      throw new NotFoundException(`Interaction with ID ${id} not found`);
    }
    return interaction;
  }

  async update(id: string, updateInteractionDto: UpdateInteractionDto): Promise<Interaction> {
    const interaction = await this.findOne(id);

    Object.assign(interaction, updateInteractionDto, {
      id: interaction.id,
      dateTime: updateInteractionDto.dateTime
        ? new Date(updateInteractionDto.dateTime)
        : interaction.dateTime,
      followUpDate: updateInteractionDto.followUpDate
        ? new Date(updateInteractionDto.followUpDate)
        : interaction.followUpDate,
      updatedAt: new Date(),
    });
    return this.interactions.save(interaction);
  }

  async remove(id: string): Promise<void> {
    if (!(await this.interactions.remove(id))) {
      throw new NotFoundException(`Interaction with ID ${id} not found`);
    }
  }

  // Automatic page visit logging
  logPageVisit(
    userId: string,
    pageUrl: string,
    metadata?: Record<string, any>,
  ): Promise<Interaction> {
    const pageVisitData: CreateInteractionDto = {
      type: 'page_visit' as any,
      subject: `Page visit: ${pageUrl}`,
      description: `User visited ${pageUrl}`,
      userId,
      dateTime: new Date().toISOString(),
      metadata: {
        ...metadata,
        pageUrl,
        timestamp: new Date().toISOString(),
      },
    };

    return this.create(pageVisitData);
  }

  // Get statistics
  async getStatistics() {
    const allInteractions = await this.findAll();
    const now = new Date();
    const oneWeekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);

    return {
      total: allInteractions.length,
      thisWeek: allInteractions.filter((i) => new Date(i.dateTime) >= oneWeekAgo).length,
      calls: allInteractions.filter((i) => i.type === 'call').length,
      meetings: allInteractions.filter((i) => i.type === 'meeting').length,
      pageVisits: allInteractions.filter((i) => i.type === 'page_visit').length,
      byType: this.getCountByType(allInteractions),
      byOutcome: this.getCountByOutcome(allInteractions),
    };
  }

  private getCountByType(interactions: Interaction[]) {
    const counts: Record<string, number> = {};
    interactions.forEach((i) => {
      counts[i.type] = (counts[i.type] || 0) + 1;
    });
    return counts;
  }

  private getCountByOutcome(interactions: Interaction[]) {
    const counts: Record<string, number> = {};
    interactions.forEach((i) => {
      if (i.outcome) {
        counts[i.outcome] = (counts[i.outcome] || 0) + 1;
      }
    });
    return counts;
  }
}
