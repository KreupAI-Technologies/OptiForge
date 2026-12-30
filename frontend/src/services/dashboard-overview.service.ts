/**
 * Dashboard Overview Service
 * Backs the root landing page (`/`) and the command-center page
 * (`/dashboard`): cross-module counts, per-module cards, the production
 * panel and the recent-activity feed (GET /dashboard/overview).
 *
 * The server scopes everything to the signed-in company (auth cookie). A
 * count the server could not read comes back as null and is shown as "—".
 */

import { sessionFetch } from '@/lib/session';

const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL ||
  process.env.NEXT_PUBLIC_DOMAIN_API_URL ||
  'http://localhost:3001/api/v1';

export interface DashboardOverviewMetrics {
  totalOrders: number | null;
  totalInvoices: number | null;
  inventoryItems: number | null;
  /** Work orders released, in progress or on hold. */
  production: number | null;
  employees: number | null;
  customers: number | null;
  openTickets: number | null;
}

export interface DashboardOverviewTile {
  key: string;
  label: string;
  value: number | null;
}

/** One module card: `total` counts `unit`; `new` = created in the last `newWindowDays`. */
export interface ModuleSummary {
  unit: string;
  total: number | null;
  new: number | null;
}

export interface ProductionPanel {
  released: number | null;
  inProgress: number | null;
  onHold: number | null;
  completedToday: number | null;
  workCenters: Array<{ id: string; code: string; name: string; status: string }>;
}

export interface ActivityItem {
  id: string;
  at: string;
  module: string;
  title: string;
  detail: string;
}

export interface DashboardOverviewResponse {
  generatedAt: string;
  newWindowDays: number;
  metrics: DashboardOverviewMetrics;
  modules: Record<string, ModuleSummary>;
  productionPanel: ProductionPanel | null;
  activity: ActivityItem[];
  tiles: DashboardOverviewTile[];
}

export const EMPTY_METRICS: DashboardOverviewMetrics = {
  totalOrders: null,
  totalInvoices: null,
  inventoryItems: null,
  production: null,
  employees: null,
  customers: null,
  openTickets: null,
};

/** "1,234" for a count, "—" when it is unknown. */
export function formatCount(n: number | null | undefined): string {
  return typeof n === 'number' && Number.isFinite(n) ? n.toLocaleString('en-IN') : '—';
}

/** "5m ago", "3h ago", "2d ago" relative to `now`. */
export function timeAgo(iso: string, now: Date = new Date()): string {
  const diff = Math.max(0, now.getTime() - new Date(iso).getTime());
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.floor(hours / 24)}d ago`;
}

export const dashboardOverviewService = {
  /**
   * Fetch the overview. On error the counts are null (shown as "—") and
   * `error` says why, so a failed call never reads as an empty company.
   */
  async getOverview(): Promise<DashboardOverviewResponse & { error?: string }> {
    try {
      const response = await sessionFetch(`${API_BASE_URL}/dashboard/overview`, {
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
      });
      if (!response.ok) {
        throw new Error(`Dashboard API error ${response.status}`);
      }
      const res = (await response.json()) as Partial<DashboardOverviewResponse>;
      return {
        generatedAt: res.generatedAt ?? new Date().toISOString(),
        newWindowDays: res.newWindowDays ?? 7,
        metrics: { ...EMPTY_METRICS, ...(res.metrics ?? {}) },
        modules: res.modules ?? {},
        productionPanel: res.productionPanel ?? null,
        activity: Array.isArray(res.activity) ? res.activity : [],
        tiles: Array.isArray(res.tiles) ? res.tiles : [],
      };
    } catch (err) {
      return {
        generatedAt: new Date().toISOString(),
        newWindowDays: 7,
        metrics: { ...EMPTY_METRICS },
        modules: {},
        productionPanel: null,
        activity: [],
        tiles: [],
        error: err instanceof Error ? err.message : 'Could not load the overview',
      };
    }
  },
};
