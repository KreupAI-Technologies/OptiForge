'use client';

import { useEffect, useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { parseCsv } from '@/lib/import';
import { read, utils, writeFile } from '@/lib/xlsx-export';
import {
  checkRows,
  matchHeadings,
  MAX_IMPORT_ROWS,
  type CheckedRow,
  type Importer,
} from './import-rows';

interface ImportDialogProps {
  /** Name in src/lib/importers.ts. */
  importer: string;
  onClose: () => void;
}

interface Sheet {
  name: string;
  headings: string[];
  rows: Record<string, unknown>[];
}

interface Outcome {
  row: CheckedRow;
  error?: string;
}

const PREVIEW_ROWS = 50;

async function readSheet(file: File): Promise<Sheet> {
  let rows: Record<string, unknown>[];
  if (/\.csv$/i.test(file.name)) rows = await parseCsv(file);
  else if (/\.xlsx$/i.test(file.name)) {
    const book = await read(await file.arrayBuffer());
    const first = book.Sheets[book.SheetNames[0]];
    rows = first ? utils.sheet_to_json(first) : [];
  } else throw new Error('Choose a .csv or .xlsx file.');
  if (!rows.length) throw new Error('The file has no rows under its headings.');
  if (rows.length > MAX_IMPORT_ROWS) {
    throw new Error(`The file has ${rows.length} rows. Import up to ${MAX_IMPORT_ROWS} at a time.`);
  }
  return { name: file.name, rows, headings: Array.from(new Set(rows.flatMap((r) => Object.keys(r)))) };
}

/** Picks a file, matches its columns, shows what will be saved, then saves row by row. */
export function ImportDialog({ importer: importerName, onClose }: ImportDialogProps) {
  const [importer, setImporter] = useState<Importer | null>(null);
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const [mapping, setMapping] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [outcomes, setOutcomes] = useState<Outcome[] | null>(null);

  useEffect(() => {
    void import('@/lib/importers').then((m) => setImporter(m.importers[importerName] ?? null));
  }, [importerName]);

  const checked = useMemo(
    () => (importer && sheet ? checkRows(importer.fields, mapping, sheet.rows) : []),
    [importer, sheet, mapping],
  );
  const good = checked.filter((r) => r.problems.length === 0);
  const saving = progress !== null && outcomes === null;
  const saved = outcomes?.filter((o) => !o.error).length ?? 0;
  const failed = outcomes?.filter((o) => o.error) ?? [];

  // The page behind loads its own rows, so it is reloaded once there are new ones.
  const close = () => {
    if (saving) return;
    if (saved > 0) window.location.reload();
    else onClose();
  };

  const pick = async (file: File | undefined) => {
    if (!file || !importer) return;
    setError(null);
    try {
      const next = await readSheet(file);
      setMapping(matchHeadings(importer.fields, next.headings));
      setSheet(next);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'The file could not be read.');
    }
  };

  const template = () => {
    if (!importer) return;
    const book = utils.book_new();
    utils.book_append_sheet(
      book,
      utils.aoa_to_sheet([importer.fields.map((f) => f.label), importer.fields.map((f) => f.example ?? f.choices?.[0] ?? '')]),
      importer.noun,
    );
    writeFile(book, `${importer.noun.replace(/\s+/g, '-')}-template.xlsx`).catch(() =>
      setError('The template could not be made.'),
    );
  };

  const save = async () => {
    if (!importer) return;
    const results: Outcome[] = [];
    setProgress(0);
    for (const row of good) {
      try {
        await importer.create(row.record);
        results.push({ row });
      } catch (e) {
        results.push({ row, error: errorText(e) });
      }
      setProgress(results.length);
    }
    setOutcomes(results);
  };

  const downloadFailed = () => {
    if (!importer) return;
    const book = utils.book_new();
    utils.book_append_sheet(
      book,
      utils.aoa_to_sheet([
        [...importer.fields.map((f) => f.label), 'Reason'],
        ...failed.map((o) => [...importer.fields.map((f) => o.row.record[f.key] ?? ''), o.error]),
      ]),
      'Not imported',
    );
    writeFile(book, `${importer.noun.replace(/\s+/g, '-')}-not-imported.xlsx`).catch(() =>
      setError('The file could not be made.'),
    );
  };

  const mappedFields = importer?.fields.filter((f) => mapping[f.key]) ?? [];

  return (
    <Dialog open onOpenChange={(open) => !open && close()}>
      <DialogContent className="flex max-h-[90vh] max-w-4xl flex-col gap-3 p-4">
        <div>
          <DialogTitle>Import {importer?.noun ?? ''}</DialogTitle>
          <DialogDescription className="text-xs">
            {sheet ? `${sheet.name}, ${sheet.rows.length} rows` : 'From an Excel (.xlsx) or CSV file with headings in the first row.'}
          </DialogDescription>
        </div>

        {error && (
          <p role="alert" className="rounded border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
            {error}
          </p>
        )}

        {!sheet && (
          <div className="flex flex-wrap items-center gap-3 rounded-lg border border-dashed border-gray-300 p-6">
            <input
              type="file"
              aria-label="File to import"
              accept=".csv,.xlsx"
              disabled={!importer}
              onChange={(e) => void pick(e.target.files?.[0])}
              className="text-sm"
            />
            <Button type="button" variant="outline" disabled={!importer} onClick={template}>
              Download template
            </Button>
          </div>
        )}

        {sheet && importer && !outcomes && (
          <>
            <div className="grid max-h-56 grid-cols-1 gap-x-4 gap-y-1.5 overflow-y-auto sm:grid-cols-2 lg:grid-cols-3">
              {importer.fields.map((f) => (
                <label key={f.key} className="text-xs text-gray-600">
                  {f.label}
                  {f.required && <span className="text-red-700"> (required)</span>}
                  <select
                    value={mapping[f.key] ?? ''}
                    disabled={saving}
                    onChange={(e) => setMapping({ ...mapping, [f.key]: e.target.value })}
                    className="mt-0.5 h-8 w-full rounded border border-gray-300 px-2 text-sm text-gray-900"
                  >
                    <option value="">Leave out</option>
                    {sheet.headings.map((h) => (
                      <option key={h} value={h}>
                        {h}
                      </option>
                    ))}
                  </select>
                </label>
              ))}
            </div>
            <div className="min-h-0 flex-1 overflow-auto rounded border border-gray-200">
              <table className="of-table">
                <thead>
                  <tr>
                    <th>Row</th>
                    {mappedFields.map((f) => (
                      <th key={f.key}>{f.label}</th>
                    ))}
                    <th>Check</th>
                  </tr>
                </thead>
                <tbody>
                  {checked.slice(0, PREVIEW_ROWS).map((r) => (
                    <tr key={r.line}>
                      <td>{r.line}</td>
                      {mappedFields.map((f) => (
                        <td key={f.key}>{String(r.record[f.key] ?? '')}</td>
                      ))}
                      <td className={r.problems.length ? 'text-red-700' : 'text-gray-500'}>
                        {r.problems.join('. ') || 'Ready'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}

        {outcomes && (
          <div className="min-h-0 overflow-auto text-sm">
            <p>
              {saved} {importer?.noun} imported{failed.length ? `, ${failed.length} not saved.` : '.'}
            </p>
            {failed.length > 0 && (
              <ul className="mt-2 max-h-60 space-y-1 overflow-y-auto text-xs text-red-700">
                {failed.map((o) => (
                  <li key={o.row.line}>
                    Row {o.row.line}: {o.error}
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        <div className="flex items-center justify-end gap-2">
          {sheet && !outcomes && (
            <p className="mr-auto text-xs text-gray-600" aria-live="polite">
              {saving
                ? `Saving ${progress} of ${good.length}`
                : `${good.length} ready${checked.length > good.length ? `, ${checked.length - good.length} will be skipped` : ''}`}
            </p>
          )}
          {failed.length > 0 && (
            <Button type="button" variant="outline" onClick={downloadFailed}>
              Download rows not saved
            </Button>
          )}
          {sheet && !outcomes && (
            <Button type="button" variant="outline" disabled={saving} onClick={() => setSheet(null)}>
              Choose another file
            </Button>
          )}
          {sheet && !outcomes ? (
            <Button type="button" disabled={saving || good.length === 0} onClick={() => void save()}>
              Import {good.length} {importer?.noun}
            </Button>
          ) : (
            <Button type="button" variant={outcomes ? 'default' : 'outline'} onClick={close}>
              {outcomes ? 'Done' : 'Cancel'}
            </Button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

function errorText(e: unknown): string {
  const body = (e as { response?: { data?: { message?: unknown } } })?.response?.data?.message;
  if (Array.isArray(body)) return body.join('. ');
  if (typeof body === 'string') return body;
  return e instanceof Error ? e.message : 'Not saved';
}
