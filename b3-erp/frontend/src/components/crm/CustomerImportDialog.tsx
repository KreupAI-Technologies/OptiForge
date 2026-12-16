'use client';

import React, { useRef, useState } from 'react';
import { Upload, X } from 'lucide-react';
import { crmService } from '@/services/crm.service';

/** Splits one CSV line, honouring double-quoted fields. */
export function splitCsvLine(line: string): string[] {
  const out: string[] = [];
  let cur = '';
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (quoted) {
      if (ch === '"' && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else cur += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ',') {
      out.push(cur.trim());
      cur = '';
    } else cur += ch;
  }
  out.push(cur.trim());
  return out;
}

const COLUMNS: Record<string, string> = {
  'customer name': 'customerName',
  'contact person': 'contactPerson',
  email: 'email',
  phone: 'phone',
  industry: 'industry',
  segment: 'segment',
  'account status': 'accountStatus',
  'lifetime value': 'lifetimeValue',
  region: 'region',
  location: 'location',
  'account manager': 'accountManager',
  'payment terms': 'paymentTerms',
  'credit limit': 'creditLimit',
};

/** Reads a customers CSV into create payloads; returns rows and row errors. */
export function parseCustomersCsv(text: string): { rows: Record<string, any>[]; errors: string[] } {
  const lines = text.split(/\r?\n/).filter((l) => l.trim());
  if (lines.length < 2) return { rows: [], errors: ['The file has no data rows'] };
  const header = splitCsvLine(lines[0]).map((h) => COLUMNS[h.toLowerCase()] ?? null);
  if (!header.includes('customerName')) return { rows: [], errors: ['A "Customer Name" column is required'] };
  const rows: Record<string, any>[] = [];
  const errors: string[] = [];
  lines.slice(1, 1001).forEach((line, i) => {
    const cells = splitCsvLine(line);
    const row: Record<string, any> = {};
    header.forEach((key, j) => {
      if (key && cells[j]) row[key] = ['lifetimeValue', 'creditLimit'].includes(key) ? Number(cells[j]) || 0 : cells[j];
    });
    if (!row.customerName) errors.push(`Row ${i + 2}: customer name missing`);
    else rows.push(row);
  });
  if (lines.length > 1001) errors.push('Only the first 1000 rows were read');
  return { rows, errors };
}

/** Imports customers from a CSV file into the CRM. */
export function CustomerImportDialog({ onClose, onImported }: { onClose: () => void; onImported: (count: number) => void }) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [rows, setRows] = useState<Record<string, any>[]>([]);
  const [errors, setErrors] = useState<string[]>([]);
  const [fileName, setFileName] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<string | null>(null);

  const pick = async (file?: File) => {
    if (!file) return;
    setFileName(file.name);
    setDone(null);
    const parsed = parseCustomersCsv(await file.text());
    setRows(parsed.rows);
    setErrors(parsed.errors);
  };

  const run = async () => {
    setBusy(true);
    let ok = 0;
    const failed: string[] = [];
    for (const r of rows) {
      try {
        await crmService.customers.create(r);
        ok++;
      } catch (e: any) {
        failed.push(`${r.customerName}: ${e?.message ?? 'failed'}`);
      }
    }
    setBusy(false);
    setErrors(failed);
    setDone(`${ok} of ${rows.length} customers imported`);
    if (ok) onImported(ok);
  };

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
      <div className="bg-white rounded-lg shadow-xl w-full max-w-2xl p-4 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-lg font-semibold text-gray-900">Import Customers</h3>
          <button onClick={onClose} aria-label="Close" className="text-gray-400 hover:text-gray-600">
            <X className="h-5 w-5" />
          </button>
        </div>
        <div
          className="border-2 border-dashed border-gray-300 rounded-lg p-8 text-center"
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            pick(e.dataTransfer.files?.[0]);
          }}
        >
          <Upload className="h-10 w-10 text-gray-400 mx-auto mb-2" />
          <p className="text-sm text-gray-600 mb-2">Drop a CSV file here, or</p>
          <input ref={fileRef} type="file" accept=".csv,text/csv" className="hidden" onChange={(e) => pick(e.target.files?.[0])} />
          <button onClick={() => fileRef.current?.click()} className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700">
            Choose File
          </button>
          {fileName && <p className="text-xs text-gray-500 mt-2">{fileName}: {rows.length} customer(s) ready</p>}
        </div>
        <div className="bg-blue-50 border border-blue-200 rounded-lg p-3 text-sm text-blue-800">
          Columns: <b>Customer Name</b> (required), Contact Person, Email, Phone, Industry, Segment, Account Status, Lifetime Value,
          Region, Location, Account Manager, Payment Terms, Credit Limit. Up to 1000 rows.
        </div>
        {errors.length > 0 && (
          <ul className="text-xs text-red-600 max-h-32 overflow-y-auto">
            {errors.map((e) => (
              <li key={e}>{e}</li>
            ))}
          </ul>
        )}
        {done && <p className="text-sm text-green-700">{done}</p>}
        <div className="flex justify-end gap-2">
          <button onClick={onClose} className="px-4 py-2 border rounded-lg text-sm">
            Close
          </button>
          <button onClick={run} disabled={busy || rows.length === 0} className="px-4 py-2 bg-blue-600 text-white rounded-lg text-sm disabled:opacity-50">
            {busy ? 'Importing…' : `Import ${rows.length || ''}`}
          </button>
        </div>
      </div>
    </div>
  );
}
