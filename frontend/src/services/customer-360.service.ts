/**
 * Customer 360 over GET /crm/customers/:id/360: one customer seen from every
 * module (CRM profile and contacts, pipeline, quotations, sales orders,
 * invoices, after-sales service requests, tickets, information requests and
 * interactions), with lifetime value, balance and health worked out by the
 * backend.
 */
import { apiClient, call } from './crm-api';

export type TimelineKind =
  | 'interaction'
  | 'activity'
  | 'opportunity'
  | 'quotation'
  | 'order'
  | 'invoice'
  | 'service_request'
  | 'ticket'
  | 'information_request';

export interface Customer360 {
  customer: {
    id: string;
    customerCode: string | null;
    name: string;
    customerType: string | null;
    industry: string | null;
    segment: string | null;
    status: string | null;
    accountStatus: string | null;
    lifecycleStage: string | null;
    classification: string | null;
    contactPerson: string | null;
    email: string | null;
    phone: string | null;
    website: string | null;
    location: string | null;
    region: string | null;
    address: Record<string, any> | null;
    accountManager: string | null;
    creditLimit: number;
    creditStatus: string | null;
    paymentTerms: string | null;
    parentCustomerId: string | null;
    /** The customer form's remaining fields. */
    details: Record<string, any> | null;
    blocks: { sales: boolean; delivery: boolean; billing: boolean };
    createdAt: string | null;
  };
  metrics: {
    lifetimeValue: number;
    last12mRevenue: number;
    ordersCount: number;
    lastOrderDate: string | null;
    averageOrderValue: number;
    outstandingBalance: number;
    overdueAmount: number;
    overdueInvoices: number;
    creditAvailable: number | null;
    openOpportunities: number;
    pipelineValue: number;
    weightedPipeline: number;
    winRate: number | null;
    openTickets: number;
    openServiceRequests: number;
    openInformationRequests: number;
    averageCsat: number | null;
    lastContactAt: string | null;
    healthScore: number;
    healthBand: 'healthy' | 'watch' | 'at_risk';
    healthFactors: string[];
  };
  contacts: Array<{
    id: string;
    name: string;
    position: string | null;
    department: string | null;
    email: string | null;
    phone: string | null;
    contactType: string;
    isPrimary: boolean;
    status: string;
    lastContactDate: string | null;
  }>;
  opportunities: Array<{
    id: string;
    number: string;
    name: string;
    stage: string;
    probability: number;
    amount: number;
    expectedCloseDate: string | null;
    owner: string | null;
  }>;
  quotations: Array<{
    id: string;
    source: 'sales' | 'crm';
    number: string;
    status: string;
    amount: number;
    date: string | null;
    validUntil: string | null;
  }>;
  orders: Array<{
    id: string;
    number: string;
    date: string | null;
    status: string;
    paymentStatus: string;
    amount: number;
    balance: number;
    promisedDeliveryDate: string | null;
  }>;
  invoices: Array<{
    id: string;
    number: string;
    date: string | null;
    dueDate: string | null;
    status: string;
    amount: number;
    balance: number;
    overdue: boolean;
  }>;
  serviceRequests: Array<{
    id: string;
    number: string;
    subject: string;
    status: string;
    priority: string;
    slaStatus: string | null;
    createdAt: string | null;
  }>;
  tickets: Array<{
    id: string;
    source: 'support' | 'crm';
    number: string;
    subject: string;
    status: string;
    priority: string;
    assignee: string | null;
    createdAt: string | null;
  }>;
  informationRequests: Array<{
    id: string;
    number: string;
    subject: string;
    status: string;
    priority: string;
    dueDate: string | null;
    createdAt: string | null;
  }>;
  timeline: Array<{
    kind: TimelineKind;
    id: string;
    type: string;
    title: string;
    detail?: string | null;
    status?: string | null;
    amount?: number | null;
    date: string;
    by?: string | null;
  }>;
}

export interface CustomerOption {
  id: string;
  customerName: string;
  industry?: string;
  accountManager?: string;
}

export const customer360Service = {
  get(customerId: string) {
    return call<Customer360>(() => apiClient.get(`/crm/customers/${customerId}/360`), 'Failed to load the customer');
  },
  customers() {
    return call<CustomerOption[]>(() => apiClient.get('/crm/customers'), 'Failed to load customers');
  },
  /** Log a call, email, meeting or note on the customer's timeline. */
  logInteraction(body: {
    customerId: string;
    type: 'call' | 'email' | 'meeting' | 'note';
    subject: string;
    description?: string;
    outcome?: string;
    dateTime?: string;
  }) {
    return call<any>(() => apiClient.post('/crm/interactions-v2', body), 'Failed to log the interaction');
  },
};
