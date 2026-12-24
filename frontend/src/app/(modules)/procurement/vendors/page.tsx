'use client';

import { buttonVariants } from '@/components/ui/button';
import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import {
  Building2,
  Plus,
  Search,
  Filter,
  Star,
  Phone,
  Mail,
  MoreVertical,
  FileText,
  Banknote,
  AlertCircle,
} from 'lucide-react';
import { vendorService } from '@/services/VendorService';
import { currencySign } from '@/lib/currency';

interface Vendor {
  id: string;
  code: string;
  name: string;
  category: string;
  contactPerson: string;
  email: string;
  phone: string;
  rating: number;
  status: string;
  balance: number; currency?: string;
}

// Map the categorical rating labels used by the backend to a 0-5 numeric score.
const RATING_SCORE: Record<string, number> = {
  Excellent: 5,
  Good: 4,
  Fair: 3,
  Poor: 2,
  'No Rating': 0,
};

// Defensive transform from the raw API/ORM vendor shape to the page's Vendor model.
function mapVendor(raw: any): Vendor {
  // The procurement API sends snake_case statuses (active, on_hold, documentation_pending, ...).
  const normalizedStatus = String(raw?.status ?? 'inactive')
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
  const rating =
    Number(raw?.rating) > 0
      ? Number(raw.rating)
      : raw?.averageRating != null
        ? Number(raw.averageRating)
        : RATING_SCORE[raw?.overallRating as string] ?? 0;
  return {
    id: String(raw?.id ?? ''),
    code: raw?.vendorCode ?? raw?.code ?? '',
    name: raw?.tradeName || raw?.legalName || raw?.vendorName || raw?.name || '',
    category: raw?.category ?? (Array.isArray(raw?.categories) ? String(raw.categories[0] ?? '') : ''),
    contactPerson: raw?.contactPerson ?? '',
    email: raw?.email ?? '',
    phone: raw?.phone ?? '',
    rating: Number(rating ?? 0),
    status: normalizedStatus,
    balance: Number(raw?.outstandingPayables ?? raw?.balance ?? 0), currency: raw?.currency,
  };
}

export default function VendorManagementPage() {
  const [searchTerm, setSearchTerm] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [vendors, setVendors] = useState<Vendor[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setIsLoading(true);
      setLoadError(null);
      try {
        const response = (await vendorService.getVendors()) as any;
        const raw: any[] = Array.isArray(response?.data)
          ? response.data
          : Array.isArray(response)
            ? response
            : [];
        const mapped = raw.map(mapVendor);
        if (!cancelled) setVendors(mapped);
      } catch (err) {
        if (!cancelled) {
          setLoadError(err instanceof Error ? err.message : 'Failed to load vendors');
          setVendors([]);
        }
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    };
    load();
    return () => {
      cancelled = true;
    };
  }, []);

  const categories = Array.from(new Set(vendors.map((v) => v.category).filter(Boolean))).sort();

  const filteredVendors = vendors.filter(vendor => {
    const matchesSearch = (vendor.name ?? '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      (vendor.code ?? '').toLowerCase().includes(searchTerm.toLowerCase());
    const matchesCategory = categoryFilter === 'all' || vendor.category === categoryFilter;
    return matchesSearch && matchesCategory;
  });

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'Active':
      case 'Onboarded': return 'bg-green-50 text-green-700';
      case 'On Hold':
      case 'Suspended': return 'bg-yellow-50 text-yellow-700';
      case 'Prospective':
      case 'Documentation Pending': return 'bg-blue-50 text-blue-700';
      case 'Inactive': return 'bg-gray-500/20 text-gray-600';
      case 'Blacklisted': return 'bg-red-50 text-red-700';
      default: return 'bg-gray-500/20 text-gray-600';
    }
  };

  return (
    <div className="p-3 bg-white">
      <div className="w-full space-y-3">

        {/* Header */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-2">
          <div>
            <h1 className="text-xl font-semibold text-gray-900 flex items-center gap-3">
              Vendor Management
            </h1>
            <p className="text-gray-600 mt-1">Manage suppliers, track performance, and handle procurements.</p>
          </div>
          <Link
            href="/procurement/vendors/add"
            className={buttonVariants()}
          >
            <Plus />
            Add Vendor
          </Link>
        </div>

        {/* Filters */}
        <div className="bg-white rounded-lg p-3 border border-gray-200 flex flex-wrap gap-2 items-center">
          <div className="flex-1 min-w-[300px] relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-600 w-4 h-4" />
            <input
              type="text"
              placeholder="Search vendor name or code..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="h-8 w-full pl-8 placeholder-gray-400 rounded border border-gray-300 px-2 text-sm"
            />
          </div>
          <div className="flex items-center gap-2">
            <Filter className="w-4 h-4 text-gray-600" />
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="h-8 rounded border border-gray-300 px-2 text-sm"
            >
              <option value="all">All Categories</option>
              {categories.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </div>
        </div>

        {/* Load states */}
        {isLoading && (
          <div className="flex items-center gap-2 rounded-lg border border-orange-200 bg-orange-50 px-3 py-2 text-sm text-orange-700">
            <div className="h-4 w-4 animate-spin rounded-full border-2 border-orange-200 border-t-orange-400" />
            Loading vendors…
          </div>
        )}
        {loadError && !isLoading && (
          <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
            <AlertCircle className="h-4 w-4" />
            {loadError}
          </div>
        )}
        {!isLoading && !loadError && vendors.length === 0 && (
          <div className="rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm text-gray-600">
            No vendors found.
          </div>
        )}

        {/* Vendors Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2">
          {filteredVendors.map((vendor) => (
            <div key={vendor.id} className="bg-white rounded-lg border border-gray-200 overflow-hidden hover:border-orange-200 group">
              <div className="p-3">
                <div className="flex justify-between items-start mb-2">
                  <div className="flex items-center gap-2">
                    <div className="flex-shrink-0 text-gray-600">
                      <Building2 className="h-4 w-4" />
                    </div>
                    <div>
                      <Link href={`/procurement/vendors/view/${vendor.id}`}>
                      <h3 className="text-sm font-semibold text-gray-900 group-hover:text-orange-700 transition-colors">{vendor.name}</h3>
                    </Link>
                      <p className="text-sm text-gray-600">{vendor.code}</p>
                    </div>
                  </div>
                  <Link
                    href={`/procurement/vendors/view/${vendor.id}`}
                    title="Open vendor"
                    className="text-gray-600 hover:text-gray-900"
                  >
                    <MoreVertical className="w-4 h-4" />
                  </Link>
                </div>

                <div className="space-y-2 mb-2">
                  <div className="flex items-center gap-3 text-sm text-gray-700">
                    <Star className="w-4 h-4 text-yellow-700 fill-yellow-400" />
                    {vendor.rating} / 5.0 Rating
                  </div>
                  <div className="flex items-center gap-3 text-sm text-gray-700">
                    <Mail className="w-4 h-4 text-gray-500" />
                    {vendor.email}
                  </div>
                  <div className="flex items-center gap-3 text-sm text-gray-700">
                    <Phone className="w-4 h-4 text-gray-500" />
                    {vendor.phone}
                  </div>
                </div>

                <div className="flex items-center justify-between pt-3 border-t border-gray-200">
                  <span className={`px-1.5 py-0.5 rounded text-xs font-medium ${getStatusColor(vendor.status)}`}>
                    {vendor.status}
                  </span>
                  <div className="text-right">
                    <p className="text-xs text-gray-500">Outstanding</p>
                    <p className="text-sm font-semibold text-gray-900">{currencySign(vendor.currency)}{(vendor.balance ?? 0).toLocaleString('en-IN')}</p>
                  </div>
                </div>
              </div>
              <div className="bg-gray-50 px-3 py-2 border-t border-gray-200 flex justify-between items-center">
                <Link
                  href={`/procurement/vendors/view/${vendor.id}?tab=transactions`}
                  className="text-sm text-gray-600 hover:text-gray-900 flex items-center gap-2"
                >
                  <FileText className="w-4 h-4" />
                  Orders
                </Link>
                {/* Same vendor id in finance: one vendor master (GAP-23). */}
                <Link
                  href={`/finance/payments/add?type=made&vendorId=${encodeURIComponent(vendor.id)}`}
                  className="text-sm text-gray-600 hover:text-gray-900 flex items-center gap-2"
                >
                  <Banknote className="w-4 h-4" />
                  Pay
                </Link>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
