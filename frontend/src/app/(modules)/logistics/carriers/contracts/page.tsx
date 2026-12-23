'use client';

import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import React, { useState, useEffect } from 'react';
import { LogisticsService } from '@/services/logistics.service';
import {
  FileText,
  Search,
  Plus,
  Filter,
  Calendar,
  DollarSign,
  Clock,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  ChevronRight,
  MoreVertical,
  Download,
  Eye,
  Edit,
  Building2,
  AlertCircle,
} from 'lucide-react';
import { exportToCsv } from '@/lib/export';
import {
    RecordDetailsDialog,
    RecordFormDialog,
    errorMessage,
    type FieldDef,
    type FormValues,
} from '@/components/logistics/RecordDialogs';

interface CarrierContract {
    id: string;
    contractNo: string;
    name: string;
    carrierId: string;
    carrier: string;
    type: string;
    startDate: string;
    endDate: string;
    value: number;
    status: 'draft' | 'pending_approval' | 'active' | 'expired' | 'terminated';
    expiring: boolean;
    reviewDue: boolean;
    daysToExpiry: number;
    sla: string;
    autoRenew: boolean;
    renewalStatus: string;
    [key: string]: unknown;
}

const STATUS_LABEL: Record<string, string> = {
    draft: 'Draft',
    pending_approval: 'Pending Approval',
    active: 'Active',
    expired: 'Expired',
    terminated: 'Terminated',
};

const CONTRACT_FIELDS: FieldDef[] = [
    {
        name: 'carrierId',
        label: 'Carrier',
        type: 'select',
        required: true,
        optionsFrom: async () =>
            (await LogisticsService.getCarriers()).map((c) => ({ value: c.id, label: `${c.code} · ${c.name}` })),
    },
    { name: 'contractName', label: 'Contract name', required: true },
    { name: 'contractType', label: 'Type', type: 'select', required: true, options: [
        { value: 'annual', label: 'Annual' },
        { value: 'spot', label: 'Spot' },
        { value: 'project', label: 'Project' },
    ] },
    { name: 'startDate', label: 'Start date', type: 'date', required: true },
    { name: 'endDate', label: 'End date', type: 'date', required: true },
    { name: 'minimumGuarantee', label: 'Contract value (minimum guarantee)', type: 'number' },
    { name: 'volumeCommitment', label: 'Volume commitment', type: 'number' },
    { name: 'volumeUnit', label: 'Volume unit', placeholder: 'shipments / tonnes' },
    { name: 'paymentTerms', label: 'Payment terms' },
    { name: 'creditDays', label: 'Credit days', type: 'number' },
    { name: 'liabilityLimit', label: 'Liability limit', type: 'number' },
    { name: 'sla', label: 'SLA', wide: true, placeholder: 'e.g. 98% on time, claims settled in 30 days' },
    { name: 'penaltyClause', label: 'Penalty clause', type: 'textarea', wide: true },
    { name: 'specialTerms', label: 'Special terms', type: 'textarea', wide: true },
    { name: 'autoRenew', label: 'Auto-renew', type: 'checkbox' },
];

/** Actions a contract offers in its current status. */
function actionsFor(c: CarrierContract): Array<{ key: string; label: string }> {
    switch (c.status) {
        case 'draft': return [{ key: 'edit', label: 'Edit' }, { key: 'submit', label: 'Submit for approval' }];
        case 'pending_approval': return [
            { key: 'approve', label: 'Approve' },
            { key: 'reject', label: 'Send back to draft' },
            { key: 'terminate', label: 'Withdraw' },
        ];
        case 'active': return [{ key: 'renew', label: 'Draft renewal' }, { key: 'terminate', label: 'Terminate' }];
        case 'expired': return [{ key: 'renew', label: 'Draft renewal' }];
        default: return [];
    }
}

export default function CarrierContractsPage() {
    const [filter, setFilter] = useState('all');
    const [searchQuery, setSearchQuery] = useState('');
    const [contracts, setContracts] = useState<CarrierContract[]>([]);
    const [loadError, setLoadError] = useState<string | null>(null);
    const [notice, setNotice] = useState<string | null>(null);
    const [reloadKey, setReloadKey] = useState(0);
    const [form, setForm] = useState<{ record?: CarrierContract } | null>(null);
    const [viewing, setViewing] = useState<CarrierContract | null>(null);
    const [menuFor, setMenuFor] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);

    useEffect(() => {
        let cancelled = false;
        (async () => {
            try {
                const res = await LogisticsService.getCarrierContracts();
                if (cancelled) return;
                setContracts((Array.isArray(res) ? res : []) as CarrierContract[]);
                setLoadError(null);
            } catch (e) {
                if (!cancelled) setLoadError(e instanceof Error ? e.message : 'Failed to load contracts');
            }
        })();
        return () => { cancelled = true; };
    }, [reloadKey]);

    const reload = () => setReloadKey((k) => k + 1);

    const runAction = async (c: CarrierContract, key: string) => {
        setMenuFor(null);
        if (key === 'edit') return setForm({ record: c });
        let body: unknown;
        if (key === 'terminate') {
            const reason = window.prompt(`Reason for ${c.status === 'active' ? 'terminating' : 'withdrawing'} ${c.contractNo}?`);
            if (!reason?.trim()) return;
            body = { reason: reason.trim() };
        }
        setBusy(true);
        try {
            const out = await LogisticsService.recordAction<CarrierContract>('carrier-contracts', c.id, key, body ?? {});
            setNotice(key === 'renew' ? `Renewal ${out.contractNo} drafted from ${out.startDate} to ${out.endDate}` : `${c.contractNo}: ${STATUS_LABEL[out.status] ?? out.status}`);
            setViewing(null);
            reload();
        } catch (e) {
            setLoadError(errorMessage(e));
        } finally {
            setBusy(false);
        }
    };

    const save = async (values: FormValues) => {
        if (form?.record) await LogisticsService.updateRecord('carrier-contracts', form.record.id, values);
        else await LogisticsService.createRecord('carrier-contracts', values);
        setForm(null);
        reload();
    };

    const contractStats = {
        totalContracts: contracts.length,
        active: contracts.filter((c) => c.status === 'active').length,
        expiringSoon: contracts.filter((c) => c.expiring).length,
        expired: contracts.filter((c) => c.status === 'expired').length,
        pendingRenewal: contracts.filter((c) => c.status === 'draft' || c.status === 'pending_approval').length,
        totalValue: contracts.filter((c) => c.status === 'active').reduce((sum, c) => sum + (Number(c.value) || 0), 0),
    };
    const expiringNames = contracts.filter((c) => c.expiring).map((c) => c.carrier);
    const reviewDue = contracts.filter((c) => c.reviewDue).length;

    const getStatusColor = (c: CarrierContract) => {
        if (c.expiring) return 'bg-yellow-50 text-yellow-600 border-yellow-200';
        switch (c.status) {
            case 'active': return 'bg-green-50 text-green-600 border-green-200';
            case 'expired': return 'bg-red-50 text-red-600 border-red-200';
            case 'terminated': return 'bg-gray-100 text-gray-500 border-gray-200';
            case 'pending_approval': return 'bg-blue-50 text-blue-600 border-blue-200';
            default: return 'bg-gray-50 text-gray-600 border-gray-200';
        }
    };

    const getRenewalColor = (status: string) => {
        switch (status) {
            case 'Auto-Renew': return 'text-green-600';
            case 'Manual': return 'text-blue-600';
            case 'Pending Review': return 'text-yellow-600';
            case 'Negotiating': return 'text-orange-600';
            case 'Not Renewed': return 'text-red-600';
            default: return 'text-gray-600';
        }
    };

    const q = searchQuery.trim().toLowerCase();
    const filteredContracts = contracts.filter(contract => {
        if (q && ![contract.contractNo, contract.carrier, contract.name].some((v) => String(v ?? '').toLowerCase().includes(q))) return false;
        if (filter === 'all') return true;
        if (filter === 'active') return contract.status === 'active';
        if (filter === 'expiring') return contract.expiring;
        if (filter === 'expired') return contract.status === 'expired';
        if (filter === 'pending') return contract.status === 'draft' || contract.status === 'pending_approval';
        if (filter === 'review') return contract.reviewDue;
        return true;
    });

    return (
        <div className="p-3 space-y-2 text-sm font-medium">
            {/* Header */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                    <h1 className="text-xl font-semibold text-gray-900 flex items-center gap-2">
                        Carrier Contracts
                    </h1>
                    <p className="text-gray-500 mt-1 text-xs font-semibold leading-none">
                        Manage carrier agreements, rates, and SLAs
                    </p>
                </div>
                <div className="flex items-center gap-3">
                    <Button variant="outline" onClick={() => exportToCsv('carrier-contracts', filteredContracts)}>
                        <Download /> Export
                    </Button>
                    <Button onClick={() => setForm({})}>
                        <Plus /> New Contract
                    </Button>
                </div>
            </div>

            {/* Stats Cards */}
            <div className="grid grid-cols-1 md:grid-cols-6 gap-2">
                <div className="bg-white p-3 rounded-lg border border-gray-100">
                    <div className="flex justify-between items-start">
                        <div>
                            <p className="text-xs font-semibold text-gray-400">Total Contracts</p>
                            <p className="text-xl font-semibold text-gray-900 mt-1 italic">{contractStats.totalContracts}</p>
                        </div>
                        <div className="flex-shrink-0 text-gray-400">
                            <FileText className="h-4 w-4" />
                        </div>
                    </div>
                </div>

                <div className="bg-white p-3 rounded-lg border border-green-100">
                    <div className="flex justify-between items-start">
                        <div>
                            <p className="text-xs font-semibold text-green-600">Active</p>
                            <p className="text-xl font-semibold text-green-600 mt-1 italic">{contractStats.active}</p>
                        </div>
                        <div className="flex-shrink-0 text-gray-400">
                            <CheckCircle2 className="h-4 w-4" />
                        </div>
                    </div>
                </div>

                <div className="bg-white p-3 rounded-lg border border-yellow-100">
                    <div className="flex justify-between items-start">
                        <div>
                            <p className="text-xs font-semibold text-yellow-600">Expiring Soon</p>
                            <p className="text-xl font-semibold text-yellow-600 mt-1 italic">{contractStats.expiringSoon}</p>
                        </div>
                        <div className="flex-shrink-0 text-gray-400">
                            <AlertTriangle className="h-4 w-4" />
                        </div>
                    </div>
                </div>

                <div className="bg-white p-3 rounded-lg border border-red-100">
                    <div className="flex justify-between items-start">
                        <div>
                            <p className="text-xs font-semibold text-red-600">Expired</p>
                            <p className="text-xl font-semibold text-red-600 mt-1 italic">{contractStats.expired}</p>
                        </div>
                        <div className="flex-shrink-0 text-gray-400">
                            <XCircle className="h-4 w-4" />
                        </div>
                    </div>
                </div>

                <div className="bg-white p-3 rounded-lg border border-blue-100">
                    <div className="flex justify-between items-start">
                        <div>
                            <p className="text-xs font-semibold text-blue-600">Draft / Pending</p>
                            <p className="text-xl font-semibold text-blue-600 mt-1 italic">{contractStats.pendingRenewal}</p>
                        </div>
                        <div className="flex-shrink-0 text-gray-400">
                            <Clock className="h-4 w-4" />
                        </div>
                    </div>
                </div>

                <div className="bg-gray-900 p-3 rounded-lg text-white">
                    <div className="flex justify-between items-start">
                        <div>
                            <p className="text-xs font-semibold text-gray-500">Total Value</p>
                            <p className="text-xl font-semibold text-white mt-1 italic">
                                ₹{((Number(contractStats.totalValue) || 0) / 1000000).toFixed(2)}M
                            </p>
                        </div>
                        <div className="flex-shrink-0 text-gray-400">
                            <DollarSign className="h-4 w-4" />
                        </div>
                    </div>
                </div>
            </div>

            {loadError && (
                <div className="bg-red-50 border border-red-200 text-red-700 px-3 py-2 rounded-lg text-sm">
                    {loadError}
                </div>
            )}
            {notice && (
                <div className="bg-green-50 border border-green-200 text-green-700 px-3 py-2 rounded-lg text-sm flex justify-between">
                    <span>{notice}</span>
                    <button onClick={() => setNotice(null)} className="text-green-700">×</button>
                </div>
            )}

            {/* Filters & Search */}
            <div className="bg-white rounded-lg border border-gray-100 p-3">
                <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2">
                    <div className="flex items-center gap-2 flex-wrap">
                        {['all', 'active', 'expiring', 'expired', 'pending', 'review'].map((f) => (
                            <button
                                key={f}
                                onClick={() => setFilter(f)}
                                className={`px-3 py-1.5 rounded-lg text-xs font-semibold uppercase transition-colors ${filter === f
                                        ? 'bg-orange-600 text-white'
                                        : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                                    }`}
                            >
                                {f === 'review' ? 'review due' : f}
                            </button>
                        ))}
                    </div>
                    <div className="relative w-full sm:w-64">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
                        <input
                            type="text"
                            placeholder="Search contracts..."
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            className="h-8 w-full pl-8 rounded border border-gray-300 px-2 text-sm"
                        />
                    </div>
                </div>
            </div>

            {/* Contracts Table */}
            <div className="bg-white rounded-lg border border-gray-100 overflow-hidden">
                <div className="overflow-x-auto">
                    <DataGrid search={false}>
                        <thead className="font-semibold text-gray-400">
                            <tr>
                                <th>Contract ID</th>
                                <th>Carrier</th>
                                <th>Type</th>
                                <th>Duration</th>
                                <th className="text-center">Value</th>
                                <th className="text-center">SLA</th>
                                <th className="text-center">Term</th>
                                <th className="text-center">Status</th>
                                <th className="text-right">Actions</th>
                            </tr>
                        </thead>
                        <tbody>
                            {filteredContracts.map((contract) => (
                                <tr key={contract.id} onClick={() => setViewing(contract)} className="group cursor-pointer">
                                    <td>
                                        <span className="font-semibold text-gray-900 group-hover:text-orange-600 transition-colors">
                                            {contract.contractNo}
                                        </span>
                                    </td>
                                    <td>
                                        <div className="flex items-center gap-3">
                                            <div>
                                                <span className="font-semibold text-gray-900">{contract.carrier}</span>
                                                <p className="text-xs text-gray-400">{contract.name}</p>
                                            </div>
                                        </div>
                                    </td>
                                    <td>
                                        <span className="text-xs font-semibold text-gray-600 bg-gray-100 px-2 py-1 rounded capitalize">
                                            {contract.type}
                                        </span>
                                    </td>
                                    <td>
                                        <div className="text-xs">
                                            <p className="text-gray-600 font-semibold">{contract.startDate}</p>
                                            <p className="text-gray-400">to {contract.endDate}</p>
                                        </div>
                                    </td>
                                    <td className="text-center">
                                        <span className="font-semibold text-gray-900">₹{(contract.value ?? 0).toLocaleString()}</span>
                                    </td>
                                    <td className="text-center">
                                        <span className="text-xs font-semibold text-blue-600">{contract.sla}</span>
                                    </td>
                                    <td className="text-center">
                                        <div className="text-xs">
                                            <p className="font-semibold text-gray-900">
                                                {contract.status === 'active' ? `${contract.daysToExpiry} days left` : '—'}
                                            </p>
                                            <p className="text-gray-400">{contract.reviewDue ? 'Rate review due' : ''}</p>
                                        </div>
                                    </td>
                                    <td className="text-center">
                                        <div>
                                            <span className={`inline-block px-2 py-0.5 rounded text-xs font-semibold uppercase border ${getStatusColor(contract)}`}>
                                                {contract.expiring ? 'Expiring Soon' : STATUS_LABEL[contract.status] ?? contract.status}
                                            </span>
                                            <p className={`text-xs mt-1 font-semibold ${getRenewalColor(contract.renewalStatus)}`}>
                                                {contract.renewalStatus}
                                            </p>
                                        </div>
                                    </td>
                                    <td className="text-right">
                                        <div className="relative flex items-center gap-2 justify-end" onClick={(e) => e.stopPropagation()}>
                                            <Button variant="ghost" size="icon" onClick={() => setViewing(contract)} title="View" className="h-7 w-7">
                                                <Eye />
                                            </Button>
                                            {contract.status === 'draft' && (
                                                <Button variant="ghost" size="icon" onClick={() => setForm({ record: contract })} title="Edit draft" className="h-7 w-7">
                                                    <Edit />
                                                </Button>
                                            )}
                                            {actionsFor(contract).length > 0 && (
                                                <Button variant="ghost" size="icon" onClick={() => setMenuFor(menuFor === contract.id ? null : contract.id)} title="Actions" className="h-7 w-7">
                                                    <MoreVertical />
                                                </Button>
                                            )}
                                            {menuFor === contract.id && (
                                                <div className="absolute right-0 top-8 z-10 w-48 bg-white border border-gray-200 rounded-lg shadow-xl py-1 text-left">
                                                    {actionsFor(contract).map((a) => (
                                                        <button key={a.key} disabled={busy} onClick={() => runAction(contract, a.key)} className="block w-full text-left px-3 py-1.5 text-xs hover:bg-gray-50 disabled:opacity-50">
                                                            {a.label}
                                                        </button>
                                                    ))}
                                                </div>
                                            )}
                                        </div>
                                    </td>
                                </tr>
                            ))}
                            {filteredContracts.length === 0 && (
                                <tr><td colSpan={9} className="text-center text-gray-400">No contracts match.</td></tr>
                            )}
                        </tbody>
                    </DataGrid>
                </div>
            </div>

            {/* Alert Banners */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                <div className="bg-yellow-50 p-3 rounded-lg border border-yellow-100 flex items-start gap-2">
                    <div className="flex-shrink-0 text-gray-400">
                        <AlertTriangle className="h-4 w-4" />
                    </div>
                    <div>
                        <h4 className="text-sm font-semibold text-yellow-800 mb-1">Expiring Soon</h4>
                        <p className="text-xs text-yellow-700">
                            {expiringNames.length
                                ? `${expiringNames.join(', ')} ${expiringNames.length === 1 ? 'contract expires' : 'contracts expire'} within 90 days. Review and draft renewals.`
                                : 'No active contract expires within 90 days.'}
                        </p>
                        <button onClick={() => setFilter('expiring')} className="mt-2 text-xs font-semibold text-yellow-800 flex items-center gap-1 hover:text-yellow-900 capitalize">
                            Review Contracts <ChevronRight className="w-3 h-3" />
                        </button>
                    </div>
                </div>

                <div className="bg-blue-50 p-3 rounded-lg border border-blue-100 flex items-start gap-2">
                    <div className="flex-shrink-0 text-gray-400">
                        <AlertCircle className="h-4 w-4" />
                    </div>
                    <div>
                        <h4 className="text-sm font-semibold text-blue-800 mb-1">Rate Review Due</h4>
                        <p className="text-xs text-blue-700">
                            {reviewDue
                                ? `Annual rate review is due for ${reviewDue} active contract${reviewDue === 1 ? '' : 's'} (in force for a year or more).`
                                : 'No active contract is due its annual rate review.'}
                        </p>
                        <button onClick={() => setFilter('review')} className="mt-2 text-xs font-semibold text-blue-800 flex items-center gap-1 hover:text-blue-900 capitalize">
                            Show Review Due <ChevronRight className="w-3 h-3" />
                        </button>
                    </div>
                </div>
            </div>

            {form && (
                <RecordFormDialog
                    title={form.record ? `Edit ${form.record.contractNo}` : 'New carrier contract'}
                    subtitle="Contracts start as drafts and come into force once approved."
                    fields={CONTRACT_FIELDS}
                    initial={form.record ? { ...form.record, contractName: form.record.name, contractType: form.record.type, minimumGuarantee: form.record.value } : { contractType: 'annual' }}
                    submitLabel={form.record ? 'Save changes' : 'Create draft'}
                    onSubmit={save}
                    onClose={() => setForm(null)}
                />
            )}
            {viewing && (
                <RecordDetailsDialog
                    title={`${viewing.contractNo} · ${viewing.carrier}`}
                    record={{ ...viewing, status: STATUS_LABEL[viewing.status] ?? viewing.status }}
                    hide={['id', 'carrierId', 'companyId', 'expiring', 'reviewDue']}
                    onClose={() => setViewing(null)}
                    actions={actionsFor(viewing).map((a) => (
                        <Button variant="outline" key={a.key} disabled={busy} onClick={() => runAction(viewing, a.key)}>
                            {a.label}
                        </Button>
                    ))}
                />
            )}
        </div>
    );
}
