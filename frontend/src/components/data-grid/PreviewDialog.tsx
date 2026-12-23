'use client';

import { useMemo, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { useCompanyLetterhead } from '@/hooks/useCompanyLetterhead';
import { documentHtml, exportCsv, exportExcel, exportPdf, type GridDocument, type Orientation } from './export';

interface PreviewDialogProps {
  doc: GridDocument;
  onClose: () => void;
  onError: (message: string) => void;
}

/** Rows drawn in the preview. Print and the downloads always have all of them. */
const PREVIEW_ROWS = 200;

/** Shows the table as it will look on paper, and prints or downloads it from there. */
export function PreviewDialog({ doc: source, onClose, onError }: PreviewDialogProps) {
  const company = useCompanyLetterhead()?.name ?? null;
  const [orientation, setOrientation] = useState<Orientation>(source.columns.length > 6 ? 'landscape' : 'portrait');
  const [busy, setBusy] = useState(false);
  const printFrame = useRef<HTMLIFrameElement>(null);
  const doc = useMemo(() => ({ ...source, company }), [source, company]);
  const html = useMemo(
    () => documentHtml({ ...doc, rows: doc.rows.slice(0, PREVIEW_ROWS) }, orientation),
    [doc, orientation],
  );

  const run = async (job: () => void | Promise<void>) => {
    setBusy(true);
    try {
      await job();
    } catch (e) {
      onError(e instanceof Error ? e.message : 'The file could not be made.');
    } finally {
      setBusy(false);
    }
  };

  const print = () => {
    const frame = printFrame.current;
    if (!frame) return;
    frame.onload = () => {
      const win = frame.contentWindow;
      if (!win) return;
      void (win.document.fonts?.ready ?? Promise.resolve()).then(() => win.print());
    };
    frame.srcdoc = documentHtml(doc, orientation);
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="flex h-[90vh] max-w-5xl flex-col gap-0 p-0">
        <div className="flex flex-wrap items-center gap-2 border-b border-gray-200 py-2 pl-3 pr-12">
          <div className="mr-auto">
            <DialogTitle>{doc.title}</DialogTitle>
            <DialogDescription className="text-xs">
              {doc.rows.length} rows, {doc.columns.length} columns
              {doc.rows.length > PREVIEW_ROWS && `. The preview shows the first ${PREVIEW_ROWS}; print and downloads have all.`}
            </DialogDescription>
          </div>
          <select
            aria-label="Page direction"
            value={orientation}
            onChange={(e) => setOrientation(e.target.value as Orientation)}
            className="h-8 rounded border border-gray-300 px-2 text-sm"
          >
            <option value="portrait">Portrait</option>
            <option value="landscape">Landscape</option>
          </select>
          <Button variant="outline" disabled={busy} onClick={() => run(() => exportCsv(doc))}>
            CSV
          </Button>
          <Button variant="outline" disabled={busy} onClick={() => run(() => exportExcel(doc))}>
            Excel
          </Button>
          <Button variant="outline" disabled={busy} onClick={() => run(() => exportPdf(doc, orientation))}>
            PDF
          </Button>
          <Button disabled={busy} onClick={print}>
            Print
          </Button>
        </div>
        <div className="flex-1 overflow-auto bg-gray-200 p-4">
          <iframe
            title="Print preview"
            sandbox="allow-same-origin"
            srcDoc={html}
            className={`mx-auto block bg-white p-8 shadow-md ${
              orientation === 'landscape' ? 'min-h-[700px] w-[1000px]' : 'min-h-[1000px] w-[720px]'
            }`}
            onLoad={(e) => {
              const body = e.currentTarget.contentDocument?.body;
              if (body) e.currentTarget.style.height = `${body.scrollHeight + 80}px`;
            }}
          />
        </div>
        <iframe ref={printFrame} title="Print" aria-hidden className="absolute h-0 w-0 border-0" />
      </DialogContent>
    </Dialog>
  );
}
