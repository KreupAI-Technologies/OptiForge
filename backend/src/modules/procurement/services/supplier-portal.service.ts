import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { companyCurrency, companyOr } from '../../../common/tenancy';
import { Vendor } from '../entities/vendor.entity';
import { PurchaseOrder } from '../entities/purchase-order.entity';
import { SupplierPortalMessage } from '../entities/supplier-portal-message.entity';
import { SupplierPortalDocument } from '../entities/supplier-portal-document.entity';
import { SupplierPortalInvoice } from '../entities/supplier-portal-invoice.entity';
import { SupplierPortalQuote } from '../entities/supplier-portal-quote.entity';
import { SupplierPortalCatalogItem } from '../entities/supplier-portal-catalog-item.entity';
import { GoodsReceipt } from '../entities/goods-receipt.entity';
import { VendorEvaluation } from '../entities/vendor-evaluation.entity';
import { PurchaseInvoice } from '../entities/purchase-invoice.entity';
import {
  SupplierPortalPerformance,
  supplierPortalPerformance,
} from './supplier-portal-performance';

const DEFAULT_COMPANY = 'company-001';

// Supplier Portal domain service.
//  - suppliers[] is derived from the real Vendor table (+ live PO aggregates).
//  - messages/documents are backed by dedicated additive tables.
@Injectable()
export class SupplierPortalService {
  constructor(
    @InjectRepository(Vendor)
    private readonly vendorRepo: Repository<Vendor>,
    @InjectRepository(PurchaseOrder)
    private readonly poRepo: Repository<PurchaseOrder>,
    @InjectRepository(SupplierPortalMessage)
    private readonly messageRepo: Repository<SupplierPortalMessage>,
    @InjectRepository(SupplierPortalDocument)
    private readonly documentRepo: Repository<SupplierPortalDocument>,
    @InjectRepository(SupplierPortalInvoice)
    private readonly invoiceRepo: Repository<SupplierPortalInvoice>,
    @InjectRepository(SupplierPortalQuote)
    private readonly quoteRepo: Repository<SupplierPortalQuote>,
    @InjectRepository(SupplierPortalCatalogItem)
    private readonly catalogRepo: Repository<SupplierPortalCatalogItem>,
    @InjectRepository(GoodsReceipt)
    private readonly grnRepo: Repository<GoodsReceipt>,
    @InjectRepository(VendorEvaluation)
    private readonly evaluationRepo: Repository<VendorEvaluation>,
    @InjectRepository(PurchaseInvoice)
    private readonly purchaseInvoiceRepo: Repository<PurchaseInvoice>,
  ) {}

  /** Dashboard figures for one supplier; see supplier-portal-performance.ts. */
  async getPerformance(supplierId: string): Promise<SupplierPortalPerformance> {
    const vendor = await this.vendorRepo.findOne({ where: { id: supplierId } });
    if (!vendor) throw new NotFoundException('Supplier not found');
    const where = { vendorId: supplierId };
    const [orders, receipts, evaluations, messages, invoices, quotes, documents] =
      await Promise.all([
        this.poRepo.find({
          where,
          select: ['id', 'poNumber', 'vendorId', 'status', 'poDate', 'deliveryDate', 'totalAmount'],
        }),
        this.grnRepo.find({
          where,
          select: [
            'grnNumber',
            'purchaseOrderId',
            'purchaseOrderNumber',
            'vendorId',
            'status',
            'grnDate',
            'totalAcceptedAmount',
            'totalRejectedAmount',
          ],
        }),
        this.evaluationRepo.find({ where }),
        this.messageRepo.find({ where: { supplierId } }),
        this.purchaseInvoiceRepo.find({ where }),
        this.quoteRepo.find({ where: { supplierId } }),
        this.documentRepo.find({ where: { supplierId } }),
      ]);
    return supplierPortalPerformance({
      orders,
      receipts,
      evaluations,
      messages,
      invoices,
      quotes,
      documents,
      today: new Date(),
      monthLabels: [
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
      ],
    });
  }

  private vendorName(v: Vendor): string {
    return v.tradeName || v.vendorName || v.vendorCode || 'Unknown Vendor';
  }

  private vendorCategory(v: Vendor): string {
    const cats = v.categories;
    if (Array.isArray(cats) && cats.length) {
      const first = cats[0];
      return typeof first === 'string' ? first : first?.name || 'General';
    }
    return 'General';
  }

  private firstContact(v: Vendor): {
    name: string;
    email: string;
    phone: string;
  } {
    const cp = v.contactPersons;
    if (Array.isArray(cp) && cp.length) {
      const c = cp[0] || {};
      return {
        name: c.name || c.contactName || '',
        email: c.email || '',
        phone: c.phone || c.mobile || '',
      };
    }
    return { name: '', email: '', phone: '' };
  }

  // ---- suppliers derived from real vendor rows + live PO aggregates ----
  async getSuppliers() {
    const vendors = await this.vendorRepo.find({ order: { vendorName: 'ASC' } });

    // Live active-order + spend aggregates per vendor from real PO rows.
    const openStatuses = ['draft', 'submitted', 'approved', 'in progress', 'partially received'];
    const rows = await this.poRepo
      .createQueryBuilder('po')
      .select('po.vendorId', 'vendorId')
      .addSelect('COUNT(po.id)', 'orders')
      .addSelect('COALESCE(SUM(po.totalAmount), 0)', 'spend')
      .addSelect(
        `SUM(CASE WHEN LOWER(po.status::text) IN (:...openStatuses) THEN 1 ELSE 0 END)`,
        'activeOrders',
      )
      .setParameter('openStatuses', openStatuses)
      .groupBy('po.vendorId')
      .getRawMany();
    const byVendor = new Map(
      rows.map((r) => [
        String(r.vendorId),
        {
          orders: Number(r.orders) || 0,
          spend: Number(r.spend) || 0,
          activeOrders: Number(r.activeOrders) || 0,
        },
      ]),
    );

    const statusMap: Record<string, string> = {
      active: 'active',
      inactive: 'inactive',
      blacklisted: 'suspended',
      on_hold: 'pending',
      suspended: 'suspended',
      prospective: 'pending',
      documentation_pending: 'pending',
      onboarded: 'active',
    };

    return vendors.map((v) => {
      const agg = byVendor.get(v.id);
      return {
        id: v.id,
        name: this.vendorName(v),
        code: v.vendorCode || '',
        status: statusMap[String(v.status).toLowerCase().replace(/\s+/g, '_')] || 'inactive',
        category: this.vendorCategory(v),
        rating: Number(v.rating) || 0,
        totalSpend: agg?.spend ?? Number(v.totalSpendYTD) ?? 0,
        activeOrders: agg?.activeOrders ?? 0,
        paymentTerms: this.paymentTerms(v),
        contact: this.firstContact(v),
        lastActivity: v.lastOrderDate ? new Date(v.lastOrderDate).toISOString().slice(0, 10) : '',
      };
    });
  }

  private paymentTerms(v: Vendor): string {
    const d = v.paymentTermsDetail as Record<string, any> | null;
    if (v.paymentTerms) return v.paymentTerms;
    if (d)
      return String(d.terms || d.description || d.name || (d.netDays ? `Net ${d.netDays}` : ''));
    return '';
  }

  // ---- messages (real additive table) ----
  async getMessages(companyId: string, supplierId?: string) {
    const where: Record<string, any> = { companyId: companyOr(companyId, DEFAULT_COMPANY) };
    if (supplierId) where.supplierId = supplierId;
    return this.messageRepo.find({ where, order: { createdAt: 'DESC' } });
  }

  async createMessage(companyId: string, data: Partial<SupplierPortalMessage>) {
    const entity = this.messageRepo.create({
      companyId: companyOr(companyId, DEFAULT_COMPANY),
      supplierId: data.supplierId ?? '',
      supplierName: data.supplierName ?? '',
      type: data.type ?? 'general',
      subject: data.subject ?? '',
      message: data.message ?? '',
      status: data.status ?? 'unread',
      priority: data.priority ?? 'medium',
      attachments: data.attachments ?? 0,
    });
    return this.messageRepo.save(entity);
  }

  async markMessageResponded(id: string) {
    const message = await this.messageRepo.findOne({ where: { id } });
    if (!message) throw new NotFoundException('Message not found');
    if (message.respondedAt) throw new BadRequestException('Message was already answered');
    message.status = 'responded';
    message.respondedAt = new Date();
    return this.messageRepo.save(message);
  }

  // ---- documents (real additive table) ----
  async getDocuments(companyId: string, supplierId?: string) {
    const where: Record<string, any> = { companyId: companyOr(companyId, DEFAULT_COMPANY) };
    if (supplierId) where.supplierId = supplierId;
    return this.documentRepo.find({ where, order: { createdAt: 'DESC' } });
  }

  async createDocument(companyId: string, data: Partial<SupplierPortalDocument>) {
    const entity = this.documentRepo.create({
      companyId: companyOr(companyId, DEFAULT_COMPANY),
      supplierId: data.supplierId ?? '',
      supplierName: data.supplierName ?? '',
      documentType: data.documentType ?? '',
      fileName: data.fileName ?? '',
      fileUrl: data.fileUrl ?? undefined,
      size: data.size ?? undefined,
      expiryDate: data.expiryDate ?? undefined,
      status: data.status ?? 'valid',
    });
    return this.documentRepo.save(entity);
  }

  // ---- purchase orders for a supplier (real PO rows, no mocks) ----
  async getSupplierPurchaseOrders(supplierId: string) {
    if (!supplierId) return [];
    const pos = await this.poRepo.find({
      where: { vendorId: supplierId },
      order: { poDate: 'DESC' },
      take: 100,
    });
    return pos.map((po) => ({
      id: po.id,
      poNumber: po.poNumber,
      poDate: po.poDate,
      deliveryDate: po.deliveryDate,
      status: po.status,
      totalAmount: Number(po.totalAmount) || 0,
      currency: po.currency,
      receivedPercentage: Number(po.receivedPercentage) || 0,
    }));
  }

  // ---- supplier invoices (real additive table) ----
  async getInvoices(companyId: string, supplierId?: string) {
    const where: Record<string, any> = { companyId: companyOr(companyId, DEFAULT_COMPANY) };
    if (supplierId) where.supplierId = supplierId;
    return this.invoiceRepo.find({ where, order: { createdAt: 'DESC' } });
  }

  async createInvoice(companyId: string, data: Partial<SupplierPortalInvoice>) {
    const entity = this.invoiceRepo.create({
      companyId: companyOr(companyId, DEFAULT_COMPANY),
      supplierId: data.supplierId ?? '',
      supplierName: data.supplierName ?? '',
      invoiceNumber: data.invoiceNumber ?? '',
      poNumber: data.poNumber ?? undefined,
      invoiceDate: data.invoiceDate ?? undefined,
      dueDate: data.dueDate ?? undefined,
      amount: data.amount ?? 0,
      currency: data.currency ?? companyCurrency(),
      status: data.status ?? 'submitted',
      notes: data.notes ?? undefined,
    });
    return this.invoiceRepo.save(entity);
  }

  // ---- supplier quotes (real additive table) ----
  async getQuotes(companyId: string, supplierId?: string) {
    const where: Record<string, any> = { companyId: companyOr(companyId, DEFAULT_COMPANY) };
    if (supplierId) where.supplierId = supplierId;
    return this.quoteRepo.find({ where, order: { createdAt: 'DESC' } });
  }

  async createQuote(companyId: string, data: Partial<SupplierPortalQuote>) {
    const entity = this.quoteRepo.create({
      companyId: companyOr(companyId, DEFAULT_COMPANY),
      supplierId: data.supplierId ?? '',
      supplierName: data.supplierName ?? '',
      itemName: data.itemName ?? '',
      reference: data.reference ?? undefined,
      quantity: data.quantity ?? 0,
      unitPrice: data.unitPrice ?? 0,
      currency: data.currency ?? companyCurrency(),
      leadTimeDays: data.leadTimeDays ?? undefined,
      validUntil: data.validUntil ?? undefined,
      status: data.status ?? 'submitted',
      notes: data.notes ?? undefined,
    });
    return this.quoteRepo.save(entity);
  }

  // ---- supplier catalog items (real additive table, upsert by sku) ----
  async getCatalogItems(companyId: string, supplierId?: string) {
    const where: Record<string, any> = { companyId: companyOr(companyId, DEFAULT_COMPANY) };
    if (supplierId) where.supplierId = supplierId;
    return this.catalogRepo.find({ where, order: { updatedAt: 'DESC' } });
  }

  async upsertCatalogItem(companyId: string, data: Partial<SupplierPortalCatalogItem>) {
    const company = companyOr(companyId, DEFAULT_COMPANY);
    const supplierId = data.supplierId ?? '';
    const sku = data.sku ?? '';
    const existing = sku
      ? await this.catalogRepo.findOne({
          where: { companyId: company, supplierId, sku },
        })
      : null;
    if (existing) {
      Object.assign(existing, {
        supplierName: data.supplierName ?? existing.supplierName,
        name: data.name ?? existing.name,
        category: data.category ?? existing.category,
        uom: data.uom ?? existing.uom,
        unitPrice: data.unitPrice ?? existing.unitPrice,
        currency: data.currency ?? existing.currency,
        leadTimeDays: data.leadTimeDays ?? existing.leadTimeDays,
        status: data.status ?? existing.status,
        description: data.description ?? existing.description,
      });
      return this.catalogRepo.save(existing);
    }
    const entity = this.catalogRepo.create({
      companyId: company,
      supplierId,
      supplierName: data.supplierName ?? '',
      sku,
      name: data.name ?? '',
      category: data.category ?? undefined,
      uom: data.uom ?? undefined,
      unitPrice: data.unitPrice ?? 0,
      currency: data.currency ?? companyCurrency(),
      leadTimeDays: data.leadTimeDays ?? undefined,
      status: data.status ?? 'active',
      description: data.description ?? undefined,
    });
    return this.catalogRepo.save(entity);
  }
}
