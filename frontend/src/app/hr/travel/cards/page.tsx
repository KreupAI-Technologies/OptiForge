'use client';

import { Button } from '@/components/ui/button';
import { dateText, percentText } from '@/lib/date-text';
import { useState, useMemo, useEffect, useRef } from 'react';
import { CreditCard, User, DollarSign, Calendar, AlertCircle, Lock, Unlock, Plus, Eye, Download } from 'lucide-react';
import DataTable from '@/components/DataTable';
import { EmptyState } from '@/components/ui/EmptyState';
import { toast } from '@/hooks/use-toast';
import { HrSelfServiceService } from '@/services/hr-self-service.service';
import { CardControls } from '@/services/hr-card-controls.service';
import { HrExpensesService } from '@/services/hr-expenses.service';

interface CorporateCard {
  id: string;
  cardNumber: string;
  cardholderName: string;
  employeeCode: string;
  department: string;
  designation: string;
  cardType: 'visa' | 'mastercard' | 'amex';
  cardLevel: 'silver' | 'gold' | 'platinum';
  creditLimit: number;
  availableLimit: number;
  currentBalance: number;
  issueDate: string;
  expiryDate: string;
  status: 'active' | 'blocked' | 'expired' | 'pending_activation';
  lastTransactionDate?: string;
  monthlySpend: number;
  billingCycle: string;
  purpose: string;
  justification: string;
  managerName: string;
}

export default function Page() {
  const [selectedStatus, setSelectedStatus] = useState('all');
  const [selectedCardType, setSelectedCardType] = useState('all');
  const [showDetailsModal, setShowDetailsModal] = useState(false);
  const [showRequestModal, setShowRequestModal] = useState(false);
  const [selectedCard, setSelectedCard] = useState<CorporateCard | null>(null);
  const [rows, setRows] = useState<CorporateCard[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionId, setActionId] = useState<string | null>(null);

  const load = async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const raw = await HrSelfServiceService.getCorporateCards();
      const mapped: CorporateCard[] = raw.map((r) => ({
        id: r.id,
        cardNumber: r.cardNumber ?? '',
        cardholderName: r.cardholderName ?? '',
        employeeCode: r.employeeCode ?? '',
        department: r.department ?? '',
        designation: r.designation ?? '',
        cardType: (r.cardType as CorporateCard['cardType']) ?? 'visa',
        cardLevel: (r.cardLevel as CorporateCard['cardLevel']) || 'silver',
        purpose: r.purpose ?? '',
        justification: r.justification ?? '',
        managerName: r.managerName ?? '',
        creditLimit: Number(r.creditLimit ?? 0),
        availableLimit: Number(r.availableLimit ?? 0),
        currentBalance: Number(r.currentBalance ?? 0),
        issueDate: r.issueDate ?? '',
        expiryDate: r.expiryDate ?? '',
        status: (r.status as CorporateCard['status']) ?? 'active',
        lastTransactionDate: r.lastTransactionDate ?? undefined,
        monthlySpend: Number(r.monthlySpend ?? 0),
        billingCycle: r.billingCycle ?? '',
      }));
      setRows(mapped);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Failed to load corporate cards');
      setRows([]);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const filteredCards = useMemo(() => {
    return rows.filter(card => {
      const matchesStatus = selectedStatus === 'all' || card.status === selectedStatus;
      const matchesType = selectedCardType === 'all' || card.cardType === selectedCardType;
      return matchesStatus && matchesType;
    });
  }, [selectedStatus, selectedCardType, rows]);

  const stats = {
    totalCards: rows.length,
    activeCards: rows.filter(c => c.status === 'active').length,
    blockedCards: rows.filter(c => c.status === 'blocked').length,
    totalLimit: rows.reduce((sum, c) => sum + (Number(c.creditLimit) || 0), 0),
    totalOutstanding: rows.reduce((sum, c) => sum + (Number(c.currentBalance) || 0), 0),
    availableLimit: rows.reduce((sum, c) => sum + (Number(c.availableLimit) || 0), 0),
    monthlySpend: rows.reduce((sum, c) => sum + (Number(c.monthlySpend) || 0), 0)
  };

  const getStatusColor = (status: string) => {
    const colors = {
      active: 'bg-green-100 text-green-800',
      blocked: 'bg-red-100 text-red-800',
      expired: 'bg-gray-100 text-gray-800',
      pending_activation: 'bg-yellow-100 text-yellow-800'
    };
    return colors[status as keyof typeof colors];
  };

  const getCardTypeIcon = (type: string) => {
    // Return appropriate styling based on card type
    const styles = {
      visa: 'text-blue-600',
      mastercard: 'text-orange-600',
      amex: 'text-green-600'
    };
    return styles[type as keyof typeof styles];
  };

  const getLevelColor = (level: string) => {
    const colors = {
      silver: 'bg-gray-200 text-gray-800',
      gold: 'bg-yellow-200 text-yellow-900',
      platinum: 'bg-purple-200 text-purple-900'
    };
    return colors[level as keyof typeof colors];
  };

  const handleViewDetails = (card: CorporateCard) => {
    setSelectedCard(card);
    setShowDetailsModal(true);
  };

  const handleBlockCard = async (card: CorporateCard) => {
    const reason = window.prompt(`Why is card ${card.cardNumber} being blocked?`);
    if (!reason?.trim()) return;
    setActionId(card.id);
    try {
      await CardControls.block(card.id, reason);
      toast({ title: 'Card Blocked', description: `Card ${card.cardNumber} has been blocked successfully` });
      await load();
    } catch (err) {
      toast({ title: 'Failed to block card', description: err instanceof Error ? err.message : 'Please try again.' });
    } finally {
      setActionId(null);
    }
  };

  const handleUnblockCard = async (card: CorporateCard) => {
    setActionId(card.id);
    try {
      await CardControls.unblock(card.id);
      toast({ title: 'Card Unblocked', description: `Card ${card.cardNumber} has been activated successfully` });
      await load();
    } catch (err) {
      toast({ title: 'Failed to unblock card', description: err instanceof Error ? err.message : 'Please try again.' });
    } finally {
      setActionId(null);
    }
  };

  const handleDownloadStatement = (card: CorporateCard) => {
    toast({
      title: "Downloading Statement",
      description: `Downloading statement for card ${card.cardNumber}`
    });
  };

  const handleRequestNewCard = () => {
    setShowRequestModal(true);
  };

  const requestFormRef = useRef<HTMLFormElement>(null);
  const [requesting, setRequesting] = useState(false);
  const [requestError, setRequestError] = useState<string | null>(null);

  const handleSubmitCardRequest = async () => {
    const fd = requestFormRef.current ? new FormData(requestFormRef.current) : null;
    const val = (k: string) => (fd?.get(k)?.toString() ?? '');
    setRequesting(true);
    setRequestError(null);
    try {
      await HrExpensesService.createCorporateCard({
        cardholderName: val('cardholderName'),
        employeeCode: val('employeeCode'),
        department: val('department'),
        designation: val('designation'),
        cardType: val('cardType'),
        creditLimit: Number(val('creditLimit') || 0),
        monthlySpend: Number(val('monthlyUsage') || 0),
        cardLevel: val('cardLevel'),
        purpose: val('purpose'),
        justification: val('justification'),
        managerName: val('managerName'),
        status: 'pending_activation',
      });
      toast({ title: 'Card Request Submitted', description: 'Your corporate card request has been submitted for approval' });
      setShowRequestModal(false);
      requestFormRef.current?.reset();
      await load();
    } catch (err) {
      setRequestError(err instanceof Error ? err.message : 'Failed to submit card request.');
    } finally {
      setRequesting(false);
    }
  };

  const columns = [
    { key: 'cardNumber', label: 'Card', sortable: true,
      render: (v: string, row: CorporateCard) => (
        <div className="flex items-center gap-2">
          <CreditCard className={`h-5 w-5 ${getCardTypeIcon(row.cardType)}`} />
          <div>
            <div className="font-mono font-semibold text-gray-900">{v}</div>
            <div className="text-xs text-gray-500">{(row.cardType ?? '').toUpperCase()}</div>
          </div>
        </div>
      )
    },
    { key: 'cardholderName', label: 'Cardholder', sortable: true,
      render: (v: string, row: CorporateCard) => (
        <div>
          <div className="font-medium text-gray-900">{v}</div>
          <div className="text-xs text-gray-500">{row.employeeCode} - {row.designation}</div>
        </div>
      )
    },
    { key: 'department', label: 'Department', sortable: true },
    { key: 'cardLevel', label: 'Level', sortable: true,
      render: (v: string) => (
        <span className={`px-1.5 py-0.5 inline-flex text-xs leading-5 font-semibold rounded ${getLevelColor(v)}`}>
          {v.toUpperCase()}
        </span>
      )
    },
    { key: 'creditLimit', label: 'Credit Limit', sortable: true,
      render: (v: number) => <div className="text-sm font-semibold text-gray-900">₹{(v / 1000).toFixed(0)}k</div>
    },
    { key: 'currentBalance', label: 'Outstanding', sortable: true,
      render: (v: number, row: CorporateCard) => (
        <div>
          <div className="text-sm font-semibold text-red-600">₹{v.toLocaleString('en-IN')}</div>
          <div className="text-xs text-gray-500">
            Available: ₹{((Number(row.availableLimit) || 0) / 1000).toFixed(0)}k
          </div>
        </div>
      )
    },
    { key: 'expiryDate', label: 'Expiry', sortable: true,
      render: (v: string) => (
        <div className="text-sm text-gray-700">
          {dateText(v, 'en-IN', { month: 'short', year: 'numeric' })}
        </div>
      )
    },
    { key: 'status', label: 'Status', sortable: true,
      render: (v: string) => (
        <span className={`px-1.5 py-0.5 inline-flex text-xs leading-5 font-semibold rounded ${getStatusColor(v)}`}>
          {v === 'pending_activation' ? 'Pending' : v.charAt(0).toUpperCase() + v.slice(1)}
        </span>
      )
    },
    { key: 'actions', label: 'Actions', sortable: false,
      render: (_: any, row: CorporateCard) => (
        <div className="flex gap-2">
          <Button
            variant="ghost"
            size="icon"
            onClick={() => handleViewDetails(row)}
            title="View details"
          >
            <Eye />
          </Button>
          {row.status === 'active' && (
            <Button
              variant="ghost"
              size="icon"
              onClick={() => handleBlockCard(row)}
              disabled={actionId === row.id}
              title="Block card"
            >
              <Lock />
            </Button>
          )}
          {row.status === 'blocked' && (
            <Button
              variant="ghost"
              size="icon"
              onClick={() => handleUnblockCard(row)}
              disabled={actionId === row.id}
              title="Unblock card"
            >
              <Unlock />
            </Button>
          )}
          <Button
            variant="ghost"
            size="icon"
            onClick={() => handleDownloadStatement(row)}
            title="Download statement"
          >
            <Download />
          </Button>
        </div>
      )
    }
  ];

  return (
    <div className="p-3">
      <div className="mb-2">
        <h1 className="text-xl font-semibold text-gray-800 flex items-center gap-2">
          Corporate Credit Cards
        </h1>
        <p className="text-gray-600 mt-2">Manage company-issued credit cards for employees</p>
      </div>

      {isLoading && (
        <div className="mb-2 flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-700">
          <div className="h-4 w-4 animate-spin rounded-full border-2 border-blue-300 border-t-blue-600" />
          Loading corporate cards…
        </div>
      )}
      {loadError && !isLoading && (
        <div className="mb-2 flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          <AlertCircle className="h-4 w-4" />
          {loadError}
        </div>
      )}

      {/* Stats */}
      <div className="grid grid-cols-1 md:grid-cols-7 gap-2 mb-2">
        <div className="bg-white border-2 border-gray-200 rounded-lg p-3">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-gray-600">Total Cards</p>
              <p className="text-xl font-semibold text-gray-900">{stats.totalCards}</p>
            </div>
            <CreditCard className="h-5 w-5 text-blue-400" />
          </div>
        </div>
        <div className="bg-white border-2 border-gray-200 rounded-lg p-3">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-gray-600">Active</p>
              <p className="text-xl font-semibold text-green-600">{stats.activeCards}</p>
            </div>
            <User className="h-5 w-5 text-green-400" />
          </div>
        </div>
        <div className="bg-white border-2 border-gray-200 rounded-lg p-3">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-gray-600">Blocked</p>
              <p className="text-xl font-semibold text-red-600">{stats.blockedCards}</p>
            </div>
            <Lock className="h-5 w-5 text-red-400" />
          </div>
        </div>
        <div className="bg-white border-2 border-gray-200 rounded-lg p-3">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-gray-600">Total Limit</p>
              <p className="text-xl font-semibold text-gray-900">₹{((Number(stats.totalLimit) || 0) / 100000).toFixed(1)}L</p>
            </div>
            <DollarSign className="h-5 w-5 text-indigo-400" />
          </div>
        </div>
        <div className="bg-white border-2 border-gray-200 rounded-lg p-3">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-gray-600">Outstanding</p>
              <p className="text-xl font-semibold text-orange-600">₹{((Number(stats.totalOutstanding) || 0) / 1000).toFixed(0)}k</p>
            </div>
            <AlertCircle className="h-5 w-5 text-orange-400" />
          </div>
        </div>
        <div className="bg-white border-2 border-gray-200 rounded-lg p-3">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-gray-600">Available</p>
              <p className="text-xl font-semibold text-gray-900">₹{((Number(stats.availableLimit) || 0) / 100000).toFixed(1)}L</p>
            </div>
            <DollarSign className="h-5 w-5 text-purple-400" />
          </div>
        </div>
        <div className="bg-white border-2 border-gray-200 rounded-lg p-3">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-gray-600">Monthly Spend</p>
              <p className="text-xl font-semibold text-gray-900">₹{((Number(stats.monthlySpend) || 0) / 1000).toFixed(0)}k</p>
            </div>
            <Calendar className="h-5 w-5 text-teal-400" />
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-lg border border-gray-200 p-3 mb-3">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Filter by Status:</label>
            <select
              value={selectedStatus}
              onChange={(e) => setSelectedStatus(e.target.value)}
              className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
            >
              <option value="all">All Status</option>
              <option value="active">Active</option>
              <option value="blocked">Blocked</option>
              <option value="expired">Expired</option>
              <option value="pending_activation">Pending Activation</option>
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Filter by Card Type:</label>
            <select
              value={selectedCardType}
              onChange={(e) => setSelectedCardType(e.target.value)}
              className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
            >
              <option value="all">All Types</option>
              <option value="visa">Visa</option>
              <option value="mastercard">Mastercard</option>
              <option value="amex">American Express</option>
            </select>
          </div>
          <div className="flex items-end">
            <Button
              onClick={handleRequestNewCard}
              className="w-full"
            >
              <Plus />
              Request New Card
            </Button>
          </div>
        </div>
      </div>

      {/* Cards Table */}
      {rows.length === 0 && !isLoading ? (
        <div className="bg-white rounded-lg border border-gray-200">
          <EmptyState
            icon={CreditCard}
            title="No corporate cards found"
            description="No company-issued credit cards have been set up yet. Request a new card to get started."
            action={{ label: 'Request New Card', onClick: handleRequestNewCard, icon: Plus }}
          />
        </div>
      ) : (
        <DataTable data={filteredCards} columns={columns} />
      )}

      {/* Card Levels Info */}
      <div className="mt-3 bg-white border border-gray-200 rounded-lg p-3">
        <h3 className="text-sm font-semibold text-gray-900 mb-2">Card Levels & Limits</h3>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
          <div className="p-3 bg-gray-50 border border-gray-200 rounded-lg">
            <h4 className="font-semibold text-gray-900 mb-2">Silver Card</h4>
            <p className="text-sm text-gray-700">Credit Limit: ₹1,00,000 - ₹1,50,000</p>
            <p className="text-xs text-gray-600 mt-2">For Managers and Senior Staff</p>
            <p className="text-xs text-gray-600">Eligible: Employees with 2+ years tenure</p>
          </div>
          <div className="p-3 bg-yellow-50 border border-yellow-200 rounded-lg">
            <h4 className="font-semibold text-gray-900 mb-2">Gold Card</h4>
            <p className="text-sm text-gray-700">Credit Limit: ₹2,00,000 - ₹2,50,000</p>
            <p className="text-xs text-gray-600 mt-2">For Department Heads</p>
            <p className="text-xs text-gray-600">Eligible: Senior managers with frequent travel</p>
          </div>
          <div className="p-3 bg-purple-50 border border-purple-200 rounded-lg">
            <h4 className="font-semibold text-gray-900 mb-2">Platinum Card</h4>
            <p className="text-sm text-gray-700">Credit Limit: ₹3,00,000 - ₹5,00,000</p>
            <p className="text-xs text-gray-600 mt-2">For Directors and C-Level Executives</p>
            <p className="text-xs text-gray-600">Eligible: Top management with international travel</p>
          </div>
        </div>
      </div>

      {/* Info Box */}
      <div className="mt-3 bg-blue-50 border border-blue-200 rounded-lg p-3">
        <h3 className="text-sm font-semibold text-blue-900 mb-2">Corporate Card Management</h3>
        <ul className="text-sm text-blue-800 space-y-1">
          <li>• All transactions are automatically captured and synced with expense system</li>
          <li>• Monthly statements are generated on 1st of every month</li>
          <li>• Payment due date is 15th of every month</li>
          <li>• Cards can be temporarily blocked in case of loss or suspected fraud</li>
          <li>• Credit limit utilization above 80% triggers automatic alerts</li>
          <li>• Card renewal process starts 60 days before expiry</li>
          <li>• Personal expenses on corporate cards must be reimbursed within 7 days</li>
        </ul>
      </div>

      {/* Card Details Modal */}
      {showDetailsModal && selectedCard && (
        <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
          <div className="bg-white rounded-lg max-w-3xl w-full max-h-[90vh] overflow-y-auto">
            <div className="p-3 border-b border-gray-200 flex justify-between items-center sticky top-0 bg-white z-10">
              <h2 className="text-base font-semibold text-gray-900 flex items-center gap-2">
                Card Details
              </h2>
              <button
                onClick={() => setShowDetailsModal(false)}
                className="text-gray-400 hover:text-gray-600"
              >
                <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            <div className="p-3 space-y-2">
              {/* Card Visual */}
              <div className={`relative p-3 rounded-lg text-white h-48 ${
                selectedCard.cardType === 'visa' ? 'bg-primary-600' :
                selectedCard.cardType === 'mastercard' ? 'bg-orange-600' :
                'bg-green-600'
              }`}>
                <div className="flex justify-between items-start">
                  <div>
                    <p className="text-xs opacity-80">Company Name</p>
                    <p className="font-semibold">Manufacturing Corp</p>
                  </div>
                  <span className={`px-2 py-1 text-xs font-semibold rounded ${getLevelColor(selectedCard.cardLevel)}`}>
                    {(selectedCard.cardLevel ?? '').toUpperCase()}
                  </span>
                </div>
                <div className="mt-3">
                  <p className="text-xs opacity-80 mb-1">Card Number</p>
                  <p className="text-xl font-mono">{selectedCard.cardNumber}</p>
                </div>
                <div className="flex justify-between items-end mt-3">
                  <div>
                    <p className="text-xs opacity-80">Cardholder</p>
                    <p className="font-semibold">{selectedCard.cardholderName}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-xs opacity-80">Expires</p>
                    <p className="font-semibold">{dateText(selectedCard.expiryDate, 'en-IN', { month: '2-digit', year: '2-digit' })}</p>
                  </div>
                </div>
              </div>

              {/* Cardholder Information */}
              <div className="bg-gray-50 rounded-lg p-3">
                <h3 className="text-sm font-semibold text-gray-900 mb-2">Cardholder Information</h3>
                <div className="grid grid-cols-2 gap-2 text-sm">
                  <div>
                    <p className="text-gray-600">Employee Code</p>
                    <p className="font-semibold text-gray-900">{selectedCard.employeeCode}</p>
                  </div>
                  <div>
                    <p className="text-gray-600">Department</p>
                    <p className="font-semibold text-gray-900">{selectedCard.department}</p>
                  </div>
                  <div>
                    <p className="text-gray-600">Designation</p>
                    <p className="font-semibold text-gray-900">{selectedCard.designation}</p>
                  </div>
                  <div>
                    <p className="text-gray-600">Status</p>
                    <span className={`px-1.5 py-0.5 inline-flex text-xs leading-5 font-semibold rounded ${getStatusColor(selectedCard.status)}`}>
                      {selectedCard.status === 'pending_activation' ? 'Pending' : (selectedCard.status ?? '').charAt(0).toUpperCase() + (selectedCard.status ?? '').slice(1)}
                    </span>
                  </div>
                </div>
              </div>

              {/* Credit Information */}
              <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
                <h3 className="text-sm font-semibold text-gray-900 mb-2">Credit Information</h3>
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <p className="text-xs text-gray-600 mb-1">Credit Limit</p>
                    <p className="text-xl font-semibold text-gray-900">₹{(selectedCard.creditLimit ?? 0).toLocaleString('en-IN')}</p>
                  </div>
                  <div>
                    <p className="text-xs text-gray-600 mb-1">Available Limit</p>
                    <p className="text-xl font-semibold text-gray-900">₹{(selectedCard.availableLimit ?? 0).toLocaleString('en-IN')}</p>
                  </div>
                  <div>
                    <p className="text-xs text-gray-600 mb-1">Current Balance</p>
                    <p className="text-xl font-semibold text-gray-900">₹{(selectedCard.currentBalance ?? 0).toLocaleString('en-IN')}</p>
                  </div>
                </div>
                <div className="mt-3">
                  <div className="flex justify-between text-xs text-gray-600 mb-1">
                    <span>Credit Utilization</span>
                    <span>{percentText(selectedCard.currentBalance, selectedCard.creditLimit, 1)}%</span>
                  </div>
                  <div className="w-full bg-gray-200 rounded-full h-2">
                    <div
                      className={`h-2 rounded-full ${
                        (selectedCard.currentBalance / selectedCard.creditLimit) * 100 > 80 ? 'bg-red-600' :
                        (selectedCard.currentBalance / selectedCard.creditLimit) * 100 > 50 ? 'bg-yellow-600' :
                        'bg-green-600'
                      }`}
                      style={{ width: `${(selectedCard.currentBalance / selectedCard.creditLimit) * 100}%` }}
                    />
                  </div>
                </div>
              </div>

              {/* Transaction Information */}
              <div className="bg-purple-50 rounded-lg p-3">
                <h3 className="text-sm font-semibold text-gray-900 mb-2">Transaction Information</h3>
                <div className="grid grid-cols-2 gap-2 text-sm">
                  <div>
                    <p className="text-gray-600">Monthly Spend</p>
                    <p className="text-base font-semibold text-purple-600">₹{(selectedCard.monthlySpend ?? 0).toLocaleString('en-IN')}</p>
                  </div>
                  <div>
                    <p className="text-gray-600">Last Transaction</p>
                    <p className="font-semibold text-gray-900">
                      {selectedCard.lastTransactionDate ? dateText(selectedCard.lastTransactionDate, 'en-IN') : 'N/A'}
                    </p>
                  </div>
                  <div>
                    <p className="text-gray-600">Billing Cycle</p>
                    <p className="font-semibold text-gray-900">{selectedCard.billingCycle}</p>
                  </div>
                  <div>
                    <p className="text-gray-600">Card Type</p>
                    <p className="font-semibold text-gray-900">{(selectedCard.cardType ?? '').toUpperCase()}</p>
                  </div>
                </div>
              </div>

              {/* Card Dates */}
              <div className="bg-gray-50 rounded-lg p-3">
                <h3 className="text-sm font-semibold text-gray-900 mb-2">Important Dates</h3>
                <div className="grid grid-cols-2 gap-2 text-sm">
                  <div>
                    <p className="text-gray-600">Issue Date</p>
                    <p className="font-semibold text-gray-900">
                      {dateText(selectedCard.issueDate, 'en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
                    </p>
                  </div>
                  <div>
                    <p className="text-gray-600">Expiry Date</p>
                    <p className="font-semibold text-gray-900">
                      {dateText(selectedCard.expiryDate, 'en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
                    </p>
                  </div>
                </div>
              </div>

              {/* Actions */}
              <div className="flex gap-3 pt-3 border-t border-gray-200">
                <Button
                  onClick={() => handleDownloadStatement(selectedCard)}
                  className="flex-1 h-auto py-2 whitespace-normal flex-col"
                >
                  <Download />
                  Download Statement
              {selectedCard.purpose && (
                <div className="bg-yellow-50 rounded-lg p-3 text-sm text-gray-800 mb-2">
                  <h3 className="font-semibold text-gray-900 mb-1">Request</h3>
                  <p className="capitalize">{selectedCard.purpose.replace(/_/g, ' ')}</p>
                  {selectedCard.justification && <p className="mt-1">{selectedCard.justification}</p>}
                  {selectedCard.managerName && <p className="mt-1 text-gray-600">Manager: {selectedCard.managerName}</p>}
                </div>
              )}
                </Button>
                {selectedCard.status === 'active' && (
                  <Button
                    variant="destructive"
                    onClick={() => {
                      handleBlockCard(selectedCard);
                      setShowDetailsModal(false);
                    }}
                    className="flex-1"
                  >
                    <Lock />
                    Block Card
                  </Button>
                )}
                {selectedCard.status === 'blocked' && (
                  <Button
                    onClick={() => {
                      handleUnblockCard(selectedCard);
                      setShowDetailsModal(false);
                    }}
                    className="flex-1"
                  >
                    <Unlock />
                    Unblock Card
                  </Button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Request New Card Modal */}
      {showRequestModal && (
        <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
          <div className="bg-white rounded-lg max-w-2xl w-full max-h-[90vh] overflow-y-auto">
            <div className="p-3 border-b border-gray-200 flex justify-between items-center sticky top-0 bg-white z-10">
              <h2 className="text-base font-semibold text-gray-900 flex items-center gap-2">
                Request New Corporate Card
              </h2>
              <button
                onClick={() => setShowRequestModal(false)}
                className="text-gray-400 hover:text-gray-600"
              >
                <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            <div className="p-3">
              {requestError && (
                <div className="mb-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{requestError}</div>
              )}
              <form ref={requestFormRef} onSubmit={(e) => {
                e.preventDefault();
                handleSubmitCardRequest();
              }}>
                <div className="space-y-2">
                  {/* Employee Information */}
                  <div className="bg-gray-50 rounded-lg p-3">
                    <h3 className="text-sm font-semibold text-gray-900 mb-2">Employee Information</h3>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">Employee Name *</label>
                        <input
                          name="cardholderName"
                          type="text"
                          required
                          className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                          placeholder="Full name"
                        />
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">Employee Code *</label>
                        <input
                          name="employeeCode"
                          type="text"
                          required
                          className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                          placeholder="e.g., EMP123"
                        />
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">Department *</label>
                        <select
                          name="department"
                          required
                          className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                        >
                          <option value="">Select department</option>
                          <option value="sales">Sales</option>
                          <option value="engineering">Engineering</option>
                          <option value="operations">Operations</option>
                          <option value="quality">Quality</option>
                          <option value="maintenance">Maintenance</option>
                          <option value="marketing">Marketing</option>
                          <option value="finance">Finance</option>
                          <option value="hr">Human Resources</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">Designation *</label>
                        <input
                          name="designation"
                          type="text"
                          required
                          className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                          placeholder="e.g., Manager"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Card Details */}
                  <div className="bg-blue-50 rounded-lg p-3">
                    <h3 className="text-sm font-semibold text-gray-900 mb-2">Card Details</h3>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">Card Type *</label>
                        <select
                          name="cardType"
                          required
                          className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                        >
                          <option value="">Select card type</option>
                          <option value="visa">Visa</option>
                          <option value="mastercard">Mastercard</option>
                          <option value="amex">American Express</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">Requested Card Level *</label>
                        <select
                          name="cardLevel"
                          required
                          className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                        >
                          <option value="">Select level</option>
                          <option value="silver">Silver (₹1L - ₹1.5L)</option>
                          <option value="gold">Gold (₹2L - ₹2.5L)</option>
                          <option value="platinum">Platinum (₹3L - ₹5L)</option>
                        </select>
                      </div>
                      <div className="col-span-2">
                        <label className="block text-sm font-medium text-gray-700 mb-1">Requested Credit Limit *</label>
                        <input
                          name="creditLimit"
                          type="number"
                          required
                          min="100000"
                          max="500000"
                          step="10000"
                          className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                          placeholder="e.g., 150000"
                        />
                        <p className="text-xs text-gray-500 mt-1">Amount should be between ₹1,00,000 and ₹5,00,000</p>
                      </div>
                    </div>
                  </div>

                  {/* Justification */}
                  <div className="bg-yellow-50 rounded-lg p-3">
                    <h3 className="text-sm font-semibold text-gray-900 mb-2">Request Justification</h3>
                    <div className="space-y-2">
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">Purpose *</label>
                        <select
                          name="purpose"
                          required
                          className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                        >
                          <option value="">Select purpose</option>
                          <option value="frequent_travel">Frequent Business Travel</option>
                          <option value="client_meetings">Client Meetings & Entertainment</option>
                          <option value="field_operations">Field Operations</option>
                          <option value="vendor_visits">Vendor Visits</option>
                          <option value="international_travel">International Travel</option>
                          <option value="emergency_expenses">Emergency Business Expenses</option>
                          <option value="other">Other</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">Monthly Expected Usage *</label>
                        <input
                          name="monthlyUsage"
                          type="number"
                          required
                          min="5000"
                          step="1000"
                          className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                          placeholder="e.g., 50000"
                        />
                        <p className="text-xs text-gray-500 mt-1">Estimated monthly spend on the card</p>
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">Justification Details *</label>
                        <textarea
                          name="justification"
                          required
                          rows={4}
                          className="py-1.5 w-full rounded border border-gray-300 px-2 text-sm"
                          placeholder="Please provide detailed justification for the card request, including frequency of travel, typical expenses, and business need..."
                        />
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">Manager Approval (Name & Email) *</label>
                        <input
                          name="managerName"
                          type="text"
                          required
                          className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                          placeholder="Manager name and email"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Terms & Conditions */}
                  <div className="bg-red-50 border border-red-200 rounded-lg p-3">
                    <h3 className="text-sm font-semibold text-red-900 mb-2">Terms & Conditions</h3>
                    <div className="space-y-2 text-xs text-red-800">
                      <label className="flex items-start gap-2">
                        <input type="checkbox" required className="mt-0.5" />
                        <span>I understand that this card is for business expenses only and personal use is strictly prohibited</span>
                      </label>
                      <label className="flex items-start gap-2">
                        <input type="checkbox" required className="mt-0.5" />
                        <span>I will submit expense reports within 7 days of each transaction</span>
                      </label>
                      <label className="flex items-start gap-2">
                        <input type="checkbox" required className="mt-0.5" />
                        <span>I will maintain all receipts and supporting documents for all transactions</span>
                      </label>
                      <label className="flex items-start gap-2">
                        <input type="checkbox" required className="mt-0.5" />
                        <span>I understand that any personal expenses must be reimbursed within 7 days</span>
                      </label>
                      <label className="flex items-start gap-2">
                        <input type="checkbox" required className="mt-0.5" />
                        <span>I will report the card immediately if lost or stolen</span>
                      </label>
                      <label className="flex items-start gap-2">
                        <input type="checkbox" required className="mt-0.5" />
                        <span>I agree to return the card upon termination of employment or change in role</span>
                      </label>
                    </div>
                  </div>

                  {/* Action Buttons */}
                  <div className="flex gap-3 pt-3 border-t border-gray-200">
                    <Button
                      variant="outline"
                      type="button"
                      onClick={() => setShowRequestModal(false)}
                      disabled={requesting}
                      className="flex-1"
                    >
                      Cancel
                    </Button>
                    <Button
                      type="submit"
                      disabled={requesting}
                      className="flex-1"
                    >
                      {requesting ? 'Submitting…' : 'Submit Request'}
                    </Button>
                  </div>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
