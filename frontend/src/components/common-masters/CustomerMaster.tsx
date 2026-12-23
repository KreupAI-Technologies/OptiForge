'use client';

import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import React, { useState, useEffect } from 'react';
import {
  Plus,
  Search,
  Filter,
  Edit,
  Trash2,
  Eye,
  Phone,
  Mail,
  MapPin,
  Building,
  Star,
  DollarSign,
  CreditCard,
  FileText,
  Download,
  Upload,
  MoreHorizontal,
  Grid,
  List,
} from 'lucide-react';
import { commonMastersService, Customer } from '@/services/common-masters.service';
import { pickAndParseCsv } from '@/lib/import';
import { RecordDetailsDialog } from '@/components/logistics/RecordDialogs';
import { exportReport } from '@/lib/report-export';
import { HrPagesService } from '@/services/hr-pages.service';

/** Names for the pick lists, with the record's current value kept as an option. */
const withCurrent = (names: string[], current?: string) =>
  current && !names.includes(current) ? [current, ...names] : names;

const names = (rows: unknown, label: (r: any) => unknown): string[] =>
  Array.from(new Set((Array.isArray(rows) ? rows : []).map(label).filter(Boolean).map(String))).sort();

function useCustomerPickLists() {
  const [lists, setLists] = useState<{ priceLists: string[]; territories: string[]; salesReps: string[] }>({
    priceLists: [],
    territories: [],
    salesReps: [],
  });
  useEffect(() => {
    Promise.allSettled([
      commonMastersService.getAllPriceLists(),
      commonMastersService.getAllTerritories(),
      HrPagesService.employees<any[]>(),
    ]).then(([p, t, e]) => {
      const value = (r: PromiseSettledResult<unknown>) => (r.status === 'fulfilled' ? r.value : []);
      setLists({
        priceLists: names(value(p), (r) => r.priceListName ?? r.name ?? r.priceListCode),
        territories: names(value(t), (r) => r.name ?? r.code),
        salesReps: names(value(e), (r) => r.fullName ?? [r.firstName, r.lastName].filter(Boolean).join(' ')),
      });
    });
  }, []);
  return lists;
}

const CustomerMaster: React.FC = () => {
  const [viewingRecord, setViewingRecord] = useState<Record<string, unknown> | null>(null);
  const handleBulkImport = async () => {
    try {
      const rows = await pickAndParseCsv();
      if (!rows) return;
      if (rows.length === 0) { window.alert('The selected CSV file has no data rows.'); return; }
      const result = await commonMastersService.bulkCreate('customers', rows);
      await loadCustomers();
      window.alert(`Customer import: ${result.created} created, ${result.skipped} skipped (of ${result.total} rows).`);
    } catch (error) {
      window.alert(error instanceof Error ? error.message : 'Import failed. Check the CSV format and try again.');
    }
  };
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterType, setFilterType] = useState<string>('all');
  const [filterCategory, setFilterCategory] = useState<string>('all');
  const [filterStatus, setFilterStatus] = useState<string>('all');
  const [showModal, setShowModal] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState<Customer | null>(null);
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('list');
  const [activeTab, setActiveTab] = useState('basic');
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    loadCustomers();
  }, []);

  const [categories, setCategories] = useState<{ id: string; name: string }[]>([]);
  const [saveError, setSaveError] = useState<string | null>(null);

  useEffect(() => {
    commonMastersService.getAllCustomerCategories()
      .then((rows) => setCategories(rows.map((c: any) => ({ id: String(c.id), name: String(c.name ?? c.code ?? c.id) }))))
      .catch(() => setCategories([]));
  }, []);

  const loadCustomers = async () => {
    try {
      setIsLoading(true);
      const data = await commonMastersService.getAllCustomers();
      setCustomers(
        data.map((c) => ({
          ...c,
          address: c.address ?? {},
          creditInfo: c.creditInfo ?? {},
          salesInfo: c.salesInfo ?? {},
          taxInfo: c.taxInfo ?? {},
          pricing: c.pricing ?? {},
        })) as typeof data,
      );
    } catch (error) {
      console.error('Failed to load customers:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const filteredCustomers = customers.filter(customer => {
    const matchesSearch = (customer.customerName ?? '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      (customer.customerCode ?? '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      (customer.email ?? '').toLowerCase().includes(searchTerm.toLowerCase());
    const matchesType = filterType === 'all' || customer.customerType === filterType;
    const matchesCategory = filterCategory === 'all' || customer.categoryId === filterCategory;
    const matchesStatus = filterStatus === 'all' || customer.status === filterStatus;

    return matchesSearch && matchesType && matchesCategory && matchesStatus;
  });

  const handleAddCustomer = () => {
    setSaveError(null);
    setEditingCustomer(null);
    setShowModal(true);
    setActiveTab('basic');
  };

  const handleEditCustomer = (customer: Customer) => {
    setSaveError(null);
    setEditingCustomer(customer);
    setShowModal(true);
    setActiveTab('basic');
  };

  const handleDeleteCustomer = async (id: string) => {
    if (!confirm('Are you sure you want to delete this customer?')) return;
    setSaveError(null);
    try {
      await commonMastersService.deleteCustomer(id);
      await loadCustomers();
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Could not delete the customer');
    }
  };

  const handleSaveCustomer = async (customerData: Record<string, any>) => {
    const fields = ['customerCode', 'customerName', 'customerType', 'status', 'categoryId', 'contactPerson', 'email', 'phone', 'mobile', 'website', 'address', 'billingAddress', 'taxInfo', 'creditInfo', 'pricing', 'salesInfo'];
    const body: Record<string, any> = {};
    for (const key of fields) {
      if (customerData[key] !== undefined) body[key] = customerData[key];
    }
    body.categoryId = body.categoryId || null;
    setSaveError(null);
    try {
      if (editingCustomer) await commonMastersService.updateCustomer(editingCustomer.id, body);
      else await commonMastersService.createCustomer(body as any);
      setShowModal(false);
      await loadCustomers();
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Could not save the customer';
      setSaveError(message);
      throw err;
    }
  };

  const getStatusBadge = (status: string) => {
    const colors = {
      active: 'bg-green-100 text-green-800',
      inactive: 'bg-yellow-100 text-yellow-800',
      blocked: 'bg-red-100 text-red-800'
    };
    return `px-2 py-1 rounded-full text-xs font-medium ${colors[status as keyof typeof colors]}`;
  };

  const getRatingBadge = (rating: string) => {
    const colors = {
      excellent: 'bg-green-100 text-green-800',
      good: 'bg-blue-100 text-blue-800',
      fair: 'bg-yellow-100 text-yellow-800',
      poor: 'bg-red-100 text-red-800'
    };
    return `px-2 py-1 rounded-full text-xs font-medium ${colors[rating as keyof typeof colors]}`;
  };

  return (
    <div className="p-3">
      {viewingRecord && (
        <RecordDetailsDialog title={String(viewingRecord.customerName ?? 'Customer')} record={viewingRecord} onClose={() => setViewingRecord(null)} />
      )}
      <div className="mb-3">
        <div className="flex items-center justify-between mb-2">
          <div>
            <h1 className="text-xl font-semibold text-gray-900 flex items-center gap-2">
              Customer Master
            </h1>
            <p className="text-gray-600">Manage customer information and relationships</p>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" onClick={handleBulkImport}>
              <Upload />
              Import
            </Button>
            <Button variant="outline" onClick={() => exportReport('Customers', filteredCustomers)}>
              <Download />
              Export
            </Button>
            <Button
              onClick={handleAddCustomer}
            >
              <Plus />
              Add Customer
            </Button>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row gap-2 mb-2">
          <div className="flex-1 relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
            <input
              type="text"
              placeholder="Search customers..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="h-8 w-full pl-8 rounded border border-gray-300 px-2 text-sm"
            />
          </div>
          <select
            value={filterType}
            onChange={(e) => setFilterType(e.target.value)}
            className="h-8 rounded border border-gray-300 px-2 text-sm"
          >
            <option value="all">All Types</option>
            <option value="individual">Individual</option>
            <option value="business">Business</option>
            <option value="government">Government</option>
          </select>
          <select
            value={filterCategory}
            onChange={(e) => setFilterCategory(e.target.value)}
            className="h-8 rounded border border-gray-300 px-2 text-sm"
          >
            <option value="all">All Categories</option>
            {categories.map(category => (<option key={category.id} value={category.id}>{category.name}</option>
            ))}
          </select>
          <select
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value)}
            className="h-8 rounded border border-gray-300 px-2 text-sm"
          >
            <option value="all">All Status</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
            <option value="blocked">Blocked</option>
          </select>
          <div className="flex border border-gray-300 rounded-lg">
            <button
              onClick={() => setViewMode('list')}
              className={`px-3 py-2 ${viewMode === 'list' ? 'bg-blue-600 text-white' : 'text-gray-600 hover:bg-gray-50'}`}
            >
              <List className="w-4 h-4" />
            </button>
            <button
              onClick={() => setViewMode('grid')}
              className={`px-3 py-2 ${viewMode === 'grid' ? 'bg-blue-600 text-white' : 'text-gray-600 hover:bg-gray-50'}`}
            >
              <Grid className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {viewMode === 'list' ? (
        <div className="bg-white rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <DataGrid search={false}>
              <thead>
                <tr>
                  <th>Customer</th>
                  <th>Type</th>
                  <th>Contact</th>
                  <th>Credit Info</th>
                  <th>Sales Info</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredCustomers.map((customer) => (
                  <tr key={customer.id}>
                    <td>
                      <div>
                        <div className="font-medium text-gray-900">{customer.customerName}</div>
                        <div className="text-gray-500">{customer.customerCode}</div>
                        <div className="text-gray-500">{customer.category?.name}</div>
                      </div>
                    </td>
                    <td>
                      <span className="capitalize text-gray-900">{customer.customerType}</span>
                    </td>
                    <td>
                      <div className="text-gray-900">{customer.contactPerson}</div>
                      <div className="text-gray-500 flex items-center gap-1">
                        <Mail className="w-3 h-3" />
                        {customer.email}
                      </div>
                      <div className="text-gray-500 flex items-center gap-1">
                        <Phone className="w-3 h-3" />
                        {customer.phone}
                      </div>
                    </td>
                    <td>
                      <div className="text-gray-900">${(customer.creditInfo.creditLimit ?? 0).toLocaleString()}</div>
                      <div className="text-gray-500">{customer.creditInfo.paymentTerms}</div>
                      <span className={getRatingBadge(customer.creditInfo.creditRating)}>
                        {customer.creditInfo.creditRating}
                      </span>
                    </td>
                    <td>
                      <div className="text-gray-900">${(customer.salesInfo.totalSales ?? 0).toLocaleString()}</div>
                      <div className="text-gray-500">{customer.salesInfo.salesRep}</div>
                      <div className="text-gray-500">Avg: ${(customer.salesInfo.averageOrderValue ?? 0).toLocaleString()}</div>
                    </td>
                    <td>
                      <span className={getStatusBadge(customer.status)}>
                        {customer.status}
                      </span>
                    </td>
                    <td className="font-medium">
                      <div className="flex items-center gap-2">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => handleEditCustomer(customer)}
                        >
                          <Edit />
                          <span className="text-gray-700">Edit</span>
                        </Button>
                        <Button variant="outline" size="sm" onClick={() => setViewingRecord(customer as unknown as Record<string, unknown>)}>
                          <Eye />
                          <span className="text-gray-700">View</span>
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => handleDeleteCustomer(customer.id)}
                        >
                          <Trash2 />
                          <span className="text-red-600">Delete</span>
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </DataGrid>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2">
          {filteredCustomers.map((customer) => (
            <div key={customer.id} className="bg-white rounded-lg p-3">
              <div className="flex justify-between items-start mb-2">
                <div>
                  <h3 className="text-sm font-semibold text-gray-900">{customer.customerName}</h3>
                  <p className="text-sm text-gray-500">{customer.customerCode}</p>
                  <span className="text-xs bg-gray-100 text-gray-800 px-1.5 py-0.5 rounded">{customer.category?.name}</span>
                </div>
                <div className="flex gap-1">
                  <button
                    onClick={() => handleEditCustomer(customer)}
                    className="text-blue-600 hover:text-blue-800"
                  >
                    <Edit className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => handleDeleteCustomer(customer.id)}
                    className="text-red-600 hover:text-red-800"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
              <div className="space-y-2 mb-2">
                <div className="flex items-center gap-2 text-sm text-gray-600">
                  <Mail className="w-4 h-4" />
                  {customer.email}
                </div>
                <div className="flex items-center gap-2 text-sm text-gray-600">
                  <Phone className="w-4 h-4" />
                  {customer.phone}
                </div>
                <div className="flex items-center gap-2 text-sm text-gray-600">
                  <MapPin className="w-4 h-4" />
                  {customer.address.city}, {customer.address.state}
                </div>
                <div className="flex items-center gap-2 text-sm text-gray-600">
                  <DollarSign className="w-4 h-4" />
                  Credit: ${(customer.creditInfo.creditLimit ?? 0).toLocaleString()}
                </div>
              </div>
              <div className="flex justify-between items-center">
                <span className={getStatusBadge(customer.status)}>
                  {customer.status}
                </span>
                <span className={getRatingBadge(customer.creditInfo.creditRating)}>
                  {customer.creditInfo.creditRating}
                </span>
              </div>
            </div>
          ))}
        </div>
      )}

      {saveError && !showModal && (
        <div className="fixed bottom-4 right-4 z-40 bg-red-50 border border-red-200 text-red-800 rounded-lg px-3 py-2 text-sm">{saveError}</div>
      )}
      {showModal && (
        <CustomerModal
          customer={editingCustomer}
        categories={categories}
        saveError={saveError}
          onSave={handleSaveCustomer}
          onClose={() => setShowModal(false)}
          activeTab={activeTab}
          setActiveTab={setActiveTab}
        />
      )}
    </div>
  );
}

export default CustomerMaster;

interface CustomerModalProps {
  customer: Customer | null;
  categories: { id: string; name: string }[];
  saveError: string | null;
  onSave: (customer: Record<string, any>) => Promise<void>;
  onClose: () => void;
  activeTab: string;
  setActiveTab: (tab: string) => void;
}

function CustomerModal({ customer, categories, saveError, onSave, onClose, activeTab, setActiveTab }: CustomerModalProps) {
  const { priceLists, territories, salesReps } = useCustomerPickLists();
  const [formData, setFormData] = useState({
    customerCode: customer?.customerCode || '',
    customerName: customer?.customerName || '',
    customerType: customer?.customerType || 'business',
    categoryId: customer?.categoryId || '',
    status: customer?.status || 'active',
    contactPerson: customer?.contactPerson || '',
    email: customer?.email || '',
    phone: customer?.phone || '',
    mobile: customer?.mobile || '',
    website: customer?.website || '',
    address: customer?.address || {
      line1: '',
      line2: '',
      city: '',
      state: '',
      country: '',
      postalCode: ''
    },
    billingAddress: customer?.billingAddress || {
      line1: '',
      line2: '',
      city: '',
      state: '',
      country: '',
      postalCode: ''
    },
    taxInfo: customer?.taxInfo || {
      taxId: '',
      vatNumber: '',
      taxClassification: ''
    },
    creditInfo: customer?.creditInfo || {
      creditLimit: 0,
      paymentTerms: 'Net 30',
      creditRating: 'good'
    },
    pricing: customer?.pricing || {
      priceList: '',
      discountPercentage: 0,
      currency: 'USD'
    },
    salesInfo: customer?.salesInfo || {
      salesRep: '',
      territory: '',
      totalSales: 0,
      lastOrderDate: '',
      averageOrderValue: 0
    }
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await onSave(formData).catch(() => undefined);
  };

  const tabs = [
    { id: 'basic', label: 'Basic Info', icon: Building },
    { id: 'contact', label: 'Contact & Address', icon: MapPin },
    { id: 'tax', label: 'Tax Info', icon: FileText },
    { id: 'credit', label: 'Credit & Payment', icon: CreditCard },
    { id: 'pricing', label: 'Pricing', icon: DollarSign },
    { id: 'sales', label: 'Sales Info', icon: Star }
  ];

  return (
    <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50">
      <div className="bg-white rounded-lg w-full max-h-[90vh] overflow-hidden">
        <div className="px-3 py-2 border-b border-gray-200">
          <h2 className="text-base font-semibold text-gray-900">
            {customer ? 'Edit Customer' : 'Add New Customer'}
          </h2>
        </div>

        <div className="flex border-b border-gray-200">
          {tabs.map(tab => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`px-4 py-3 text-sm font-medium border-b-2 ${activeTab === tab.id
                  ? 'border-blue-500 text-blue-600'
                  : 'border-transparent text-gray-500 hover:text-gray-700'
                  }`}
              >
                <div className="flex items-center gap-2">
                  <Icon className="w-4 h-4" />
                  {tab.label}
                </div>
              </button>
            );
          })}
        </div>

        <form onSubmit={handleSubmit} className="overflow-y-auto max-h-96">
          {saveError && (
            <div className="m-4 bg-red-50 border border-red-200 text-red-800 rounded-lg px-3 py-2 text-sm">{saveError}</div>
          )}
          <div className="px-3 py-2">
            {activeTab === 'basic' && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Customer Code</label>
                  <input
                    type="text"
                    value={formData.customerCode}
                    onChange={(e) => setFormData({ ...formData, customerCode: e.target.value })}
                    className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                    required
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Customer Name</label>
                  <input
                    type="text"
                    value={formData.customerName}
                    onChange={(e) => setFormData({ ...formData, customerName: e.target.value })}
                    className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                    required
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Customer Type</label>
                  <select
                    value={formData.customerType}
                    onChange={(e) => setFormData({ ...formData, customerType: e.target.value as any })}
                    className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                  >
                    <option value="individual">Individual</option>
                    <option value="business">Business</option>
                    <option value="government">Government</option>
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Category</label>
                  <select
                    value={formData.categoryId}
                    onChange={(e) => setFormData({ ...formData, categoryId: e.target.value })}
                    className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                  >
                    <option value="">Select Category</option>
                    {categories.map(category => (<option key={category.id} value={category.id}>{category.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Contact Person</label>
                  <input
                    type="text"
                    value={formData.contactPerson}
                    onChange={(e) => setFormData({ ...formData, contactPerson: e.target.value })}
                    className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Status</label>
                  <select
                    value={formData.status}
                    onChange={(e) => setFormData({ ...formData, status: e.target.value as any })}
                    className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                  >
                    <option value="active">Active</option>
                    <option value="inactive">Inactive</option>
                    <option value="blocked">Blocked</option>
                  </select>
                </div>
              </div>
            )}

            {activeTab === 'contact' && (
              <div className="space-y-3">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Email</label>
                    <input
                      type="email"
                      value={formData.email}
                      onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                      className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Phone</label>
                    <input
                      type="tel"
                      value={formData.phone}
                      onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                      className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Mobile</label>
                    <input
                      type="tel"
                      value={formData.mobile}
                      onChange={(e) => setFormData({ ...formData, mobile: e.target.value })}
                      className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Website</label>
                    <input
                      type="url"
                      value={formData.website}
                      onChange={(e) => setFormData({ ...formData, website: e.target.value })}
                      className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                    />
                  </div>
                </div>

                <div>
                  <h3 className="text-sm font-medium text-gray-900 mb-2">Primary Address</h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                    <div className="md:col-span-2">
                      <label className="block text-sm font-medium text-gray-700 mb-1">Address Line 1</label>
                      <input
                        type="text"
                        value={formData.address.line1}
                        onChange={(e) => setFormData({ ...formData, address: { ...formData.address, line1: e.target.value } })}
                        className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                      />
                    </div>
                    <div className="md:col-span-2">
                      <label className="block text-sm font-medium text-gray-700 mb-1">Address Line 2</label>
                      <input
                        type="text"
                        value={formData.address.line2}
                        onChange={(e) => setFormData({ ...formData, address: { ...formData.address, line2: e.target.value } })}
                        className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">City</label>
                      <input
                        type="text"
                        value={formData.address.city}
                        onChange={(e) => setFormData({ ...formData, address: { ...formData.address, city: e.target.value } })}
                        className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">State</label>
                      <input
                        type="text"
                        value={formData.address.state}
                        onChange={(e) => setFormData({ ...formData, address: { ...formData.address, state: e.target.value } })}
                        className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">Country</label>
                      <input
                        type="text"
                        value={formData.address.country}
                        onChange={(e) => setFormData({ ...formData, address: { ...formData.address, country: e.target.value } })}
                        className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">Postal Code</label>
                      <input
                        type="text"
                        value={formData.address.postalCode}
                        onChange={(e) => setFormData({ ...formData, address: { ...formData.address, postalCode: e.target.value } })}
                        className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                      />
                    </div>
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'tax' && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Tax ID</label>
                  <input
                    type="text"
                    value={formData.taxInfo.taxId}
                    onChange={(e) => setFormData({ ...formData, taxInfo: { ...formData.taxInfo, taxId: e.target.value } })}
                    className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">VAT Number</label>
                  <input
                    type="text"
                    value={formData.taxInfo.vatNumber}
                    onChange={(e) => setFormData({ ...formData, taxInfo: { ...formData.taxInfo, vatNumber: e.target.value } })}
                    className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                  />
                </div>
                <div className="md:col-span-2">
                  <label className="block text-sm font-medium text-gray-700 mb-1">Tax Classification</label>
                  <select
                    value={formData.taxInfo.taxClassification}
                    onChange={(e) => setFormData({ ...formData, taxInfo: { ...formData.taxInfo, taxClassification: e.target.value } })}
                    className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                  >
                    <option value="">Select Classification</option>
                    <option value="Individual">Individual</option>
                    <option value="Business">Business</option>
                    <option value="Non-Profit">Non-Profit</option>
                    <option value="Government">Government</option>
                  </select>
                </div>
              </div>
            )}

            {activeTab === 'credit' && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Credit Limit</label>
                  <input
                    type="number"
                    value={formData.creditInfo.creditLimit}
                    onChange={(e) => setFormData({ ...formData, creditInfo: { ...formData.creditInfo, creditLimit: Number(e.target.value) } })}
                    className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Payment Terms</label>
                  <select
                    value={formData.creditInfo.paymentTerms}
                    onChange={(e) => setFormData({ ...formData, creditInfo: { ...formData.creditInfo, paymentTerms: e.target.value } })}
                    className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                  >
                    <option value="Net 15">Net 15</option>
                    <option value="Net 30">Net 30</option>
                    <option value="Net 45">Net 45</option>
                    <option value="Net 60">Net 60</option>
                    <option value="COD">COD</option>
                    <option value="Prepaid">Prepaid</option>
                  </select>
                </div>
                <div className="md:col-span-2">
                  <label className="block text-sm font-medium text-gray-700 mb-1">Credit Rating</label>
                  <select
                    value={formData.creditInfo.creditRating}
                    onChange={(e) => setFormData({ ...formData, creditInfo: { ...formData.creditInfo, creditRating: e.target.value as any } })}
                    className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                  >
                    <option value="excellent">Excellent</option>
                    <option value="good">Good</option>
                    <option value="fair">Fair</option>
                    <option value="poor">Poor</option>
                  </select>
                </div>
              </div>
            )}

            {activeTab === 'pricing' && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Price List</label>
                  <select
                    value={formData.pricing.priceList}
                    onChange={(e) => setFormData({ ...formData, pricing: { ...formData.pricing, priceList: e.target.value } })}
                    className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                  >
                    <option value="">Select Price List</option>
                    {withCurrent(priceLists, formData.pricing.priceList).map(priceList => (
                      <option key={priceList} value={priceList}>{priceList}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Discount Percentage</label>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    step="0.1"
                    value={formData.pricing.discountPercentage}
                    onChange={(e) => setFormData({ ...formData, pricing: { ...formData.pricing, discountPercentage: Number(e.target.value) } })}
                    className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Currency</label>
                  <select
                    value={formData.pricing.currency}
                    onChange={(e) => setFormData({ ...formData, pricing: { ...formData.pricing, currency: e.target.value } })}
                    className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                  >
                    <option value="INR">INR</option>
                    <option value="USD">USD</option>
                    <option value="EUR">EUR</option>
                    <option value="GBP">GBP</option>
                    <option value="CAD">CAD</option>
                  </select>
                </div>
              </div>
            )}

            {activeTab === 'sales' && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Sales Representative</label>
                  <select
                    value={formData.salesInfo.salesRep}
                    onChange={(e) => setFormData({ ...formData, salesInfo: { ...formData.salesInfo, salesRep: e.target.value } })}
                    className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                  >
                    <option value="">Select Sales Rep</option>
                    {withCurrent(salesReps, formData.salesInfo.salesRep).map(rep => (
                      <option key={rep} value={rep}>{rep}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Territory</label>
                  <select
                    value={formData.salesInfo.territory}
                    onChange={(e) => setFormData({ ...formData, salesInfo: { ...formData.salesInfo, territory: e.target.value } })}
                    className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                  >
                    <option value="">Select Territory</option>
                    {withCurrent(territories, formData.salesInfo.territory).map(territory => (
                      <option key={territory} value={territory}>{territory}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Total Sales</label>
                  <input
                    type="number"
                    value={formData.salesInfo.totalSales}
                    onChange={(e) => setFormData({ ...formData, salesInfo: { ...formData.salesInfo, totalSales: Number(e.target.value) } })}
                    className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                    readOnly
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Average Order Value</label>
                  <input
                    type="number"
                    value={formData.salesInfo.averageOrderValue}
                    onChange={(e) => setFormData({ ...formData, salesInfo: { ...formData.salesInfo, averageOrderValue: Number(e.target.value) } })}
                    className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                    readOnly
                  />
                </div>
              </div>
            )}
          </div>
        </form>

        <div className="px-3 py-2 border-t border-gray-200 flex justify-end gap-3">
          <Button
            variant="outline"
            onClick={onClose}
          >
            Cancel
          </Button>
          <Button
            onClick={handleSubmit}
          >
            {customer ? 'Update Customer' : 'Create Customer'}
          </Button>
        </div>
      </div>
    </div>
  );
}