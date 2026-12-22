'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import {
  dashboardOverviewService,
  formatCount,
  timeAgo,
  type DashboardOverviewResponse,
} from '@/services/dashboard-overview.service';
import { userNotificationService, type UserNotification } from '@/services/notification.service';
import { useAuth } from '@/context/AuthContext';
import {
  Users,
  ShoppingCart,
  Package,
  Factory,
  DollarSign,
  UserCog,
  ShoppingBag,
  Calculator,
  Workflow,
  BarChart3,
  Truck,
  Headphones,
  Settings,
  Search,
  Bell,
  User,
  Menu,
} from 'lucide-react';

// Module definitions
const modules = [
  {
    id: 'crm',
    name: 'CRM',
    description: 'Customer Relationship Management',
    icon: Users,
    href: '/crm',
    color: 'bg-blue-500',
  },
  {
    id: 'sales',
    name: 'Sales',
    description: 'Sales Order Management',
    icon: ShoppingCart,
    href: '/sales',
    color: 'bg-green-500',
  },
  {
    id: 'estimation',
    name: 'Estimation',
    description: 'Cost Estimation & Quotations',
    icon: Calculator,
    href: '/estimation',
    color: 'bg-purple-500',
  },
  {
    id: 'inventory',
    name: 'Inventory',
    description: 'Warehouse & Stock Management',
    icon: Package,
    href: '/inventory',
    color: 'bg-orange-500',
  },
  {
    id: 'production',
    name: 'Production',
    description: 'Production Planning & Control',
    icon: Factory,
    href: '/production',
    color: 'bg-red-500',
  },
  {
    id: 'procurement',
    name: 'Procurement',
    description: 'Purchase Order Management',
    icon: ShoppingBag,
    href: '/procurement',
    color: 'bg-indigo-500',
  },
  {
    id: 'finance',
    name: 'Finance',
    description: 'Financial Accounting',
    icon: DollarSign,
    href: '/finance',
    color: 'bg-yellow-500',
  },
  {
    id: 'hr',
    name: 'HR',
    description: 'Human Resource Management',
    icon: UserCog,
    href: '/hr',
    color: 'bg-pink-500',
  },
  {
    id: 'workflow',
    name: 'Workflow',
    description: 'Workflow Automation',
    icon: Workflow,
    href: '/workflow',
    color: 'bg-cyan-500',
  },
  {
    id: 'reports',
    name: 'Reports',
    description: 'Report Generation & Analytics',
    icon: BarChart3,
    href: '/reports',
    color: 'bg-teal-500',
  },
  {
    id: 'logistics',
    name: 'Logistics',
    description: 'Logistics & Transportation',
    icon: Truck,
    href: '/logistics',
    color: 'bg-lime-500',
  },
  {
    id: 'support',
    name: 'Support',
    description: 'Customer Support & Incidents',
    icon: Headphones,
    href: '/support',
    color: 'bg-rose-500',
  },
  {
    id: 'it-admin',
    name: 'IT Admin',
    description: 'System Administration',
    icon: Settings,
    href: '/it-admin',
    color: 'bg-gray-500',
  },
];


/** Modules shown under each category tab ('all' shows everything). */
const CATEGORY_MODULES: Record<string, string[]> = {
  operations: ['crm', 'sales', 'estimation', 'inventory', 'production', 'procurement', 'logistics', 'support'],
  finance: ['finance', 'estimation', 'sales', 'reports'],
  admin: ['hr', 'workflow', 'reports', 'it-admin'],
};

export default function DashboardPage() {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [showNotifications, setShowNotifications] = useState(false);
  const [showUserMenu, setShowUserMenu] = useState(false);
  const [overview, setOverview] = useState<(DashboardOverviewResponse & { error?: string }) | null>(null);
  const [metricsLoading, setMetricsLoading] = useState(true);
  const metrics = overview?.metrics ?? null;
  const { user, logout } = useAuth();
  const [notifications, setNotifications] = useState<UserNotification[] | null>(null);
  const [unreadCount, setUnreadCount] = useState(0);

  useEffect(() => {
    if (!user?.id) return;
    userNotificationService
      .getUnreadCount(user.id)
      .then((n) => setUnreadCount(Number(n) || 0))
      .catch(() => setUnreadCount(0));
  }, [user?.id]);

  useEffect(() => {
    let active = true;
    dashboardOverviewService
      .getOverview()
      .then((res) => {
        if (active) setOverview(res);
      })
      .finally(() => {
        if (active) setMetricsLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const filteredModules = modules.filter((module) => {
    const matchesSearch = (module.name ?? '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      (module.description ?? '').toLowerCase().includes(searchQuery.toLowerCase());
    const group = CATEGORY_MODULES[selectedCategory];
    return matchesSearch && (!group || group.includes(module.id));
  });

  const categories = [
    { id: 'all', name: 'All Modules' },
    { id: 'operations', name: 'Operations' },
    { id: 'finance', name: 'Finance & Accounting' },
    { id: 'admin', name: 'Administration' },
  ];

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <header className="bg-gradient-to-r from-white via-white to-brand-blue/5 border-b border-gray-100 sticky top-0 z-50">
        <div className=" px-3">
          <div className="flex justify-between items-center h-16">
            {/* Logo and Title */}
            <div className="flex items-center">
              <div className="flex items-center overflow-hidden h-16 w-20">
                <div className="relative w-12 h-12 transform scale-[2] origin-left">
                  <Image
                    src="/optiforge-logo.png"
                    alt="OptiForge Icon"
                    fill
                    className="object-contain"
                  />
                </div>
              </div>
            </div>

            {/* Search Bar */}
            <div className="flex-1 max-w-2xl mx-8">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-5 w-5 text-gray-400" />
                <input
                  type="text"
                  placeholder="Search modules..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                />
              </div>
            </div>

            {/* User Actions */}
            <div className="flex items-center space-x-4">
              <div className="relative">
                <button
                  onClick={() => {
                    const open = !showNotifications;
                    setShowNotifications(open);
                    if (open && user?.id) {
                      setNotifications(null);
                      userNotificationService
                        .getForUser(user.id, 1, 5)
                        .then((res) => setNotifications(res?.notifications ?? []))
                        .catch(() => setNotifications([]));
                    }
                  }}
                  className="relative inline-flex items-center gap-1.5 px-3 py-2 border border-gray-300 rounded-lg hover:bg-gray-50 text-sm"
                >
                  <Bell className="h-5 w-5 text-gray-600" />
                  <span className="text-gray-700">Notifications</span>
                  {unreadCount > 0 && (
                    <span className="absolute -top-1.5 -right-1.5 min-w-[1.1rem] h-[1.1rem] px-1 rounded-full bg-red-500 text-white text-[10px] leading-[1.1rem] text-center">
                      {unreadCount > 99 ? '99+' : unreadCount}
                    </span>
                  )}
                </button>

                {/* Notifications Dropdown */}
                {showNotifications && (
                  <div className="absolute right-0 mt-2 w-80 bg-white rounded-lg shadow-lg border border-gray-200 z-50">
                    <div className="p-4 border-b border-gray-200">
                      <h3 className="font-semibold text-gray-900">Notifications</h3>
                    </div>
                    <div className="max-h-96 overflow-y-auto">
                      {notifications === null && <p className="p-4 text-sm text-gray-500">Loading…</p>}
                      {notifications?.length === 0 && <p className="p-4 text-sm text-gray-500">No notifications.</p>}
                      {notifications?.map((n) => {
                        const body = (
                          <div className="flex items-start gap-3">
                            <div className={`w-2 h-2 rounded-full mt-2 ${n.isRead ? 'bg-gray-300' : n.priority === 'urgent' ? 'bg-red-500' : n.priority === 'warning' ? 'bg-yellow-500' : 'bg-blue-500'}`}></div>
                            <div className="flex-1">
                              <p className="text-sm font-medium text-gray-900">{n.title}</p>
                              <p className="text-xs text-gray-600 mt-1">{n.message}</p>
                              <p className="text-xs text-gray-400 mt-1">{timeAgo(n.createdAt)}</p>
                            </div>
                          </div>
                        );
                        return n.actionUrl ? (
                          <Link key={n.id} href={n.actionUrl} className="block p-4 hover:bg-gray-50 border-b border-gray-100">{body}</Link>
                        ) : (
                          <div key={n.id} className="p-4 border-b border-gray-100">{body}</div>
                        );
                      })}
                    </div>
                    <div className="p-3 border-t border-gray-200 text-center">
                      <Link href="/notifications" className="text-sm text-blue-600 hover:text-blue-700 font-medium">
                        View all notifications
                      </Link>
                    </div>
                  </div>
                )}
              </div>

              <div className="relative">
                <button
                  onClick={() => setShowUserMenu(!showUserMenu)}
                  className="flex items-center space-x-2 p-2 text-gray-700 hover:text-gray-900"
                >
                  <User className="h-6 w-6" />
                  <span className="hidden md:block">{user?.fullName || user?.username || 'Account'}</span>
                </button>

                {/* User Menu Dropdown */}
                {showUserMenu && (
                  <div className="absolute right-0 mt-2 w-48 bg-white rounded-lg shadow-lg border border-gray-200 z-50">
                    <div className="p-2">
                      <Link
                        href="/profile"
                        className="block px-4 py-2 text-sm text-gray-700 hover:bg-gray-100 rounded"
                      >
                        Profile
                      </Link>
                      <Link
                        href="/settings"
                        className="block px-4 py-2 text-sm text-gray-700 hover:bg-gray-100 rounded"
                      >
                        Settings
                      </Link>
                      <Link
                        href="/notifications/preferences"
                        className="block px-4 py-2 text-sm text-gray-700 hover:bg-gray-100 rounded"
                      >
                        Preferences
                      </Link>
                      <div className="border-t border-gray-200 my-1"></div>
                      <button
                        onClick={() => logout()}
                        className="w-full text-left px-4 py-2 text-sm text-red-600 hover:bg-red-50 rounded"
                      >
                        Logout
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className=" px-3 py-8">
        {/* Welcome Section */}
        <div className="mb-8">
          <h2 className="text-3xl font-bold text-gray-900 mb-2">
            Welcome to OptiForge ERP
          </h2>
          <p className="text-gray-600">
            Select a module below to get started. Manage your entire manufacturing operations from one place.
          </p>
        </div>

        {overview?.error && (
          <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
            Could not load the overview ({overview.error}).
          </div>
        )}

        {/* Quick Stats */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3 mb-8">
          <div className="bg-white rounded-lg shadow p-3">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-gray-600">Total Orders</p>
                <p className="text-2xl font-bold text-gray-900">
                  {metricsLoading ? '—' : formatCount(metrics?.totalOrders)}
                </p>
              </div>
              <div className="h-12 w-12 bg-blue-100 rounded-lg flex items-center justify-center">
                <ShoppingCart className="h-6 w-6 text-blue-600" />
              </div>
            </div>
            <p className="text-xs text-gray-500 mt-2">
              {metricsLoading ? 'Loading…' : `${formatCount(metrics?.customers)} customers`}
            </p>
          </div>

          <div className="bg-white rounded-lg shadow p-3">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-gray-600">Invoices</p>
                <p className="text-2xl font-bold text-gray-900">
                  {metricsLoading ? '—' : formatCount(metrics?.totalInvoices)}
                </p>
              </div>
              <div className="h-12 w-12 bg-green-100 rounded-lg flex items-center justify-center">
                <DollarSign className="h-6 w-6 text-green-600" />
              </div>
            </div>
            <p className="text-xs text-gray-500 mt-2">
              {metricsLoading ? 'Loading…' : `${formatCount(metrics?.openTickets)} open tickets`}
            </p>
          </div>

          <div className="bg-white rounded-lg shadow p-3">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-gray-600">Active Work Orders</p>
                <p className="text-2xl font-bold text-gray-900">
                  {metricsLoading ? '—' : formatCount(metrics?.production)}
                </p>
              </div>
              <div className="h-12 w-12 bg-orange-100 rounded-lg flex items-center justify-center">
                <Factory className="h-6 w-6 text-orange-600" />
              </div>
            </div>
            <p className="text-xs text-gray-500 mt-2">
              {metricsLoading ? 'Loading…' : `${formatCount(metrics?.employees)} employees`}
            </p>
          </div>

          <div className="bg-white rounded-lg shadow p-3">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-gray-600">Inventory Items</p>
                <p className="text-2xl font-bold text-gray-900">
                  {metricsLoading ? '—' : formatCount(metrics?.inventoryItems)}
                </p>
              </div>
              <div className="h-12 w-12 bg-purple-100 rounded-lg flex items-center justify-center">
                <Package className="h-6 w-6 text-purple-600" />
              </div>
            </div>
            <p className="text-xs text-gray-500 mt-2">
              {metricsLoading ? 'Loading…' : 'Items in the item master'}
            </p>
          </div>
        </div>

        {/* Filter Tabs */}
        <div className="mb-3">
          <div className="border-b border-gray-200">
            <nav className="-mb-px flex space-x-8">
              {categories.map((category) => (
                <button
                  key={category.id}
                  onClick={() => setSelectedCategory(category.id)}
                  className={`${selectedCategory === category.id
                    ? 'border-blue-500 text-blue-600'
                    : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                    } whitespace-nowrap py-4 px-1 border-b-2 font-medium text-sm`}
                >
                  {category.name}
                </button>
              ))}
            </nav>
          </div>
        </div>

        {/* Module Cards Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
          {filteredModules.map((module) => {
            const Icon = module.icon;
            return (
              <Link
                key={module.id}
                href={module.href}
                className="group bg-white rounded-lg shadow hover:shadow-xl transition-all duration-200 overflow-hidden border border-gray-200 hover:border-blue-300"
              >
                <div className="p-6">
                  {/* Icon */}
                  <div className={`${module.color} w-12 h-12 rounded-lg flex items-center justify-center mb-2 group-hover:scale-110 transition-transform duration-200`}>
                    <Icon className="h-6 w-6 text-white" />
                  </div>

                  {/* Module Name */}
                  <h3 className="text-lg font-semibold text-gray-900 mb-2 group-hover:text-blue-600">
                    {module.name}
                  </h3>

                  {/* Description */}
                  <p className="text-sm text-gray-600 mb-2">
                    {module.description}
                  </p>

                  {/* Stats */}
                  <div className="flex items-center justify-between pt-4 border-t border-gray-100">
                    <div className="flex items-center space-x-4">
                      <div>
                        <p className="text-xs text-gray-500 capitalize">{overview?.modules?.[module.id]?.unit ?? 'Total'}</p>
                        <p className="text-sm font-semibold text-gray-900">{metricsLoading ? '—' : formatCount(overview?.modules?.[module.id]?.total)}</p>
                      </div>
                      <div>
                        <p className="text-xs text-gray-500">New ({overview?.newWindowDays ?? 7}d)</p>
                        <p className="text-sm font-semibold text-blue-600">{metricsLoading ? '—' : `+${formatCount(overview?.modules?.[module.id]?.new)}`}</p>
                      </div>
                    </div>
                    <div className="text-blue-600 opacity-0 group-hover:opacity-100 transition-opacity">
                      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                      </svg>
                    </div>
                  </div>
                </div>

                {/* Hover Effect Bar */}
                <div className={`h-1 ${module.color} transform scale-x-0 group-hover:scale-x-100 transition-transform duration-200`}></div>
              </Link>
            );
          })}
        </div>

        {/* Empty State */}
        {filteredModules.length === 0 && (
          <div className="text-center py-12">
            <Search className="h-12 w-12 text-gray-400 mb-2" />
            <h3 className="text-lg font-medium text-gray-900 mb-2">No modules found</h3>
            <p className="text-gray-600">Try adjusting your search query</p>
          </div>
        )}
      </main>

      {/* Footer */}
      <footer className="bg-white border-t border-gray-200 mt-12">
        <div className=" px-3 py-2">
          <div className="flex justify-between items-center">
            <div>
              <p className="text-sm font-semibold text-gray-700 mb-1">
                OptiForge - Solution to manufacturers
              </p>
              <p className="text-xs text-gray-500">
                Powered by KreupAI Technologies LLC
              </p>
            </div>
            <div className="flex space-x-6">
              <Link href="/help" className="text-sm text-gray-500 hover:text-gray-900">Help</Link>
              <Link href="/documentation" className="text-sm text-gray-500 hover:text-gray-900">Documentation</Link>
              <Link href="/support/incidents" className="text-sm text-gray-500 hover:text-gray-900">Support</Link>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
