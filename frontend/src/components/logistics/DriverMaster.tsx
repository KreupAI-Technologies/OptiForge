'use client';

import React, { useState, useEffect } from 'react';
import {
  User, Plus, Search, Edit2, Trash2, CheckCircle2, Phone, CreditCard, Award,
  Eye, X, Calendar, Mail, MapPin, FileText, Download, Filter, TrendingUp,
  Users, AlertTriangle, Clock, Star
} from 'lucide-react';
import { fleetService, Driver as ApiDriver, DRIVER_LICENSE_TYPES, DRIVER_STATUSES } from '@/services/fleet.service';
import {
  DriverForm, EMPTY_DRIVER_FORM, driverCreatePayload, driverFormFromApi, driverUpdatePayload, validateDriverForm,
} from './driver-form';
import { toCsv } from '@/lib/csv';

interface Driver {
  id: string;
  code: string;
  name: string;
  phone: string;
  email: string;
  address: string;
  city: string;
  state: string;
  licenseNumber: string;
  licenseType: string;
  licenseExpiry: Date;
  experience: number;
  dateOfJoining: Date;
  dateOfBirth: Date;
  emergencyContact: string;
  bloodGroup: string;
  vehicleAssigned?: string;
  rating: number;
  totalTrips: number;
  status: ApiDriver['status'];
  raw: ApiDriver;
}


const statusColors: Record<string, string> = {
  'Active': 'bg-green-100 text-green-800 border-green-300',
  'On Trip': 'bg-blue-100 text-blue-800 border-blue-300',
  'Terminated': 'bg-gray-200 text-gray-700 border-gray-400',
  'Inactive': 'bg-gray-100 text-gray-800 border-gray-300',
  'On Leave': 'bg-yellow-100 text-yellow-800 border-yellow-300',
  'Suspended': 'bg-red-100 text-red-800 border-red-300'
};

export default function DriverMaster() {
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [licenseTypeFilter, setLicenseTypeFilter] = useState<string>('all');
  const [showAddModal, setShowAddModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [showViewModal, setShowViewModal] = useState(false);
  const [selectedDriver, setSelectedDriver] = useState<Driver | null>(null);
  const [showAdvancedFilters, setShowAdvancedFilters] = useState(false);
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' | 'info' } | null>(null);
  const [drivers, setDrivers] = useState<Driver[]>([]);

  const [form, setForm] = useState<DriverForm>(EMPTY_DRIVER_FORM);
  const [formErrors, setFormErrors] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);

  const mapApiDriver = (d: ApiDriver): Driver => ({
    id: d.id,
    code: d.driverCode || '',
    name: d.fullName || `${d.firstName || ''} ${d.lastName || ''}`.trim(),
    phone: d.mobileNumber || '',
    email: d.email || '',
    address: d.currentAddress || '',
    city: d.city || '',
    state: d.state || '',
    licenseNumber: d.licenseNumber || '',
    licenseType: d.licenseType || '',
    licenseExpiry: new Date(d.licenseExpiryDate),
    experience: Number(d.experienceYears) || 0,
    dateOfJoining: new Date(d.joiningDate),
    dateOfBirth: new Date(d.dateOfBirth),
    emergencyContact: [d.emergencyContactName, d.emergencyContactPhone].filter(Boolean).join(' · '),
    bloodGroup: d.bloodGroup || '',
    vehicleAssigned: d.currentVehicleNumber || undefined,
    rating: Number(d.performanceRating) || 0,
    totalTrips: Number(d.totalTrips) || 0,
    status: d.status,
    raw: d,
  });

  const loadDrivers = async () => {
    try {
      const data = await fleetService.getAllDrivers();
      setDrivers(Array.isArray(data) ? data.map(mapApiDriver) : []);
    } catch (error) {
      console.error('Failed to load drivers:', error);
      setDrivers([]);
    }
  };

  useEffect(() => {
    loadDrivers();
  }, []);

  // Toast auto-dismiss
  React.useEffect(() => {
    if (toast) {
      const timer = setTimeout(() => setToast(null), 3000);
      return () => clearTimeout(timer);
    }
  }, [toast]);

  // Filter drivers
  const filteredDrivers = drivers.filter((driver) => {
    const matchesSearch =
      (driver.name ?? '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      (driver.code ?? '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      driver.phone.includes(searchTerm) ||
      (driver.licenseNumber ?? '').toLowerCase().includes(searchTerm.toLowerCase());
    const matchesStatus = statusFilter === 'all' || driver.status === statusFilter;
    const matchesLicenseType = licenseTypeFilter === 'all' || driver.licenseType === licenseTypeFilter;

    return matchesSearch && matchesStatus && matchesLicenseType;
  });

  // Calculate statistics
  const stats = {
    total: drivers.length,
    active: drivers.filter(d => d.status === 'Active').length,
    onLeave: drivers.filter(d => d.status === 'On Leave').length,
    inactive: drivers.filter(d => d.status === 'Inactive').length,
    avgRating: drivers.length ? (drivers.reduce((sum, d) => sum + (Number(d.rating) || 0), 0) / (drivers.length || 1)).toFixed(1) : '0',
    totalTrips: drivers.reduce((sum, d) => sum + (Number(d.totalTrips) || 0), 0),
    expiringSoon: drivers.filter(d => {
      const daysToExpiry = Math.floor((d.licenseExpiry.getTime() - new Date().getTime()) / (1000 * 60 * 60 * 24));
      return daysToExpiry <= 90 && daysToExpiry > 0;
    }).length
  };

  const handleView = (driver: Driver) => {
    setSelectedDriver(driver);
    setShowViewModal(true);
  };

  const handleEdit = (driver: Driver) => {
    setSelectedDriver(driver);
    setForm(driverFormFromApi(driver.raw));
    setFormErrors([]);
    setShowEditModal(true);
  };

  const closeForm = () => {
    setShowAddModal(false);
    setShowEditModal(false);
    setFormErrors([]);
  };

  const setField = (key: keyof DriverForm) =>
    (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
      setForm((f) => ({ ...f, [key]: e.target.value }));

  const handleSave = async () => {
    const errors = validateDriverForm(form);
    setFormErrors(errors);
    if (errors.length) return;
    setSaving(true);
    try {
      if (showEditModal && selectedDriver) {
        await fleetService.updateDriver(selectedDriver.id, driverUpdatePayload(form));
      } else {
        await fleetService.createDriver(driverCreatePayload(form));
      }
      const name = driverCreatePayload(form).fullName;
      closeForm();
      await loadDrivers();
      setToast({ message: `Driver ${name} saved`, type: 'success' });
    } catch (error: any) {
      const msg = error?.response?.data?.message ?? error?.message ?? 'Could not save the driver';
      setFormErrors([Array.isArray(msg) ? msg.join(', ') : String(msg)]);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (driver: Driver) => {
    if (confirm(`Are you sure you want to delete ${driver.name}?`)) {
      try {
        await fleetService.deleteDriver(driver.id);
        await loadDrivers();
        setToast({ message: `Driver ${driver.name} deleted successfully`, type: 'success' });
      } catch (error) {
        console.error('Failed to delete driver:', error);
        setToast({ message: `Failed to delete driver ${driver.name}`, type: 'error' });
      }
    }
  };

  const handleAdd = () => {
    setForm(EMPTY_DRIVER_FORM);
    setFormErrors([]);
    setShowAddModal(true);
  };

  const handleExport = () => {
    const day = (d: Date) => (Number.isNaN(d.getTime()) ? '' : d.toISOString().slice(0, 10));
    const csv = toCsv([
      ['Code', 'Name', 'Mobile', 'Email', 'City', 'State', 'Licence No', 'Licence Type', 'Licence Expiry',
        'Experience (yrs)', 'Joined', 'Vehicle', 'Trips', 'Status'],
      ...filteredDrivers.map((d) => [d.code, d.name, d.phone, d.email, d.city, d.state, d.licenseNumber,
        d.licenseType, day(d.licenseExpiry), d.experience, day(d.dateOfJoining), d.vehicleAssigned ?? '',
        d.totalTrips, d.status]),
    ]);
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `drivers-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="p-6 max-w-[1600px]">
      {/* Toast Notification */}
      {toast && (
        <div className={`fixed top-4 right-4 z-50 flex items-center gap-2 px-4 py-3 rounded-lg shadow-lg ${
          toast.type === 'success' ? 'bg-green-50 text-green-800 border border-green-200' :
          toast.type === 'error' ? 'bg-red-50 text-red-800 border border-red-200' :
          'bg-blue-50 text-blue-800 border border-blue-200'
        }`}>
          {toast.type === 'success' && <CheckCircle2 className="w-5 h-5" />}
          {toast.type === 'error' && <X className="w-5 h-5" />}
          {toast.type === 'info' && <AlertTriangle className="w-5 h-5" />}
          <span className="font-medium">{toast.message}</span>
        </div>
      )}

      {/* Header */}
      <div className="mb-3">
        <h2 className="text-3xl font-bold text-gray-900 mb-2">Driver Master</h2>
        <p className="text-gray-600">Manage driver personnel database and information</p>
      </div>

      {/* Statistics Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-7 gap-2 mb-3">
        <div className="bg-white rounded-lg border-2 border-gray-200 p-3 hover:shadow-lg transition-all">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-gray-600">Total Drivers</p>
              <p className="text-2xl font-bold text-gray-900">{stats.total}</p>
            </div>
            <Users className="h-8 w-8 text-blue-600" />
          </div>
        </div>

        <div className="bg-white rounded-lg border-2 border-gray-200 p-3 hover:shadow-lg transition-all">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-gray-600">Active</p>
              <p className="text-2xl font-bold text-green-600">{stats.active}</p>
            </div>
            <CheckCircle2 className="h-8 w-8 text-green-600" />
          </div>
        </div>

        <div className="bg-white rounded-lg border-2 border-gray-200 p-3 hover:shadow-lg transition-all">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-gray-600">On Leave</p>
              <p className="text-2xl font-bold text-yellow-600">{stats.onLeave}</p>
            </div>
            <Calendar className="h-8 w-8 text-yellow-600" />
          </div>
        </div>

        <div className="bg-white rounded-lg border-2 border-gray-200 p-3 hover:shadow-lg transition-all">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-gray-600">Inactive</p>
              <p className="text-2xl font-bold text-gray-600">{stats.inactive}</p>
            </div>
            <User className="h-8 w-8 text-gray-600" />
          </div>
        </div>

        <div className="bg-white rounded-lg border-2 border-gray-200 p-3 hover:shadow-lg transition-all">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-gray-600">Avg Rating</p>
              <p className="text-2xl font-bold text-orange-600">{stats.avgRating}</p>
            </div>
            <Star className="h-8 w-8 text-orange-600" />
          </div>
        </div>

        <div className="bg-white rounded-lg border-2 border-gray-200 p-3 hover:shadow-lg transition-all">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-gray-600">Total Trips</p>
              <p className="text-2xl font-bold text-purple-600">{stats.totalTrips}</p>
            </div>
            <TrendingUp className="h-8 w-8 text-purple-600" />
          </div>
        </div>

        <div className="bg-white rounded-lg border-2 border-red-200 p-3 hover:shadow-lg transition-all">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-gray-600">Expiring Soon</p>
              <p className="text-2xl font-bold text-red-600">{stats.expiringSoon}</p>
            </div>
            <AlertTriangle className="h-8 w-8 text-red-600" />
          </div>
        </div>
      </div>

      {/* Filters and Actions */}
      <div className="bg-white rounded-lg border border-gray-200 p-3 mb-3">
        <div className="flex flex-col gap-2">
          <div className="flex items-center gap-2">
            {/* Search */}
            <div className="relative flex-1 max-w-md">
              <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 h-5 w-5" />
              <input
                type="text"
                placeholder="Search by name, code, phone, or license..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              />
            </div>

            {/* Advanced Filters Toggle */}
            <button
              onClick={() => setShowAdvancedFilters(!showAdvancedFilters)}
              className={`px-4 py-2 rounded-lg flex items-center gap-2 transition-colors ${
                showAdvancedFilters ? 'bg-blue-600 text-white' : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
              }`}
            >
              <Filter className="h-4 w-4" />
              Filters
            </button>

            {/* Export Button */}
            <button
              onClick={handleExport}
              className="px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors flex items-center gap-2"
            >
              <Download className="h-4 w-4" />
              Export
            </button>

            {/* Add Button */}
            <button
              onClick={handleAdd}
              className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors flex items-center gap-2"
            >
              <Plus className="h-4 w-4" />
              Add Driver
            </button>
          </div>

          {/* Advanced Filters */}
          {showAdvancedFilters && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2 pt-4 border-t border-gray-200">
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              >
                <option value="all">All Status</option>
                {DRIVER_STATUSES.map((st) => <option key={st} value={st}>{st}</option>)}
              </select>

              <select
                value={licenseTypeFilter}
                onChange={(e) => setLicenseTypeFilter(e.target.value)}
                className="px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              >
                <option value="all">All License Types</option>
                {DRIVER_LICENSE_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
              </select>
            </div>
          )}
        </div>
      </div>

      {/* Drivers Table */}
      <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-gray-200">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Driver</th>
                <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Contact</th>
                <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">License</th>
                <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Experience</th>
                <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Vehicle</th>
                <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Performance</th>
                <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Status</th>
                <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Actions</th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-gray-200">
              {filteredDrivers.map((driver) => {
                const daysToExpiry = Math.floor((driver.licenseExpiry.getTime() - new Date().getTime()) / (1000 * 60 * 60 * 24));
                const isExpiringSoon = daysToExpiry <= 90 && daysToExpiry > 0;

                return (
                  <tr key={driver.id} className="hover:bg-blue-50 transition-colors">
                    <td className="px-3 py-2">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-full bg-blue-100 flex items-center justify-center">
                          <User className="h-5 w-5 text-blue-600" />
                        </div>
                        <div>
                          <div className="text-sm font-medium text-gray-900">{driver.name}</div>
                          <div className="text-xs text-gray-500">{driver.code}</div>
                        </div>
                      </div>
                    </td>
                    <td className="px-3 py-2">
                      <div className="text-sm text-gray-900 flex items-center gap-1">
                        <Phone className="h-3 w-3" />
                        {driver.phone}
                      </div>
                      <div className="text-xs text-gray-500 flex items-center gap-1">
                        <Mail className="h-3 w-3" />
                        {driver.email}
                      </div>
                    </td>
                    <td className="px-3 py-2">
                      <div className="text-sm text-gray-900">{driver.licenseNumber}</div>
                      <div className="text-xs text-gray-500">{driver.licenseType}</div>
                      {isExpiringSoon && (
                        <div className="text-xs text-red-600 flex items-center gap-1 mt-1">
                          <AlertTriangle className="h-3 w-3" />
                          Expires in {daysToExpiry} days
                        </div>
                      )}
                    </td>
                    <td className="px-3 py-2">
                      <div className="text-sm text-gray-900">{driver.experience} years</div>
                      <div className="text-xs text-gray-500">Since {driver.dateOfJoining.getFullYear()}</div>
                    </td>
                    <td className="px-3 py-2">
                      {driver.vehicleAssigned ? (
                        <div className="text-sm text-gray-900">{driver.vehicleAssigned}</div>
                      ) : (
                        <div className="text-sm text-gray-400">Not assigned</div>
                      )}
                    </td>
                    <td className="px-3 py-2">
                      <div className="flex items-center gap-1">
                        <Star className="h-4 w-4 text-yellow-500 fill-yellow-500" />
                        <span className="text-sm font-medium text-gray-900">{driver.rating}</span>
                      </div>
                      <div className="text-xs text-gray-500">{driver.totalTrips} trips</div>
                    </td>
                    <td className="px-3 py-2">
                      <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border ${statusColors[driver.status]}`}>
                        {driver.status}
                      </span>
                    </td>
                    <td className="px-3 py-2">
                      <div className="flex gap-2">
                        <button
                          onClick={() => handleView(driver)}
                          className="p-2 text-blue-600 hover:bg-blue-100 rounded-lg transition-colors"
                          title="View Details"
                        >
                          <Eye className="h-4 w-4" />
                        </button>
                        <button
                          onClick={() => handleEdit(driver)}
                          className="p-2 text-gray-600 hover:bg-gray-100 rounded-lg transition-colors"
                          title="Edit"
                        >
                          <Edit2 className="h-4 w-4" />
                        </button>
                        <button
                          onClick={() => handleDelete(driver)}
                          className="p-2 text-red-600 hover:bg-red-100 rounded-lg transition-colors"
                          title="Delete"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Empty State */}
        {filteredDrivers.length === 0 && (
          <div className="text-center py-12">
            <User className="mx-auto h-12 w-12 text-gray-400" />
            <h3 className="mt-2 text-sm font-medium text-gray-900">No drivers found</h3>
            <p className="mt-1 text-sm text-gray-500">Try adjusting your search or filter criteria.</p>
          </div>
        )}
      </div>

      {/* View Driver Modal */}
      {showViewModal && selectedDriver && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-3 z-50">
          <div className="bg-white rounded-lg max-w-3xl w-full max-h-[90vh] overflow-y-auto shadow-2xl">
            <div className="sticky top-0 bg-gradient-to-r from-blue-600 to-indigo-600 px-3 py-2 flex items-center justify-between">
              <div>
                <h2 className="text-2xl font-bold text-white">{selectedDriver.name}</h2>
                <p className="text-sm text-blue-100">{selectedDriver.code}</p>
              </div>
              <button
                onClick={() => setShowViewModal(false)}
                className="text-white hover:text-gray-200 transition-colors"
              >
                <X className="h-6 w-6" />
              </button>
            </div>

            <div className="p-6 space-y-3">
              {/* Status and Rating */}
              <div className="flex items-center gap-2">
                <span className={`inline-flex items-center px-4 py-2 rounded-lg text-sm font-medium border ${statusColors[selectedDriver.status]}`}>
                  {selectedDriver.status}
                </span>
                <div className="flex items-center gap-2">
                  <Star className="h-5 w-5 text-yellow-500 fill-yellow-500" />
                  <span className="text-lg font-bold text-gray-900">{selectedDriver.rating}</span>
                  <span className="text-sm text-gray-500">({selectedDriver.totalTrips} trips)</span>
                </div>
              </div>

              {/* Personal Information */}
              <div className="bg-gray-50 rounded-lg p-3 border border-gray-200">
                <h3 className="text-lg font-semibold text-gray-900 mb-3 flex items-center gap-2">
                  <User className="h-5 w-5 text-blue-600" />
                  Personal Information
                </h3>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <p className="text-sm text-gray-600">Date of Birth</p>
                    <p className="text-base font-medium text-gray-900">
                      {selectedDriver.dateOfBirth.toLocaleDateString('en-IN')}
                    </p>
                  </div>
                  <div>
                    <p className="text-sm text-gray-600">Blood Group</p>
                    <p className="text-base font-medium text-gray-900">{selectedDriver.bloodGroup}</p>
                  </div>
                  <div>
                    <p className="text-sm text-gray-600">Date of Joining</p>
                    <p className="text-base font-medium text-gray-900">
                      {selectedDriver.dateOfJoining.toLocaleDateString('en-IN')}
                    </p>
                  </div>
                  <div>
                    <p className="text-sm text-gray-600">Experience</p>
                    <p className="text-base font-medium text-gray-900">{selectedDriver.experience} years</p>
                  </div>
                </div>
              </div>

              {/* Contact Information */}
              <div className="bg-blue-50 rounded-lg p-3 border border-blue-200">
                <h3 className="text-lg font-semibold text-gray-900 mb-3 flex items-center gap-2">
                  <Phone className="h-5 w-5 text-blue-600" />
                  Contact Information
                </h3>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <p className="text-sm text-gray-600">Phone</p>
                    <p className="text-base font-medium text-gray-900">{selectedDriver.phone}</p>
                  </div>
                  <div>
                    <p className="text-sm text-gray-600">Email</p>
                    <p className="text-base font-medium text-gray-900">{selectedDriver.email}</p>
                  </div>
                  <div className="col-span-2">
                    <p className="text-sm text-gray-600">Address</p>
                    <p className="text-base font-medium text-gray-900">
                      {selectedDriver.address}, {selectedDriver.city}, {selectedDriver.state}
                    </p>
                  </div>
                  <div>
                    <p className="text-sm text-gray-600">Emergency Contact</p>
                    <p className="text-base font-medium text-gray-900">{selectedDriver.emergencyContact}</p>
                  </div>
                </div>
              </div>

              {/* License Information */}
              <div className="bg-purple-50 rounded-lg p-3 border border-purple-200">
                <h3 className="text-lg font-semibold text-gray-900 mb-3 flex items-center gap-2">
                  <CreditCard className="h-5 w-5 text-purple-600" />
                  License Information
                </h3>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <p className="text-sm text-gray-600">License Number</p>
                    <p className="text-base font-medium text-gray-900">{selectedDriver.licenseNumber}</p>
                  </div>
                  <div>
                    <p className="text-sm text-gray-600">License Type</p>
                    <p className="text-base font-medium text-gray-900">{selectedDriver.licenseType}</p>
                  </div>
                  <div>
                    <p className="text-sm text-gray-600">Expiry Date</p>
                    <p className="text-base font-medium text-gray-900">
                      {selectedDriver.licenseExpiry.toLocaleDateString('en-IN')}
                    </p>
                  </div>
                  <div>
                    <p className="text-sm text-gray-600">Vehicle Assigned</p>
                    <p className="text-base font-medium text-gray-900">
                      {selectedDriver.vehicleAssigned || 'Not assigned'}
                    </p>
                  </div>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex justify-end gap-3 pt-4 border-t border-gray-200">
                <button
                  onClick={() => setShowViewModal(false)}
                  className="px-6 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 transition-colors"
                >
                  Close
                </button>
                <button
                  onClick={() => {
                    setShowViewModal(false);
                    handleEdit(selectedDriver);
                  }}
                  className="px-6 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors flex items-center gap-2"
                >
                  <Edit2 className="h-4 w-4" />
                  Edit Driver
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Add/Edit Driver */}
      {(showAddModal || showEditModal) && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-3 z-50">
          <div className="bg-white rounded-lg max-w-3xl w-full shadow-2xl max-h-[90vh] flex flex-col">
            <div className="bg-gradient-to-r from-blue-600 to-indigo-600 px-3 py-2 flex items-center justify-between rounded-t-lg">
              <h2 className="text-2xl font-bold text-white">
                {showAddModal ? 'Add New Driver' : `Edit ${selectedDriver?.name ?? 'Driver'}`}
              </h2>
              <button onClick={closeForm} className="text-white hover:text-gray-200 transition-colors" aria-label="Close">
                <X className="h-6 w-6" />
              </button>
            </div>
            <div className="p-4 overflow-y-auto space-y-4">
              {formErrors.length > 0 && (
                <ul className="bg-red-50 border border-red-200 text-red-700 text-sm rounded-lg p-3 list-disc list-inside">
                  {formErrors.map((e) => <li key={e}>{e}</li>)}
                </ul>
              )}
              <FormSection title="Personal">
                <Field label="Driver code *"><input className={inputCls} value={form.driverCode} onChange={setField('driverCode')} /></Field>
                <Field label="First name *"><input className={inputCls} value={form.firstName} onChange={setField('firstName')} /></Field>
                <Field label="Middle name"><input className={inputCls} value={form.middleName} onChange={setField('middleName')} /></Field>
                <Field label="Last name *"><input className={inputCls} value={form.lastName} onChange={setField('lastName')} /></Field>
                <Field label="Date of birth *"><input type="date" className={inputCls} value={form.dateOfBirth} onChange={setField('dateOfBirth')} /></Field>
                <Field label="Gender *">
                  <select className={inputCls} value={form.gender} onChange={setField('gender')}>
                    <option value="">Select</option>
                    <option value="Male">Male</option>
                    <option value="Female">Female</option>
                    <option value="Other">Other</option>
                  </select>
                </Field>
              </FormSection>
              <FormSection title="Contact">
                <Field label="Mobile *"><input className={inputCls} value={form.mobileNumber} onChange={setField('mobileNumber')} /></Field>
                <Field label="Alternate number"><input className={inputCls} value={form.alternateNumber} onChange={setField('alternateNumber')} /></Field>
                <Field label="Email *"><input type="email" className={inputCls} value={form.email} onChange={setField('email')} /></Field>
                <Field label="Address *" wide><input className={inputCls} value={form.currentAddress} onChange={setField('currentAddress')} /></Field>
                <Field label="City"><input className={inputCls} value={form.city} onChange={setField('city')} /></Field>
                <Field label="State"><input className={inputCls} value={form.state} onChange={setField('state')} /></Field>
                <Field label="PIN code"><input className={inputCls} value={form.postalCode} onChange={setField('postalCode')} /></Field>
                <Field label="Emergency contact"><input className={inputCls} value={form.emergencyContactName} onChange={setField('emergencyContactName')} /></Field>
                <Field label="Emergency phone"><input className={inputCls} value={form.emergencyContactPhone} onChange={setField('emergencyContactPhone')} /></Field>
              </FormSection>
              <FormSection title="Licence and employment">
                <Field label="Licence number *"><input className={inputCls} value={form.licenseNumber} onChange={setField('licenseNumber')} /></Field>
                <Field label="Licence type *">
                  <select className={inputCls} value={form.licenseType} onChange={setField('licenseType')}>
                    <option value="">Select</option>
                    {DRIVER_LICENSE_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
                  </select>
                </Field>
                <Field label="Issued on *"><input type="date" className={inputCls} value={form.licenseIssueDate} onChange={setField('licenseIssueDate')} /></Field>
                <Field label="Expires on *"><input type="date" className={inputCls} value={form.licenseExpiryDate} onChange={setField('licenseExpiryDate')} /></Field>
                <Field label="Joined on *"><input type="date" className={inputCls} value={form.joiningDate} onChange={setField('joiningDate')} /></Field>
                <Field label="Experience (years) *"><input type="number" min={0} step={1} className={inputCls} value={form.experienceYears} onChange={setField('experienceYears')} /></Field>
                <Field label="Employment type">
                  <select className={inputCls} value={form.employmentType} onChange={setField('employmentType')}>
                    <option value="">Select</option>
                    <option value="Full-time">Full-time</option>
                    <option value="Part-time">Part-time</option>
                    <option value="Contract">Contract</option>
                  </select>
                </Field>
                {showEditModal && (
                  <Field label="Status">
                    <select className={inputCls} value={form.status} onChange={setField('status')}>
                      {DRIVER_STATUSES.map((st) => <option key={st} value={st}>{st}</option>)}
                    </select>
                  </Field>
                )}
                <Field label="Notes" wide><textarea rows={2} className={inputCls} value={form.notes} onChange={setField('notes')} /></Field>
              </FormSection>
            </div>
            <div className="flex justify-end gap-3 p-4 border-t border-gray-200">
              <button onClick={closeForm} className="px-6 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 transition-colors">
                Cancel
              </button>
              <button
                onClick={handleSave}
                disabled={saving}
                className="px-6 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50 transition-colors"
              >
                {saving ? 'Saving…' : showAddModal ? 'Add Driver' : 'Save Changes'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

const inputCls = 'w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:border-transparent';

function FormSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <fieldset>
      <legend className="text-sm font-semibold text-gray-900 mb-2">{title}</legend>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">{children}</div>
    </fieldset>
  );
}

function Field({ label, wide, children }: { label: string; wide?: boolean; children: React.ReactNode }) {
  return (
    <label className={`block text-xs font-medium text-gray-600 ${wide ? 'md:col-span-2' : ''}`}>
      <span className="block mb-1">{label}</span>
      {children}
    </label>
  );
}
