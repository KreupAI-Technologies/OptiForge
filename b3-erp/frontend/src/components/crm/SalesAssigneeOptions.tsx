'use client';

import { useEffect, useState } from 'react';
import { crmService } from '@/services/crm.service';

/**
 * <option> lists for a lead's Assigned To and Team, from the CRM sales team
 * master. A lead counts for a salesperson in sales analytics when its
 * Assigned To is the person's name, so the option value is the name. A
 * current value that is not in the master is kept as an extra option.
 */
function useList(load: () => Promise<any[]>) {
  const [rows, setRows] = useState<any[] | null>(null);
  useEffect(() => {
    let active = true;
    load()
      .then((r) => active && setRows(Array.isArray(r) ? r : []))
      .catch(() => active && setRows([]));
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return rows;
}

function Options({ rows, current, empty }: { rows: any[] | null; current?: string; empty: string }) {
  const names = (rows ?? [])
    .filter((r) => String(r.status ?? 'active').toLowerCase() === 'active')
    .map((r) => String(r.name ?? '').trim())
    .filter(Boolean);
  const unique = [...new Set(names)].sort((a, b) => a.localeCompare(b));
  const extra = current && !unique.includes(current) ? current : null;
  return (
    <>
      <option value="">{rows === null ? 'Loading…' : unique.length ? empty : 'None set up yet'}</option>
      {extra && <option value={extra}>{extra} (not in the master)</option>}
      {unique.map((n) => (
        <option key={n} value={n}>
          {n}
        </option>
      ))}
    </>
  );
}

export function SalesRepOptions({ current }: { current?: string }) {
  const rows = useList(() => crmService.teamMembers.getAll());
  return <Options rows={rows} current={current} empty="Select sales rep" />;
}

export function SalesTeamOptions({ current }: { current?: string }) {
  const rows = useList(() => crmService.salesTeams.getAll());
  return <Options rows={rows} current={current} empty="Select team" />;
}
