'use client';

import { cn } from '@/lib/utils';
import { Button, buttonVariants } from '@/components/ui/button';
import { percentOf } from '@/lib/date-text';
import { useState, useEffect } from 'react';
import { CreditCard, CheckCircle, AlertTriangle, XCircle, Banknote, AlertCircle } from 'lucide-react';
import Link from 'next/link';
import { HrSelfServiceService } from '@/services/hr-self-service.service';
import { CardControls } from '@/services/hr-card-controls.service';
import { EmptyState } from '@/components/ui/EmptyState';
import { compactMoney, currencySign } from '@/lib/currency';

interface Card {
  id: string;
  cardNumber: string;
  cardType: 'credit' | 'debit' | 'fuel';
  assignedTo: string;
  employeeCode: string;
  department: string;
  designation: string;
  issueDate: string;
  expiryDate: string;
  limit: number;
  spent: number;
  available: number;
  status: 'active' | 'blocked' | 'expired' | 'lost';
  cardProvider: string;
  lastUsedDate?: string;
}

export default function Page() {
  const [selectedType, setSelectedType] = useState('all');
  const [selectedStatus, setSelectedStatus] = useState('all');
  const [rows, setRows] = useState<Card[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [busyId, setBusyId] = useState<string | null>(null);

  const act = async (card: Card, fn: () => Promise<unknown>) => {
    setBusyId(card.id);
    try {
      await fn();
      setReloadKey((k) => k + 1);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'The action failed');
    } finally {
      setBusyId(null);
    }
  };
  const blockCard = (card: Card) => {
    const reason = window.prompt(`Why is card ${card.cardNumber} being blocked (lost, misuse, exit...)?`);
    if (reason?.trim()) act(card, () => CardControls.block(card.id, reason));
  };

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setIsLoading(true);
      setLoadError(null);
      try {
        const raw = await HrSelfServiceService.getCorporateCards();
        const mapped: Card[] = raw.map((r) => ({
          id: r.id,
          cardNumber: r.cardNumber ?? '',
          cardType: (r.cardType as Card['cardType']) ?? 'credit',
          assignedTo: r.cardholderName ?? '',
          employeeCode: r.employeeCode ?? '',
          department: r.department ?? '',
          designation: r.designation ?? '',
          issueDate: r.issueDate ?? '',
          expiryDate: r.expiryDate ?? '',
          limit: Number(r.creditLimit ?? 0),
          spent: Number(r.monthlySpend ?? 0),
          available: Number(r.availableLimit ?? 0),
          status: (r.status as Card['status']) ?? 'active',
          cardProvider: r.cardProvider ?? '',
          lastUsedDate: r.lastTransactionDate ?? undefined,
        }));
        if (!cancelled) setRows(mapped);
      } catch (err) {
        if (!cancelled) {
          setLoadError(err instanceof Error ? err.message : 'Failed to load cards');
          setRows([]);
        }
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  const filteredCards = rows.filter(c => {
    const matchesType = selectedType === 'all' || c.cardType === selectedType;
    const matchesStatus = selectedStatus === 'all' || c.status === selectedStatus;
    return matchesType && matchesStatus;
  });

  const stats = {
    total: rows.length,
    active: rows.filter(c => c.status === 'active').length,
    blocked: rows.filter(c => c.status === 'blocked').length,
    totalLimit: rows.reduce((sum, c) => sum + (Number(c.limit) || 0), 0),
    totalSpent: rows.reduce((sum, c) => sum + (Number(c.spent) || 0), 0)
  };

  const statusColors = {
    active: 'bg-green-100 text-green-700',
    blocked: 'bg-red-100 text-red-700',
    expired: 'bg-orange-100 text-orange-700',
    lost: 'bg-gray-100 text-gray-700'
  };

  const cardTypeColors = {
    credit: 'bg-blue-100 text-blue-700',
    debit: 'bg-purple-100 text-purple-700',
    fuel: 'bg-green-100 text-green-700'
  };

  const getUtilization = (spent: number, limit: number) => {
    return percentOf(spent, limit);
  };

  return (
    <div className="p-3">
      <div className="mb-2">
        <h1 className="text-xl font-semibold text-gray-900">Corporate Card Management</h1>
        <p className="text-sm text-gray-600 mt-1">Manage and monitor corporate cards</p>
      </div>

      {isLoading && (
        <div className="mb-2 flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-700">
          <div className="h-4 w-4 animate-spin rounded-full border-2 border-blue-300 border-t-blue-600" />
          Loading cards…
        </div>
      )}
      {loadError && !isLoading && (
        <div className="mb-2 flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          <AlertCircle className="h-4 w-4" />
          {loadError}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-5 gap-2 mb-2">
        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Total Cards</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{stats.total}</p>
            </div>
            <CreditCard className="h-4 w-4 text-gray-400" />
          </div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Active</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{stats.active}</p>
            </div>
            <CheckCircle className="h-4 w-4 text-gray-400" />
          </div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Blocked</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{stats.blocked}</p>
            </div>
            <XCircle className="h-4 w-4 text-gray-400" />
          </div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Total Limit</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{compactMoney(Number(stats.totalLimit) || 0)}</p>
            </div>
            <Banknote className="h-4 w-4 text-gray-400" />
          </div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Total Spent</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{compactMoney(Number(stats.totalSpent) || 0)}</p>
            </div>
            <AlertTriangle className="h-4 w-4 text-gray-400" />
          </div>
        </div>
      </div>

      <div className="bg-white rounded-lg border border-gray-200 p-3 mb-2">
        <div className="flex gap-2">
          <div className="flex gap-2">
            <span className="text-sm font-medium text-gray-700">Type:</span>
            {['all', 'credit', 'debit', 'fuel'].map(type => (
              <button
                key={type}
                onClick={() => setSelectedType(type)}
                className={`px-3 py-1 rounded-lg text-sm font-medium ${
                  selectedType === type
                    ? 'bg-blue-600 text-white'
                    : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                }`}
              >
                {type.charAt(0).toUpperCase() + type.slice(1)}
              </button>
            ))}
          </div>
          <div className="flex gap-2">
            <span className="text-sm font-medium text-gray-700">Status:</span>
            {['all', 'active', 'blocked', 'expired'].map(status => (
              <button
                key={status}
                onClick={() => setSelectedStatus(status)}
                className={`px-3 py-1 rounded-lg text-sm font-medium ${
                  selectedStatus === status
                    ? 'bg-blue-600 text-white'
                    : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                }`}
              >
                {status.charAt(0).toUpperCase() + status.slice(1)}
              </button>
            ))}
          </div>
        </div>
      </div>

      {filteredCards.length === 0 && !isLoading && (
        <EmptyState
          icon={CreditCard}
          title={rows.length === 0 ? 'No cards found' : 'No matching cards'}
          description={rows.length === 0 ? 'Corporate cards will appear here once issued.' : 'Try adjusting the type or status filters.'}
        />
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-2">
        {filteredCards.map(card => (
          <div key={card.id} className="bg-white rounded-lg border border-gray-200 p-3">
            <div className="flex items-start justify-between mb-2">
              <div className="flex-1">
                <div className="flex items-center gap-3 mb-2">
                  <CreditCard className="h-4 w-4 text-gray-400" />
                  <h3 className="text-sm font-semibold text-gray-900">{card.cardNumber}</h3>
                </div>
                <div className="flex gap-2 mb-2">
                  <span className={`px-2 py-1 text-xs font-semibold rounded ${statusColors[card.status]}`}>
                    {(card.status ?? '').charAt(0).toUpperCase() + (card.status ?? '').slice(1)}
                  </span>
                  <span className={`px-2 py-1 text-xs font-semibold rounded ${cardTypeColors[card.cardType]}`}>
                    {(card.cardType ?? '').charAt(0).toUpperCase() + (card.cardType ?? '').slice(1)}
                  </span>
                </div>
              </div>
            </div>

            <div className="bg-gray-50 rounded-lg p-3 mb-2">
              <p className="text-xs text-gray-500 font-medium mb-2">Card Holder</p>
              <p className="text-sm font-semibold text-gray-900">{card.assignedTo}</p>
              <p className="text-xs text-gray-600">{card.designation} • {card.department}</p>
              <p className="text-xs text-gray-500">{card.employeeCode}</p>
            </div>

            <div className="grid grid-cols-2 gap-2 mb-2">
              <div>
                <p className="text-xs text-gray-500 font-medium mb-1">Card Limit</p>
                <p className="text-base font-semibold text-gray-900">{currencySign()}{(card.limit ?? 0).toLocaleString('en-IN')}</p>
              </div>
              <div>
                <p className="text-xs text-gray-500 font-medium mb-1">Available</p>
                <p className="text-base font-semibold text-green-600">{currencySign()}{(card.available ?? 0).toLocaleString('en-IN')}</p>
              </div>
            </div>

            <div className="mb-2">
              <div className="flex justify-between text-xs text-gray-600 mb-1">
                <span>Utilization: {getUtilization(card.spent, card.limit)}%</span>
                <span>{currencySign()}{(card.spent ?? 0).toLocaleString('en-IN')} spent</span>
              </div>
              <div className="w-full bg-gray-200 rounded-full h-2">
                <div
                  className={`h-2 rounded-full ${
                    getUtilization(card.spent, card.limit) >= 90 ? 'bg-red-600' :
                    getUtilization(card.spent, card.limit) >= 70 ? 'bg-orange-600' :
                    'bg-green-600'
                  }`}
                  style={{ width: `${getUtilization(card.spent, card.limit)}%` }}
                />
              </div>
            </div>

            <div className="flex items-center justify-between pt-3 border-t border-gray-200 text-xs text-gray-600">
              <div>
                <p>Provider: {card.cardProvider}</p>
                <p>Expires: {card.expiryDate}</p>
              </div>
              {card.lastUsedDate && <p>Last used: {card.lastUsedDate}</p>}
            </div>

            <div className="flex gap-2 mt-3">
              <Link
                href={`/hr/cards/transactions?card=${encodeURIComponent(card.cardNumber)}`}
                className={cn(buttonVariants({ variant: 'outline' }), 'flex-1')}
              >
                View Transactions
              </Link>
              {card.status === 'active' && (
                <Button variant="destructive" onClick={() => blockCard(card)} disabled={busyId === card.id}>
                  Block Card
                </Button>
              )}
              {card.status === 'blocked' && (
                <Button onClick={() => act(card, () => CardControls.unblock(card.id))} disabled={busyId === card.id}>
                  Unblock
                </Button>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
