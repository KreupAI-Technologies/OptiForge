'use client';

import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import { dateText } from '@/lib/date-text';
import React, { useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Search, QrCode, Scan, Package, MapPin, Calendar, Download, Upload, Printer, CheckCircle } from 'lucide-react';
import { inventoryService } from '@/services/InventoryService';
import { exportToCsv } from '@/lib/export';

interface BarcodeItem {
  id: string;
  itemCode: string;
  itemName: string;
  barcode: string;
  barcodeType: 'EAN-13' | 'Code-128' | 'QR Code' | 'Data Matrix';
  quantity: number;
  uom: string;
  location: string;
  batchNumber: string;
  serialNumber: string;
  lastScanned: string;
  scanCount: number;
  status: 'active' | 'inactive' | 'damaged';
}

export default function BarcodeTrackingPage() {
  const router = useRouter();
  const [searchQuery, setSearchQuery] = useState('');
  const [scanInput, setScanInput] = useState('');
  const [filterType, setFilterType] = useState('all');
  const [scanMode, setScanMode] = useState(false);
  const [barcodeItems, setBarcodeItems] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [scanResult, setScanResult] = useState<
    { status: 'found'; item: any } | { status: 'not-found'; code: string } | null
  >(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [importing, setImporting] = useState(false);
  const [printing, setPrinting] = useState(false);
  const [actionMsg, setActionMsg] = useState<
    { type: 'success' | 'error'; text: string } | null
  >(null);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setIsLoading(true);
      setLoadError(null);
      try {
        // Barcodes are backed by serial-numbers (each carries barcode + serialNumber
        // + location + status). Map ORM shape to the fields the table reads.
        const raw = await inventoryService.getSerialNumbers();
        const mapped = raw.map((s: any, idx: number) => {
          const location = s.locationName || s.warehouseName || s.locationId || s.warehouseId || '';
          return {
            id: s.id ?? String(idx),
            itemCode: s.itemCode ?? '',
            itemName: s.itemName ?? '',
            barcode: s.barcode || s.serialNumber || '',
            barcodeType: s.barcodeType ?? 'Code-128',
            quantity: Number(s.quantity ?? 1),
            uom: s.uom ?? 'Nos',
            location,
            batchNumber: s.batchNumber ?? '',
            serialNumber: s.serialNumber ?? '',
            lastScanned: s.lastMovementDate ?? s.updatedAt ?? s.createdAt ?? '',
            scanCount: Number(s.serviceCount ?? 0),
            status:
              s.status === 'Scrapped' || s.status === 'Quarantine'
                ? 'damaged'
                : s.status === 'Available' || s.status === 'In Store' || s.status === 'Installed'
                ? 'active'
                : 'inactive',
          };
        });
        if (!cancelled) setBarcodeItems(mapped);
      } catch (err) {
        if (!cancelled) {
          setLoadError(err instanceof Error ? err.message : 'Failed to load barcodes');
          setBarcodeItems([]);
        }
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    };
    load();
    return () => {
      cancelled = true;
    };
  }, []);

  const filteredItems = barcodeItems.filter(item => {
    const matchesSearch = (item.barcode ?? '').toLowerCase().includes(searchQuery.toLowerCase()) ||
                         (item.itemCode ?? '').toLowerCase().includes(searchQuery.toLowerCase()) ||
                         (item.itemName ?? '').toLowerCase().includes(searchQuery.toLowerCase());
    const matchesType = filterType === 'all' || item.barcodeType === filterType;
    return matchesSearch && matchesType;
  });

  const handleScan = () => {
    const code = scanInput.trim();
    if (!code) return;

    // Look the scanned code up against the real, already-loaded barcode data
    // (backed by /inventory/serial-numbers). Match on barcode OR serial number.
    const lower = code.toLowerCase();
    const foundItem = barcodeItems.find(
      (item) =>
        item.barcode?.toLowerCase() === lower ||
        item.serialNumber?.toLowerCase() === lower
    );

    if (foundItem) {
      setScanResult({ status: 'found', item: foundItem });
      // Also surface the match in the table by filtering to it.
      setSearchQuery(foundItem.barcode || code);
    } else {
      setScanResult({ status: 'not-found', code });
    }
    setScanInput('');
  };

  // Parse an uploaded CSV or JSON file into barcode import rows.
  const parseImportFile = async (file: File): Promise<any[]> => {
    const text = await file.text();
    const trimmed = text.trim();
    if (trimmed.startsWith('[') || trimmed.startsWith('{')) {
      const json = JSON.parse(trimmed);
      const arr = Array.isArray(json) ? json : json.rows ?? [];
      return Array.isArray(arr) ? arr : [];
    }
    // CSV: first line is the header.
    const lines = trimmed.split(/\r?\n/).filter((l) => l.trim() !== '');
    if (lines.length < 2) return [];
    const headers = lines[0].split(',').map((h) => h.trim());
    return lines.slice(1).map((line) => {
      const cells = line.split(',');
      const row: Record<string, string> = {};
      headers.forEach((h, i) => {
        row[h] = (cells[i] ?? '').trim();
      });
      return row;
    });
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    // Reset the input so the same file can be selected again later.
    e.target.value = '';
    if (!file) return;
    setActionMsg(null);
    setImporting(true);
    try {
      const rows = await parseImportFile(file);
      if (rows.length === 0) {
        setActionMsg({ type: 'error', text: 'No rows found in the selected file.' });
        return;
      }
      const result = await inventoryService.bulkImportBarcodes(rows);
      setActionMsg({
        type: 'success',
        text: `Imported ${result.total} row(s): ${result.created} created, ${result.updated} updated, ${result.skipped} skipped.`,
      });
      // Refresh the table from the backend.
      const raw = await inventoryService.getSerialNumbers();
      const mapped = raw.map((s: any, idx: number) => {
        const location = s.locationName || s.warehouseName || s.locationId || s.warehouseId || '';
        return {
          id: s.id ?? String(idx),
          itemCode: s.itemCode ?? '',
          itemName: s.itemName ?? '',
          barcode: s.barcode || s.serialNumber || '',
          barcodeType: s.barcodeType ?? 'Code-128',
          quantity: Number(s.quantity ?? 1),
          uom: s.uom ?? 'Nos',
          location,
          batchNumber: s.batchNumber ?? '',
          serialNumber: s.serialNumber ?? '',
          lastScanned: s.lastMovementDate ?? s.updatedAt ?? s.createdAt ?? '',
          scanCount: Number(s.serviceCount ?? 0),
          status:
            s.status === 'Scrapped' || s.status === 'Quarantine'
              ? 'damaged'
              : s.status === 'Available' || s.status === 'In Store' || s.status === 'Installed'
              ? 'active'
              : 'inactive',
        };
      });
      setBarcodeItems(mapped);
    } catch (err) {
      setActionMsg({
        type: 'error',
        text: err instanceof Error ? err.message : 'Bulk import failed',
      });
    } finally {
      setImporting(false);
    }
  };

  const handlePrintLabels = async () => {
    const ids = filteredItems.map((i) => i.id).filter(Boolean);
    if (ids.length === 0) return;
    setActionMsg(null);
    setPrinting(true);
    try {
      const blob = await inventoryService.downloadBarcodeLabels(ids, 'pdf');
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'barcode-labels.pdf';
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      setActionMsg({
        type: 'error',
        text: err instanceof Error ? err.message : 'Label generation failed',
      });
    } finally {
      setPrinting(false);
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'active': return 'bg-green-100 text-green-700 border-green-200';
      case 'inactive': return 'bg-gray-100 text-gray-700 border-gray-200';
      case 'damaged': return 'bg-red-100 text-red-700 border-red-200';
      default: return 'bg-gray-100 text-gray-700 border-gray-200';
    }
  };

  const getBarcodeTypeColor = (type: string) => {
    switch (type) {
      case 'EAN-13': return 'bg-blue-100 text-blue-700';
      case 'Code-128': return 'bg-purple-100 text-purple-700';
      case 'QR Code': return 'bg-indigo-100 text-indigo-700';
      case 'Data Matrix': return 'bg-teal-100 text-teal-700';
      default: return 'bg-gray-100 text-gray-700';
    }
  };

  return (
    <div className="p-3">
      <div className="mb-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div className="flex items-center gap-2">
          <Button variant="ghost" size="icon" onClick={() => router.back()}>
            <ArrowLeft />
          </Button>
          <div>
            <h1 className="text-xl font-semibold text-gray-900">Barcode Tracking</h1>
            <p className="text-sm text-gray-500 mt-1">Scan and manage inventory barcodes</p>
          </div>
        </div>
        <div className="flex gap-2">
          <Button
            variant="outline"
            onClick={() =>
              exportToCsv(
                'barcodes',
                filteredItems as unknown as Record<string, unknown>[]
              )
            }
            disabled={filteredItems.length === 0}
          >
            <Download />
            <span>Export</span>
          </Button>
          {/* Bulk barcode import — parses the selected CSV/JSON file client-side
              and POSTs the rows to /inventory/barcodes/bulk-import. */}
          <input
            ref={fileInputRef}
            type="file"
            accept=".csv,.json,application/json,text/csv"
            className="hidden"
            onChange={handleImportFile}
          />
          <Button
            variant="outline"
            onClick={() => fileInputRef.current?.click()}
            disabled={importing}
            title="Import barcodes from a CSV or JSON file"
          >
            <Upload />
            <span>{importing ? 'Importing…' : 'Import'}</span>
          </Button>
          <Button
            onClick={handlePrintLabels}
            disabled={printing || filteredItems.length === 0}
            title="Generate a printable PDF label sheet for the listed barcodes"
          >
            <Printer />
            <span>{printing ? 'Generating…' : 'Print Labels'}</span>
          </Button>
        </div>
      </div>

      {actionMsg && (
        <div
          className={`mb-2 flex items-center justify-between rounded-lg border px-3 py-2 text-sm ${
            actionMsg.type === 'success'
              ? 'border-green-200 bg-green-50 text-green-700'
              : 'border-red-200 bg-red-50 text-red-700'
          }`}
        >
          <span>{actionMsg.text}</span>
          <button
            onClick={() => setActionMsg(null)}
            className="text-gray-400 hover:text-gray-600"
          >
            Dismiss
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-4 gap-2 mb-2">
        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Total Barcodes</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{barcodeItems.length}</p>
            </div>
            <QrCode className="h-4 w-4 text-gray-400" />
          </div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Active</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">
                {barcodeItems.filter(i => i.status === 'active').length}
              </p>
            </div>
            <CheckCircle className="h-4 w-4 text-gray-400" />
          </div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Total Scans</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">
                {barcodeItems.reduce((sum, item) => sum + (Number(item.scanCount) || 0), 0)}
              </p>
            </div>
            <Scan className="h-4 w-4 text-gray-400" />
          </div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Damaged</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">
                {barcodeItems.filter(i => i.status === 'damaged').length}
              </p>
            </div>
            <Package className="h-4 w-4 text-gray-400" />
          </div>
        </div>
      </div>

      <div className="bg-white rounded-lg border border-gray-200 p-3 mb-3">
        <div className="flex items-center justify-between mb-2">
          <h3 className="text-sm font-semibold text-gray-900 flex items-center gap-2">
            Quick Scan
          </h3>
          <button
            onClick={() => setScanMode(!scanMode)}
            className={`px-4 py-2 rounded-lg font-medium transition-colors ${
              scanMode
                ? 'bg-blue-600 text-white'
                : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
            }`}
          >
            {scanMode ? 'Scanner Active' : 'Activate Scanner'}
          </button>
        </div>

        {scanMode && (
          <div className="bg-blue-50 border border-blue-200 rounded-lg p-3">
            <div className="flex items-center gap-3">
              <QrCode className="w-5 h-5 text-blue-600" />
              <div className="flex-1 flex gap-2">
                <input
                  type="text"
                  placeholder="Scan or enter barcode..."
                  value={scanInput}
                  onChange={(e) => setScanInput(e.target.value)}
                  onKeyPress={(e) => e.key === 'Enter' && handleScan()}
                  className="flex-1 px-4 py-3 border-2 border-blue-300 rounded-lg text-lg font-mono"
                  autoFocus
                />
                <Button
                  onClick={handleScan}
                >
                  Lookup
                </Button>
              </div>
            </div>
            <p className="text-sm text-blue-700 mt-3">
              Scan the barcode using a scanner or manually enter the barcode number to lookup item details
            </p>

            {scanResult?.status === 'found' && (
              <div className="mt-3 bg-white border border-green-200 rounded-lg p-3">
                <div className="flex items-start justify-between">
                  <div className="flex items-center gap-2 mb-2">
                    <CheckCircle className="w-4 h-4 text-green-600" />
                    <span className="font-semibold text-green-800">Item Found</span>
                  </div>
                  <button
                    onClick={() => setScanResult(null)}
                    className="text-gray-400 hover:text-gray-600 text-sm"
                  >
                    Clear
                  </button>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-sm">
                  <div>
                    <p className="text-gray-500">Item</p>
                    <p className="font-medium text-gray-900">{scanResult.item.itemName || '-'}</p>
                  </div>
                  <div>
                    <p className="text-gray-500">Code</p>
                    <p className="font-medium text-gray-900">{scanResult.item.itemCode || '-'}</p>
                  </div>
                  <div>
                    <p className="text-gray-500">Location</p>
                    <p className="font-medium text-gray-900">{scanResult.item.location || '-'}</p>
                  </div>
                  <div>
                    <p className="text-gray-500">Quantity</p>
                    <p className="font-medium text-gray-900">
                      {scanResult.item.quantity} {scanResult.item.uom}
                    </p>
                  </div>
                </div>
              </div>
            )}

            {scanResult?.status === 'not-found' && (
              <div className="mt-3 bg-white border border-red-200 rounded-lg p-3 flex items-center justify-between">
                <span className="text-sm text-red-700">
                  Barcode <span className="font-mono font-semibold">{scanResult.code}</span> not found in the system.
                </span>
                <button
                  onClick={() => setScanResult(null)}
                  className="text-gray-400 hover:text-gray-600 text-sm"
                >
                  Clear
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      <div className="bg-white rounded-lg border border-gray-200 p-3 mb-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <div className="relative">
            <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search by barcode, item code, or name..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="h-8 w-full pl-8 rounded border border-gray-300 px-2 text-sm"
            />
          </div>
          <select
            value={filterType}
            onChange={(e) => setFilterType(e.target.value)}
            className="h-8 rounded border border-gray-300 px-2 text-sm"
          >
            <option value="all">All Barcode Types</option>
            <option value="EAN-13">EAN-13</option>
            <option value="Code-128">Code-128</option>
            <option value="QR Code">QR Code</option>
            <option value="Data Matrix">Data Matrix</option>
          </select>
        </div>
      </div>

      <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
        <div className="overflow-x-auto">
          <DataGrid search={false} emptyText={null}>
            <thead>
              <tr>
                <th>Barcode</th>
                <th>Type</th>
                <th>Item</th>
                <th className="text-right">Quantity</th>
                <th>Location</th>
                <th>Batch/Serial</th>
                <th>Last Scanned</th>
                <th className="text-right">Scan Count</th>
                <th className="text-center">Status</th>
              </tr>
            </thead>
            <tbody>
              {filteredItems.map((item) => (
                <tr key={item.id}>
                  <td className="font-mono font-semibold text-gray-900">{item.barcode}</td>
                  <td>
                    <span className={`px-2 py-1 rounded text-xs font-medium ${getBarcodeTypeColor(item.barcodeType)}`}>
                      {item.barcodeType}
                    </span>
                  </td>
                  <td>
                    <div className="font-semibold text-gray-900">{item.itemCode}</div>
                    <div className="text-xs text-gray-500">{item.itemName}</div>
                  </td>
                  <td className="text-gray-900 text-right font-semibold">
                    {item.quantity} {item.uom}
                  </td>
                  <td className="text-gray-700">
                    <div className="flex items-center gap-1">
                      <MapPin className="w-3 h-3 text-gray-400" />
                      {item.location}
                    </div>
                  </td>
                  <td className="text-gray-600">
                    {item.batchNumber && <div>Batch: {item.batchNumber}</div>}
                    {item.serialNumber && <div>S/N: {item.serialNumber}</div>}
                    {!item.batchNumber && !item.serialNumber && <span className="text-gray-400">-</span>}
                  </td>
                  <td className="text-gray-600">
                    <div className="flex items-center gap-1">
                      <Calendar className="w-3 h-3 text-gray-400" />
                      {dateText(item.lastScanned)}
                    </div>
                  </td>
                  <td className="text-gray-900 text-right font-semibold">
                    {item.scanCount}
                  </td>
                  <td className="text-center">
                    <span className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-xs font-medium border ${getStatusColor(item.status)}`}>
                      {item.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </DataGrid>
        </div>

        {isLoading && (
          <div className="text-center py-6">
            <div className="inline-block animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
            <p className="mt-3 text-gray-500">Loading barcodes...</p>
          </div>
        )}

        {!isLoading && loadError && (
          <div className="text-center py-6">
            <p className="text-red-600">{loadError}</p>
          </div>
        )}

        {!isLoading && !loadError && filteredItems.length === 0 && (
          <div className="text-center py-6">
            <p className="text-gray-500">No barcodes found matching your criteria</p>
          </div>
        )}
      </div>

      <div className="mt-3 bg-blue-50 border border-blue-200 rounded-lg p-3">
        <h3 className="text-sm font-semibold text-blue-900 mb-2">Barcode Management Tips:</h3>
        <ul className="text-sm text-blue-700 space-y-1 list-disc list-inside">
          <li>Ensure barcodes are clearly visible and undamaged for accurate scanning</li>
          <li>Use appropriate barcode types based on data requirements (EAN-13 for products, QR for complex data)</li>
          <li>Regularly verify barcode accuracy to prevent inventory discrepancies</li>
          <li>Replace damaged barcode labels immediately to maintain tracking integrity</li>
          <li>Maintain a backup database of all barcode assignments</li>
        </ul>
      </div>
    </div>
  );
}
