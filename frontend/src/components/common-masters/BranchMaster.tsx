'use client';

import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import { percentText } from '@/lib/date-text';
import React, { useState, useMemo, useEffect } from 'react';
import {
  Building2, Plus, Search, Filter, Edit2, Trash2, MoreVertical,
  MapPin, Phone, Mail, Globe, Users, Calendar, Clock,
  TrendingUp, AlertTriangle, CheckCircle2, XCircle, AlertCircle,
  DollarSign, Shield, FileText, Package, Truck, CreditCard
} from 'lucide-react';
import { commonMastersService, Branch as ApiBranch } from '@/services/common-masters.service';
import { WarehouseOptions } from '@/components/ui/MasterOptions';
import { lookup } from '@/lib/lookup';
import { pick, useFormDraft, withSaved } from '@/lib/form-draft';

interface Branch {
  id: string;
  code: string;
  name: string;
  type: 'Head Office' | 'Branch' | 'Regional Office' | 'Sales Office' | 'Service Center';
  companyId: string;
  companyName: string;
  address: {
    line1: string;
    line2?: string;
    city: string;
    state: string;
    country: string;
    pincode: string;
    landmark?: string;
  };
  contact: {
    phone: string;
    altPhone?: string;
    fax?: string;
    email: string;
    website?: string;
  };
  registration: {
    gstNo?: string;
    panNo?: string;
    tanNo?: string;
    cinNo?: string;
    licenseNo?: string;
    registrationNo?: string;
  };
  banking: {
    bankName: string;
    accountNo: string;
    accountName: string;
    ifscCode: string;
    swiftCode?: string;
    branchAddress?: string;
  };
  operational: {
    branchManager: string;
    employees: number;
    departments: string[];
    costCenter?: string;
    profitCenter?: string;
    businessSegment?: string;
  };
  accounting: {
    currency: string;
    fiscalYear: string;
    taxRegion: string;
    chartOfAccounts: string;
    cashAccount?: string;
    bankAccount?: string;
  };
  settings: {
    inventoryEnabled: boolean;
    salesEnabled: boolean;
    purchaseEnabled: boolean;
    manufacturingEnabled: boolean;
    serviceEnabled: boolean;
    warehouseLinked?: string;
  };
  performance: {
    revenue?: number;
    expenses?: number;
    profit?: number;
    targetRevenue?: number;
    employeeProductivity?: number;
  };
  status: 'Active' | 'Inactive' | 'Under Setup' | 'Closed';
  metadata: {
    createdAt: Date;
    updatedAt: Date;
    createdBy: string;
    updatedBy: string;
  };
}

// The parts of the form kept in the record's `details`.
const DETAIL_KEYS: Array<keyof Branch> = [
  'code', 'type', 'address', 'contact', 'registration', 'banking', 'operational', 'accounting', 'settings', 'status',
];

// An API branch as the form and list show it: its own columns, the saved
// details, and empty values for whatever was never filled in.
const toBranch = (b: Partial<ApiBranch>): Branch => {
  const branch = withSaved(emptyBranch(b), b.details);
  // Whether it is in use is the record's own column.
  if (b.isActive === false && branch.status === 'Active') branch.status = 'Inactive';
  return branch;
};

const emptyBranch = (b: Partial<ApiBranch>): Branch => ({
  id: b.id ?? '',
  code: '',
  name: b.name ?? '',
  type: 'Branch',
  companyId: b.companyId ?? '',
  companyName: '',
  address: {
    line1: b.address || '',
    city: b.city?.name || '',
    state: '',
    country: '',
    pincode: '',
  },
  contact: {
    phone: '',
    email: '',
  },
  registration: {},
  banking: {
    bankName: '',
    accountNo: '',
    accountName: '',
    ifscCode: '',
  },
  operational: {
    branchManager: '',
    employees: 0,
    departments: [],
  },
  accounting: {
    currency: 'INR',
    fiscalYear: 'April-March',
    taxRegion: '',
    chartOfAccounts: '',
  },
  settings: {
    inventoryEnabled: false,
    salesEnabled: false,
    purchaseEnabled: false,
    manufacturingEnabled: false,
    serviceEnabled: false,
  },
  performance: {},
  status: b.isActive === false ? 'Inactive' : 'Active',
  metadata: {
    createdAt: new Date(b.createdAt ?? Date.now()),
    updatedAt: new Date(b.updatedAt ?? Date.now()),
    createdBy: '',
    updatedBy: '',
  },
});

export default function BranchMaster() {
  const [branches, setBranches] = useState<Branch[]>([]);
  const [selectedBranch, setSelectedBranch] = useState<Branch | null>(null);
  const { draft, setDraft, onFieldChange } = useFormDraft<Branch>();
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterType, setFilterType] = useState<string>('All');
  const [filterStatus, setFilterStatus] = useState<string>('All');
  const [currentTab, setCurrentTab] = useState('basic');

  const loadBranches = async () => {
    try {
      const data = await commonMastersService.getAllBranches();
      setBranches(data.map(toBranch));
    } catch (error) {
      console.error('Failed to load branches:', error);
    }
  };

  useEffect(() => {
    loadBranches();
  }, []);

  const handleEdit = (branch: Branch) => {
    setSelectedBranch(branch);
    setDraft(branch);
    setIsModalOpen(true);
    setCurrentTab('basic');
  };

  const handleDelete = async (id: string) => {
    if (confirm('Are you sure you want to delete this branch?')) {
      try {
        await commonMastersService.deleteBranch(id);
        await loadBranches();
      } catch (error) {
        console.error('Failed to delete branch:', error);
      }
    }
  };

  const handleSave = async () => {
    const name = draft?.name.trim();
    if (!draft || !name) {
      alert('Branch Name is required.');
      return;
    }
    try {
      const payload = {
        name,
        address: draft.address.line1,
        isActive: draft.status !== 'Inactive' && draft.status !== 'Closed',
        details: pick(draft, DETAIL_KEYS),
      };
      if (selectedBranch) {
        await commonMastersService.updateBranch(selectedBranch.id, payload);
      } else {
        await commonMastersService.createBranch({ ...payload, companyId: 'default-company-id' });
      }
      setIsModalOpen(false);
      await loadBranches();
    } catch (error) {
      console.error('Failed to save branch:', error);
      alert(error instanceof Error ? error.message : 'Failed to save branch.');
    }
  };

  const getStatusBadge = (status: string) => {
    const statusConfig = {
      'Active': { bg: 'bg-green-100', text: 'text-green-800', icon: CheckCircle2 },
      'Inactive': { bg: 'bg-gray-100', text: 'text-gray-800', icon: XCircle },
      'Under Setup': { bg: 'bg-yellow-100', text: 'text-yellow-800', icon: AlertCircle },
      'Closed': { bg: 'bg-red-100', text: 'text-red-800', icon: XCircle }
    };
    const config = lookup(statusConfig, status);
    const Icon = config.icon;
    return (
      <span className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-xs font-medium ${config.bg} ${config.text}`}>
        <Icon className="h-3 w-3" />
        {status}
      </span>
    );
  };

  const getTypeBadge = (type: string) => {
    const typeConfig = {
      'Head Office': { bg: 'bg-purple-100', text: 'text-purple-800' },
      'Branch': { bg: 'bg-blue-100', text: 'text-blue-800' },
      'Regional Office': { bg: 'bg-indigo-100', text: 'text-indigo-800' },
      'Sales Office': { bg: 'bg-green-100', text: 'text-green-800' },
      'Service Center': { bg: 'bg-orange-100', text: 'text-orange-800' }
    };
    const config = lookup(typeConfig, type);
    return (
      <span className={`inline-flex items-center px-1.5 py-0.5 rounded text-xs font-medium ${config.bg} ${config.text}`}>
        {type}
      </span>
    );
  };

  const filteredBranches = useMemo(() => {
    return branches.filter(branch => {
      const matchesSearch = (branch.name ?? '').toLowerCase().includes(searchTerm.toLowerCase()) ||
                           (branch.code ?? '').toLowerCase().includes(searchTerm.toLowerCase()) ||
                           (branch.address.city ?? '').toLowerCase().includes(searchTerm.toLowerCase());
      const matchesType = filterType === 'All' || branch.type === filterType;
      const matchesStatus = filterStatus === 'All' || branch.status === filterStatus;
      return matchesSearch && matchesType && matchesStatus;
    });
  }, [branches, searchTerm, filterType, filterStatus]);

  return (
    <div className="p-3">
      <div className="mb-2">
        <h2 className="text-base font-semibold mb-2">Branch Master</h2>
        <p className="text-gray-600">Manage branch offices and operational locations</p>
      </div>

      <div className="bg-white rounded-lg">
        <div className="p-3 border-b border-gray-200">
          <div className="flex flex-col sm:flex-row gap-2 items-start sm:items-center justify-between">
            <div className="flex flex-1 gap-2">
              <div className="relative flex-1 max-w-md">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
                <input
                  type="text"
                  placeholder="Search branches..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="h-8 pl-8 w-full rounded border border-gray-300 px-2 text-sm"
                />
              </div>
              <select
                value={filterType}
                onChange={(e) => setFilterType(e.target.value)}
                className="h-8 rounded border border-gray-300 px-2 text-sm"
              >
                <option value="All">All Types</option>
                <option value="Head Office">Head Office</option>
                <option value="Branch">Branch</option>
                <option value="Regional Office">Regional Office</option>
                <option value="Sales Office">Sales Office</option>
                <option value="Service Center">Service Center</option>
              </select>
              <select
                value={filterStatus}
                onChange={(e) => setFilterStatus(e.target.value)}
                className="h-8 rounded border border-gray-300 px-2 text-sm"
              >
                <option value="All">All Status</option>
                <option value="Active">Active</option>
                <option value="Inactive">Inactive</option>
                <option value="Under Setup">Under Setup</option>
                <option value="Closed">Closed</option>
              </select>
            </div>
            <Button
              onClick={() => {
                setSelectedBranch(null); setDraft(toBranch({}));
                setIsModalOpen(true);
                setCurrentTab('basic');
              }}
            >
              <Plus />
              Add Branch
            </Button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <DataGrid search={false}>
            <thead>
              <tr>
                <th>
                  Branch
                </th>
                <th>
                  Type & Company
                </th>
                <th>
                  Location
                </th>
                <th>
                  Contact
                </th>
                <th>
                  Operations
                </th>
                <th>
                  Performance
                </th>
                <th>
                  Status
                </th>
                <th>
                  Actions
                </th>
              </tr>
            </thead>
            <tbody>
              {filteredBranches.map((branch) => (
                <tr key={branch.id}>
                  <td>
                    <div>
                      <div className="font-medium text-gray-900">{branch.name}</div>
                      <div className="text-gray-500">{branch.code}</div>
                    </div>
                  </td>
                  <td>
                    <div className="space-y-1">
                      {getTypeBadge(branch.type)}
                      <div className="text-xs text-gray-600">{branch.companyName}</div>
                    </div>
                  </td>
                  <td>
                    <div>
                      <div className="flex items-center gap-1">
                        <MapPin className="h-3 w-3 text-gray-400" />
                        <span>{branch.address.city}, {branch.address.state}</span>
                      </div>
                      <div className="text-xs text-gray-500">{branch.address.country}</div>
                    </div>
                  </td>
                  <td>
                    <div>
                      <div className="flex items-center gap-1">
                        <Phone className="h-3 w-3 text-gray-400" />
                        <span className="text-xs">{branch.contact.phone}</span>
                      </div>
                      <div className="flex items-center gap-1 mt-1">
                        <Mail className="h-3 w-3 text-gray-400" />
                        <span className="text-xs text-gray-600">{branch.contact.email}</span>
                      </div>
                    </div>
                  </td>
                  <td>
                    <div>
                      <div className="flex items-center gap-1">
                        <Users className="h-3 w-3 text-gray-400" />
                        <span>{branch.operational.employees} employees</span>
                      </div>
                      <div className="text-xs text-gray-500">
                        Manager: {branch.operational.branchManager}
                      </div>
                    </div>
                  </td>
                  <td>
                    {branch.performance?.revenue && (
                      <div>
                        <div className="font-medium">
                          ₹{((Number(branch.performance.revenue) || 0) / 1000000).toFixed(1)}M
                        </div>
                        <div className="text-xs text-gray-500">
                          Profit: {branch.performance.profit &&
                            percentText(branch.performance.profit, branch.performance.revenue, 1)}%
                        </div>
                      </div>
                    )}
                  </td>
                  <td>
                    {getStatusBadge(branch.status)}
                  </td>
                  <td>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => handleEdit(branch)}
                        className="text-blue-600 hover:text-blue-800"
                      >
                        <Edit2 className="h-4 w-4" />
                      </button>
                      <button
                        onClick={() => handleDelete(branch.id)}
                        className="text-red-600 hover:text-red-800"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </DataGrid>
        </div>
      </div>

      {isModalOpen && (
        <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg w-full  max-h-[90vh] overflow-hidden">
            <div className="p-3 border-b border-gray-200">
              <h3 className="text-sm font-semibold">
                {selectedBranch ? 'Edit Branch' : 'Add New Branch'}
              </h3>
            </div>

            <div className="flex border-b border-gray-200">
              {['basic', 'address', 'registration', 'banking', 'operational', 'accounting', 'settings'].map((tab) => (
                <button
                  key={tab}
                  onClick={() => setCurrentTab(tab)}
                  className={`px-4 py-2 font-medium capitalize ${
                    currentTab === tab
                      ? 'text-blue-600 border-b-2 border-blue-600'
                      : 'text-gray-500 hover:text-gray-700'
                  }`}
                >
                  {tab === 'basic' ? 'Basic Info' : tab}
                </button>
              ))}
            </div>

            <div className="p-3 overflow-y-auto max-h-[calc(90vh-180px)]" onChange={onFieldChange}>
              {currentTab === 'basic' && (
                <div className="space-y-2">
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">
                        Branch Code *
                      </label>
                      <input
                        type="text"
                        data-field="code"
                        defaultValue={draft?.code}
                        className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                        placeholder="BR-XXX-000"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">
                        Branch Name *
                      </label>
                      <input
                        type="text"
                        data-field="name"
                        defaultValue={draft?.name}
                        className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                        placeholder="Enter branch name"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">
                        Branch Type *
                      </label>
                      <select data-field="type" defaultValue={draft?.type || 'Branch'}
                              className="h-8 w-full rounded border border-gray-300 px-2 text-sm">
                        <option value="Head Office">Head Office</option>
                        <option value="Branch">Branch</option>
                        <option value="Regional Office">Regional Office</option>
                        <option value="Sales Office">Sales Office</option>
                        <option value="Service Center">Service Center</option>
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">
                        Phone *
                      </label>
                      <input
                        type="text"
                        data-field="contact.phone"
                        defaultValue={draft?.contact.phone}
                        className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                        placeholder="+91-xx-xxxxxxxx"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">
                        Email *
                      </label>
                      <input
                        type="email"
                        data-field="contact.email"
                        defaultValue={draft?.contact.email}
                        className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                        placeholder="branch@company.com"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Status
                    </label>
                    <select data-field="status" defaultValue={draft?.status || 'Active'}
                            className="h-8 w-full rounded border border-gray-300 px-2 text-sm">
                      <option value="Active">Active</option>
                      <option value="Inactive">Inactive</option>
                      <option value="Under Setup">Under Setup</option>
                      <option value="Closed">Closed</option>
                    </select>
                  </div>
                </div>
              )}

              {currentTab === 'address' && (
                <div className="space-y-2">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Address Line 1 *
                    </label>
                    <input
                      type="text"
                      data-field="address.line1"
                      defaultValue={draft?.address.line1}
                      className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Address Line 2
                    </label>
                    <input
                      type="text"
                      data-field="address.line2"
                      defaultValue={draft?.address.line2}
                      className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">
                        City *
                      </label>
                      <input
                        type="text"
                        data-field="address.city"
                        defaultValue={draft?.address.city}
                        className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">
                        State/Province *
                      </label>
                      <input
                        type="text"
                        data-field="address.state"
                        defaultValue={draft?.address.state}
                        className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">
                        Country *
                      </label>
                      <input
                        type="text"
                        data-field="address.country"
                        defaultValue={draft?.address.country}
                        className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">
                        PIN/ZIP Code *
                      </label>
                      <input
                        type="text"
                        data-field="address.pincode"
                        defaultValue={draft?.address.pincode}
                        className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Landmark
                    </label>
                    <input
                      type="text"
                      data-field="address.landmark"
                      defaultValue={draft?.address.landmark}
                      className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                    />
                  </div>
                </div>
              )}

              {currentTab === 'registration' && (
                <div className="space-y-2">
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">
                        GST Number
                      </label>
                      <input
                        type="text"
                        data-field="registration.gstNo"
                        defaultValue={draft?.registration.gstNo}
                        className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">
                        PAN Number
                      </label>
                      <input
                        type="text"
                        data-field="registration.panNo"
                        defaultValue={draft?.registration.panNo}
                        className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">
                        TAN Number
                      </label>
                      <input
                        type="text"
                        data-field="registration.tanNo"
                        defaultValue={draft?.registration.tanNo}
                        className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">
                        CIN Number
                      </label>
                      <input
                        type="text"
                        data-field="registration.cinNo"
                        defaultValue={draft?.registration.cinNo}
                        className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">
                        License Number
                      </label>
                      <input
                        type="text"
                        data-field="registration.licenseNo"
                        defaultValue={draft?.registration.licenseNo}
                        className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">
                        Registration Number
                      </label>
                      <input
                        type="text"
                        data-field="registration.registrationNo"
                        defaultValue={draft?.registration.registrationNo}
                        className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                      />
                    </div>
                  </div>
                </div>
              )}

              {currentTab === 'banking' && (
                <div className="space-y-2">
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">
                        Bank Name *
                      </label>
                      <input
                        type="text"
                        data-field="banking.bankName"
                        defaultValue={draft?.banking.bankName}
                        className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">
                        Account Number *
                      </label>
                      <input
                        type="text"
                        data-field="banking.accountNo"
                        defaultValue={draft?.banking.accountNo}
                        className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Account Name *
                    </label>
                    <input
                      type="text"
                      data-field="banking.accountName"
                      defaultValue={draft?.banking.accountName}
                      className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">
                        IFSC Code *
                      </label>
                      <input
                        type="text"
                        data-field="banking.ifscCode"
                        defaultValue={draft?.banking.ifscCode}
                        className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">
                        SWIFT Code
                      </label>
                      <input
                        type="text"
                        data-field="banking.swiftCode"
                        defaultValue={draft?.banking.swiftCode}
                        className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Bank Branch Address
                    </label>
                    <textarea
                      data-field="banking.branchAddress"
                      defaultValue={draft?.banking.branchAddress}
                      className="py-1.5 w-full rounded border border-gray-300 px-2 text-sm"
                      rows={2}
                    />
                  </div>
                </div>
              )}

              {currentTab === 'operational' && (
                <div className="space-y-2">
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">
                        Branch Manager *
                      </label>
                      <input
                        type="text"
                        data-field="operational.branchManager"
                        defaultValue={draft?.operational.branchManager}
                        className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">
                        Number of Employees
                      </label>
                      <input
                        type="number"
                        data-field="operational.employees"
                        defaultValue={draft?.operational.employees}
                        className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Departments
                    </label>
                    <div className="flex flex-wrap gap-2">
                      {['Admin', 'Finance', 'HR', 'IT', 'Operations', 'Sales', 'Service', 'Production'].map(dept => (
                        <label key={dept} className="flex items-center">
                          <input
                            type="checkbox"
                            data-field="operational.departments" data-option={dept}
                            defaultChecked={draft?.operational.departments?.includes(dept)}
                            className="mr-2"
                          />
                          <span className="text-sm">{dept}</span>
                        </label>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">
                        Cost Center
                      </label>
                      <input
                        type="text"
                        data-field="operational.costCenter"
                        defaultValue={draft?.operational.costCenter}
                        className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">
                        Profit Center
                      </label>
                      <input
                        type="text"
                        data-field="operational.profitCenter"
                        defaultValue={draft?.operational.profitCenter}
                        className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Business Segment
                    </label>
                    <input
                      type="text"
                      data-field="operational.businessSegment"
                      defaultValue={draft?.operational.businessSegment}
                      className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                    />
                  </div>
                </div>
              )}

              {currentTab === 'accounting' && (
                <div className="space-y-2">
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">
                        Currency *
                      </label>
                      <select data-field="accounting.currency" defaultValue={draft?.accounting.currency || 'INR'}
                              className="h-8 w-full rounded border border-gray-300 px-2 text-sm">
                        <option value="INR">INR - Indian Rupee</option>
                        <option value="USD">USD - US Dollar</option>
                        <option value="EUR">EUR - Euro</option>
                        <option value="GBP">GBP - British Pound</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">
                        Fiscal Year *
                      </label>
                      <select data-field="accounting.fiscalYear" defaultValue={draft?.accounting.fiscalYear || 'April-March'}
                              className="h-8 w-full rounded border border-gray-300 px-2 text-sm">
                        <option value="April-March">April - March</option>
                        <option value="January-December">January - December</option>
                        <option value="July-June">July - June</option>
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">
                        Tax Region
                      </label>
                      <input
                        type="text"
                        data-field="accounting.taxRegion"
                        defaultValue={draft?.accounting.taxRegion}
                        className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">
                        Chart of Accounts
                      </label>
                      <input
                        type="text"
                        data-field="accounting.chartOfAccounts"
                        defaultValue={draft?.accounting.chartOfAccounts}
                        className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">
                        Cash Account
                      </label>
                      <input
                        type="text"
                        data-field="accounting.cashAccount"
                        defaultValue={draft?.accounting.cashAccount}
                        className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">
                        Bank Account
                      </label>
                      <input
                        type="text"
                        data-field="accounting.bankAccount"
                        defaultValue={draft?.accounting.bankAccount}
                        className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                      />
                    </div>
                  </div>
                </div>
              )}

              {currentTab === 'settings' && (
                <div className="space-y-2">
                  <div className="space-y-3">
                    <label className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        data-field="settings.inventoryEnabled"
                        defaultChecked={draft?.settings.inventoryEnabled}
                        className="rounded"
                      />
                      <span className="text-sm font-medium text-gray-700">
                        Inventory Management Enabled
                      </span>
                    </label>

                    <label className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        data-field="settings.salesEnabled"
                        defaultChecked={draft?.settings.salesEnabled}
                        className="rounded"
                      />
                      <span className="text-sm font-medium text-gray-700">
                        Sales Module Enabled
                      </span>
                    </label>

                    <label className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        data-field="settings.purchaseEnabled"
                        defaultChecked={draft?.settings.purchaseEnabled}
                        className="rounded"
                      />
                      <span className="text-sm font-medium text-gray-700">
                        Purchase Module Enabled
                      </span>
                    </label>

                    <label className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        data-field="settings.manufacturingEnabled"
                        defaultChecked={draft?.settings.manufacturingEnabled}
                        className="rounded"
                      />
                      <span className="text-sm font-medium text-gray-700">
                        Manufacturing Module Enabled
                      </span>
                    </label>

                    <label className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        data-field="settings.serviceEnabled"
                        defaultChecked={draft?.settings.serviceEnabled}
                        className="rounded"
                      />
                      <span className="text-sm font-medium text-gray-700">
                        Service Module Enabled
                      </span>
                    </label>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Linked Warehouse
                    </label>
                    {/* Controlled: the warehouses load after the field shows. The form's own onChange stores the choice. */}
                    <select data-field="settings.warehouseLinked" value={draft?.settings.warehouseLinked ?? ''} onChange={() => undefined}
                            className="h-8 w-full rounded border border-gray-300 px-2 text-sm">
                      <option value="">None</option>
                      <WarehouseOptions />
                    </select>
                  </div>
                </div>
              )}
            </div>

            <div className="p-3 border-t border-gray-200 flex justify-end gap-2">
              <Button
                variant="outline"
                onClick={() => setIsModalOpen(false)}
              >
                Cancel
              </Button>
              <Button
                onClick={handleSave}
              >
                {selectedBranch ? 'Update' : 'Create'} Branch
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}