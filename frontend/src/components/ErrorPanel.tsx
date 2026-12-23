import type { ReactNode } from 'react';

interface ErrorPanelProps {
  title: string;
  children: ReactNode;
  /** The buttons and links that lead out of here. */
  actions: ReactNode;
  /** What support needs to find the fault. */
  reference?: string;
}

/** The plain screen behind "page not found" and the error boundaries. */
export function ErrorPanel({ title, children, actions, reference }: ErrorPanelProps) {
  return (
    <div className="flex min-h-[70vh] items-center justify-center bg-gray-50 p-4">
      <div role="alert" className="w-full max-w-md rounded-lg border border-gray-200 bg-white p-4">
        <h1 className="text-lg font-semibold text-gray-900">{title}</h1>
        <div className="mt-1 text-sm text-gray-600">{children}</div>
        <div className="mt-4 flex flex-wrap gap-2">{actions}</div>
        {reference && <p className="mt-4 border-t border-gray-200 pt-3 text-xs text-gray-500">Reference for support: {reference}</p>}
      </div>
    </div>
  );
}
