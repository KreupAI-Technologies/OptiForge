'use client';

import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import React, { useState, useEffect } from 'react';
import { Anchor, Plus, Search, Edit2, Trash2, MapPin, Globe, Eye, X, Download, Filter, CheckCircle2, Ship, Plane } from 'lucide-react';
import { logisticsService, PortDto } from '@/services/logistics.service';
import { RecordFormDialog, type FieldDef, type FormValues } from './RecordDialogs';

interface Port {
  id: string;
  code: string;
  name: string;
  portCode: string;
  type: 'Seaport' | 'Airport' | 'Dry Port' | 'Inland Port';
  country: string;
  state: string;
  city: string;
  facilities: string[];
  customsAvailable: boolean;
  status: 'Active' | 'Inactive' | 'Under Maintenance';
}

const PORT_FIELDS: FieldDef[] = [
  { name: 'code', label: 'Code', required: true },
  { name: 'name', label: 'Name', required: true },
  { name: 'portCode', label: 'UN/LOCODE' },
  { name: 'type', label: 'Type', type: 'select', required: true, options: ['Seaport', 'Airport', 'Dry Port', 'Inland Port'] },
  { name: 'country', label: 'Country', required: true },
  { name: 'state', label: 'State' },
  { name: 'city', label: 'City', required: true },
  { name: 'status', label: 'Status', type: 'select', options: ['Active', 'Inactive', 'Under Maintenance'] },
  { name: 'facilities', label: 'Facilities (comma separated)', wide: true, placeholder: 'Container Terminal, CFS, Cold Storage' },
  { name: 'customsAvailable', label: 'Customs available', type: 'checkbox' },
];

const statusColors = {
  'Active': 'bg-green-100 text-green-800 border-green-300',
  'Inactive': 'bg-gray-100 text-gray-800 border-gray-300',
  'Under Maintenance': 'bg-yellow-100 text-yellow-800 border-yellow-300'
};

export default function PortMaster() {
  const [searchTerm, setSearchTerm] = useState('');
  const [typeFilter, setTypeFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [showAdvancedFilters, setShowAdvancedFilters] = useState(false);
  const [showViewModal, setShowViewModal] = useState(false);
  const [showAddModal, setShowAddModal] = useState(false);
  const [editing, setEditing] = useState<Port | null>(null);
  const [selectedPort, setSelectedPort] = useState<Port | null>(null);
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' | 'info' } | null>(null);
  const [ports, setPorts] = useState<Port[]>([]);

  const loadPorts = React.useCallback(async () => {
    try {
      const data = await logisticsService.getPorts();
      const rows = Array.isArray(data) ? data : [];
      setPorts(
        rows.map((p: PortDto) => ({
          id: p.id,
          code: p.code,
          name: p.name,
          portCode: p.portCode || '',
          type: (p.type as Port['type']) || 'Seaport',
          country: p.country || '',
          state: p.state || '',
          city: p.city || '',
          facilities: Array.isArray(p.facilities) ? p.facilities : [],
          customsAvailable: !!p.customsAvailable,
          status: (p.status as Port['status']) || 'Active',
        })),
      );
    } catch {
      setPorts([]);
    }
  }, []);

  useEffect(() => {
    loadPorts();
  }, [loadPorts]);

  React.useEffect(() => {
    if (toast) {
      const timer = setTimeout(() => setToast(null), 3000);
      return () => clearTimeout(timer);
    }
  }, [toast]);

  const handleDeletePort = async (port: Port) => {
    try {
      await logisticsService.deletePort(port.id);
      setToast({ message: `${port.name} deleted`, type: 'success' });
      loadPorts();
    } catch {
      setToast({ message: 'Failed to delete port', type: 'error' });
    }
  };

  const filteredPorts = ports.filter((port) => {
    const matchesSearch =
      (port.name ?? '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      (port.code ?? '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      (port.portCode ?? '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      (port.city ?? '').toLowerCase().includes(searchTerm.toLowerCase());
    const matchesType = typeFilter === 'all' || port.type === typeFilter;
    const matchesStatus = statusFilter === 'all' || port.status === statusFilter;

    return matchesSearch && matchesType && matchesStatus;
  });

  const stats = {
    total: ports.length,
    active: ports.filter(p => p.status === 'Active').length,
    seaports: ports.filter(p => p.type === 'Seaport').length,
    airports: ports.filter(p => p.type === 'Airport').length,
    dryPorts: ports.filter(p => p.type === 'Dry Port').length,
    withCustoms: ports.filter(p => p.customsAvailable).length
  };

  return (
    <div className="p-3 max-w-[1600px]">
      {toast && (
        <div className={`fixed top-4 right-4 z-50 flex items-center gap-2 px-3 py-2 rounded-lg shadow-xl ${
          toast.type === 'success' ? 'bg-green-50 text-green-800 border border-green-200' :
          'bg-blue-50 text-blue-800 border border-blue-200'
        }`}>
          <span className="font-medium">{toast.message}</span>
        </div>
      )}

      <div className="mb-2">
        <h2 className="text-base font-semibold text-gray-900 mb-2">Port Master</h2>
        <p className="text-gray-600">Manage import/export port locations and facilities</p>
      </div>

      {/* Statistics */}
      <div className="grid grid-cols-1 md:grid-cols-6 gap-2 mb-2">
        <div className="bg-white rounded-lg border-2 border-gray-200 p-3">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-gray-600">Total Ports</p>
              <p className="text-xl font-semibold text-gray-900">{stats.total}</p>
            </div>
            <Anchor className="h-5 w-5 text-blue-600" />
          </div>
        </div>

        <div className="bg-white rounded-lg border-2 border-gray-200 p-3">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-gray-600">Active</p>
              <p className="text-xl font-semibold text-green-600">{stats.active}</p>
            </div>
            <CheckCircle2 className="h-5 w-5 text-green-600" />
          </div>
        </div>

        <div className="bg-white rounded-lg border-2 border-gray-200 p-3">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-gray-600">Seaports</p>
              <p className="text-xl font-semibold text-blue-600">{stats.seaports}</p>
            </div>
            <Ship className="h-5 w-5 text-blue-600" />
          </div>
        </div>

        <div className="bg-white rounded-lg border-2 border-gray-200 p-3">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-gray-600">Airports</p>
              <p className="text-xl font-semibold text-purple-600">{stats.airports}</p>
            </div>
            <Plane className="h-5 w-5 text-purple-600" />
          </div>
        </div>

        <div className="bg-white rounded-lg border-2 border-gray-200 p-3">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-gray-600">Dry Ports</p>
              <p className="text-xl font-semibold text-orange-600">{stats.dryPorts}</p>
            </div>
            <MapPin className="h-5 w-5 text-orange-600" />
          </div>
        </div>

        <div className="bg-white rounded-lg border-2 border-gray-200 p-3">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-gray-600">With Customs</p>
              <p className="text-xl font-semibold text-green-600">{stats.withCustoms}</p>
            </div>
            <Globe className="h-5 w-5 text-green-600" />
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-lg border border-gray-200 p-3 mb-3">
        <div className="flex flex-col gap-2">
          <div className="flex items-center gap-2">
            <div className="relative flex-1 max-w-md">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 h-4 w-4" />
              <input
                type="text"
                placeholder="Search ports..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="h-8 w-full pl-8 rounded border border-gray-300 px-2 text-sm"
              />
            </div>

            <button
              onClick={() => setShowAdvancedFilters(!showAdvancedFilters)}
              className={`px-4 py-2 rounded-lg flex items-center gap-2 transition-colors ${
                showAdvancedFilters ? 'bg-blue-600 text-white' : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
              }`}
            >
              <Filter className="h-4 w-4" />
              Filters
            </button>

            <Button
              onClick={() => setToast({ message: 'Exporting port data...', type: 'info' })}
            >
              <Download />
              Export
            </Button>

            <Button
              onClick={() => setShowAddModal(true)}
            >
              <Plus />
              Add Port
            </Button>
          </div>

          {showAdvancedFilters && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2 pt-3 border-t border-gray-200">
              <select
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value)}
                className="h-8 rounded border border-gray-300 px-2 text-sm"
              >
                <option value="all">All Types</option>
                <option value="Seaport">Seaport</option>
                <option value="Airport">Airport</option>
                <option value="Dry Port">Dry Port</option>
                <option value="Inland Port">Inland Port</option>
              </select>

              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="h-8 rounded border border-gray-300 px-2 text-sm"
              >
                <option value="all">All Status</option>
                <option value="Active">Active</option>
                <option value="Inactive">Inactive</option>
                <option value="Under Maintenance">Under Maintenance</option>
              </select>
            </div>
          )}
        </div>
      </div>

      {/* Table */}
      <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
        <div className="overflow-x-auto">
          <DataGrid search={false} emptyText={null}>
            <thead>
              <tr>
                <th>Port</th>
                <th>Type & Code</th>
                <th>Location</th>
                <th>Facilities</th>
                <th>Customs</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredPorts.map((port) => (
                <tr key={port.id}>
                  <td>
                    <div className="flex items-center gap-3">
                      <div>
                        <div className="font-medium text-gray-900">{port.name}</div>
                        <div className="text-xs text-gray-500">{port.code}</div>
                      </div>
                    </div>
                  </td>
                  <td>
                    <div className="text-gray-900">{port.type}</div>
                    <div className="text-xs text-gray-500">{port.portCode}</div>
                  </td>
                  <td>
                    <div className="text-gray-900">{port.city}, {port.state}</div>
                    <div className="text-xs text-gray-500">{port.country}</div>
                  </td>
                  <td>
                    <div className="flex flex-wrap gap-1">
                      {port.facilities.slice(0, 2).map((facility, idx) => (
                        <span key={idx} className="px-2 py-0.5 bg-blue-100 text-blue-700 rounded text-xs">
                          {facility}
                        </span>
                      ))}
                      {(port.facilities ?? []).length > 2 && (
                        <span className="px-2 py-0.5 bg-gray-100 text-gray-700 rounded text-xs">
                          +{(port.facilities ?? []).length - 2}
                        </span>
                      )}
                    </div>
                  </td>
                  <td>
                    {port.customsAvailable ? (
                      <span className="text-green-600 flex items-center gap-1">
                        <CheckCircle2 className="h-4 w-4" />
                        Available
                      </span>
                    ) : (
                      <span className="text-gray-400">Not Available</span>
                    )}
                  </td>
                  <td>
                    <span className={`inline-flex items-center px-1.5 py-0.5 rounded text-xs font-medium border ${statusColors[port.status]}`}>
                      {port.status}
                    </span>
                  </td>
                  <td>
                    <div className="flex gap-2">
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => {
                          setSelectedPort(port);
                          setShowViewModal(true);
                        }}
                        className="h-7 w-7"
                        title="View Details"
                      >
                        <Eye />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => setEditing(port)}
                        className="h-7 w-7"
                        title="Edit"
                      >
                        <Edit2 />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => handleDeletePort(port)}
                        className="text-red-700 h-7 w-7"
                        title="Delete"
                      >
                        <Trash2 />
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </DataGrid>
        </div>

        {filteredPorts.length === 0 && (
          <div className="text-center py-6">
            <Anchor className="mx-auto h-5 w-5 text-gray-400" />
            <h3 className="mt-2 text-sm font-medium text-gray-900">No ports found</h3>
            <p className="mt-1 text-sm text-gray-500">Try adjusting your search or filter criteria.</p>
          </div>
        )}
      </div>

      {/* View Modal */}
      {showViewModal && selectedPort && (
        <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center p-3 z-50">
          <div className="bg-white rounded-lg max-w-2xl w-full max-h-[90vh] overflow-y-auto">
            <div className="sticky top-0 px-3 py-2 flex items-center justify-between bg-white border-b border-gray-200 text-gray-900">
              <div>
                <h2 className="text-base font-semibold text-gray-900">{selectedPort.name}</h2>
                <p className="text-sm text-gray-600">{selectedPort.code}</p>
              </div>
              <button onClick={() => setShowViewModal(false)} className="text-gray-900 hover:text-gray-600">
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-3 space-y-2">
              <div className="bg-gray-50 rounded-lg p-3 border border-gray-200">
                <h3 className="text-sm font-semibold text-gray-900 mb-2">Port Details</h3>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <p className="text-sm text-gray-600">Port Code</p>
                    <p className="text-base font-medium text-gray-900">{selectedPort.portCode}</p>
                  </div>
                  <div>
                    <p className="text-sm text-gray-600">Type</p>
                    <p className="text-base font-medium text-gray-900">{selectedPort.type}</p>
                  </div>
                  <div>
                    <p className="text-sm text-gray-600">City</p>
                    <p className="text-base font-medium text-gray-900">{selectedPort.city}</p>
                  </div>
                  <div>
                    <p className="text-sm text-gray-600">State</p>
                    <p className="text-base font-medium text-gray-900">{selectedPort.state}</p>
                  </div>
                  <div>
                    <p className="text-sm text-gray-600">Country</p>
                    <p className="text-base font-medium text-gray-900">{selectedPort.country}</p>
                  </div>
                  <div>
                    <p className="text-sm text-gray-600">Customs Available</p>
                    <p className="text-base font-medium text-gray-900">{selectedPort.customsAvailable ? 'Yes' : 'No'}</p>
                  </div>
                </div>
              </div>

              <div className="bg-blue-50 rounded-lg p-3 border border-blue-200">
                <h3 className="text-sm font-semibold text-gray-900 mb-2">Facilities</h3>
                <div className="flex flex-wrap gap-2">
                  {(selectedPort.facilities ?? []).map((facility, idx) => (
                    <span key={idx} className="px-3 py-1 bg-blue-100 text-blue-700 rounded-lg text-sm font-medium">
                      {facility}
                    </span>
                  ))}
                </div>
              </div>

              <div className="flex justify-end gap-3 pt-3 border-t border-gray-200">
                <Button
                  variant="outline"
                  onClick={() => setShowViewModal(false)}
                >
                  Close
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}

      {(showAddModal || editing) && (
        <RecordFormDialog
          title={editing ? `Edit Port · ${editing.name}` : 'Add New Port'}
          fields={PORT_FIELDS}
          initial={editing ? ({ ...editing, facilities: (editing.facilities ?? []).join(', ') }) : undefined}
          submitLabel={editing ? 'Save changes' : 'Create'}
          onSubmit={async (values: FormValues) => {
            const body: Record<string, any> = { ...values, facilities: String(values.facilities ?? '').split(',').map((f) => f.trim()).filter(Boolean) };
            if (editing) await logisticsService.updatePort(editing.id, body);
            else await logisticsService.createPort(body);
            setToast({ message: `${String(values.name)} saved`, type: 'success' });
            loadPorts();
          }}
          onClose={() => {
            setShowAddModal(false);
            setEditing(null);
          }}
        />
      )}
    </div>
  );
}
