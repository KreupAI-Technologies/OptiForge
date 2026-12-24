import { BadRequestException, Injectable, NotFoundException, Optional } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Customer } from '../../core/entities/customer.entity';
import { Item } from '../../core/entities/item.entity';
import { Discount } from '../entities/discount.entity';
import { PriceListItem as PriceListItemEntity } from '../entities/price-list-item.entity';
import { Promotion as PromotionEntity } from '../entities/promotion.entity';
import { SpecialPrice } from '../entities/special-price.entity';
import { companyCurrency } from '../../../common/tenancy';

export interface PriceCalculation {
  itemId: string;
  basePrice: number;
  quantityBreakDiscount: number;
  /** Saving from a customer-specific special price, per unit. */
  customerCategoryDiscount: number;
  promotionalDiscount: number;
  finalPrice: number;
  currency: string;
  validUntil: string;
  breakdown: {
    component: string;
    value: number;
    type: 'addition' | 'deduction';
  }[];
}

export interface QuantityBreak {
  minQuantity: number;
  maxQuantity: number;
  discountPercentage: number;
  pricePerUnit?: number;
}

export interface CustomerCategory {
  id: string;
  name: string;
  discountPercentage: number;
  priority: number;
}

export interface Promotion {
  id: string;
  name: string;
  discountType: 'percentage' | 'fixed';
  discountValue: number;
  startDate: string;
  endDate: string;
  applicableItems?: string[];
  applicableCategories?: string[];
  minimumOrderValue?: number;
  maximumDiscount?: number;
  isActive: boolean;
}

export interface PriceListItem {
  itemId: string;
  itemCode: string;
  itemName: string;
  basePrice: number;
  currency: string;
  unitOfMeasure: string;
  effectiveFrom: string;
  effectiveTo?: string;
  quantityBreaks: QuantityBreak[];
  minimumOrderQuantity?: number;
  version: number;
}

/** One document line priced from the price list (or not, when it has no list price). */
export interface PricedLine {
  productCode: string;
  quantity: number;
  /** False when the product has no active list price: the user prices it by hand. */
  priced: boolean;
  message?: string;
  productName?: string;
  unit?: string;
  /** Core item behind the product code, for cost and stock. */
  itemId?: string;
  unitCost?: number;
  listPrice?: number;
  netPrice?: number;
  /** (list - net) / list, in percent: what the line's discount field carries. */
  discountPercent?: number;
  breakdown?: PriceCalculation['breakdown'];
}

export interface MarginValidation {
  isValid: boolean;
  actualMargin: number;
  minimumMargin: number;
  message: string;
}

@Injectable()
export class PricingService {
  constructor(
    @InjectRepository(PriceListItemEntity)
    private readonly priceList: Repository<PriceListItemEntity>,
    @InjectRepository(SpecialPrice)
    private readonly specialPrices: Repository<SpecialPrice>,
    @InjectRepository(Discount)
    private readonly discounts: Repository<Discount>,
    @InjectRepository(PromotionEntity)
    private readonly promotions: Repository<PromotionEntity>,
    @InjectRepository(Customer)
    private readonly customers: Repository<Customer>,
    private readonly config: ConfigService,
    @Optional()
    @InjectRepository(Item)
    private readonly items?: Repository<Item>,
  ) {}

  /**
   * Prices the lines of a quotation or order for a customer: list price, then
   * the customer's special price, volume discount and live promotions. A line
   * whose product has no active list price comes back unpriced, not as an error.
   */
  async priceLines(
    customerId: string,
    lines: Array<{ productCode: string; quantity: number }>,
    date: Date = new Date(),
  ): Promise<PricedLine[]> {
    const out: PricedLine[] = [];
    for (const line of lines) {
      const code = String(line.productCode ?? '').trim();
      // (customerId may be a customer name: special prices are keyed by name.)
      const quantity = Number(line.quantity);
      const base: PricedLine = { productCode: code, quantity, priced: false };
      const core =
        code && this.items
          ? await this.items.findOne({ where: { itemCode: code } }).catch(() => null)
          : null;
      if (core) {
        Object.assign(base, {
          itemId: core.id,
          productName: core.itemName,
          unitCost: num(core.averageCost) || num(core.standardCost) || undefined,
        });
      }
      if (!code || !(quantity > 0)) {
        out.push({ ...base, message: 'Give a product code and a quantity' });
        continue;
      }
      try {
        const item = await this.findPriceListItem(code, date);
        const calc = await this.calculatePrice(code, quantity, customerId, date);
        const list = calc.basePrice;
        out.push({
          ...base,
          priced: true,
          productName: item.productName || base.productName,
          unit: item.unit,
          listPrice: list,
          netPrice: calc.finalPrice,
          discountPercent:
            list > 0 ? Math.round(((list - calc.finalPrice) / list) * 10000) / 100 : 0,
          breakdown: calc.breakdown,
        });
      } catch (err) {
        if (!(err instanceof NotFoundException)) throw err;
        out.push({ ...base, message: `No active list price for ${code}` });
      }
    }
    return out;
  }

  /** Minimum gross margin %, from SALES_MINIMUM_MARGIN_PERCENT (default 15). */
  private get minimumMarginThreshold(): number {
    return Number(this.config.get('SALES_MINIMUM_MARGIN_PERCENT', 15)) || 15;
  }

  /**
   * Price for a quantity of one item on a date, from the real price list,
   * the customer's special price, volume discounts and live promotions.
   * `itemId` may be the price list row id or the product code. (This used to
   * read a hard-coded price list and picked a "customer category" discount
   * from a hash of the customer id.)
   */
  async calculatePrice(
    itemId: string,
    quantity: number,
    customerId: string,
    date: Date = new Date(),
  ): Promise<PriceCalculation> {
    if (!(Number(quantity) > 0)) {
      throw new BadRequestException('Quantity must be greater than zero');
    }
    const item = await this.findPriceListItem(itemId, date);
    const basePrice = num(item.currentPrice) || num(item.basePrice);
    const breakdown: PriceCalculation['breakdown'] = [
      { component: 'Base Price', value: basePrice, type: 'addition' },
    ];
    let unit = basePrice;

    // 1. Customer special price (contract price) replaces the list price.
    let customerDiscount = 0;
    const special = await this.findSpecialPrice(item, customerId, quantity, date);
    if (special && num(special.specialPrice) > 0 && num(special.specialPrice) < unit) {
      customerDiscount = unit - num(special.specialPrice);
      unit = num(special.specialPrice);
      breakdown.push({
        component: `Special price for ${special.customerName}${special.contractRef ? ` (${special.contractRef})` : ''}`,
        value: round2(customerDiscount),
        type: 'deduction',
      });
    }

    // 2. Best volume discount the quantity qualifies for.
    let quantityBreakDiscount = 0;
    const volume = this.bestVolumeDiscount(await this.liveDiscounts(item, date), quantity, unit);
    if (volume) {
      quantityBreakDiscount = volume.perUnit;
      unit -= volume.perUnit;
      breakdown.push({ component: volume.label, value: round2(volume.perUnit), type: 'deduction' });
    }

    // 3. Live promotions for the product or its category.
    let promotionalDiscount = 0;
    const lineValue = unit * quantity;
    for (const promo of await this.livePromotions(date, item)) {
      if (promo.minimumOrderValue && lineValue < promo.minimumOrderValue) {
        continue;
      }
      let perUnit =
        promo.discountType === 'percentage'
          ? unit * (promo.discountValue / 100)
          : promo.discountValue / quantity;
      if (promo.maximumDiscount) {
        perUnit = Math.min(perUnit, promo.maximumDiscount / quantity);
      }
      perUnit = Math.min(perUnit, unit);
      unit -= perUnit;
      promotionalDiscount += perUnit;
      breakdown.push({
        component: `Promotion: ${promo.name}${promo.discountType === 'percentage' ? ` (${promo.discountValue}%)` : ''}`,
        value: round2(perUnit),
        type: 'deduction',
      });
    }

    const validUntil = new Date(date);
    validUntil.setDate(validUntil.getDate() + Number(this.config.get('SALES_QUOTE_VALID_DAYS', 7)));
    return {
      itemId: item.id,
      basePrice,
      quantityBreakDiscount: round2(quantityBreakDiscount),
      customerCategoryDiscount: round2(customerDiscount),
      promotionalDiscount: round2(promotionalDiscount),
      finalPrice: round2(Math.max(unit, 0)),
      currency: companyCurrency(),
      validUntil: validUntil.toISOString(),
      breakdown,
    };
  }

  /**
   * Volume discounts that apply to the item, as quantity breaks. Each break's
   * price is what calculatePrice gives at that break's minimum quantity (same
   * eligibility, fixed discounts spread over the quantity, maxDiscount and
   * minOrderValue applied), so the two endpoints agree.
   */
  async getQuantityBreaks(itemId: string, date: Date = new Date()): Promise<QuantityBreak[]> {
    const item = await this.findPriceListItem(itemId, date);
    const unit = num(item.currentPrice) || num(item.basePrice);
    const discounts = await this.liveDiscounts(item, date);
    const starts = [...new Set(discounts.map((d) => num(d.minQuantity)).filter((q) => q > 0))].sort(
      (a, b) => a - b,
    );
    return starts.map((minQuantity, i) => {
      const perUnit = this.bestVolumeDiscount(discounts, minQuantity, unit)?.perUnit ?? 0;
      return {
        minQuantity,
        maxQuantity: i + 1 < starts.length ? starts[i + 1] - 1 : Number.MAX_SAFE_INTEGER,
        discountPercentage: unit > 0 ? round2((perUnit / unit) * 100) : 0,
        pricePerUnit: round2(unit - perUnit),
      };
    });
  }

  /**
   * Special-price discount % for a customer on a product, or 0. Replaces a
   * made-up category discount derived from a hash of the customer id.
   */
  async getCustomerCategoryDiscount(customerId: string, itemId?: string): Promise<number> {
    if (!itemId) {
      return 0;
    }
    const item = await this.findPriceListItem(itemId);
    const special = await this.findSpecialPrice(item, customerId, 1, new Date());
    return special ? num(special.discountPercent) / 100 : 0;
  }

  async validateMargin(sellPrice: number, costPrice: number): Promise<MarginValidation> {
    const minimumMargin = this.minimumMarginThreshold;
    if (!(costPrice > 0)) {
      return { isValid: false, actualMargin: 0, minimumMargin, message: 'Invalid cost price' };
    }
    const actualMargin = sellPrice > 0 ? round2(((sellPrice - costPrice) / sellPrice) * 100) : 0;
    const isValid = actualMargin >= minimumMargin;
    return {
      isValid,
      actualMargin,
      minimumMargin,
      message: isValid
        ? `Margin of ${actualMargin}% meets the ${minimumMargin}% minimum`
        : `Margin of ${actualMargin}% is below the ${minimumMargin}% minimum`,
    };
  }

  async getActivePromotions(date: Date, itemId?: string): Promise<Promotion[]> {
    const item = itemId ? await this.findPriceListItem(itemId) : undefined;
    return this.livePromotions(date, item);
  }

  /** Current price list rows for the product, newest effective date first. */
  async getPriceHistory(itemId: string): Promise<PriceListItem[]> {
    const item = await this.findPriceListItem(itemId);
    const rows = await this.priceList.find({
      where: { productCode: item.productCode },
      order: { effectiveFrom: 'DESC' },
    });
    return rows.map((r, i) => ({
      itemId: r.id,
      itemCode: r.productCode,
      itemName: r.productName,
      basePrice: num(r.currentPrice) || num(r.basePrice),
      currency: companyCurrency(),
      unitOfMeasure: r.unit,
      effectiveFrom: toDate(r.effectiveFrom),
      effectiveTo: i > 0 ? toDate(rows[i - 1].effectiveFrom) : undefined,
      quantityBreaks: [],
      minimumOrderQuantity: num(r.moq) || undefined,
      version: rows.length - i,
    }));
  }

  async getQuotePrice(
    items: Array<{ itemId: string; quantity: number }>,
    customerId: string,
    date: Date = new Date(),
  ): Promise<{
    items: PriceCalculation[];
    subtotal: number;
    totalDiscount: number;
    total: number;
  }> {
    const calculations = await Promise.all(
      items.map((i) => this.calculatePrice(i.itemId, i.quantity, customerId, date)),
    );
    let subtotal = 0;
    let total = 0;
    calculations.forEach((c, i) => {
      subtotal += c.basePrice * items[i].quantity;
      total += c.finalPrice * items[i].quantity;
    });
    return {
      items: calculations,
      subtotal: round2(subtotal),
      totalDiscount: round2(subtotal - total),
      total: round2(total),
    };
  }

  // ---- lookups --------------------------------------------------------------

  /** The list price in effect on `date` (a quote may be dated in the past or future). */
  private async findPriceListItem(
    key: string,
    date: Date = new Date(),
  ): Promise<PriceListItemEntity> {
    const qb = this.priceList
      .createQueryBuilder('p')
      .where('(p."productCode" = :key OR p.id::text = :key)', { key })
      .andWhere(`LOWER(p.status) = 'active'`)
      .andWhere('(p."effectiveFrom" IS NULL OR p."effectiveFrom" <= :date)', { date })
      .orderBy('p."effectiveFrom"', 'DESC', 'NULLS LAST')
      .limit(1);
    const item = await qb.getOne();
    if (!item) {
      throw new NotFoundException(`No active price for item ${key}`);
    }
    return item;
  }

  private async findSpecialPrice(
    item: PriceListItemEntity,
    customerId: string,
    quantity: number,
    date: Date,
  ): Promise<SpecialPrice | null> {
    if (!customerId) {
      return null;
    }
    // Special prices are keyed by customer name; resolve an id to its name.
    const customer = await this.customers
      .createQueryBuilder('c')
      .where('c.id::text = :id OR c."customerCode" = :id', { id: customerId })
      .getOne()
      .catch(() => null);
    const names = [customerId, customer?.customerName].filter(Boolean) as string[];
    return this.specialPrices
      .createQueryBuilder('s')
      .where('s."productCode" = :code', { code: item.productCode })
      .andWhere('s."customerName" IN (:...names)', { names })
      .andWhere(`LOWER(s.status) = 'active'`)
      .andWhere('(s."validFrom" IS NULL OR s."validFrom" <= :date)', { date })
      .andWhere('(s."validTo" IS NULL OR s."validTo" >= :date)', { date })
      .andWhere('(s."minOrderQty" IS NULL OR s."minOrderQty" <= :qty)', { qty: quantity })
      .orderBy('s."specialPrice"', 'ASC')
      .getOne();
  }

  private liveDiscounts(item: PriceListItemEntity, date: Date): Promise<Discount[]> {
    return this.discounts
      .createQueryBuilder('d')
      .where(`LOWER(d.status) = 'active'`)
      .andWhere('(d."validFrom" IS NULL OR d."validFrom" <= :date)', { date })
      .andWhere('(d."validTo" IS NULL OR d."validTo" >= :date)', { date })
      .andWhere('(d."usageLimit" IS NULL OR d."usageLimit" = 0 OR d."usageCount" < d."usageLimit")')
      .andWhere(
        `(d."applicableProducts" IS NULL OR jsonb_array_length(d."applicableProducts") = 0
          OR d."applicableProducts" ? :code OR d."applicableProducts" ? :id)`,
        { code: item.productCode, id: item.id },
      )
      .getMany();
  }

  private bestVolumeDiscount(
    discounts: Discount[],
    quantity: number,
    unit: number,
  ): { perUnit: number; label: string } | null {
    let best: { perUnit: number; label: string } | null = null;
    for (const d of discounts) {
      if (num(d.minQuantity) <= 0 || quantity < num(d.minQuantity)) {
        continue;
      }
      if (num(d.minOrderValue) > 0 && unit * quantity < num(d.minOrderValue)) {
        continue;
      }
      let perUnit = d.type === 'percentage' ? unit * (num(d.value) / 100) : num(d.value) / quantity;
      if (num(d.maxDiscount) > 0) {
        perUnit = Math.min(perUnit, num(d.maxDiscount) / quantity);
      }
      perUnit = Math.min(perUnit, unit);
      if (!best || perUnit > best.perUnit) {
        best = {
          perUnit,
          label:
            d.type === 'percentage'
              ? `Quantity Break: ${d.name} (${num(d.value)}%)`
              : `Quantity Break: ${d.name}`,
        };
      }
    }
    return best;
  }

  private async livePromotions(date: Date, item?: PriceListItemEntity): Promise<Promotion[]> {
    const qb = this.promotions
      .createQueryBuilder('p')
      .where(`LOWER(p.status) IN ('active', 'scheduled')`)
      .andWhere('p."startDate" <= :date AND p."endDate" >= :date', { date });
    if (item) {
      qb.andWhere(
        `((p."applicableProducts" IS NULL OR jsonb_array_length(p."applicableProducts") = 0)
            AND (p.category IS NULL OR p.category = '' OR LOWER(p.category) = 'all' OR p.category = :category)
          OR p."applicableProducts" ? :code OR p."applicableProducts" ? :id)`,
        { code: item.productCode, id: item.id, category: item.category ?? '' },
      );
    }
    const rows = await qb.getMany();
    return rows.map((p) => ({
      id: p.id,
      name: p.name,
      discountType: p.discountType === 'fixed' ? 'fixed' : 'percentage',
      discountValue: num(p.discountValue),
      startDate: toDate(p.startDate),
      endDate: toDate(p.endDate),
      applicableItems: p.applicableProducts ?? [],
      applicableCategories: p.category ? [p.category] : [],
      minimumOrderValue: num(p.minPurchase) || undefined,
      maximumDiscount: num(p.maxDiscount) || undefined,
      isActive: true,
    }));
  }
}

function num(v: unknown): number {
  return Number(v) || 0;
}

function round2(v: number): number {
  return Math.round(v * 100) / 100;
}

function toDate(d: Date | string | null | undefined): string {
  if (!d) {
    return '';
  }
  return (d instanceof Date ? d.toISOString() : String(d)).substring(0, 10);
}
