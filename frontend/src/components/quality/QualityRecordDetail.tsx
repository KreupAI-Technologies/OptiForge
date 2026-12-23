'use client';

import { Button } from '@/components/ui/button';
import { ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Loader2 } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

export interface DetailField {
  label: string;
  value: ReactNode;
}

interface Props {
  title: string;
  subtitle?: string;
  status?: string;
  loading: boolean;
  error: string | null;
  fields: DetailField[];
  /** Longer text blocks (description, root cause, notes). */
  sections?: { label: string; text?: string | null }[];
  actions?: ReactNode;
  children?: ReactNode;
}

export const fmtDate = (v: unknown) => {
  if (!v) return '-';
  const d = new Date(String(v));
  return isNaN(d.getTime()) ? String(v) : d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
};

/** Read-only layout shared by the NCR, CAPA and inspection detail pages. */
export function QualityRecordDetail({ title, subtitle, status, loading, error, fields, sections, actions, children }: Props) {
  const router = useRouter();
  return (
    <div className="w-full p-3 space-y-2">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Button variant="ghost" size="icon" onClick={() => router.back()} aria-label="Back">
            <ArrowLeft />
          </Button>
          <div>
            <h1 className="text-xl font-semibold text-gray-900">{title}</h1>
            {subtitle && <p className="text-sm text-gray-600">{subtitle}</p>}
          </div>
          {status && (
            <span className="ml-2 px-1.5 py-0.5 text-xs font-medium rounded border bg-gray-50 capitalize">
              {status.replace(/_/g, ' ')}
            </span>
          )}
        </div>
        <div className="flex flex-wrap gap-2">{actions}</div>
      </div>
      {loading ? (
        <div className="flex items-center gap-2 text-gray-500 p-3">
          <Loader2 className="h-4 w-4 animate-spin" /> Loading…
        </div>
      ) : error ? (
        <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>
      ) : (
        <>
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Details</CardTitle>
            </CardHeader>
            <CardContent>
              <dl className="grid grid-cols-2 md:grid-cols-4 gap-2 text-sm">
                {fields.map((f) => (
                  <div key={f.label}>
                    <dt className="text-xs text-gray-500">{f.label}</dt>
                    <dd className="font-medium text-gray-900">{f.value ?? '-'}</dd>
                  </div>
                ))}
              </dl>
            </CardContent>
          </Card>
          {sections
            ?.filter((s) => s.text)
            .map((s) => (
              <Card key={s.label}>
                <CardHeader>
                  <CardTitle className="text-base">{s.label}</CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-sm text-gray-700 whitespace-pre-wrap">{s.text}</p>
                </CardContent>
              </Card>
            ))}
          {children}
        </>
      )}
    </div>
  );
}
