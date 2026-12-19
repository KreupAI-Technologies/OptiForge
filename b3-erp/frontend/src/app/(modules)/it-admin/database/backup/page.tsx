'use client';

import { useState } from 'react';
import { Database, Download, HardDrive, Loader2, ShieldCheck } from 'lucide-react';
import { ItAdminService } from '@/services/it-admin.service';

/**
 * Backups of the shared database (every company) are run by the hosting
 * platform with point-in-time recovery; a company admin can't take or
 * restore them from here. What a company can do here is download a full
 * copy of its own data.
 */
export default function DatabaseBackupPage() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  const exportData = async () => {
    setBusy(true);
    setError(null);
    setDone(null);
    try {
      const { blob, filename } = await ItAdminService.downloadCompanyExport();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      a.click();
      URL.revokeObjectURL(url);
      setDone(`${filename} (${(blob.size / 1_048_576).toFixed(1)} MB)`);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Export failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen w-full max-w-full space-y-4 bg-gray-50 px-3 py-2">
      <div className="flex items-center gap-2">
        <Database className="h-7 w-7 text-blue-600" />
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Backup and data export</h1>
          <p className="text-sm text-gray-500">How your data is protected, and a copy you can keep.</p>
        </div>
      </div>

      <div className="rounded-lg border border-gray-200 bg-white p-4 shadow-sm">
        <h2 className="mb-2 flex items-center gap-2 font-semibold text-gray-900">
          <ShieldCheck className="h-5 w-5 text-green-600" /> Platform backups
        </h2>
        <ul className="list-disc space-y-1 pl-5 text-sm text-gray-700">
          <li>The database is backed up continuously by the hosting platform, with point-in-time recovery, so data can be recovered to a moment before an incident.</li>
          <li>Uploaded files are kept in versioned storage.</li>
          <li>Backups cover every company on the platform together, so restores are carried out by the platform operator. To ask for one, contact your system administrator or support with the time to recover to.</li>
        </ul>
      </div>

      <div className="rounded-lg border border-gray-200 bg-white p-4 shadow-sm">
        <h2 className="mb-2 flex items-center gap-2 font-semibold text-gray-900">
          <HardDrive className="h-5 w-5 text-blue-600" /> Export your company&apos;s data
        </h2>
        <p className="mb-3 text-sm text-gray-700">
          Downloads every record your company owns as one file of JSON lines (one record per line, with the table it came from).
          Passwords, keys and other secrets are masked. Large companies can take a few minutes.
        </p>
        <button
          onClick={exportData}
          disabled={busy}
          className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
        >
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
          {busy ? 'Preparing export…' : 'Export company data'}
        </button>
        {done && <p className="mt-2 text-sm text-green-700">Downloaded {done}.</p>}
        {error && <p className="mt-2 text-sm text-red-700">{error}</p>}
      </div>
    </div>
  );
}
