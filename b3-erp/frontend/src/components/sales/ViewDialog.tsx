'use client';

import React from 'react';
import { X } from 'lucide-react';

/** Read-only dialog: details, a preview or a drill-down list. */
export default function ViewDialog({
  title,
  subtitle,
  onClose,
  actions,
  wide,
  children,
}: {
  title: string;
  subtitle?: string;
  onClose: () => void;
  /** Extra buttons in the footer, before Close. */
  actions?: React.ReactNode;
  wide?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-3" role="dialog" aria-modal="true">
      <div className={`bg-white rounded-lg shadow-xl w-full ${wide ? 'max-w-4xl' : 'max-w-lg'} max-h-[90vh] flex flex-col`}>
        <div className="flex justify-between items-center px-4 py-3 border-b">
          <div>
            <h2 className="font-semibold text-gray-900">{title}</h2>
            {subtitle && <p className="text-sm text-gray-500">{subtitle}</p>}
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="p-1 rounded hover:bg-gray-100">
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="p-4 overflow-y-auto text-sm">{children}</div>
        <div className="flex justify-end gap-2 px-4 py-3 border-t bg-gray-50 rounded-b-lg">
          {actions}
          <button type="button" onClick={onClose} className="px-4 py-2 text-sm rounded-lg border border-gray-300 bg-white">
            Close
          </button>
        </div>
      </div>
    </div>
  );
}

/** Label/value rows for a details dialog. */
export function DetailRows({ rows }: { rows: [string, React.ReactNode][] }) {
  return (
    <dl className="grid grid-cols-3 gap-x-3 gap-y-2">
      {rows.map(([k, v]) => (
        <React.Fragment key={k}>
          <dt className="text-gray-500">{k}</dt>
          <dd className="col-span-2 text-gray-900 break-words">{v === undefined || v === null || v === '' ? '—' : v}</dd>
        </React.Fragment>
      ))}
    </dl>
  );
}
