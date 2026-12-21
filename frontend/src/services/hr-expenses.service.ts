/**
 * HR Expenses & Travel Service (orphan-endpoint wiring)
 *
 * Typed client for the expense-management and travel pages under
 * src/app/hr/travel/* (bookings, cards, reports). Talks to the NestJS domain backend
 * (port 3001, /api/v1). Reuses existing endpoints:
 *   - /hr/expense-claims (status/kind discriminated)
 *   - /hr/travel-requests, /hr/travel-advances
 *   - /hr/corporate-cards, /hr/card-transactions
 *
 * Every list call is defensive: it accepts either a raw array or a paginated
 * `{ data: [] }` envelope and always resolves to an array.
 */

import apiClient from '@/lib/api-client';

const DEFAULT_COMPANY_ID =
  process.env.NEXT_PUBLIC_DEFAULT_COMPANY_ID || 'company-1';

// Through apiClient so the session cookie goes with every call.
function apiError(err: any): Error {
  const data = err?.response?.data;
  const msg = Array.isArray(data?.message) ? data.message.join('; ') : data?.message;
  return new Error(msg || err?.message || 'Request failed');
}

async function request<T>(path: string): Promise<T> {
  try {
    return (await apiClient.get<T>(path)).data;
  } catch (err) {
    throw apiError(err);
  }
}

function toArray<T = any>(raw: unknown): T[] {
  if (Array.isArray(raw)) return raw as T[];
  if (raw && typeof raw === 'object' && Array.isArray((raw as any).data)) {
    return (raw as any).data as T[];
  }
  return [];
}

function withCompany(query: Record<string, string | undefined> = {}): string {
  const params = new URLSearchParams();
  params.set('companyId', DEFAULT_COMPANY_ID);
  Object.entries(query).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== '') params.set(k, v);
  });
  return `?${params.toString()}`;
}

export const HrExpensesService = {
  // ---- Expense claims (status-discriminated) ------------------------------
  async getExpenseClaims(status?: string): Promise<any[]> {
    return toArray(await request(`/hr/expense-claims${withCompany({ status })}`));
  },
  async getMyExpenses(): Promise<any[]> {
    return toArray(await request(`/hr/expense-claims${withCompany({ kind: 'my' })}`));
  },
  async getPendingApprovals(): Promise<any[]> {
    return toArray(
      await request(`/hr/expense-claims${withCompany({ status: 'pending' })}`),
    );
  },
  async getApproved(): Promise<any[]> {
    return toArray(
      await request(`/hr/expense-claims${withCompany({ status: 'approved' })}`),
    );
  },
  async getRejected(): Promise<any[]> {
    return toArray(
      await request(`/hr/expense-claims${withCompany({ status: 'rejected' })}`),
    );
  },

  // ---- Travel -------------------------------------------------------------
  async getTravelRequests(): Promise<any[]> {
    return toArray(await request(`/hr/travel-requests${withCompany()}`));
  },
  async getTravelAdvances(): Promise<any[]> {
    return toArray(await request(`/hr/travel-advances${withCompany()}`));
  },
  async getTravelExpenses(): Promise<any[]> {
    return toArray(
      await request(`/hr/expense-claims${withCompany({ kind: 'travel' })}`),
    );
  },

  // ---- Corporate cards / bookings -----------------------------------------
  async getCorporateCards(): Promise<any[]> {
    return toArray(await request(`/hr/corporate-cards${withCompany()}`));
  },
  async getCardTransactions(category?: string): Promise<any[]> {
    return toArray(
      await request(`/hr/card-transactions${withCompany({ category })}`),
    );
  },
  // Travel bookings (hotel/flight/cab) are card transactions discriminated by
  // category; falls back to an empty list where the backend is stale.
  async getBookings(category: string): Promise<any[]> {
    return toArray(
      await request(`/hr/card-transactions${withCompany({ category })}`),
    );
  },

  // ---- Corporate cards (POST/PUT) -----------------------------------------
  async createCorporateCard(payload: Record<string, any>): Promise<any> {
    return sendJson('/hr/corporate-cards', 'POST', {
      companyId: DEFAULT_COMPANY_ID,
      ...payload,
    });
  },
  async updateCorporateCard(id: string, body: Record<string, any>): Promise<any> {
    return sendJson(`/hr/corporate-cards/${id}`, 'PUT', body);
  },

  // ---- Card transactions / bookings (POST/PUT) ----------------------------
  // Travel bookings (hotel/flight/cab) are card transactions discriminated by
  // `category`.
  async createCardTransaction(payload: Record<string, any>): Promise<any> {
    return sendJson('/hr/card-transactions', 'POST', {
      companyId: DEFAULT_COMPANY_ID,
      ...payload,
    });
  },
  async createBooking(category: string, payload: Record<string, any>): Promise<any> {
    return sendJson('/hr/card-transactions', 'POST', {
      companyId: DEFAULT_COMPANY_ID,
      category,
      ...payload,
    });
  },
  async updateCardTransaction(id: string, body: Record<string, any>): Promise<any> {
    return sendJson(`/hr/card-transactions/${id}`, 'PUT', body);
  },
  async deleteCardTransaction(id: string): Promise<void> {
    try {
      await apiClient.request({ url: `/hr/card-transactions/${id}`, method: 'DELETE' });
    } catch (err) {
      throw apiError(err);
    }
  },
};

async function sendJson(path: string, method: string, body: Record<string, any>): Promise<any> {
  try {
    return (await apiClient.request({ url: path, method, data: body })).data;
  } catch (err) {
    throw apiError(err);
  }
}

export default HrExpensesService;
