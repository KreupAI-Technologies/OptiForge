'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowDown, ArrowUp, Eye, EyeOff, Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  loadOptionLists,
  saveOptionList,
  startOf,
  useOptionLists,
  type OptionList,
  type OptionListValue,
} from '@/lib/option-lists';

/** Where the values of a list that reads a master are kept. */
const MASTERS: Record<string, { name: string; href: string }> = {
  departments: { name: 'Department Master', href: '/common-masters/department-master' },
  units: { name: 'Unit of Measure Master', href: '/common-masters/uom-master' },
  payment_terms: { name: 'Payment terms', href: '/sales/settings/payment-terms' },
  leave_types: { name: 'Leave types', href: '/hr/leave/types' },
};

const FIELD = 'h-8 rounded border border-gray-300 px-2 text-sm';

type Draft = { values: OptionListValue[]; defaultValue: string };

function ListEditor({ list }: { list: OptionList }) {
  const saved = useMemo<Draft>(() => ({ values: list.values, defaultValue: list.defaultValue ?? '' }), [list]);
  const [draft, setDraft] = useState(saved);
  const [newLabel, setNewLabel] = useState('');
  const [message, setMessage] = useState<{ text: string; failed: boolean } | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => setDraft(saved), [saved]);

  const { values, defaultValue } = draft;
  const master = list.source ? MASTERS[list.source] : null;
  const changed = JSON.stringify(draft) !== JSON.stringify(saved);

  const setValues = (next: OptionListValue[]) => {
    setMessage(null);
    setDraft((d) => ({
      values: next,
      defaultValue: next.some((v) => v.isActive && v.value === d.defaultValue) ? d.defaultValue : '',
    }));
  };
  const change = (index: number, part: Partial<OptionListValue>) =>
    setValues(values.map((v, i) => (i === index ? { ...v, ...part } : v)));
  const move = (index: number, by: -1 | 1) => {
    const next = [...values];
    [next[index], next[index + by]] = [next[index + by], next[index]];
    setValues(next);
  };
  const add = () => {
    const label = newLabel.trim();
    if (!label) return;
    if (values.some((v) => [v.value, v.label].some((x) => x.toLowerCase() === label.toLowerCase()))) {
      setMessage({ text: `"${label}" is already in the list.`, failed: true });
      return;
    }
    setValues([...values, { value: label, label, isActive: true }]);
    setNewLabel('');
  };
  const save = async () => {
    setBusy(true);
    try {
      await saveOptionList(list.key, { defaultValue: defaultValue || null, ...(list.source ? {} : { values }) });
      setMessage({ text: 'Saved. Every screen with this dropdown uses the new list.', failed: false });
    } catch (e) {
      setMessage({ text: e instanceof Error ? e.message : 'The list could not be saved.', failed: true });
    } finally {
      setBusy(false);
    }
  };

  const first = values.find((v) => v.isActive);
  return (
    <section className="min-w-0 rounded-lg border border-gray-200 bg-white">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-200 px-3 py-2">
        <div>
          <h2 className="text-sm font-semibold text-gray-900">{list.name}</h2>
          <p className="text-xs text-gray-500">{list.module}</p>
        </div>
        <div className="flex items-center gap-2">
          {changed && (
            <Button variant="outline" size="sm" onClick={() => setDraft(saved)} disabled={busy}>
              Undo changes
            </Button>
          )}
          <Button size="sm" onClick={save} disabled={!changed || busy}>
            {busy ? 'Saving' : 'Save'}
          </Button>
        </div>
      </div>

      <div className="space-y-2 p-3">
        {message && (
          <p role="status" className={`text-sm ${message.failed ? 'text-red-700' : 'text-green-700'}`}>
            {message.text}
          </p>
        )}
        <label className="flex flex-wrap items-center gap-2 text-sm text-gray-700">
          New forms start on
          <select
            className={FIELD}
            value={defaultValue}
            onChange={(e) => {
              setMessage(null);
              setDraft({ values, defaultValue: e.target.value });
            }}
          >
            <option value="">{first ? `The first value (${first.label})` : 'The first value'}</option>
            {values.map((v) => v.isActive && <option key={v.value} value={v.value}>{v.label}</option>)}
          </select>
        </label>
        {master && (
          <p className="text-sm text-gray-600">
            The values are the active records of the{' '}
            <Link href={master.href} className="text-primary-700 hover:underline">{master.name}</Link>.
          </p>
        )}
        {list.locked && (
          <p className="text-sm text-gray-600">
            The program works with these codes, so values can be renamed, ordered and hidden, but not added or removed.
          </p>
        )}

        <table className="of-table w-full">
          <thead>
            <tr>
              <th className="text-left">Shown as</th>
              <th className="text-left">Stored value</th>
              {!list.source && <th className="text-right">Actions</th>}
            </tr>
          </thead>
          <tbody>
            {values.map((v, i) => (
              <tr key={v.value} className={v.isActive ? '' : 'text-gray-400'}>
                <td>
                  {list.source ? (
                    v.label
                  ) : (
                    <input
                      aria-label={`Label of ${v.value}`}
                      className={`${FIELD} w-full min-w-[10rem]`}
                      value={v.label}
                      maxLength={255}
                      onChange={(e) => change(i, { label: e.target.value })}
                    />
                  )}
                </td>
                <td className="text-xs">
                  {v.value}
                  {!v.isActive && ' (hidden)'}
                </td>
                {!list.source && (
                  <td>
                    <div className="flex justify-end">
                      <Button variant="ghost" size="icon" aria-label={`Move ${v.label} up`} disabled={i === 0} onClick={() => move(i, -1)}>
                        <ArrowUp />
                      </Button>
                      <Button variant="ghost" size="icon" aria-label={`Move ${v.label} down`} disabled={i === values.length - 1} onClick={() => move(i, 1)}>
                        <ArrowDown />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={`${v.isActive ? 'Hide' : 'Show'} ${v.label}`}
                        title={v.isActive ? 'Hide: no longer offered, old records keep it' : 'Show again'}
                        onClick={() => change(i, { isActive: !v.isActive })}
                      >
                        {v.isActive ? <Eye /> : <EyeOff />}
                      </Button>
                      {!list.locked && (
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label={`Remove ${v.label}`}
                          onClick={() => setValues(values.filter((_, x) => x !== i))}
                        >
                          <Trash2 />
                        </Button>
                      )}
                    </div>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>

        {!list.source && !list.locked && (
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              add();
            }}
          >
            <input
              aria-label="New value"
              className={`${FIELD} min-w-0 flex-1`}
              placeholder="New value"
              value={newLabel}
              maxLength={255}
              onChange={(e) => setNewLabel(e.target.value)}
            />
            <Button type="submit" variant="outline" size="sm" disabled={!newLabel.trim()}>
              <Plus /> Add
            </Button>
          </form>
        )}
      </div>
    </section>
  );
}

/** The choices of every dropdown in the application, and the value new forms start on. */
export default function DropdownListsMaster() {
  const lists = useOptionLists();
  const [search, setSearch] = useState('');
  const [module, setModule] = useState('');
  const [selectedKey, setSelectedKey] = useState('');
  const [failed, setFailed] = useState(false);

  const read = () => {
    setFailed(false);
    loadOptionLists(true).catch(() => setFailed(true));
  };
  useEffect(read, []);

  const all = useMemo(
    () => [...lists.values()].sort((a, b) => a.module.localeCompare(b.module) || a.name.localeCompare(b.name)),
    [lists],
  );
  const modules = [...new Set(all.map((l) => l.module))];
  const wanted = search.trim().toLowerCase();
  const shown = all.filter(
    (l) =>
      (!module || l.module === module) &&
      (!wanted || l.name.toLowerCase().includes(wanted) || l.values.some((v) => v.label.toLowerCase().includes(wanted))),
  );
  const selected = shown.find((l) => l.key === selectedKey) ?? shown[0];

  if (!all.length) {
    return (
      <p className="p-3 text-sm text-gray-600">
        {failed ? (
          <>
            The lists could not be read. <button type="button" onClick={read} className="text-primary-700 underline">Try again</button>
          </>
        ) : (
          'Loading lists'
        )}
      </p>
    );
  }
  return (
    <div className="grid grid-cols-1 items-start gap-2 p-3 lg:grid-cols-[22rem_1fr]">
      <section className="rounded-lg border border-gray-200 bg-white">
        <div className="space-y-2 border-b border-gray-200 p-2">
          <input
            type="search"
            aria-label="Search lists"
            placeholder="Search by list or value"
            className={`${FIELD} w-full`}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <select aria-label="Module" className={`${FIELD} w-full`} value={module} onChange={(e) => setModule(e.target.value)}>
            <option value="">All modules</option>
            {modules.map((m) => <option key={m} value={m}>{m}</option>)}
          </select>
        </div>
        <ul className="max-h-[65vh] overflow-y-auto py-1">
          {shown.map((l) => (
            <li key={l.key}>
              <button
                type="button"
                aria-current={l === selected}
                onClick={() => setSelectedKey(l.key)}
                className={`block w-full px-3 py-1.5 text-left text-sm ${l === selected ? 'bg-primary-50 text-primary-800' : 'text-gray-800 hover:bg-gray-50'}`}
              >
                {l.name}
                <span className="block text-xs text-gray-500">
                  {l.module}, starts on {l.values.find((v) => v.value === startOf(l))?.label ?? 'nothing yet'}
                </span>
              </button>
            </li>
          ))}
          {!shown.length && <li className="px-3 py-2 text-sm text-gray-500">No list matches.</li>}
        </ul>
      </section>
      {selected && <ListEditor key={selected.key} list={selected} />}
    </div>
  );
}
