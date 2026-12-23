'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { BarChart3, Calculator, ChevronDown, DollarSign, Factory, FolderKanban, Headphones, Package, Settings, ShoppingBag, ShoppingCart, Truck, UserCog, Users, Workflow, Wrench } from 'lucide-react';
import { ModuleLink, StatStrip } from '@/components/dashboard/DashboardWidgets';
import { ActivityFeed, ProductionPanel } from '@/components/dashboard/OverviewPanels';
import { Button } from '@/components/ui/button';
import { Popover, PopoverClose, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import {
  dashboardOverviewService,
  formatCount,
  type DashboardOverviewResponse,
} from '@/services/dashboard-overview.service';

const modules = [
  { id: 'crm', name: 'CRM', description: 'Customer Relationship Management', icon: Users, href: '/crm' },
  { id: 'sales', name: 'Sales', description: 'Sales Order Management', icon: ShoppingCart, href: '/sales' },
  { id: 'estimation', name: 'Estimation', description: 'Cost Estimation & Quotations', icon: Calculator, href: '/estimation' },
  { id: 'inventory', name: 'Inventory', description: 'Warehouse & Stock Management', icon: Package, href: '/inventory' },
  { id: 'production', name: 'Production', description: 'Production Planning & Control', icon: Factory, href: '/production' },
  { id: 'procurement', name: 'Procurement', description: 'Purchase Order Management', icon: ShoppingBag, href: '/procurement' },
  { id: 'project-management', name: 'Project Management', description: 'Manufacturing Project Execution', icon: FolderKanban, href: '/project-management/dashboard' },
  { id: 'finance', name: 'Finance', description: 'Financial Accounting', icon: DollarSign, href: '/finance' },
  { id: 'hr', name: 'HR', description: 'Human Resource Management', icon: UserCog, href: '/hr' },
  { id: 'workflow', name: 'Workflow', description: 'Workflow Automation', icon: Workflow, href: '/workflow' },
  { id: 'reports', name: 'Reports', description: 'Report Generation & Analytics', icon: BarChart3, href: '/reports' },
  { id: 'logistics', name: 'Logistics', description: 'Logistics & Transportation', icon: Truck, href: '/logistics' },
  { id: 'after-sales-service', name: 'After Sales Service', description: 'Service Contracts & Field Support', icon: Wrench, href: '/after-sales-service/dashboard' },
  { id: 'support', name: 'Support', description: 'Customer Support & Incidents', icon: Headphones, href: '/support' },
  { id: 'it-admin', name: 'IT Admin', description: 'System Administration', icon: Settings, href: '/it-admin' },
];

/** Module groups for the Active Modules filter. */
const MODULE_GROUPS: Record<string, string[]> = {
  All: [],
  Operations: ['inventory', 'production', 'procurement', 'project-management', 'logistics', 'workflow', 'after-sales-service'],
  Finance: ['finance', 'estimation', 'sales', 'reports'],
};

/** Shortcuts behind the Quick Actions button. */
const QUICK_ACTIONS = [
  { label: 'New sales order', href: '/sales/orders/create' },
  { label: 'New purchase order', href: '/procurement/purchase-orders/create' },
  { label: 'Record a payment', href: '/finance/payments/add' },
  { label: 'Stock adjustment', href: '/inventory/adjustments/create' },
  { label: 'New work order', href: '/production/work-orders/add' },
  { label: 'Approvals', href: '/procurement/approvals' },
];

export default function DashboardPage() {
  const [moduleGroup, setModuleGroup] = useState<keyof typeof MODULE_GROUPS>('All');
  const [overview, setOverview] = useState<(DashboardOverviewResponse & { error?: string }) | null>(null);
  const [loading, setLoading] = useState(true);
  const metrics = overview?.metrics ?? null;

  useEffect(() => {
    let active = true;
    dashboardOverviewService
      .getOverview()
      .then((res) => {
        if (active) setOverview(res);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const group = MODULE_GROUPS[moduleGroup];
  const visibleModules = modules.filter((m) => !group.length || group.includes(m.id));
  const count = (n: number | null | undefined) => (loading ? '–' : formatCount(n));

  return (
    <div className="space-y-2 p-3">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-xl font-semibold text-gray-900">Overview</h1>
        <Popover>
          <PopoverTrigger asChild>
            <Button size="sm">
              New
              <ChevronDown className="h-3.5 w-3.5" />
            </Button>
          </PopoverTrigger>
          <PopoverContent className="w-52 p-1">
            {QUICK_ACTIONS.map((a) => (
              <PopoverClose asChild key={a.href}>
                <Link href={a.href} className="block rounded px-2 py-1.5 text-sm text-gray-800 hover:bg-gray-100">
                  {a.label}
                </Link>
              </PopoverClose>
            ))}
          </PopoverContent>
        </Popover>
      </div>

      {overview?.error && (
        <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          Could not load the overview ({overview.error}).
        </p>
      )}

      <StatStrip
        items={[
          { label: 'Sales orders', value: count(metrics?.totalOrders), note: `${count(metrics?.customers)} customers`, href: '/sales/orders' },
          { label: 'Invoices', value: count(metrics?.totalInvoices), note: `${count(metrics?.openTickets)} open tickets`, href: '/finance/invoices' },
          { label: 'Active work orders', value: count(metrics?.production), note: `${count(metrics?.employees)} employees`, href: '/production/work-orders' },
          { label: 'Items in the item master', value: count(metrics?.inventoryItems), href: '/inventory/stock' },
        ]}
      />

      <div className="grid grid-cols-1 gap-2 lg:grid-cols-3">
        <ProductionPanel data={overview?.productionPanel ?? null} loading={loading} />
        <ActivityFeed items={overview?.activity ?? []} loading={loading} />
      </div>

      <section className="rounded-lg border border-gray-200 bg-white">
        <div className="flex items-center justify-between border-b border-gray-200 px-3 py-2">
          <h2 className="text-sm font-semibold text-gray-900">Modules</h2>
          <div className="flex gap-1">
            {(Object.keys(MODULE_GROUPS) as Array<keyof typeof MODULE_GROUPS>).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setModuleGroup(tab)}
                aria-pressed={tab === moduleGroup}
                className={`rounded px-2 py-1 text-xs ${
                  tab === moduleGroup ? 'bg-primary-50 font-medium text-primary-800' : 'text-gray-600 hover:bg-gray-100'
                }`}
              >
                {tab}
              </button>
            ))}
          </div>
        </div>
        <div className="grid grid-cols-1 gap-px bg-gray-200 sm:grid-cols-2 lg:grid-cols-3">
          {visibleModules.map((m) => (
            <ModuleLink key={m.id} {...m} stats={overview?.modules?.[m.id] ?? null} />
          ))}
        </div>
      </section>
    </div>
  );
}
