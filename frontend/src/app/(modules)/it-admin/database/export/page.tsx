'use client';

import { useMemo, useState } from 'react';
import { Download, FileJson, Loader2, Search, Table2 } from 'lucide-react';
import { ItAdminService, saveBlob } from '@/services/it-admin.service';
import { LiveTabShell, StatCard, useLoader } from '@/components/ui/LiveTabShell';

/** Download the company's own data: any table as CSV, or everything as JSON lines. */
export default function DatabaseExportPage() {
  const { data, loading, error, retry } = useLoader(() => ItAdminService.getCompanyExportTables());
  const [search, setSearch] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const tables = useMemo(
    () => (data ?? []).filter((t) => (t.table ?? '').toLowerCase().includes(search.trim().toLowerCase())),
    [data, search],
  );
  const totalRows = (data ?? []).reduce((a, t) => a + (Number(t.rows) || 0), 0);

  const download = async (key: string, fn: () => Promise<{ blob: Blob; filename: string }>) => {
    setBusy(key);
    setActionError(null);
    try {
      const { blob, filename } = await fn();
      saveBlob(blob, filename);
    } catch (e) {
      setActionError(e instanceof Error ? e.message : 'Download failed');
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="min-h-screen w-full space-y-4 bg-gray-50 px-3 py-2">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Data export</h1>
          <p className="text-sm text-gray-500">Your company&apos;s records, straight from the database. Passwords, keys and other secrets are masked.</p>
        </div>
        <button
          onClick={() => download('all', () => ItAdminService.downloadCompanyExport())}
          disabled={busy !== null}
          className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
        >
          {busy === 'all' ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileJson className="h-4 w-4" />}
          Everything (JSON lines)
        </button>
      </div>
      {actionError && <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-2 text-sm text-red-700">{actionError}</div>}

      <LiveTabShell
        title="Tables with your data"
        description="Download any table as CSV."
        href="/it-admin/database/backup"
        hrefLabel="Backups"
        loading={loading}
        error={error}
        empty={(data ?? []).length === 0}
        emptyText="Your company has no records yet."
        onRetry={retry}
      >
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <StatCard label="Tables" value={(data ?? []).length} />
          <StatCard label="Records" value={totalRows.toLocaleString()} />
        </div>
        <div className="rounded-lg bg-white shadow-sm">
          <div className="flex items-center gap-2 border-b border-gray-100 p-3">
            <Search className="h-4 w-4 text-gray-400" />
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Filter tables" className="w-full text-sm outline-none" />
          </div>
          <table className="min-w-full text-sm">
            <thead className="bg-gray-50 text-left text-xs uppercase text-gray-500">
              <tr>
                <th className="px-3 py-2">Table</th>
                <th className="px-3 py-2 text-right">Records</th>
                <th className="px-3 py-2 text-right" />
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {tables.map((t) => (
                <tr key={t.table} className="hover:bg-gray-50">
                  <td className="px-3 py-2 font-mono text-gray-900"><Table2 className="mr-2 inline h-4 w-4 text-gray-400" />{t.table}</td>
                  <td className="px-3 py-2 text-right">{(t.rows ?? 0).toLocaleString()}</td>
                  <td className="px-3 py-2 text-right">
                    <button
                      onClick={() => download(t.table, () => ItAdminService.downloadCompanyTableCsv(t.table))}
                      disabled={busy !== null}
                      className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:text-blue-800 disabled:opacity-50"
                    >
                      {busy === t.table ? <Loader2 className="h-3 w-3 animate-spin" /> : <Download className="h-3 w-3" />} CSV
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </LiveTabShell>
    </div>
  );
}
