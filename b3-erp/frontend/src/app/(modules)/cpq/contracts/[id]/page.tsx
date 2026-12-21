'use client';

import Link from 'next/link';
import { use, useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  ArrowLeft, FileText, Send, CheckCircle, XCircle, PenTool, PlayCircle, Ban, RefreshCw,
  Printer, Trash2, ClipboardCheck, Plus, X, Save,
} from 'lucide-react';
import {
  cpqContractService, Contract, Signatory, CONTRACT_STATUS_STYLE, CONTRACT_TYPES, contractActions,
} from '@/services/cpq/cpq-contract.service';
import { errorText } from '@/services/cpq/http';
import { Notice, NoticeState, ReasonDialog, ConfirmDialog, Shell, money, day, inputCls } from '@/components/cpq/CpqUi';
import { printCurrentView } from '@/lib/export';
import { RenewDialog } from '@/components/cpq/ContractDialogs';

type Dialog = null | 'approve' | 'reject' | 'terminate' | 'renew' | 'delete' | { sign: Signatory };

export default function ContractDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const router = useRouter();
  const [contract, setContract] = useState<Contract | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<NoticeState>(null);
  const [busy, setBusy] = useState(false);
  const [dialog, setDialog] = useState<Dialog>(null);
  const [draft, setDraft] = useState<Partial<Contract> | null>(null);

  const load = useCallback(async () => {
    try {
      const c = await cpqContractService.findContractById(id);
      setContract(c);
      setDraft(null);
      setError(null);
    } catch (err) {
      setError(errorText(err, 'Could not load the contract'));
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  // ?print=1 (from the execution board) prints once the contract has loaded.
  useEffect(() => {
    if (contract && typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('print') === '1') {
      printCurrentView();
    }
  }, [contract]);

  const act = async (fn: () => Promise<unknown>, ok: string) => {
    setBusy(true);
    try {
      await fn();
      setNotice({ kind: 'ok', text: ok });
      await load();
    } catch (err) {
      setNotice({ kind: 'error', text: errorText(err) });
    } finally {
      setBusy(false);
    }
  };

  if (error) return <div className="m-4 rounded-lg border border-red-200 bg-red-50 p-4 text-red-700">{error}</div>;
  if (!contract) return <div className="p-4 text-sm text-gray-500">Loading contract…</div>;

  const can = contractActions(contract.status);
  const editing = draft !== null;
  const view = { ...contract, ...(draft ?? {}) } as Contract;
  const signatories = view.signatories ?? [];
  const btn = 'px-3 py-2 text-sm rounded-lg border flex items-center gap-2 disabled:opacity-50';
  const setSig = (i: number, patch: Partial<Signatory>) =>
    setDraft((d) => ({ ...d, signatories: signatories.map((s, j) => (j === i ? { ...s, ...patch } : s)) }));

  return (
    <div className="min-h-screen bg-gray-50 px-4 py-3">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 print:hidden">
        <div className="flex items-center gap-3">
          <button onClick={() => router.push('/cpq/contracts')} className="p-2 hover:bg-gray-100 rounded-lg" aria-label="Back to contracts">
            <ArrowLeft className="w-5 h-5 text-gray-600" />
          </button>
          <FileText className="w-6 h-6 text-blue-600" />
          <div>
            <h1 className="text-2xl font-bold text-gray-900">{contract.contractNumber}</h1>
            <p className="text-sm text-gray-500">{contract.name} · version {contract.version}</p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {can.edit && !editing && (
            <button className={`${btn} bg-white border-gray-300`} onClick={() => setDraft({})}>Edit</button>
          )}
          {editing && (
            <>
              <button className={`${btn} bg-blue-600 border-blue-600 text-white`} disabled={busy}
                onClick={() => act(() => cpqContractService.updateContract(contract.id, draft!), 'Contract saved')}>
                <Save className="w-4 h-4" /> Save
              </button>
              <button className={`${btn} bg-white border-gray-300`} onClick={() => setDraft(null)}>Discard</button>
            </>
          )}
          {can.submit && !editing && (
            <button className={`${btn} bg-white border-yellow-300 text-yellow-800`} disabled={busy}
              onClick={() => act(() => cpqContractService.submitForApproval(contract.id), 'Submitted for approval')}>
              <ClipboardCheck className="w-4 h-4" /> Submit for approval
            </button>
          )}
          {can.approve && (
            <>
              <button className={`${btn} bg-green-600 border-green-600 text-white`} onClick={() => setDialog('approve')}>
                <CheckCircle className="w-4 h-4" /> Approve
              </button>
              <button className={`${btn} bg-white border-red-300 text-red-700`} onClick={() => setDialog('reject')}>
                <XCircle className="w-4 h-4" /> Reject
              </button>
            </>
          )}
          {can.send && (
            <button className={`${btn} bg-blue-600 border-blue-600 text-white`} disabled={busy}
              onClick={() => act(() => cpqContractService.sendForSignature(contract.id), 'Sent for signature')}>
              <Send className="w-4 h-4" /> Send for signature
            </button>
          )}
          {can.activate && (
            <button className={`${btn} bg-green-600 border-green-600 text-white`} disabled={busy}
              onClick={() => act(() => cpqContractService.activateContract(contract.id), 'Contract activated')}>
              <PlayCircle className="w-4 h-4" /> Activate
            </button>
          )}
          {can.renew && (
            <button className={`${btn} bg-white border-blue-300 text-blue-700`} onClick={() => setDialog('renew')}>
              <RefreshCw className="w-4 h-4" /> Renew
            </button>
          )}
          {can.terminate && (
            <button className={`${btn} bg-white border-red-300 text-red-700`} onClick={() => setDialog('terminate')}>
              <Ban className="w-4 h-4" /> Terminate
            </button>
          )}
          <button className={`${btn} bg-white border-gray-300`} onClick={printCurrentView}>
            <Printer className="w-4 h-4" /> Print
          </button>
          {can.remove && !editing && (
            <button className={`${btn} bg-white border-red-300 text-red-700`} onClick={() => setDialog('delete')}>
              <Trash2 className="w-4 h-4" /> Delete
            </button>
          )}
        </div>
      </div>

      <Notice notice={notice} onClose={() => setNotice(null)} />

      <div className="space-y-4">
        <div className="bg-white rounded-xl border border-gray-200 p-4">
          <div className="flex items-start justify-between">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-sm flex-1">
              <Info k="Customer" v={contract.customerName || contract.customerId} />
              <Info k="Type" v={CONTRACT_TYPES.find((t) => t.value === contract.contractType)?.label ?? contract.contractType} />
              <Info k="Value" v={money(contract.totalValue, contract.currency)} />
              {editing ? (
                <>
                  <label className="text-sm text-gray-600">Start date
                    <input type="date" className={inputCls} value={String(view.startDate ?? '').slice(0, 10)} onChange={(e) => setDraft((d) => ({ ...d, startDate: e.target.value }))} />
                  </label>
                  <label className="text-sm text-gray-600">End date
                    <input type="date" className={inputCls} value={String(view.endDate ?? '').slice(0, 10)} onChange={(e) => setDraft((d) => ({ ...d, endDate: e.target.value }))} />
                  </label>
                  <label className="text-sm text-gray-600">Value
                    <input type="number" min={0} className={inputCls} value={view.totalValue ?? 0} onChange={(e) => setDraft((d) => ({ ...d, totalValue: Number(e.target.value) }))} />
                  </label>
                </>
              ) : (
                <>
                  <Info k="Start" v={day(contract.startDate)} />
                  <Info k="End" v={day(contract.endDate)} />
                  <Info k="Auto renewal" v={contract.autoRenewal ? `Yes (${contract.renewalNoticeDays ?? 0} days notice)` : 'No'} />
                </>
              )}
              <Info k="Created by" v={contract.createdBy || '—'} />
              <Info k="Approved by" v={contract.approvedBy ? `${contract.approvedBy} (${day(contract.approvedAt)})` : '—'} />
              {contract.parentContractId && (
                <Info k="Renewal of" v={<a className="text-blue-600 underline" href={`/cpq/contracts/${contract.parentContractId}`}>previous contract</a>} />
              )}
            </div>
            <span className={`px-3 py-1 rounded-full text-xs font-medium ${CONTRACT_STATUS_STYLE[contract.status] ?? ''}`}>{contract.status}</span>
          </div>
          {contract.approvalNotes && <p className="mt-3 text-sm text-gray-700 whitespace-pre-line"><span className="text-gray-500">Notes: </span>{contract.approvalNotes}</p>}
        </div>

        <div className="bg-white rounded-xl border border-gray-200 p-4">
          <div className="flex items-center justify-between mb-3">
            <h3 className="font-semibold text-gray-900">Signatories</h3>
            {editing && (
              <button className="text-sm text-blue-600 flex items-center gap-1"
                onClick={() => setDraft((d) => ({ ...d, signatories: [...signatories, { name: '', email: '', title: '', organization: '', signatureStatus: 'pending' }] }))}>
                <Plus className="w-4 h-4" /> Add signatory
              </button>
            )}
          </div>
          {signatories.length === 0 && <p className="text-sm text-gray-500">No signatories yet{can.edit ? ' — edit the contract to add them before sending for signature' : ''}.</p>}
          <div className="space-y-2">
            {signatories.map((s, i) => (
              <div key={i} className="flex flex-wrap items-center gap-2 rounded-lg border border-gray-200 p-2 text-sm">
                {editing ? (
                  <>
                    <input className="border rounded px-2 py-1" placeholder="Name" value={s.name} onChange={(e) => setSig(i, { name: e.target.value })} />
                    <input className="border rounded px-2 py-1" placeholder="Email" value={s.email} onChange={(e) => setSig(i, { email: e.target.value })} />
                    <input className="border rounded px-2 py-1" placeholder="Title" value={s.title} onChange={(e) => setSig(i, { title: e.target.value })} />
                    <input className="border rounded px-2 py-1" placeholder="Organization" value={s.organization} onChange={(e) => setSig(i, { organization: e.target.value })} />
                    <button aria-label="Remove signatory" className="p-1 text-red-600" onClick={() => setDraft((d) => ({ ...d, signatories: signatories.filter((_, j) => j !== i) }))}>
                      <X className="w-4 h-4" />
                    </button>
                  </>
                ) : (
                  <>
                    <span className="font-medium">{s.name}</span>
                    <span className="text-gray-500">{s.title}, {s.organization} · {s.email}</span>
                    <span className={`ml-auto px-2 py-0.5 rounded-full text-xs ${s.signatureStatus === 'signed' ? 'bg-green-100 text-green-700' : s.signatureStatus === 'declined' ? 'bg-red-100 text-red-700' : 'bg-gray-100 text-gray-600'}`}>
                      {s.signatureStatus}{s.signedAt ? ` ${day(s.signedAt)}` : ''}
                    </span>
                    {can.sign && s.signatureStatus === 'pending' && (
                      <button className="px-2 py-1 text-xs rounded border border-blue-300 text-blue-700 flex items-center gap-1 print:hidden" onClick={() => setDialog({ sign: s })}>
                        <PenTool className="w-3 h-3" /> Record signature
                      </button>
                    )}
                  </>
                )}
              </div>
            ))}
          </div>
        </div>

        <div className="bg-white rounded-xl border border-gray-200 p-4">
          <h3 className="font-semibold text-gray-900 mb-3">Clauses ({contract.clauses?.length ?? 0})</h3>
          {(contract.clauses ?? []).sort((a, b) => a.order - b.order).map((c) => (
            <div key={c.clauseId + c.order} className="mb-3">
              <p className="font-medium text-gray-900">{c.order}. {c.title}{c.isRequired ? ' (required)' : ''}</p>
              <p className="text-sm text-gray-700 whitespace-pre-line">{c.content}</p>
            </div>
          ))}
          {!contract.clauses?.length && <p className="text-sm text-gray-500">No clauses. Add clauses from the <Link className="text-blue-600 underline" href="/cpq/contracts/clauses">clause library</Link>.</p>}
        </div>
      </div>

      {dialog === 'approve' && (
        <ReasonDialog title={`Approve ${contract.contractNumber}`} label="Approval notes" required={false} submitLabel="Approve" onClose={() => setDialog(null)}
          onSubmit={async (t) => { await cpqContractService.approveContract(contract.id, t || undefined); setNotice({ kind: 'ok', text: 'Contract approved' }); await load(); }} />
      )}
      {dialog === 'reject' && (
        <ReasonDialog title={`Reject ${contract.contractNumber}`} submitLabel="Reject" onClose={() => setDialog(null)}
          onSubmit={async (t) => { await cpqContractService.rejectContract(contract.id, t); setNotice({ kind: 'ok', text: 'Contract sent back to draft' }); await load(); }} />
      )}
      {dialog === 'terminate' && (
        <ReasonDialog title={`Terminate ${contract.contractNumber}`} submitLabel="Terminate" onClose={() => setDialog(null)}
          onSubmit={async (t) => { await cpqContractService.terminateContract(contract.id, t); setNotice({ kind: 'ok', text: 'Contract terminated' }); await load(); }} />
      )}
      {dialog === 'delete' && (
        <ConfirmDialog title={`Delete ${contract.contractNumber}`} message="This draft contract will be deleted. This cannot be undone." confirmLabel="Delete" onClose={() => setDialog(null)}
          onConfirm={async () => { await cpqContractService.deleteContract(contract.id); router.push('/cpq/contracts'); }} />
      )}
      {dialog === 'renew' && <RenewDialog contract={contract} onClose={() => setDialog(null)} onDone={(c) => router.push(`/cpq/contracts/${c.id}`)} />}
      {dialog && typeof dialog === 'object' && (
        <SignDialog contract={contract} signatory={dialog.sign} onClose={() => setDialog(null)}
          onDone={async () => { setNotice({ kind: 'ok', text: 'Signature recorded' }); await load(); }} />
      )}
    </div>
  );
}

function Info({ k, v }: { k: string; v: React.ReactNode }) {
  return (
    <div>
      <p className="text-gray-500">{k}</p>
      <p className="font-medium text-gray-900">{v}</p>
    </div>
  );
}

function SignDialog({ contract, signatory, onClose, onDone }: { contract: Contract; signatory: Signatory; onClose: () => void; onDone: () => void }) {
  const [typed, setTyped] = useState('');
  const [declined, setDeclined] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <Shell title={`Signature of ${signatory.name}`} subtitle={`${signatory.email} · ${contract.contractNumber}`} onClose={onClose} busy={busy} error={error}
      submitLabel={declined ? 'Record decline' : 'Record signature'}
      onSubmit={async () => {
        if (!typed.trim()) return setError(declined ? 'Give the reason' : 'Type the signer’s full name as signed');
        setBusy(true);
        setError(null);
        try {
          await cpqContractService.recordSignature(contract.id, signatory.email, typed.trim(), declined);
          onClose();
          onDone();
        } catch (err) {
          setError(errorText(err));
        } finally {
          setBusy(false);
        }
      }}>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={declined} onChange={(e) => setDeclined(e.target.checked)} /> The signatory declined to sign
      </label>
      <label className="block text-sm font-medium text-gray-700">{declined ? 'Reason given' : 'Name as signed'}
        <input value={typed} onChange={(e) => setTyped(e.target.value)} className={inputCls} />
      </label>
      <p className="text-xs text-gray-500">Record a wet-ink or emailed signature here. A decline sends the contract back to draft.</p>
    </Shell>
  );
}
