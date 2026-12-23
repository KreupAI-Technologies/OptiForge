'use client';

import { Button } from '@/components/ui/button';
import { useState } from 'react';
import { Database, Download, Loader2, ShieldCheck } from 'lucide-react';
import { ItAdminService, saveBlob } from '@/services/it-admin.service';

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
      saveBlob(blob, filename);
      setDone(`${filename} (${(blob.size / 1_048_576).toFixed(1)} MB)`);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Export failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="p-3 space-y-2">
      <div className="flex items-center gap-2">
        <Database className="h-4 w-4 text-blue-600" />
        <div>
          <h1 className="text-xl font-semibold text-gray-900">Backup and data export</h1>
          <p className="text-sm text-gray-500">How your data is protected, and a copy you can keep.</p>
        </div>
      </div>

      <div className="rounded-lg border border-gray-200 bg-white p-3">
        <h2 className="mb-2 flex items-center gap-2 font-semibold text-gray-900">
          <ShieldCheck className="h-4 w-4 text-green-600" /> Platform backups
        </h2>
        <ul className="list-disc space-y-1 pl-5 text-sm text-gray-700">
          <li>The database is backed up continuously by the hosting platform, with point-in-time recovery, so data can be recovered to a moment before an incident.</li>
          <li>Uploaded files are kept in versioned storage.</li>
          <li>Backups cover every company on the platform together, so restores are carried out by the platform operator. To ask for one, contact your system administrator or support with the time to recover to.</li>
        </ul>
      </div>

      <div className="rounded-lg border border-gray-200 bg-white p-3">
        <h2 className="mb-2 flex items-center gap-2 font-semibold text-gray-900">
           Export your company&apos;s data
        </h2>
        <p className="mb-2 text-sm text-gray-700">
          Downloads every record your company owns as one file of JSON lines (one record per line, with the table it came from).
          Passwords, keys and other secrets are masked. Large companies can take a few minutes.
        </p>
        <Button
          onClick={exportData}
          disabled={busy}
        >
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
          {busy ? 'Preparing export…' : 'Export company data'}
        </Button>
        <a href="/it-admin/database/export" className="ml-3 text-sm text-blue-600 hover:underline">Or download single tables as CSV</a>
        {done && <p className="mt-2 text-sm text-green-700">Downloaded {done}.</p>}
        {error && <p className="mt-2 text-sm text-red-700">{error}</p>}
      </div>
    </div>
  );
}
