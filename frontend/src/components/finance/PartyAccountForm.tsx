'use client';

import { ListSelect } from '@/components/ui/ListSelect';
import { Button } from '@/components/ui/button';
import { useEffect, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { AlertCircle, ArrowLeft, Save } from 'lucide-react';

export interface AccountField {
  name: string;
  label: string;
  type?: 'number' | 'textarea';
  options?: string[];
  /** Dropdown list of the company that holds the choices, in place of `options`. */
  list?: string;
  required?: boolean;
}

interface Props {
  title: string;
  backTo: string;
  fields: AccountField[];
  load: () => Promise<any>;
  save: (data: Record<string, unknown>) => Promise<unknown>;
}

const box =
  'w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:ring-2 focus:ring-blue-500';
const words = (value: string) => value.replace(/[-_]/g, ' ').replace(/^./, (c) => c.toUpperCase());

/** Edits the standing details of a vendor's or customer's ledger account. Balances come from its invoices and payments. */
export function PartyAccountForm({ title, backTo, fields, load, save }: Props) {
  const router = useRouter();
  const [values, setValues] = useState<Record<string, string> | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let cancelled = false;
    load()
      .then((row) => {
        if (!cancelled)
          setValues(Object.fromEntries(fields.map((f) => [f.name, String(row?.[f.name] ?? '')])));
      })
      .catch((err) => {
        if (!cancelled)
          setError(err instanceof Error ? err.message : 'The account could not be loaded');
      });
    return () => {
      cancelled = true;
    };
    // The page is keyed by the account, so it loads once.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!values) return;
    setSaving(true);
    setError(null);
    try {
      await save(
        Object.fromEntries(
          fields.map((f) => [
            f.name,
            f.type === 'number' ? Number(values[f.name]) || 0 : values[f.name].trim(),
          ])
        )
      );
      router.push(backTo);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'The account could not be saved');
      setSaving(false);
    }
  };

  return (
    <div className="w-full space-y-3 px-3 py-2">
      <div className="flex items-center gap-3">
        <Button
          variant="ghost"
          size="icon"
          onClick={() => router.push(backTo)}
          aria-label="Back"
        >
          <ArrowLeft />
        </Button>
        <h1 className="text-xl font-semibold text-gray-900">{title}</h1>
      </div>

      {error && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700"
        >
          <AlertCircle className="h-4 w-4" />
          {error}
        </div>
      )}
      {!values && !error && <p className="text-sm text-gray-600">Loading account…</p>}

      {values && (
        <form onSubmit={submit} className="rounded-lg border border-gray-200 bg-white p-3">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            {fields.map((f) => {
              const props = {
                id: f.name,
                value: values[f.name],
                required: f.required,
                className: box,
                onChange: (e: { target: { value: string } }) =>
                  setValues({ ...values, [f.name]: e.target.value }),
              };
              return (
                <div key={f.name} className={f.type === 'textarea' ? 'md:col-span-3' : ''}>
                  <label htmlFor={f.name} className="mb-1 block text-sm font-medium text-gray-700">
                    {f.label}
                    {f.required && ' *'}
                  </label>
                  {f.list ? (
                    <ListSelect {...props} list={f.list} keepEmpty />
                  ) : f.options ? (
                    <select {...props}>
                      {[...new Set([values[f.name], ...f.options])]
                        .filter(Boolean)
                        .map((option) => (
                          <option key={option} value={option}>
                            {words(option)}
                          </option>
                        ))}
                    </select>
                  ) : f.type === 'textarea' ? (
                    <textarea {...props} rows={2} />
                  ) : (
                    <input
                      {...props}
                      type={f.type ?? 'text'}
                      min={f.type === 'number' ? 0 : undefined}
                      step="any"
                    />
                  )}
                </div>
              );
            })}
          </div>
          <div className="mt-3 flex justify-end">
            <Button
              type="submit"
              disabled={saving}
            >
              <Save />
              {saving ? 'Saving…' : 'Save account'}
            </Button>
          </div>
        </form>
      )}
    </div>
  );
}

export const ACCOUNT_FIELDS: AccountField[] = [
  { name: 'gstNumber', label: 'GST Number' },
  { name: 'panNumber', label: 'PAN Number' },
  { name: 'creditLimit', label: 'Credit Limit', type: 'number' },
  { name: 'paymentTerms', label: 'Payment Terms' },
  { name: 'accountStatus', label: 'Account Status', options: ['active', 'on_hold', 'blocked'] },
  { name: 'riskRating', label: 'Risk Rating', list: 'risk_rating' },
  { name: 'city', label: 'City' },
  { name: 'state', label: 'State' },
  { name: 'pincode', label: 'Pincode' },
  { name: 'address', label: 'Address', type: 'textarea' },
];
