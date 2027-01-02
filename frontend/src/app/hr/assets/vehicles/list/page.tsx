'use client';

import { Button } from '@/components/ui/button';
import { dateText, daysLeftText } from '@/lib/date-text';
import { useState, useMemo, useEffect } from 'react';
import { Car, Calendar, Gauge } from 'lucide-react';
import { HrAssetsService } from '@/services/hr-assets.service';
import { compactMoney, currencySign } from '@/lib/currency';
import { ListSelect } from '@/components/ui/ListSelect';
import { listStart } from '@/lib/option-lists';

interface Vehicle {
  id: string;
  vehicleNumber: string;
  vehicleType: 'sedan' | 'suv' | 'hatchback' | 'van' | 'truck';
  make: string;
  model: string;
  year: number;
  purchaseDate: string;
  purchaseCost: number;
  registrationNumber: string;
  insuranceExpiry: string;
  pucExpiry: string;
  fitnessExpiry: string;
  currentOdometer: number;
  fuelType: 'petrol' | 'diesel' | 'cng' | 'electric';
  status: 'available' | 'assigned' | 'maintenance' | 'retired';
  assignedTo?: string;
  location: string;
}

export default function Page() {
  const [selectedStatus, setSelectedStatus] = useState('all');
  const [selectedType, setSelectedType] = useState('all');


  const [loadedVehicles, setLoadedVehicles] = useState<Vehicle[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [selected, setSelected] = useState<Vehicle | null>(null);
  const [showAdd, setShowAdd] = useState(false);
  const [assignTarget, setAssignTarget] = useState<Vehicle | null>(null);
  const [saving, setSaving] = useState(false);
  const [addForm, setAddForm] = useState({ make: '', model: '', registrationNumber: '', vehicleType: listStart('hr_list_vehicle_type') as Vehicle['vehicleType'], fuelType: listStart('hr_list_fuel_type') as Vehicle['fuelType'], purchaseCost: '', location: '' });
  const [assignForm, setAssignForm] = useState({ employeeName: '', employeeCode: '', department: '' });

  const handleAdd = async () => {
    setSaving(true);
    setLoadError(null);
    try {
      const asset = await HrAssetsService.createVehicle({
        vehicleType: addForm.vehicleType,
        make: addForm.make,
        model: addForm.model,
        year: new Date().getFullYear(),
        registrationNumber: addForm.registrationNumber,
        fuelType: addForm.fuelType,
        purchaseCost: Number(addForm.purchaseCost) || 0,
        status: 'available',
        location: addForm.location,
      });
      const newVehicle: Vehicle = {
        id: asset.id,
        vehicleNumber: asset.vehicleNumber ?? '',
        vehicleType: addForm.vehicleType,
        make: addForm.make,
        model: addForm.model,
        year: new Date().getFullYear(),
        purchaseDate: '',
        purchaseCost: Number(addForm.purchaseCost) || 0,
        registrationNumber: addForm.registrationNumber,
        insuranceExpiry: '',
        pucExpiry: '',
        fitnessExpiry: '',
        currentOdometer: 0,
        fuelType: addForm.fuelType,
        status: 'available',
        location: addForm.location,
      };
      setLoadedVehicles((prev) => [newVehicle, ...prev]);
      setShowAdd(false);
      setAddForm({ make: '', model: '', registrationNumber: '', vehicleType: listStart('hr_list_vehicle_type'), fuelType: listStart('hr_list_fuel_type'), purchaseCost: '', location: '' });
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Failed to add vehicle');
    } finally {
      setSaving(false);
    }
  };

  const handleAssign = async () => {
    if (!assignTarget) return;
    setSaving(true);
    setLoadError(null);
    try {
      await HrAssetsService.updateVehicle(assignTarget.id, {
        status: 'assigned',
        assignedTo: `${assignForm.employeeName} (${assignForm.employeeCode})`,
      });
      await HrAssetsService.createVehicleAssignment({
        vehicleNumber: assignTarget.registrationNumber,
        vehicleName: `${assignTarget.make} ${assignTarget.model}`.trim(),
        registrationNumber: assignTarget.registrationNumber,
        assignedTo: assignForm.employeeName,
        employeeCode: assignForm.employeeCode,
        department: assignForm.department || undefined,
        assignmentDate: new Date().toISOString().slice(0, 10),
        status: 'active',
      });
      const targetId = assignTarget.id;
      setLoadedVehicles((prev) =>
        prev.map((v) =>
          v.id === targetId
            ? { ...v, status: 'assigned', assignedTo: `${assignForm.employeeName} (${assignForm.employeeCode})` }
            : v,
        ),
      );
      setAssignTarget(null);
      setAssignForm({ employeeName: '', employeeCode: '', department: '' });
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Failed to assign vehicle');
    } finally {
      setSaving(false);
    }
  };

  const handleRenew = async (vehicle: Vehicle) => {
    setSaving(true);
    setLoadError(null);
    try {
      await HrAssetsService.createAssetMaintenance({
        recordType: 'request',
        assetTag: vehicle.registrationNumber,
        assetName: `${vehicle.make} ${vehicle.model}`.trim(),
        assetCategory: 'vehicle',
        issueType: 'document_renewal',
        priority: 'high',
        status: 'pending',
        requestDate: new Date().toISOString().slice(0, 10),
        issueDescription: `Document renewal required for ${vehicle.registrationNumber} (insurance/PUC expiring)`,
      });
      setLoadError(null);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Failed to raise renewal request');
    } finally {
      setSaving(false);
    }
  };

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setIsLoading(true);
      setLoadError(null);
      try {
        const rows = await HrAssetsService.getVehicles();
        if (cancelled) return;
        setLoadedVehicles(
            rows.map((r) => ({
              id: r.id,
              vehicleNumber: r.vehicleNumber || '',
              vehicleType: (r.vehicleType as Vehicle['vehicleType']) || 'sedan',
              make: r.make || '',
              model: r.model || '',
              year: Number(r.year ?? 0),
              purchaseDate: r.purchaseDate || '',
              purchaseCost: Number(r.purchaseCost ?? 0),
              registrationNumber: r.registrationNumber || '',
              insuranceExpiry: r.insuranceExpiry || '',
              pucExpiry: r.pucExpiry || '',
              fitnessExpiry: r.fitnessExpiry || '',
              currentOdometer: Number(r.currentOdometer ?? 0),
              fuelType: (r.fuelType as Vehicle['fuelType']) || 'petrol',
              status: (r.status as Vehicle['status']) || 'available',
              assignedTo: r.assignedTo || undefined,
              location: r.location || '',
            })),
          );
      } catch (err) {
        if (!cancelled) {
          setLoadError(err instanceof Error ? err.message : 'Failed to load vehicles');
          setLoadedVehicles([]);
        }
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const filteredVehicles = loadedVehicles.filter(v => {
    if (selectedStatus !== 'all' && v.status !== selectedStatus) return false;
    if (selectedType !== 'all' && v.vehicleType !== selectedType) return false;
    return true;
  });

  const stats = useMemo(() => ({
    total: loadedVehicles.length,
    assigned: loadedVehicles.filter(v => v.status === 'assigned').length,
    available: loadedVehicles.filter(v => v.status === 'available').length,
    maintenance: loadedVehicles.filter(v => v.status === 'maintenance').length,
    totalValue: loadedVehicles.reduce((sum, v) => sum + (Number(v.purchaseCost) || 0), 0)
  }), [loadedVehicles]);

  const statusColors = {
    available: 'bg-green-100 text-green-700',
    assigned: 'bg-blue-100 text-blue-700',
    maintenance: 'bg-orange-100 text-orange-700',
    retired: 'bg-gray-100 text-gray-700'
  };

  const typeColors = {
    sedan: 'bg-blue-100 text-blue-700',
    suv: 'bg-purple-100 text-purple-700',
    hatchback: 'bg-green-100 text-green-700',
    van: 'bg-orange-100 text-orange-700',
    truck: 'bg-red-100 text-red-700'
  };

  const getDaysUntilExpiry = (expiryDate: string) => {
    const today = new Date();
    const expiry = new Date(expiryDate);
    const diffTime = expiry.getTime() - today.getTime();
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
    return diffDays;
  };

  return (
    <div className="p-3">
      <div className="mb-2">
        <h1 className="text-xl font-semibold text-gray-900">Company Vehicles</h1>
        <p className="text-sm text-gray-600 mt-1">Manage company vehicle inventory</p>
      </div>

      {isLoading && (
        <div className="mb-2 flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-700">
          <div className="h-4 w-4 animate-spin rounded-full border-2 border-blue-300 border-t-blue-600" />
          Loading vehicles…
        </div>
      )}
      {loadError && !isLoading && (
        <div className="mb-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          {loadError}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-5 gap-2 mb-2">
        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <p className="text-sm font-medium text-gray-600">Total Vehicles</p>
          <p className="text-xl font-semibold text-gray-900 mt-1">{stats.total}</p>
        </div>
        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <p className="text-sm font-medium text-gray-600">Assigned</p>
          <p className="text-xl font-semibold text-gray-900 mt-1">{stats.assigned}</p>
        </div>
        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <p className="text-sm font-medium text-gray-600">Available</p>
          <p className="text-xl font-semibold text-gray-900 mt-1">{stats.available}</p>
        </div>
        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <p className="text-sm font-medium text-gray-600">Maintenance</p>
          <p className="text-xl font-semibold text-gray-900 mt-1">{stats.maintenance}</p>
        </div>
        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <p className="text-sm font-medium text-gray-600">Fleet Value</p>
          <p className="text-xl font-semibold text-gray-900 mt-1">{compactMoney(Number(stats.totalValue) || 0)}</p>
        </div>
      </div>

      <div className="bg-white rounded-lg border border-gray-200 p-3 mb-3">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Status</label>
            <select value={selectedStatus} onChange={(e) => setSelectedStatus(e.target.value)} className="h-8 w-full rounded border border-gray-300 px-2 text-sm">
              <option value="all">All Status</option>
              <option value="available">Available</option>
              <option value="assigned">Assigned</option>
              <option value="maintenance">Maintenance</option>
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Vehicle Type</label>
            <ListSelect list="hr_list_vehicle_type" keepEmpty value={selectedType} onChange={(e) => setSelectedType(e.target.value)} className="h-8 w-full rounded border border-gray-300 px-2 text-sm">
              <option value="all">All Types</option>
            </ListSelect>
          </div>
          <div className="flex items-end">
            <Button onClick={() => setShowAdd(true)} className="w-full">
              Add Vehicle
            </Button>
          </div>
        </div>
      </div>

      <div className="space-y-2">
        {filteredVehicles.map(vehicle => {
          const insuranceDays = getDaysUntilExpiry(vehicle.insuranceExpiry);
          const pucDays = getDaysUntilExpiry(vehicle.pucExpiry);
          const expiringSoon = insuranceDays <= 30 || pucDays <= 30;

          return (
            <div key={vehicle.id} className="bg-white rounded-lg border border-gray-200 p-3">
              <div className="flex items-start justify-between mb-2">
                <div className="flex-1">
                  <div className="flex items-center gap-3 mb-2">
                    <div className="flex-shrink-0 text-gray-400">
                      <Car className="h-4 w-4" />
                    </div>
                    <div>
                      <h3 className="text-sm font-semibold text-gray-900">{vehicle.make} {vehicle.model}</h3>
                      <p className="text-sm text-gray-600">{vehicle.registrationNumber} • {vehicle.vehicleNumber}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className={`px-2 py-1 text-xs font-semibold rounded ${typeColors[vehicle.vehicleType]}`}>
                      {(vehicle.vehicleType ?? '').charAt(0).toUpperCase() + (vehicle.vehicleType ?? '').slice(1)}
                    </span>
                    <span className={`px-1.5 py-0.5 text-xs font-semibold rounded ${statusColors[vehicle.status]}`}>
                      {(vehicle.status ?? '').charAt(0).toUpperCase() + (vehicle.status ?? '').slice(1)}
                    </span>
                    <span className="px-2 py-1 text-xs font-semibold rounded bg-gray-100 text-gray-700">
                      {(vehicle.fuelType ?? '').charAt(0).toUpperCase() + (vehicle.fuelType ?? '').slice(1)}
                    </span>
                    <span className="px-2 py-1 text-xs font-semibold rounded bg-gray-100 text-gray-700">
                      {vehicle.year}
                    </span>
                  </div>
                </div>
                <div className="text-right">
                  <p className="text-xs text-gray-500 font-medium mb-1">Purchase Value</p>
                  <p className="text-xl font-semibold text-gray-900">{compactMoney(Number(vehicle.purchaseCost) || 0)}</p>
                </div>
              </div>

              <div className="grid grid-cols-2 md:grid-cols-4 gap-2 mb-2 py-3 border-y border-gray-200">
                <div>
                  <p className="text-xs text-gray-500 font-medium mb-1">Odometer</p>
                  <p className="text-sm font-semibold text-gray-900 flex items-center gap-1">
                    <Gauge className="h-4 w-4 text-gray-500" />
                    {(vehicle.currentOdometer ?? 0).toLocaleString('en-IN')} km
                  </p>
                </div>
                <div>
                  <p className="text-xs text-gray-500 font-medium mb-1">Purchase Date</p>
                  <p className="text-sm font-semibold text-gray-900 flex items-center gap-1">
                    <Calendar className="h-4 w-4 text-gray-500" />
                    {dateText(vehicle.purchaseDate, 'en-IN', { month: 'short', year: 'numeric' })}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-gray-500 font-medium mb-1">Location</p>
                  <p className="text-sm font-semibold text-gray-900">{vehicle.location}</p>
                </div>
                {vehicle.assignedTo && (
                  <div>
                    <p className="text-xs text-gray-500 font-medium mb-1">Assigned To</p>
                    <p className="text-sm font-semibold text-gray-900">{vehicle.assignedTo}</p>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-3 gap-2 mb-2">
                <div className={`rounded-lg p-3 ${insuranceDays <= 30 ? 'bg-red-50 border border-red-200' : 'bg-green-50'}`}>
                  <p className={`text-xs uppercase font-medium mb-1 ${insuranceDays <= 30 ? 'text-red-600' : 'text-green-600'}`}>Insurance</p>
                  <p className={`text-sm font-semibold ${insuranceDays <= 30 ? 'text-red-700' : 'text-green-700'}`}>
                    {dateText(vehicle.insuranceExpiry, 'en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
                  </p>
                  {insuranceDays <= 30 && <p className="text-xs text-red-600 mt-1">{daysLeftText(insuranceDays)}</p>}
                </div>
                <div className={`rounded-lg p-3 ${pucDays <= 30 ? 'bg-red-50 border border-red-200' : 'bg-green-50'}`}>
                  <p className={`text-xs uppercase font-medium mb-1 ${pucDays <= 30 ? 'text-red-600' : 'text-green-600'}`}>PUC</p>
                  <p className={`text-sm font-semibold ${pucDays <= 30 ? 'text-red-700' : 'text-green-700'}`}>
                    {dateText(vehicle.pucExpiry, 'en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
                  </p>
                  {pucDays <= 30 && <p className="text-xs text-red-600 mt-1">{daysLeftText(pucDays)}</p>}
                </div>
                <div className="bg-blue-50 rounded-lg p-3">
                  <p className="text-xs text-blue-600 font-medium mb-1">Fitness</p>
                  <p className="text-sm font-semibold text-blue-700">
                    {dateText(vehicle.fitnessExpiry, 'en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
                  </p>
                </div>
              </div>

              <div className="flex gap-2">
                <Button variant="outline" onClick={() => setSelected(vehicle)}>
                  View Details
                </Button>
                {vehicle.status === 'available' && (
                  <Button onClick={() => setAssignTarget(vehicle)}>
                    Assign Vehicle
                  </Button>
                )}
                {expiringSoon && (
                  <Button variant="destructive" onClick={() => handleRenew(vehicle)} disabled={saving}>
                    Renew Documents
                  </Button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {selected && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-gray-950/40 p-3" onClick={() => setSelected(null)}>
          <div className="bg-white rounded-lg w-full max-w-lg max-h-[90vh] overflow-y-auto p-3" onClick={(e) => e.stopPropagation()}>
            <h2 className="text-base font-semibold text-gray-900 mb-2">{selected.make} {selected.model}</h2>
            <div className="grid grid-cols-2 gap-2 text-sm">
              <div><p className="text-xs text-gray-500 font-medium">Registration</p><p className="font-semibold text-gray-900">{selected.registrationNumber}</p></div>
              <div><p className="text-xs text-gray-500 font-medium">Vehicle Number</p><p className="font-semibold text-gray-900">{selected.vehicleNumber}</p></div>
              <div><p className="text-xs text-gray-500 font-medium">Type</p><p className="font-semibold text-gray-900">{selected.vehicleType}</p></div>
              <div><p className="text-xs text-gray-500 font-medium">Status</p><p className="font-semibold text-gray-900">{selected.status}</p></div>
              <div><p className="text-xs text-gray-500 font-medium">Fuel Type</p><p className="font-semibold text-gray-900">{selected.fuelType}</p></div>
              <div><p className="text-xs text-gray-500 font-medium">Year</p><p className="font-semibold text-gray-900">{selected.year}</p></div>
              <div><p className="text-xs text-gray-500 font-medium">Purchase Cost</p><p className="font-semibold text-gray-900">{currencySign()}{(selected.purchaseCost ?? 0).toLocaleString('en-IN')}</p></div>
              <div><p className="text-xs text-gray-500 font-medium">Odometer</p><p className="font-semibold text-gray-900">{(selected.currentOdometer ?? 0).toLocaleString('en-IN')} km</p></div>
              <div><p className="text-xs text-gray-500 font-medium">Location</p><p className="font-semibold text-gray-900">{selected.location}</p></div>
              <div><p className="text-xs text-gray-500 font-medium">Assigned To</p><p className="font-semibold text-gray-900">{selected.assignedTo || '—'}</p></div>
              <div><p className="text-xs text-gray-500 font-medium">Insurance Expiry</p><p className="font-semibold text-gray-900">{selected.insuranceExpiry || '—'}</p></div>
              <div><p className="text-xs text-gray-500 font-medium">PUC Expiry</p><p className="font-semibold text-gray-900">{selected.pucExpiry || '—'}</p></div>
              <div><p className="text-xs text-gray-500 font-medium">Fitness Expiry</p><p className="font-semibold text-gray-900">{selected.fitnessExpiry || '—'}</p></div>
            </div>
            <div className="flex justify-end mt-3">
              <Button variant="outline" onClick={() => setSelected(null)}>Close</Button>
            </div>
          </div>
        </div>
      )}

      {showAdd && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-gray-950/40 p-3" onClick={() => setShowAdd(false)}>
          <div className="bg-white rounded-lg w-full max-w-lg max-h-[90vh] overflow-y-auto p-3" onClick={(e) => e.stopPropagation()}>
            <h2 className="text-base font-semibold text-gray-900 mb-2">Add Vehicle</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Make</label>
                <input value={addForm.make} onChange={(e) => setAddForm({ ...addForm, make: e.target.value })} className="h-8 w-full rounded border border-gray-300 px-2 text-sm" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Model</label>
                <input value={addForm.model} onChange={(e) => setAddForm({ ...addForm, model: e.target.value })} className="h-8 w-full rounded border border-gray-300 px-2 text-sm" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Registration Number</label>
                <input value={addForm.registrationNumber} onChange={(e) => setAddForm({ ...addForm, registrationNumber: e.target.value })} className="h-8 w-full rounded border border-gray-300 px-2 text-sm" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Vehicle Type</label>
                <ListSelect list="hr_list_vehicle_type" value={addForm.vehicleType} onChange={(e) => setAddForm({ ...addForm, vehicleType: e.target.value as Vehicle['vehicleType'] })} className="h-8 w-full rounded border border-gray-300 px-2 text-sm" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Fuel Type</label>
                <ListSelect list="hr_list_fuel_type" value={addForm.fuelType} onChange={(e) => setAddForm({ ...addForm, fuelType: e.target.value as Vehicle['fuelType'] })} className="h-8 w-full rounded border border-gray-300 px-2 text-sm" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Purchase Cost</label>
                <input type="number" value={addForm.purchaseCost} onChange={(e) => setAddForm({ ...addForm, purchaseCost: e.target.value })} className="h-8 w-full rounded border border-gray-300 px-2 text-sm" />
              </div>
              <div className="md:col-span-2">
                <label className="block text-sm font-medium text-gray-700 mb-1">Location</label>
                <input value={addForm.location} onChange={(e) => setAddForm({ ...addForm, location: e.target.value })} className="h-8 w-full rounded border border-gray-300 px-2 text-sm" />
              </div>
            </div>
            <div className="flex justify-end gap-2 mt-3">
              <Button variant="outline" onClick={() => setShowAdd(false)}>Cancel</Button>
              <Button onClick={handleAdd} disabled={saving}>{saving ? 'Saving…' : 'Save'}</Button>
            </div>
          </div>
        </div>
      )}

      {assignTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-gray-950/40 p-3" onClick={() => setAssignTarget(null)}>
          <div className="bg-white rounded-lg w-full max-w-md p-3" onClick={(e) => e.stopPropagation()}>
            <h2 className="text-base font-semibold text-gray-900 mb-1">Assign Vehicle</h2>
            <p className="text-sm text-gray-600 mb-2">{assignTarget.make} {assignTarget.model} • {assignTarget.registrationNumber}</p>
            <div className="grid grid-cols-1 gap-3">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Employee Name</label>
                <input value={assignForm.employeeName} onChange={(e) => setAssignForm({ ...assignForm, employeeName: e.target.value })} className="h-8 w-full rounded border border-gray-300 px-2 text-sm" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Employee Code</label>
                <input value={assignForm.employeeCode} onChange={(e) => setAssignForm({ ...assignForm, employeeCode: e.target.value })} className="h-8 w-full rounded border border-gray-300 px-2 text-sm" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Department</label>
                <input value={assignForm.department} onChange={(e) => setAssignForm({ ...assignForm, department: e.target.value })} className="h-8 w-full rounded border border-gray-300 px-2 text-sm" />
              </div>
            </div>
            <div className="flex justify-end gap-2 mt-3">
              <Button variant="outline" onClick={() => setAssignTarget(null)}>Cancel</Button>
              <Button onClick={handleAssign} disabled={saving}>{saving ? 'Saving…' : 'Save'}</Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
