'use client';

import { Button, buttonVariants } from '@/components/ui/button';
import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { Building2, Users, User, Star, Mail, Phone, MapPin, Award, TrendingUp, Shield, AlertCircle } from 'lucide-react';
import { crmService, asArray } from '@/services/crm.service';
import CrmDataState from './CrmDataState';
import { compactMoney, sharedCurrency } from '@/lib/currency';

export interface Contact {
  id: string;
  name: string;
  title: string;
  email: string;
  phone: string;
  role: 'champion' | 'influencer' | 'blocker' | 'decision-maker' | 'user';
  department: string;
  isPrimary: boolean;
}

export interface Account {
  id: string;
  name: string;
  industry: string;
  revenue: number;
  employees: number;
  status: 'active' | 'inactive' | 'prospect';
  healthScore: number;
  tier: 'strategic' | 'key' | 'standard';
  address: string;
  website: string;
  contacts: Contact[];
  totalDeals: number;
  dealValue: number;
  lastActivity: string; currency?: string;
}

const roleColors = {
  'champion': 'bg-green-100 text-green-700 border-green-300',
  'influencer': 'bg-blue-100 text-blue-700 border-blue-300',
  'blocker': 'bg-red-100 text-red-700 border-red-300',
  'decision-maker': 'bg-purple-100 text-purple-700 border-purple-300',
  'user': 'bg-gray-100 text-gray-700 border-gray-300'
};

const tierColors = {
  strategic: 'bg-purple-100 text-purple-700 border-purple-300',
  key: 'bg-blue-100 text-blue-700 border-blue-300',
  standard: 'bg-gray-100 text-gray-700 border-gray-300'
};

export default function AccountContactManagement() {
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [selectedAccount, setSelectedAccount] = useState<Account | null>(null);
  const [viewMode, setViewMode] = useState<'hierarchy' | 'contacts'>('hierarchy');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const res = await crmService.customers.getAll();
        const rows = asArray<any>(res);
        const mapped: Account[] = rows.map((c: any) => ({
          id: String(c.id ?? ''),
          name: c.name ?? c.customerName ?? c.companyName ?? '',
          industry: c.industry ?? '',
          revenue: Number(c.revenue ?? c.annualRevenue ?? 0),
          employees: Number(c.employees ?? c.employeeCount ?? 0),
          status: (c.status ?? 'active') as Account['status'],
          healthScore: Number(c.healthScore ?? 0),
          tier: (c.tier ?? 'standard') as Account['tier'],
          address: c.address ?? c.billingAddress ?? '',
          website: c.website ?? '',
          contacts: Array.isArray(c.contacts)
            ? (c.contacts ?? []).map((ct: any) => ({
                id: String(ct.id ?? ''),
                name: ct.name ?? `${ct.firstName ?? ''} ${ct.lastName ?? ''}`.trim(),
                title: ct.title ?? ct.position ?? '',
                email: ct.email ?? '',
                phone: ct.phone ?? '',
                role: (ct.role ?? 'user') as Contact['role'],
                department: ct.department ?? '',
                isPrimary: Boolean(ct.isPrimary),
              }))
            : [],
          totalDeals: Number(c.totalDeals ?? 0),
          dealValue: Number(c.dealValue ?? 0),
          lastActivity: c.lastActivity ?? c.updatedAt ?? '', currency: c.currency,
        }));
        if (mounted) { setAccounts(mapped); setError(null); }
      } catch (e) {
        if (mounted) { setAccounts([]); setError(e instanceof Error ? e.message : 'Failed to load accounts'); }
      } finally {
        if (mounted) setLoading(false);
      }
    })();
    return () => { mounted = false; };
  }, []);

  const stats = {
    totalAccounts: accounts.length,
    strategicAccounts: accounts.filter(a => a.tier === 'strategic').length,
    avgHealthScore: accounts.length ? Math.round(accounts.reduce((sum, a) => sum + (Number(a.healthScore) || 0), 0) / (accounts.length || 1)) : 0,
    totalContacts: accounts.reduce((sum, a) => sum + (a.contacts?.length ?? 0), 0),
    totalDealValue: accounts.reduce((sum, a) => sum + (Number(a.dealValue) || 0), 0),
    activeAccounts: accounts.filter(a => a.status === 'active').length
  };

  return (
    <div className="space-y-2">
      {/* Header */}
      <div>
        <h1 className="text-xl font-semibold text-gray-900">
          Account & Contact Management
        </h1>
        <p className="text-gray-600 mt-1">Hierarchical account relationships with decision-maker mapping and buying committee tracking</p>
      </div>

      <CrmDataState
        loading={loading}
        error={error}
        empty={!loading && !error && accounts.length === 0}
        loadingText="Loading accounts…"
        emptyText="No accounts found."
      />

      {/* Statistics */}
      <div className="grid grid-cols-1 md:grid-cols-6 gap-2">
        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Total Accounts</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{stats.totalAccounts}</p>
            </div>
            <Building2 className="h-4 w-4 text-gray-400" />
          </div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Strategic</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{stats.strategicAccounts}</p>
            </div>
            <Star className="h-4 w-4 text-gray-400" />
          </div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Health Score</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{stats.avgHealthScore}</p>
            </div>
            <TrendingUp className="h-4 w-4 text-gray-400" />
          </div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Total Contacts</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{stats.totalContacts}</p>
            </div>
            <Users className="h-4 w-4 text-gray-400" />
          </div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Deal Value</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{compactMoney(Number(stats.totalDealValue) || 0, sharedCurrency(accounts))}</p>
            </div>
            <Award className="h-4 w-4 text-gray-400" />
          </div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Active</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{stats.activeAccounts}</p>
            </div>
            <Shield className="h-4 w-4 text-gray-400" />
          </div>
        </div>
      </div>

      {/* View Mode Toggle */}
      <div className="bg-white rounded-lg border border-gray-200 p-3">
        <div className="flex items-center space-x-2">
          <button
            onClick={() => setViewMode('hierarchy')}
            className={`px-4 py-2 rounded-lg font-medium transition-colors ${
              viewMode === 'hierarchy'
                ? 'bg-indigo-600 text-white'
                : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
            }`}
          >
            Account Hierarchy
          </button>
          <button
            onClick={() => setViewMode('contacts')}
            className={`px-4 py-2 rounded-lg font-medium transition-colors ${
              viewMode === 'contacts'
                ? 'bg-indigo-600 text-white'
                : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
            }`}
          >
            Decision-Maker Map
          </button>
        </div>
      </div>

      {/* Accounts List */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
        {accounts.map((account) => (
          <div
            key={account.id}
            className="bg-white rounded-lg border border-gray-200 p-3 cursor-pointer"
            onClick={() => setSelectedAccount(account)}
          >
            {/* Account Header */}
            <div className="flex items-start justify-between mb-2">
              <div className="flex items-start space-x-3">
                <div className="flex-shrink-0 text-gray-400">
                  <Building2 className="h-4 w-4" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-gray-900">{account.name}</h3>
                  <p className="text-sm text-gray-500">{account.industry}</p>
                </div>
              </div>
              <span className={`px-1.5 py-0.5 text-xs font-semibold rounded border capitalize ${tierColors[account.tier]}`}>
                {account.tier}
              </span>
            </div>

            {viewMode === 'hierarchy' && (
            <div className="grid grid-cols-2 gap-2 mb-2">
              <div className="bg-gray-50 rounded-lg p-3">
                <p className="text-xs text-gray-500 mb-1">Revenue</p>
                <p className="text-sm font-semibold text-gray-900">{compactMoney(Number(account.revenue) || 0, account.currency)}</p>
              </div>
              <div className="bg-gray-50 rounded-lg p-3">
                <p className="text-xs text-gray-500 mb-1">Employees</p>
                <p className="text-sm font-semibold text-gray-900">{(account.employees ?? 0).toLocaleString()}</p>
              </div>
              <div className="bg-gray-50 rounded-lg p-3">
                <p className="text-xs text-gray-500 mb-1">Deal Value</p>
                <p className="text-sm font-semibold text-indigo-600">{compactMoney(Number(account.dealValue) || 0, account.currency)}</p>
              </div>
              <div className="bg-gray-50 rounded-lg p-3">
                <p className="text-xs text-gray-500 mb-1">Health Score</p>
                <div className="flex items-center space-x-2">
                  <div className="flex-1 bg-gray-200 rounded-full h-2">
                    <div
                      className={`h-2 rounded-full ${
                        account.healthScore >= 80 ? 'bg-green-500' :
                        account.healthScore >= 60 ? 'bg-yellow-500' : 'bg-red-500'
                      }`}
                      style={{ width: `${account.healthScore}%` }}
                    ></div>
                  </div>
                  <span className="text-sm font-semibold text-gray-900">{account.healthScore}</span>
                </div>
              </div>
            </div>
            )}

            {/* Contacts Preview */}
            <div className="border-t border-gray-200 pt-3">
              <p className="text-xs font-medium text-gray-500 mb-2 capitalize">Key Contacts ({(account.contacts ?? []).length})</p>
              <div className="space-y-2">
                {(account.contacts ?? []).slice(0, viewMode === 'contacts' ? undefined : 2).map((contact) => (
                  <div key={contact.id} className="flex items-center justify-between text-sm">
                    <div className="flex items-center space-x-2">
                      <User className="h-4 w-4 text-gray-400" />
                      <span className="text-gray-900">{contact.name}</span>
                      {contact.isPrimary && <Star className="h-3 w-3 text-yellow-500 fill-yellow-500" />}
                    </div>
                    <span className={`px-1.5 py-0.5 text-xs font-medium rounded border ${roleColors[contact.role]}`}>
                      {(contact.role ?? '').replace('-', ' ')}
                    </span>
                  </div>
                ))}
                {viewMode === 'hierarchy' && (account.contacts ?? []).length > 2 && (
                  <p className="text-xs text-gray-500">+{(account.contacts ?? []).length - 2} more contacts</p>
                )}
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Selected Account Detail Modal */}
      {selectedAccount && (
        <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
          <div className="bg-white rounded-lg w-full max-w-5xl max-h-[90vh] overflow-y-auto">
            <div className="p-3 border-b border-gray-200 bg-white">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-semibold text-gray-900">{selectedAccount.name}</h3>
                  <p className="text-gray-600">{selectedAccount.industry} • {(selectedAccount.employees ?? 0).toLocaleString()} employees</p>
                </div>
                <button
                  onClick={() => setSelectedAccount(null)}
                  className="text-gray-400 hover:text-gray-600"
                >
                  ✕
                </button>
              </div>
            </div>

            <div className="p-3">
              {/* Account Information */}
              <div className="mb-2">
                <h4 className="text-sm font-semibold text-gray-900 mb-2">Account Information</h4>
                <div className="grid grid-cols-2 gap-2">
                  <div className="flex items-start space-x-3">
                    <MapPin className="h-4 w-4 text-gray-400 mt-0.5" />
                    <div>
                      <p className="text-xs text-gray-500">Address</p>
                      <p className="text-sm text-gray-900">{selectedAccount.address}</p>
                    </div>
                  </div>
                  <div className="flex items-start space-x-3">
                    <Mail className="h-4 w-4 text-gray-400 mt-0.5" />
                    <div>
                      <p className="text-xs text-gray-500">Website</p>
                      <a href={`https://${selectedAccount.website}`} className="text-sm text-indigo-600 hover:underline">{selectedAccount.website}</a>
                    </div>
                  </div>
                </div>
              </div>

              {/* Buying Committee / Decision-Maker Map */}
              <div>
                <h4 className="text-sm font-semibold text-gray-900 mb-2 flex items-center">
                  <Users className="h-4 w-4 text-indigo-600 mr-2" />
                  Buying Committee & Decision-Maker Map
                </h4>
                <div className="space-y-2">
                  {(selectedAccount.contacts ?? []).map((contact) => (
                    <div key={contact.id} className="bg-gray-50 rounded-lg p-3 border border-gray-200">
                      <div className="flex items-start justify-between mb-2">
                        <div className="flex items-start space-x-3">
                          <div className="flex-shrink-0 text-gray-400">
                            <User className="h-4 w-4" />
                          </div>
                          <div>
                            <div className="flex items-center space-x-2">
                              <span className="font-semibold text-gray-900">{contact.name}</span>
                              {contact.isPrimary && <Star className="h-4 w-4 text-yellow-500 fill-yellow-500" />}
                            </div>
                            <p className="text-sm text-gray-600">{contact.title}</p>
                            <p className="text-xs text-gray-500">{contact.department}</p>
                          </div>
                        </div>
                        <span className={`px-1.5 py-0.5 text-xs font-semibold rounded border capitalize ${roleColors[contact.role]}`}>
                          {(contact.role ?? '').replace('-', ' ')}
                        </span>
                      </div>
                      <div className="grid grid-cols-2 gap-2 text-sm">
                        <div className="flex items-center space-x-2">
                          <Mail className="h-4 w-4 text-gray-400" />
                          <a href={`mailto:${contact.email}`} className="text-indigo-600 hover:underline">{contact.email}</a>
                        </div>
                        <div className="flex items-center space-x-2">
                          <Phone className="h-4 w-4 text-gray-400" />
                          <a href={`tel:${contact.phone}`} className="text-indigo-600 hover:underline">{contact.phone}</a>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Actions */}
              <div className="flex items-center justify-end space-x-3 mt-3 pt-3 border-t border-gray-200">
                <Button
                  variant="outline"
                  onClick={() => setSelectedAccount(null)}
                >
                  Close
                </Button>
                <Link
                  href={`/crm/customers/view/${selectedAccount.id}`}
                  className={buttonVariants()}
                >
                  View Full Account
                </Link>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Information Panel */}
      <div className="bg-indigo-50 border border-indigo-200 rounded-lg p-3">
        <div className="flex items-start space-x-3">
          <AlertCircle className="h-4 w-4 text-indigo-600 mt-0.5" />
          <div>
            <h4 className="font-semibold text-indigo-900 mb-1">Strategic Account Planning</h4>
            <p className="text-sm text-indigo-800">
              Account hierarchies show parent-child relationships, while the decision-maker map identifies champions, influencers, and blockers
              within the buying committee. Health scores are calculated from engagement, deal velocity, and customer satisfaction metrics.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
