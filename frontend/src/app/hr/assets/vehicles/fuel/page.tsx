'use client';

import { Button } from '@/components/ui/button';
import { dateText } from '@/lib/date-text';
import { useState, useMemo, useEffect } from 'react';
import { Fuel, Calendar, TrendingUp, Banknote } from 'lucide-react';
import { HrAssetsService } from '@/services/hr-assets.service';
import { currencySign } from '@/lib/currency';

interface FuelRecord {
  id: string;
  recordId: string;
  vehicleNumber: string;
  vehicleName: string;
  registrationNumber: string;
  fuelDate: string;
  fuelType: 'petrol' | 'diesel' | 'cng';
  quantity: number;
  pricePerLiter: number;
  totalCost: number;
  odometer: number;
  fuelStation: string;
  billNumber: string;
  filledBy: string;
  location: string;
  remarks?: string;
}

export default function Page() {
  const [selectedVehicle, setSelectedVehicle] = useState('all');
  const [selectedFuelType, setSelectedFuelType] = useState('all');


  const [loadedRecords, setLoadedRecords] = useState<FuelRecord[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [selected, setSelected] = useState<FuelRecord | null>(null);
  const [showAdd, setShowAdd] = useState(false);
  const [addForm, setAddForm] = useState({
    vehicleNumber: '',
    vehicleName: '',
    registrationNumber: '',
    fuelType: 'petrol' as FuelRecord['fuelType'],
    quantity: '',
    pricePerLiter: '',
    odometer: '',
    fuelStation: '',
    billNumber: '',
    filledBy: '',
    location: '',
  });

  // "Add Fuel Record" persists via HrAssetsService.createVehicleFuel, then
  // prepends the returned row into the already-loaded list.
  const handleAddFuel = async () => {
    const now = Date.now();
    const quantity = Number(addForm.quantity);
    const pricePerLiter = Number(addForm.pricePerLiter);
    const odometer = Number(addForm.odometer);
    try {
      const r = await HrAssetsService.createVehicleFuel({
        recordId: `FUEL-${now}`,
        vehicleNumber: addForm.vehicleNumber,
        vehicleName: addForm.vehicleName,
        registrationNumber: addForm.registrationNumber,
        fuelDate: new Date().toISOString().slice(0, 10),
        fuelType: addForm.fuelType,
        quantity,
        pricePerLiter,
        totalCost: quantity * pricePerLiter,
        odometer,
        fuelStation: addForm.fuelStation,
        billNumber: addForm.billNumber,
        filledBy: addForm.filledBy,
        location: addForm.location,
      });
      const created: FuelRecord = {
        id: String(r.id ?? now),
        recordId: r.recordId || `FUEL-${now}`,
        vehicleNumber: r.vehicleNumber || addForm.vehicleNumber,
        vehicleName: r.vehicleName || addForm.vehicleName,
        registrationNumber: r.registrationNumber || addForm.registrationNumber,
        fuelDate: r.fuelDate || new Date().toISOString().slice(0, 10),
        fuelType: (r.fuelType as FuelRecord['fuelType']) || addForm.fuelType,
        quantity: Number(r.quantity ?? quantity),
        pricePerLiter: Number(r.pricePerLiter ?? pricePerLiter),
        totalCost: Number(r.totalCost ?? quantity * pricePerLiter),
        odometer: Number(r.odometer ?? odometer),
        fuelStation: r.fuelStation || addForm.fuelStation,
        billNumber: r.billNumber || addForm.billNumber,
        filledBy: r.filledBy || addForm.filledBy,
        location: r.location || addForm.location,
        remarks: r.remarks || undefined,
      };
      setLoadedRecords((prev) => [created, ...prev]);
      setShowAdd(false);
      setAddForm({
        vehicleNumber: '',
        vehicleName: '',
        registrationNumber: '',
        fuelType: 'petrol',
        quantity: '',
        pricePerLiter: '',
        odometer: '',
        fuelStation: '',
        billNumber: '',
        filledBy: '',
        location: '',
      });
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Failed to save');
    }
  };

  const handleDownloadBill = (record: FuelRecord) => {
    const lines = [
      `Record ID: ${record.recordId}`,
      `Vehicle Name: ${record.vehicleName}`,
      `Registration Number: ${record.registrationNumber}`,
      `Fuel Date: ${record.fuelDate}`,
      `Quantity: ${record.quantity}`,
      `Price Per Liter: ${record.pricePerLiter}`,
      `Total Cost: ${record.totalCost}`,
      `Odometer: ${record.odometer}`,
      `Fuel Station: ${record.fuelStation}`,
      `Bill Number: ${record.billNumber}`,
      `Filled By: ${record.filledBy}`,
      `Location: ${record.location}`,
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `${record.recordId || 'fuel-bill'}.txt`;
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    URL.revokeObjectURL(url);
  };

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setIsLoading(true);
      setLoadError(null);
      try {
        const rows = await HrAssetsService.getVehicleFuel();
        if (cancelled) return;
        {
          setLoadedRecords(
            rows.map((r) => ({
              id: r.id,
              recordId: r.recordId || '',
              vehicleNumber: r.vehicleNumber || '',
              vehicleName: r.vehicleName || '',
              registrationNumber: r.registrationNumber || '',
              fuelDate: r.fuelDate || '',
              fuelType: (r.fuelType as FuelRecord['fuelType']) || 'petrol',
              quantity: Number(r.quantity ?? 0),
              pricePerLiter: Number(r.pricePerLiter ?? 0),
              totalCost: Number(r.totalCost ?? 0),
              odometer: Number(r.odometer ?? 0),
              fuelStation: r.fuelStation || '',
              billNumber: r.billNumber || '',
              filledBy: r.filledBy || '',
              location: r.location || '',
              remarks: r.remarks || undefined,
            })),
          );
        }
      } catch (err) {
        if (!cancelled)
          setLoadError(err instanceof Error ? err.message : 'Failed to load fuel records');
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const filteredRecords = loadedRecords.filter(r => {
    if (selectedVehicle !== 'all' && r.vehicleNumber !== selectedVehicle) return false;
    if (selectedFuelType !== 'all' && r.fuelType !== selectedFuelType) return false;
    return true;
  });

  const stats = useMemo(() => ({
    totalRecords: loadedRecords.length,
    totalQuantity: loadedRecords.reduce((sum, r) => sum + (Number(r.quantity) || 0), 0),
    totalCost: loadedRecords.reduce((sum, r) => sum + (Number(r.totalCost) || 0), 0),
    avgCostPerLiter: loadedRecords.length ? loadedRecords.reduce((sum, r) => sum + (Number(r.pricePerLiter) || 0), 0) / (loadedRecords.length || 1) : 0
  }), [loadedRecords]);

  const fuelTypeColors = {
    petrol: 'bg-orange-100 text-orange-700',
    diesel: 'bg-green-100 text-green-700',
    cng: 'bg-blue-100 text-blue-700'
  };

  return (
    <div className="p-3">
      <div className="mb-2">
        <h1 className="text-xl font-semibold text-gray-900">Fuel Management</h1>
        <p className="text-sm text-gray-600 mt-1">Track vehicle fuel consumption and costs</p>
      </div>

      {isLoading && (
        <div className="mb-2 flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-700">
          <div className="h-4 w-4 animate-spin rounded-full border-2 border-blue-300 border-t-blue-600" />
          Loading fuel records…
        </div>
      )}
      {loadError && !isLoading && (
        <div className="mb-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          {loadError}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-4 gap-2 mb-2">
        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <p className="text-sm font-medium text-gray-600">Total Records</p>
          <p className="text-xl font-semibold text-gray-900 mt-1">{stats.totalRecords}</p>
        </div>
        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <p className="text-sm font-medium text-gray-600">Total Quantity</p>
          <p className="text-xl font-semibold text-gray-900 mt-1">{stats.totalQuantity}L</p>
        </div>
        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <p className="text-sm font-medium text-gray-600">Total Cost</p>
          <p className="text-xl font-semibold text-gray-900 mt-1">{currencySign()}{(stats.totalCost ?? 0).toLocaleString('en-IN')}</p>
        </div>
        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Avg Price/L</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{currencySign()}{Number(stats.avgCostPerLiter ?? 0).toFixed(2)}</p>
            </div>
            <TrendingUp className="h-4 w-4 text-gray-400" />
          </div>
        </div>
      </div>

      <div className="bg-white rounded-lg border border-gray-200 p-3 mb-3">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Vehicle</label>
            <select value={selectedVehicle} onChange={(e) => setSelectedVehicle(e.target.value)} className="h-8 w-full rounded border border-gray-300 px-2 text-sm">
              <option value="all">All Vehicles</option>
              <option value="VEH-2024-001">Maruti Suzuki Dzire (MH-02-BX-1234)</option>
              <option value="VEH-2024-002">Mahindra XUV700 (DL-3C-AB-5678)</option>
              <option value="VEH-2023-015">Hyundai i20 (KA-03-MN-9012)</option>
              <option value="VEH-2024-003">Tata Winger (MH-12-DE-3456)</option>
              <option value="VEH-2022-008">Honda City (TS-09-FG-7890)</option>
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Fuel Type</label>
            <select value={selectedFuelType} onChange={(e) => setSelectedFuelType(e.target.value)} className="h-8 w-full rounded border border-gray-300 px-2 text-sm">
              <option value="all">All Types</option>
              <option value="petrol">Petrol</option>
              <option value="diesel">Diesel</option>
              <option value="cng">CNG</option>
            </select>
          </div>
          <div className="flex items-end">
            <Button onClick={() => setShowAdd(true)} className="w-full">
              Add Fuel Record
            </Button>
          </div>
        </div>
      </div>

      <div className="space-y-2">
        {filteredRecords.map(record => (
          <div key={record.id} className="bg-white rounded-lg border border-gray-200 p-3">
            <div className="flex items-start justify-between mb-2">
              <div className="flex-1">
                <div className="flex items-center gap-3 mb-2">
                  <div className="flex-shrink-0 text-gray-400">
                    <Fuel className="h-4 w-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-semibold text-gray-900">{record.vehicleName}</h3>
                    <p className="text-sm text-gray-600">{record.registrationNumber} • {record.recordId}</p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <span className={`px-2 py-1 text-xs font-semibold rounded ${fuelTypeColors[record.fuelType]}`}>
                    {(record.fuelType ?? '').charAt(0).toUpperCase() + (record.fuelType ?? '').slice(1)}
                  </span>
                  <span className="px-2 py-1 text-xs font-semibold rounded bg-gray-100 text-gray-700 flex items-center gap-1">
                    <Calendar className="h-3 w-3" />
                    {dateText(record.fuelDate, 'en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
                  </span>
                </div>
              </div>
              <div className="text-right">
                <p className="text-xs text-gray-500 font-medium mb-1">Total Cost</p>
                <p className="text-xl font-semibold text-gray-900">{currencySign()}{(record.totalCost ?? 0).toLocaleString('en-IN')}</p>
              </div>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-4 gap-2 mb-2 py-3 border-y border-gray-200">
              <div>
                <p className="text-xs text-gray-500 font-medium mb-1">Quantity</p>
                <p className="text-base font-semibold text-gray-900">{record.quantity} Liters</p>
              </div>
              <div>
                <p className="text-xs text-gray-500 font-medium mb-1">Price/Liter</p>
                <p className="text-base font-semibold text-gray-900 flex items-center gap-1">
                  <Banknote className="h-4 w-4 text-gray-500" />
                  {Number(record.pricePerLiter ?? 0).toFixed(2)}
                </p>
              </div>
              <div>
                <p className="text-xs text-gray-500 font-medium mb-1">Odometer</p>
                <p className="text-base font-semibold text-gray-900">{(record.odometer ?? 0).toLocaleString('en-IN')} km</p>
              </div>
              <div>
                <p className="text-xs text-gray-500 font-medium mb-1">Location</p>
                <p className="text-base font-semibold text-gray-900">{record.location}</p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-2 mb-2">
              <div className="bg-blue-50 rounded-lg p-3">
                <p className="text-xs text-blue-600 font-medium mb-1">Fuel Station</p>
                <p className="text-sm font-semibold text-blue-900">{record.fuelStation}</p>
              </div>
              <div className="bg-green-50 rounded-lg p-3">
                <p className="text-xs text-green-600 font-medium mb-1">Bill Number</p>
                <p className="text-sm font-semibold text-green-900">{record.billNumber}</p>
              </div>
              <div className="bg-purple-50 rounded-lg p-3">
                <p className="text-xs text-purple-600 font-medium mb-1">Filled By</p>
                <p className="text-sm font-semibold text-purple-900">{record.filledBy}</p>
              </div>
            </div>

            {record.remarks && (
              <div className="bg-yellow-50 rounded-lg p-3 mb-2 border border-yellow-200">
                <p className="text-xs text-yellow-700 font-medium mb-1">Remarks</p>
                <p className="text-sm text-yellow-800">{record.remarks}</p>
              </div>
            )}

            <div className="flex gap-2">
              <Button variant="outline" onClick={() => setSelected(record)}>
                View Details
              </Button>
              <Button variant="outline" onClick={() => handleDownloadBill(record)}>
                Download Bill
              </Button>
            </div>
          </div>
        ))}
      </div>

      {selected && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-gray-950/40 p-3" onClick={() => setSelected(null)}>
          <div className="bg-white rounded-lg border border-gray-200 w-full max-w-lg max-h-[90vh] overflow-y-auto p-3" onClick={(e) => e.stopPropagation()}>
            <h2 className="text-base font-semibold text-gray-900 mb-2">{selected.vehicleName} — {selected.recordId}</h2>
            <div className="grid grid-cols-2 gap-2 text-sm">
              <div><p className="text-xs text-gray-500 font-medium">Vehicle Number</p><p className="font-semibold text-gray-900">{selected.vehicleNumber}</p></div>
              <div><p className="text-xs text-gray-500 font-medium">Registration</p><p className="font-semibold text-gray-900">{selected.registrationNumber}</p></div>
              <div><p className="text-xs text-gray-500 font-medium">Fuel Date</p><p className="font-semibold text-gray-900">{selected.fuelDate}</p></div>
              <div><p className="text-xs text-gray-500 font-medium">Fuel Type</p><p className="font-semibold text-gray-900">{selected.fuelType}</p></div>
              <div><p className="text-xs text-gray-500 font-medium">Quantity</p><p className="font-semibold text-gray-900">{selected.quantity} L</p></div>
              <div><p className="text-xs text-gray-500 font-medium">Price/Liter</p><p className="font-semibold text-gray-900">{currencySign()}{Number(selected.pricePerLiter ?? 0).toFixed(2)}</p></div>
              <div><p className="text-xs text-gray-500 font-medium">Total Cost</p><p className="font-semibold text-gray-900">{currencySign()}{(selected.totalCost ?? 0).toLocaleString('en-IN')}</p></div>
              <div><p className="text-xs text-gray-500 font-medium">Odometer</p><p className="font-semibold text-gray-900">{(selected.odometer ?? 0).toLocaleString('en-IN')} km</p></div>
              <div><p className="text-xs text-gray-500 font-medium">Fuel Station</p><p className="font-semibold text-gray-900">{selected.fuelStation}</p></div>
              <div><p className="text-xs text-gray-500 font-medium">Bill Number</p><p className="font-semibold text-gray-900">{selected.billNumber}</p></div>
              <div><p className="text-xs text-gray-500 font-medium">Filled By</p><p className="font-semibold text-gray-900">{selected.filledBy}</p></div>
              <div><p className="text-xs text-gray-500 font-medium">Location</p><p className="font-semibold text-gray-900">{selected.location}</p></div>
              {selected.remarks && (
                <div className="col-span-2"><p className="text-xs text-gray-500 font-medium">Remarks</p><p className="font-semibold text-gray-900">{selected.remarks}</p></div>
              )}
            </div>
            <div className="flex justify-end mt-3">
              <Button variant="outline" onClick={() => setSelected(null)}>
                Close
              </Button>
            </div>
          </div>
        </div>
      )}

      {showAdd && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-gray-950/40 p-3" onClick={() => setShowAdd(false)}>
          <div className="bg-white rounded-lg border border-gray-200 w-full max-w-lg max-h-[90vh] overflow-y-auto p-3" onClick={(e) => e.stopPropagation()}>
            <h2 className="text-base font-semibold text-gray-900 mb-2">Add Fuel Record</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Vehicle Number</label>
                <input type="text" value={addForm.vehicleNumber} onChange={(e) => setAddForm({ ...addForm, vehicleNumber: e.target.value })} className="h-8 w-full rounded border border-gray-300 px-2 text-sm" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Vehicle Name</label>
                <input type="text" value={addForm.vehicleName} onChange={(e) => setAddForm({ ...addForm, vehicleName: e.target.value })} className="h-8 w-full rounded border border-gray-300 px-2 text-sm" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Registration Number</label>
                <input type="text" value={addForm.registrationNumber} onChange={(e) => setAddForm({ ...addForm, registrationNumber: e.target.value })} className="h-8 w-full rounded border border-gray-300 px-2 text-sm" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Fuel Type</label>
                <select value={addForm.fuelType} onChange={(e) => setAddForm({ ...addForm, fuelType: e.target.value as FuelRecord['fuelType'] })} className="h-8 w-full rounded border border-gray-300 px-2 text-sm">
                  <option value="petrol">Petrol</option>
                  <option value="diesel">Diesel</option>
                  <option value="cng">CNG</option>
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Quantity (L)</label>
                <input type="number" value={addForm.quantity} onChange={(e) => setAddForm({ ...addForm, quantity: e.target.value })} className="h-8 w-full rounded border border-gray-300 px-2 text-sm" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Price/Liter</label>
                <input type="number" value={addForm.pricePerLiter} onChange={(e) => setAddForm({ ...addForm, pricePerLiter: e.target.value })} className="h-8 w-full rounded border border-gray-300 px-2 text-sm" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Odometer (km)</label>
                <input type="number" value={addForm.odometer} onChange={(e) => setAddForm({ ...addForm, odometer: e.target.value })} className="h-8 w-full rounded border border-gray-300 px-2 text-sm" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Fuel Station</label>
                <input type="text" value={addForm.fuelStation} onChange={(e) => setAddForm({ ...addForm, fuelStation: e.target.value })} className="h-8 w-full rounded border border-gray-300 px-2 text-sm" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Bill Number</label>
                <input type="text" value={addForm.billNumber} onChange={(e) => setAddForm({ ...addForm, billNumber: e.target.value })} className="h-8 w-full rounded border border-gray-300 px-2 text-sm" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Filled By</label>
                <input type="text" value={addForm.filledBy} onChange={(e) => setAddForm({ ...addForm, filledBy: e.target.value })} className="h-8 w-full rounded border border-gray-300 px-2 text-sm" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Location</label>
                <input type="text" value={addForm.location} onChange={(e) => setAddForm({ ...addForm, location: e.target.value })} className="h-8 w-full rounded border border-gray-300 px-2 text-sm" />
              </div>
            </div>
            <div className="flex justify-end gap-2 mt-3">
              <Button variant="outline" onClick={() => setShowAdd(false)}>
                Cancel
              </Button>
              <Button onClick={handleAddFuel}>
                Save
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
