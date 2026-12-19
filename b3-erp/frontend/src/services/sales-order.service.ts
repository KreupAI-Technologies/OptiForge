import { apiClient } from './api/client';

// ============== Interfaces ==============

export interface SalesOrderItem {
  id: string;
  productId: string;
  productCode: string;
  productName: string;
  quantity: number;
  unitPrice: number;
  discount: number;
  tax: number;
  totalPrice: number;
  uom: string;
  deliveryDate?: string;
  notes?: string;
}

export interface SalesOrder {
  id: string;
  orderNumber: string;
  customerId: string;
  customerName: string;
  customerEmail?: string;
  customerPhone?: string;
  quotationId?: string;
  quotationNumber?: string;
  orderDate: string;
  expectedDeliveryDate: string;
  actualDeliveryDate?: string;
  status: 'Draft' | 'Pending' | 'Confirmed' | 'Approved' | 'In Production' | 'Shipped' | 'Delivered' | 'Cancelled';
  paymentStatus: 'Unpaid' | 'Partial' | 'Paid' | 'Refunded';
  paymentTerms: string;
  shippingAddress: string;
  billingAddress: string;
  items: SalesOrderItem[];
  subtotal: number;
  taxAmount: number;
  discountAmount: number;
  shippingCost: number;
  totalAmount: number;
  paidAmount: number;
  currency: string;
  salesPersonId?: string;
  salesPersonName?: string;
  approvedBy?: string;
  approvedAt?: string;
  notes?: string;
  internalNotes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface SalesOrderStatistics {
  totalOrders: number;
  draftOrders: number;
  pendingOrders: number;
  confirmedOrders: number;
  inProductionOrders: number;
  shippedOrders: number;
  deliveredOrders: number;
  cancelledOrders: number;
  totalRevenue: number;
  averageOrderValue: number;
  paidAmount: number;
  unpaidAmount: number;
  ordersByMonth: { month: string; count: number; revenue: number }[];
  topCustomers: { customerId: string; customerName: string; orderCount: number; totalValue: number }[];
  topProducts: { productId: string; productName: string; quantity: number; revenue: number }[];
}

export interface CreateSalesOrderDto {
  customerId: string;
  quotationId?: string;
  expectedDeliveryDate: string;
  paymentTerms: string;
  shippingAddress: string;
  billingAddress: string;
  items: Omit<SalesOrderItem, 'id' | 'totalPrice'>[];
  shippingCost?: number;
  notes?: string;
  internalNotes?: string;
  salesPersonId?: string;
}

export interface UpdateSalesOrderDto extends Partial<CreateSalesOrderDto> {
  status?: SalesOrder['status'];
  paymentStatus?: SalesOrder['paymentStatus'];
}

export interface PricingCalculationRequest {
  items: { productId: string; quantity: number }[];
  customerId?: string;
  discountCode?: string;
  shippingMethod?: string;
}

export interface PricingCalculationResult {
  items: {
    productId: string;
    productName: string;
    quantity: number;
    unitPrice: number;
    discount: number;
    tax: number;
    totalPrice: number;
  }[];
  subtotal: number;
  taxAmount: number;
  discountAmount: number;
  shippingCost: number;
  totalAmount: number;
  currency: string;
  appliedDiscounts: string[];
}

export interface SalesOrderFilters {
  search?: string;
  status?: SalesOrder['status'];
  paymentStatus?: SalesOrder['paymentStatus'];
  customerId?: string;
  salesPersonId?: string;
  dateFrom?: string;
  dateTo?: string;
  page?: number;
  limit?: number;
  sortBy?: string;
  sortOrder?: 'asc' | 'desc';
}

// ============== Service Class ==============

/** A sales_orders row as /sales-masters/orders-v2 returns it (with items). */
interface ApiSalesOrder {
  id: string;
  orderNumber: string;
  customerId?: string | null;
  customerName: string;
  customerEmail?: string | null;
  customerPhone?: string | null;
  quotationId?: string | null;
  quotationNumber?: string | null;
  orderDate: string;
  requestedDeliveryDate?: string | null;
  promisedDeliveryDate?: string | null;
  deliveredAt?: string | null;
  status: string;
  paymentStatus: string;
  paymentTerms?: string | null;
  shippingAddress?: unknown;
  billingAddress?: unknown;
  items?: Array<Record<string, any>>;
  subtotal: number;
  taxAmount: number;
  discountAmount: number;
  shippingAmount: number;
  totalAmount: number;
  paidAmount: number;
  currency: string;
  salesPersonId?: string | null;
  salesPersonName?: string | null;
  approvedBy?: string | null;
  approvedAt?: string | null;
  notes?: string | null;
  internalNotes?: string | null;
  createdAt: string;
  updatedAt: string;
}

const addressText = (a: unknown): string => {
  if (!a) return '';
  if (typeof a === 'string') return a;
  if (typeof a === 'object') {
    return Object.values(a as Record<string, unknown>)
      .filter((v) => typeof v === 'string' && v.trim())
      .join(', ');
  }
  return '';
};

const opt = <T,>(v: T | null | undefined): T | undefined => (v == null ? undefined : v);

/** The API's lower-case order statuses, as the screens name them. */
const SCREEN_STATUS: Record<string, SalesOrder['status']> = {
  draft: 'Draft',
  pending: 'Pending',
  confirmed: 'Confirmed',
  approved: 'Approved',
  handover_pending: 'Approved',
  handover_accepted: 'In Production',
  in_production: 'In Production',
  ready_for_dispatch: 'In Production',
  shipped: 'Shipped',
  delivered: 'Delivered',
  completed: 'Delivered',
  cancelled: 'Cancelled',
};

export const toScreenStatus = (s: unknown): SalesOrder['status'] =>
  SCREEN_STATUS[String(s ?? '').trim().toLowerCase().replace(/[\s-]+/g, '_')] ?? 'Draft';

export function mapApiSalesOrder(o: ApiSalesOrder): SalesOrder {
  return {
    id: o.id,
    orderNumber: o.orderNumber,
    customerId: o.customerId ?? '',
    customerName: o.customerName,
    customerEmail: opt(o.customerEmail),
    customerPhone: opt(o.customerPhone),
    quotationId: opt(o.quotationId),
    quotationNumber: opt(o.quotationNumber),
    orderDate: o.orderDate,
    expectedDeliveryDate: o.promisedDeliveryDate ?? o.requestedDeliveryDate ?? '',
    actualDeliveryDate: opt(o.deliveredAt),
    status: toScreenStatus(o.status),
    paymentStatus: o.paymentStatus as SalesOrder['paymentStatus'],
    paymentTerms: o.paymentTerms ?? '',
    shippingAddress: addressText(o.shippingAddress),
    billingAddress: addressText(o.billingAddress),
    items: (o.items ?? []) as SalesOrderItem[],
    subtotal: Number(o.subtotal) || 0,
    taxAmount: Number(o.taxAmount) || 0,
    discountAmount: Number(o.discountAmount) || 0,
    shippingCost: Number(o.shippingAmount) || 0,
    totalAmount: Number(o.totalAmount) || 0,
    paidAmount: Number(o.paidAmount) || 0,
    currency: o.currency,
    salesPersonId: opt(o.salesPersonId),
    salesPersonName: opt(o.salesPersonName),
    approvedBy: opt(o.approvedBy),
    approvedAt: opt(o.approvedAt),
    notes: opt(o.notes),
    internalNotes: opt(o.internalNotes),
    createdAt: o.createdAt,
    updatedAt: o.updatedAt,
  };
}

class SalesOrderService {
  private buildQueryParams(filters?: SalesOrderFilters): string {
    if (!filters) return '';
    const params = new URLSearchParams();
    if (filters.search) params.append('search', filters.search);
    if (filters.status) params.append('status', String(filters.status).toLowerCase().replace(/\s+/g, '_'));
    if (filters.paymentStatus) params.append('paymentStatus', filters.paymentStatus);
    if (filters.customerId) params.append('customerId', filters.customerId);
    if (filters.salesPersonId) params.append('salesPersonId', filters.salesPersonId);
    if (filters.dateFrom) params.append('dateFrom', filters.dateFrom);
    if (filters.dateTo) params.append('dateTo', filters.dateTo);
    if (filters.page) params.append('page', filters.page.toString());
    if (filters.limit) params.append('limit', filters.limit.toString());
    if (filters.sortBy) params.append('sortBy', filters.sortBy);
    if (filters.sortOrder) params.append('sortOrder', filters.sortOrder);
    return params.toString();
  }

  /** GET /sales-masters/orders-v2 answers with a bare array of sales_orders rows. */
  async getAllOrders(filters?: SalesOrderFilters): Promise<{ data: SalesOrder[]; total: number }> {
    const queryString = this.buildQueryParams(filters);
    const response = await apiClient.get<ApiSalesOrder[]>(
      `/sales-masters/orders-v2${queryString ? `?${queryString}` : ''}`
    );
    const rows = Array.isArray(response.data) ? response.data : [];
    const limited = filters?.limit ? rows.slice(0, filters.limit) : rows;
    return { data: limited.map(mapApiSalesOrder), total: rows.length };
  }

  async getOrderById(id: string): Promise<SalesOrder> {
    const response = await apiClient.get<ApiSalesOrder>(`/sales-masters/orders-v2/${id}`);
    return mapApiSalesOrder(response.data);
  }

  async getOrderStatistics(): Promise<SalesOrderStatistics> {
    const response = await apiClient.get<SalesOrderStatistics>('/sales-masters/orders-v2/statistics');
    return response.data;
  }

  async createOrder(data: CreateSalesOrderDto): Promise<SalesOrder> {
    const response = await apiClient.post<SalesOrder>('/sales-masters/orders-v2', data);
    return response.data;
  }

  /**
   * Create a sales order against the Prisma-backed NestJS endpoint using the
   * backend-native payload shape (`items` with camelCase line fields) plus the
   * required x-company-id header. Returns the created order (raw backend shape).
   * Used by /sales/orders/create-enhanced.
   */
  async createOrderEnhanced(payload: {
    companyId: string;
    customerId?: string;
    customerName: string;
    customerEmail?: string;
    customerPhone?: string;
    requestedDeliveryDate?: string;
    paymentTerms?: string;
    deliveryTerms?: string;
    shippingMethod?: string;
    priority?: string;
    notes?: string;
    termsAndConditions?: string;
    status?: string;
    items: {
      itemName: string;
      itemCode?: string;
      quantity: number;
      uom?: string;
      unitPrice: number;
      discountPercent?: number;
      taxRate?: number;
    }[];
  }): Promise<Record<string, unknown>> {
    const { companyId, ...body } = payload;
    const response = await apiClient.request<Record<string, unknown>>({
      url: '/sales-masters/orders-v2',
      method: 'POST',
      data: { ...body, companyId },
      headers: { 'x-company-id': companyId },
    });
    // NestJS returns the created entity directly (not wrapped); fall back safely.
    const wrapped = response as unknown as { data?: Record<string, unknown> } & Record<string, unknown>;
    return wrapped?.data ?? wrapped;
  }
}

export const salesOrderService = new SalesOrderService();
