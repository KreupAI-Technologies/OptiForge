'use client';

import { Button } from '@/components/ui/button';
import React from 'react';
import { X } from 'lucide-react';

/** Form dialog used by the sales action modals. */
export function Shell({
  title,
  subtitle,
  onClose,
  onSubmit,
  submitLabel,
  busy,
  error,
  wide,
  children,
}: {
  title: string;
  subtitle?: string;
  onClose: () => void;
  onSubmit: () => void;
  submitLabel: string;
  busy: boolean;
  error: string | null;
  wide?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3" role="dialog" aria-modal="true">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          onSubmit();
        }}
        className={`bg-white rounded-lg w-full ${wide ? 'max-w-3xl' : 'max-w-lg'} max-h-[90vh] flex flex-col`}
      >
        <div className="flex justify-between items-center px-3 py-2 border-b">
          <div>
            <h2 className="font-semibold text-gray-900">{title}</h2>
            {subtitle && <p className="text-sm text-gray-500">{subtitle}</p>}
          </div>
          <Button variant="ghost" size="icon" type="button" onClick={onClose} aria-label="Close">
            <X />
          </Button>
        </div>
        <div className="p-3 space-y-2 overflow-y-auto">{children}</div>
        <div className="px-3 py-2 border-t bg-gray-50 rounded-b-lg space-y-2">
          {error && <p className="text-sm text-red-600">{error}</p>}
          <div className="flex justify-end gap-2">
            <Button variant="outline" type="button" onClick={onClose}>
              Close
            </Button>
            <Button type="submit" disabled={busy}>
              {busy ? 'Saving…' : submitLabel}
            </Button>
          </div>
        </div>
      </form>
    </div>
  );
}
