'use client';

import { useState } from 'react';
import { cpqContractService, Contract } from '@/services/cpq/cpq-contract.service';
import { errorText } from '@/services/cpq/http';
import { Shell, inputCls } from './CpqUi';

export function RenewDialog({ contract, onClose, onDone }: { contract: Contract; onClose: () => void; onDone: (c: Contract) => void }) {
  const base = contract.endDate ? new Date(contract.endDate) : new Date();
  const [end, setEnd] = useState(new Date(base.getTime() + 365 * 86_400_000).toISOString().slice(0, 10));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <Shell title={`Renew ${contract.contractNumber}`} subtitle="Creates a renewal draft starting when this contract ends" onClose={onClose} busy={busy} error={error} submitLabel="Create renewal"
      onSubmit={async () => {
        setBusy(true);
        setError(null);
        try {
          onDone(await cpqContractService.renewContract(contract.id, end));
        } catch (err) {
          setError(errorText(err));
        } finally {
          setBusy(false);
        }
      }}>
      <label className="block text-sm font-medium text-gray-700">New end date
        <input type="date" value={end} onChange={(e) => setEnd(e.target.value)} className={inputCls} />
      </label>
    </Shell>
  );
}

