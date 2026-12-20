import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Quote, QuoteStatus } from '../entities/quote.entity';

/** CPQ overview KPIs, counted from the quotes themselves. */
@Injectable()
export class CPQAnalyticsService {
  constructor(
    @InjectRepository(Quote)
    private quoteRepository: Repository<Quote>,
  ) {}

  async getDashboardSummary(
    companyId: string,
    filters?: { fromDate?: Date; toDate?: Date },
  ): Promise<{
    quoteMetrics: {
      total: number;
      draft: number;
      pending: number;
      approved: number;
      sent: number;
      won: number;
      lost: number;
    };
    valueMetrics: {
      totalPipelineValue: number;
      wonValue: number;
      avgDealSize: number;
    };
    performanceMetrics: {
      winRate: number;
      avgDiscountPercentage: number;
    };
  }> {
    const query = this.quoteRepository
      .createQueryBuilder('quote')
      .where('quote.companyId = :companyId', { companyId });

    if (filters?.fromDate && filters?.toDate) {
      query.andWhere('quote.createdAt BETWEEN :fromDate AND :toDate', {
        fromDate: filters.fromDate,
        toDate: filters.toDate,
      });
    }

    const quotes = await query.getMany();

    const statusCounts = {
      draft: 0,
      pending: 0,
      approved: 0,
      sent: 0,
      won: 0,
      lost: 0,
    };

    let totalPipelineValue = 0;
    let wonValue = 0;

    for (const quote of quotes) {
      totalPipelineValue += Number(quote.totalAmount) || 0;

      switch (quote.status) {
        case QuoteStatus.DRAFT:
          statusCounts.draft++;
          break;
        case QuoteStatus.PENDING_APPROVAL:
          statusCounts.pending++;
          break;
        case QuoteStatus.APPROVED:
          statusCounts.approved++;
          break;
        case QuoteStatus.SENT:
          statusCounts.sent++;
          break;
        case QuoteStatus.ACCEPTED:
        case QuoteStatus.CONVERTED:
          statusCounts.won++;
          wonValue += Number(quote.totalAmount) || 0;
          break;
        case QuoteStatus.DECLINED:
        case QuoteStatus.EXPIRED:
          statusCounts.lost++;
          break;
      }
    }

    const completedDeals = statusCounts.won + statusCounts.lost;

    return {
      quoteMetrics: {
        total: quotes.length,
        ...statusCounts,
      },
      valueMetrics: {
        totalPipelineValue,
        wonValue,
        avgDealSize: quotes.length > 0 ? totalPipelineValue / quotes.length : 0,
      },
      performanceMetrics: {
        winRate:
          completedDeals > 0 ? (statusCounts.won / completedDeals) * 100 : 0,
        avgDiscountPercentage:
          quotes.length > 0
            ? quotes.reduce((sum, q) => sum + (Number(q.discountPercentage) || 0), 0) /
              quotes.length
            : 0,
      },
    };
  }
}
