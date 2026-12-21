import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { VendorEvaluation } from '../entities/vendor-evaluation.entity';
import { PurchaseOrder } from '../entities/purchase-order.entity';
import { GoodsReceipt } from '../entities/goods-receipt.entity';
import { ProcurementInspection } from '../entities/procurement-inspection.entity';
import { Vendor } from '../entities/vendor.entity';
import {
  Period,
  VendorPerformanceOverview,
  vendorPerformance,
} from './vendor-performance-insights';

const MONTH_LABELS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];
const PERIODS: Period[] = ['month', 'quarter', 'year'];

/**
 * Vendor performance dashboard. Reads are scoped to the signed-in company by
 * the tenant context; see vendor-performance-insights.ts for the figures.
 */
@Injectable()
export class VendorPerformanceAnalyticsService {
  constructor(
    @InjectRepository(VendorEvaluation)
    private readonly evaluationRepo: Repository<VendorEvaluation>,
    @InjectRepository(PurchaseOrder)
    private readonly poRepo: Repository<PurchaseOrder>,
    @InjectRepository(GoodsReceipt)
    private readonly grnRepo: Repository<GoodsReceipt>,
    @InjectRepository(ProcurementInspection)
    private readonly inspectionRepo: Repository<ProcurementInspection>,
    @InjectRepository(Vendor)
    private readonly vendorRepo: Repository<Vendor>,
  ) {}

  async overview(period = 'quarter', category?: string): Promise<VendorPerformanceOverview> {
    if (!PERIODS.includes(period as Period)) {
      throw new BadRequestException(`period must be one of ${PERIODS.join(', ')}`);
    }
    const [vendors, evaluations, orders, receipts, inspections] = await Promise.all([
      this.vendorRepo.find({ select: ['id', 'vendorName', 'tradeName', 'vendorCode', 'category'] }),
      this.evaluationRepo.find(),
      this.poRepo.find({
        select: ['id', 'vendorId', 'status', 'poDate', 'deliveryDate', 'totalAmount'],
      }),
      this.grnRepo.find({
        select: [
          'purchaseOrderId',
          'vendorId',
          'status',
          'grnDate',
          'totalAcceptedAmount',
          'totalRejectedAmount',
        ],
      }),
      this.inspectionRepo.find(),
    ]);
    return vendorPerformance({
      vendors: vendors.map((v) => ({
        id: v.id,
        name: v.tradeName || v.vendorName || v.vendorCode,
        code: v.vendorCode,
        category: v.category,
      })),
      evaluations,
      orders,
      receipts,
      inspections,
      period: period as Period,
      category,
      today: new Date(),
      monthLabels: MONTH_LABELS,
    });
  }
}
