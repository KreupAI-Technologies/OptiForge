'use client';

import { dateTimeText } from '@/lib/date-text';
import React, { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { AlertTriangle, ArrowLeft, CheckCircle, Download, FileText, Upload, XCircle } from 'lucide-react';
import {
  BackupRecordDto,
  ImportDatasetDto,
  ImportPreviewDto,
  ImportResultDto,
  ItAdminService,
  saveBlob,
} from '@/services/it-admin.service';

type RowErrors = ImportPreviewDto['errors'];

export default function DatabaseImportPage() {
  const router = useRouter();
  const [datasets, setDatasets] = useState<ImportDatasetDto[]>([]);
  const [datasetKey, setDatasetKey] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [dragActive, setDragActive] = useState(false);
  const [preview, setPreview] = useState<ImportPreviewDto | null>(null);
  const [result, setResult] = useState<ImportResultDto | null>(null);
  const [rowErrors, setRowErrors] = useState<RowErrors>([]);
  const [busy, setBusy] = useState<'' | 'preview' | 'import' | 'template'>('');
  const [error, setError] = useState('');
  const [history, setHistory] = useState<BackupRecordDto[]>([]);

  const dataset = datasets.find((d) => d.key === datasetKey);

  const loadHistory = useCallback(async () => {
    try {
      setHistory((await ItAdminService.getBackupRecords({ type: 'import' })) ?? []);
    } catch {
      setHistory([]);
    }
  }, []);

  useEffect(() => {
    ItAdminService.getImportDatasets()
      .then((list) => {
        setDatasets(list ?? []);
        if (list?.length) setDatasetKey(list[0].key);
      })
      .catch((e: Error) => setError(e.message));
    loadHistory();
  }, [loadHistory]);

  const reset = (next: File | null) => {
    setFile(next);
    setPreview(null);
    setResult(null);
    setRowErrors([]);
    setError('');
  };

  const handleDrag = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(e.type === 'dragenter' || e.type === 'dragover');
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    if (e.dataTransfer.files?.[0]) reset(e.dataTransfer.files[0]);
  };

  const downloadTemplate = async () => {
    if (!datasetKey) return;
    setBusy('template');
    try {
      const { blob, filename } = await ItAdminService.downloadImportTemplate(datasetKey);
      saveBlob(blob, filename);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy('');
    }
  };

  const runPreview = async () => {
    if (!file || !datasetKey) return;
    setBusy('preview');
    setError('');
    setResult(null);
    try {
      const p = await ItAdminService.previewImport(datasetKey, file);
      setPreview(p);
      setRowErrors(p.errors);
    } catch (e) {
      setPreview(null);
      setError((e as Error).message);
    } finally {
      setBusy('');
    }
  };

  const runImport = async () => {
    if (!file || !datasetKey) return;
    setBusy('import');
    setError('');
    try {
      setResult(await ItAdminService.commitImport(datasetKey, file));
      setPreview(null);
      await loadHistory();
    } catch (e) {
      const err = e as Error & { rowErrors?: RowErrors };
      setError(err.message);
      if (err.rowErrors) setRowErrors(err.rowErrors);
    } finally {
      setBusy('');
    }
  };

  const canImport = !!preview && preview.total > 0 && (preview.errors ?? []).length === 0;
  const shownColumns = dataset ? (dataset.columns ?? []).map((c) => c.name).filter((c) => preview?.rows.some((r) => r[c] !== undefined)) : [];

  return (
    <div className="w-full h-full px-3 py-2 space-y-4">
      <div className="flex items-center gap-2">
        <button onClick={() => router.back()} className="p-2 hover:bg-gray-100 rounded-lg" aria-label="Back">
          <ArrowLeft className="w-5 h-5" />
        </button>
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Import master data</h1>
          <p className="text-sm text-gray-600">
            Load customers, vendors or items from a .csv or .xlsx file. Every row is checked with the same rules as the
            entry screens before anything is saved.
          </p>
        </div>
      </div>

      {error && (
        <div className="flex items-start gap-2 p-3 rounded-lg border border-red-200 bg-red-50 text-sm text-red-700">
          <XCircle className="w-4 h-4 mt-0.5 flex-shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div className="bg-white rounded-lg border border-gray-200 p-4 space-y-4">
        <div className="flex flex-wrap items-end gap-3">
          <label className="text-sm">
            <span className="block font-medium text-gray-700 mb-1">What are you importing?</span>
            <select
              value={datasetKey}
              onChange={(e) => {
                setDatasetKey(e.target.value);
                reset(file);
              }}
              className="px-3 py-2 border border-gray-300 rounded-lg min-w-[200px]"
            >
              {datasets.map((d) => (
                <option key={d.key} value={d.key}>
                  {d.label}
                </option>
              ))}
            </select>
          </label>
          <button
            onClick={downloadTemplate}
            disabled={!datasetKey || busy !== ''}
            className="flex items-center gap-2 px-3 py-2 border border-gray-300 rounded-lg text-sm hover:bg-gray-50 disabled:opacity-50"
          >
            <Download className="w-4 h-4" />
            {busy === 'template' ? 'Downloading…' : 'Download template'}
          </button>
        </div>

        {dataset && (
          <p className="text-xs text-gray-600">
            Required columns:{' '}
            {dataset.columns
              .filter((c) => c.required)
              .map((c) => c.name)
              .join(', ')}
            . Each {dataset.keyColumn} must be new to this company. Up to 5,000 rows and 5 MB per file.
          </p>
        )}

        <div
          onDragEnter={handleDrag}
          onDragOver={handleDrag}
          onDragLeave={handleDrag}
          onDrop={handleDrop}
          className={`border-2 border-dashed rounded-lg p-6 text-center ${dragActive ? 'border-blue-500 bg-blue-50' : 'border-gray-300'}`}
        >
          <Upload className="w-10 h-10 text-gray-400 mx-auto mb-2" />
          {file ? (
            <p className="text-sm text-gray-900 flex items-center justify-center gap-2">
              <FileText className="w-4 h-4" />
              {file.name} ({(file.size / 1024).toFixed(1)} KB)
            </p>
          ) : (
            <p className="text-sm text-gray-600">Drop a .csv or .xlsx file here, or</p>
          )}
          <label className="inline-block mt-2 px-3 py-1.5 text-sm bg-blue-600 text-white rounded-lg cursor-pointer hover:bg-blue-700">
            {file ? 'Choose another file' : 'Choose file'}
            <input
              type="file"
              accept=".csv,.xlsx"
              className="hidden"
              onChange={(e) => {
                reset(e.target.files?.[0] ?? null);
                e.target.value = '';
              }}
            />
          </label>
        </div>

        <div className="flex gap-2">
          <button
            onClick={runPreview}
            disabled={!file || busy !== ''}
            className="px-4 py-2 border border-gray-300 rounded-lg text-sm hover:bg-gray-50 disabled:opacity-50"
          >
            {busy === 'preview' ? 'Checking…' : 'Check file'}
          </button>
          <button
            onClick={runImport}
            disabled={!canImport || busy !== ''}
            className="px-4 py-2 bg-blue-600 text-white rounded-lg text-sm hover:bg-blue-700 disabled:opacity-50"
          >
            {busy === 'import' ? 'Importing…' : preview ? `Import ${preview.total} rows` : 'Import'}
          </button>
        </div>
      </div>

      {result && (
        <div
          className={`flex items-start gap-2 p-3 rounded-lg border text-sm ${
            result.failure ? 'border-yellow-200 bg-yellow-50 text-yellow-800' : 'border-green-200 bg-green-50 text-green-800'
          }`}
        >
          {result.failure ? <AlertTriangle className="w-4 h-4 mt-0.5" /> : <CheckCircle className="w-4 h-4 mt-0.5" />}
          <span>
            Imported {result.imported} of {result.total} rows.
            {result.failure &&
              ` Stopped at row ${result.failure.row}: ${result.failure.message}. Remove the rows already imported and load the rest again.`}
          </span>
        </div>
      )}

      {preview && (
        <div className="bg-white rounded-lg border border-gray-200 p-4 space-y-3">
          <div className="flex flex-wrap gap-4 text-sm">
            <span>
              Rows: <strong>{preview.total}</strong>
            </span>
            <span className="text-green-700">
              Ready: <strong>{preview.valid}</strong>
            </span>
            <span className={(preview.errors ?? []).length ? 'text-red-700' : 'text-gray-600'}>
              Need fixing: <strong>{(preview.errors ?? []).length}</strong>
            </span>
          </div>
          {(preview.unknownColumns ?? []).length > 0 && (
            <p className="text-xs text-yellow-800 bg-yellow-50 border border-yellow-200 rounded p-2">
              These columns are not used and will be ignored: {(preview.unknownColumns ?? []).join(', ')}
            </p>
          )}
          {shownColumns.length > 0 && (
            <div className="overflow-x-auto">
              <p className="text-xs text-gray-500 mb-1">First {(preview.rows ?? []).length} rows as they will be saved</p>
              <table className="min-w-full text-xs border border-gray-200">
                <thead className="bg-gray-50">
                  <tr>
                    <th className="px-2 py-1 text-left">Row</th>
                    {shownColumns.map((c) => (
                      <th key={c} className="px-2 py-1 text-left whitespace-nowrap">
                        {c}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {(preview.rows ?? []).map((r, i) => (
                    <tr key={i} className="border-t border-gray-100">
                      <td className="px-2 py-1 text-gray-500">{i + 2}</td>
                      {shownColumns.map((c) => (
                        <td key={c} className="px-2 py-1 whitespace-nowrap">
                          {r[c] === undefined ? '' : String(r[c])}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {rowErrors.length > 0 && (
        <div className="bg-white rounded-lg border border-red-200 p-4">
          <h2 className="text-sm font-semibold text-red-800 mb-2">Fix these rows, then check the file again</h2>
          <ul className="space-y-1 text-xs max-h-80 overflow-y-auto">
            {rowErrors.map((e) => (
              <li key={e.row}>
                <span className="font-medium">Row {e.row}:</span> {e.messages.join('; ')}
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="bg-white rounded-lg border border-gray-200 p-4">
        <h2 className="text-sm font-semibold text-gray-900 mb-2">Import history</h2>
        {history.length === 0 ? (
          <p className="text-sm text-gray-500">No imports yet.</p>
        ) : (
          <table className="min-w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-gray-500">
                <th className="py-1">File</th>
                <th className="py-1">Status</th>
                <th className="py-1">Rows</th>
                <th className="py-1">Finished</th>
              </tr>
            </thead>
            <tbody>
              {history.map((h) => (
                <tr key={h.id} className="border-t border-gray-100">
                  <td className="py-1">{h.name}</td>
                  <td className={`py-1 ${h.status === 'completed' ? 'text-green-700' : 'text-red-700'}`}>{h.status}</td>
                  <td className="py-1">{h.size ?? ''}</td>
                  <td className="py-1">{h.completedAt ? dateTimeText(h.completedAt) : ''}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
