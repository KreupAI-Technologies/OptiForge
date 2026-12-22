'use client';

import { use, useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  ArrowLeft, FileText, Save, Send, CheckCircle, XCircle, Eye, EyeOff, MoveUp, MoveDown, Trash2, Plus,
  Printer, ClipboardCheck, PenTool, BookOpen,
} from 'lucide-react';
import {
  cpqProposalService, Proposal, ProposalSection, ContentLibraryItem, PROPOSAL_STATUS_STYLE, proposalActions,
} from '@/services/cpq/cpq-proposal.service';
import { errorText } from '@/services/cpq/http';
import { Notice, NoticeState, ReasonDialog, ConfirmDialog, Shell, inputCls, money, day } from '@/components/cpq/CpqUi';
import { printCurrentView } from '@/lib/export';

type Dialog = null | 'return' | 'accept' | 'decline' | 'sign' | 'delete' | 'library';

export default function ProposalDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const router = useRouter();
  const [proposal, setProposal] = useState<Proposal | null>(null);
  const [sections, setSections] = useState<ProposalSection[]>([]);
  const [coverLetter, setCoverLetter] = useState('');
  const [summary, setSummary] = useState('');
  const [dirty, setDirty] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<NoticeState>(null);
  const [busy, setBusy] = useState(false);
  const [dialog, setDialog] = useState<Dialog>(null);

  const load = useCallback(async () => {
    try {
      const p = await cpqProposalService.findProposalById(id);
      setProposal(p);
      setSections([...(p.sections ?? [])].sort((a, b) => a.order - b.order));
      setCoverLetter(p.coverLetter ?? '');
      setSummary(p.executiveSummary ?? '');
      setDirty(false);
    } catch (err) {
      setError(errorText(err, 'Could not load the proposal'));
    }
  }, [id]);
  useEffect(() => {
    load();
  }, [load]);
  // ?print=1 (from the signatures board) prints once loaded.
  useEffect(() => {
    if (proposal && new URLSearchParams(window.location.search).get('print') === '1') printCurrentView();
  }, [proposal]);

  if (error) return <div className="m-4 rounded-lg border border-red-200 bg-red-50 p-4 text-red-700">{error}</div>;
  if (!proposal) return <div className="p-4 text-sm text-gray-500">Loading proposal…</div>;

  const can = proposalActions(proposal.status);
  const editable = can.edit;
  const change = (next: ProposalSection[]) => {
    setSections(next.map((s, i) => ({ ...s, order: i + 1 })));
    setDirty(true);
  };
  const move = (i: number, d: -1 | 1) => {
    const j = i + d;
    if (j < 0 || j >= sections.length) return;
    const next = [...sections];
    [next[i], next[j]] = [next[j], next[i]];
    change(next);
  };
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
  const save = () =>
    act(() => cpqProposalService.updateProposal(proposal.id, { sections, coverLetter, executiveSummary: summary }), 'Proposal saved');
  const btn = 'px-3 py-2 text-sm rounded-lg border flex items-center gap-2 disabled:opacity-50';

  return (
    <div className="min-h-screen bg-gray-50 px-4 py-3">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 print:hidden">
        <div className="flex items-center gap-3">
          <button onClick={() => router.push('/cpq/proposals/builder')} className="p-2 hover:bg-gray-100 rounded-lg" aria-label="Back to proposals">
            <ArrowLeft className="w-5 h-5 text-gray-600" />
          </button>
          <FileText className="w-6 h-6 text-blue-600" />
          <div>
            <h1 className="text-2xl font-bold text-gray-900">{proposal.proposalNumber}</h1>
            <p className="text-sm text-gray-500">{proposal.name} · {proposal.customerName}</p>
          </div>
          <span className={`px-3 py-1 rounded-full text-xs font-medium ${PROPOSAL_STATUS_STYLE[proposal.status] ?? ''}`}>{proposal.status}</span>
        </div>
        <div className="flex flex-wrap gap-2">
          {editable && (
            <button className={`${btn} bg-white border-gray-300`} disabled={busy || !dirty} onClick={save}>
              <Save className="w-4 h-4" /> Save
            </button>
          )}
          {can.submit && (
            <button className={`${btn} bg-white border-yellow-300 text-yellow-800`} disabled={busy || dirty}
              title={dirty ? 'Save first' : undefined}
              onClick={() => act(() => cpqProposalService.submitForApproval(proposal.id), 'Submitted for review')}>
              <ClipboardCheck className="w-4 h-4" /> Submit for review
            </button>
          )}
          {can.approve && (
            <>
              <button className={`${btn} bg-green-600 border-green-600 text-white`} disabled={busy}
                onClick={() => act(() => cpqProposalService.approveProposal(proposal.id), 'Proposal approved')}>
                <CheckCircle className="w-4 h-4" /> Approve
              </button>
              <button className={`${btn} bg-white border-red-300 text-red-700`} onClick={() => setDialog('return')}>
                <XCircle className="w-4 h-4" /> Return for changes
              </button>
            </>
          )}
          {can.send && (
            <button className={`${btn} bg-blue-600 border-blue-600 text-white`} disabled={busy || dirty}
              onClick={() => act(() => cpqProposalService.sendProposal(proposal.id), 'Proposal sent')}>
              <Send className="w-4 h-4" /> Send to customer
            </button>
          )}
          {proposal.status === 'Sent' && (
            <button className={`${btn} bg-white border-gray-300`} disabled={busy}
              onClick={() => act(() => cpqProposalService.recordProposalView(proposal.id), 'View recorded')}>
              <Eye className="w-4 h-4" /> Customer viewed
            </button>
          )}
          {can.respond && (
            <>
              <button className={`${btn} bg-green-600 border-green-600 text-white`} onClick={() => setDialog('accept')}>
                <CheckCircle className="w-4 h-4" /> Customer accepted
              </button>
              <button className={`${btn} bg-white border-red-300 text-red-700`} onClick={() => setDialog('decline')}>
                <XCircle className="w-4 h-4" /> Customer declined
              </button>
            </>
          )}
          {proposal.requiresSignature && !proposal.signedAt && ['Sent', 'Viewed', 'Accepted'].includes(proposal.status) && (
            <button className={`${btn} bg-white border-blue-300 text-blue-700`} onClick={() => setDialog('sign')}>
              <PenTool className="w-4 h-4" /> Record signature
            </button>
          )}
          {proposal.status === 'Accepted' && (
            <button className={`${btn} bg-white border-purple-300 text-purple-700`}
              onClick={() => router.push(`/cpq/contracts/generate${proposal.quoteId ? `?quoteId=${proposal.quoteId}` : ''}`)}>
              <FileText className="w-4 h-4" /> Generate contract
            </button>
          )}
          <button className={`${btn} bg-white border-gray-300`} onClick={printCurrentView}>
            <Printer className="w-4 h-4" /> Print / PDF
          </button>
          {can.remove && (
            <button className={`${btn} bg-white border-red-300 text-red-700`} onClick={() => setDialog('delete')}>
              <Trash2 className="w-4 h-4" /> Delete
            </button>
          )}
        </div>
      </div>
      <Notice notice={notice} onClose={() => setNotice(null)} />

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-3">
        <aside className="bg-white rounded-xl border border-gray-200 p-4 text-sm space-y-2 h-fit print:hidden">
          <p><span className="text-gray-500">Value:</span> {proposal.totalValue != null ? money(proposal.totalValue, proposal.currency) : '—'}</p>
          <p><span className="text-gray-500">Valid:</span> {proposal.expirationDate ? `until ${day(proposal.expirationDate)}` : `${proposal.validityDays ?? 30} days after sending`}</p>
          {proposal.quoteId && <p><a className="text-blue-600 underline" href={`/cpq/quotes/view/${proposal.quoteId}`}>Open the quote</a></p>}
          <p><span className="text-gray-500">Created by:</span> {proposal.createdBy ?? '—'}</p>
          <p><span className="text-gray-500">Approved by:</span> {proposal.approvedBy ?? '—'}</p>
          <p><span className="text-gray-500">Sent:</span> {proposal.sentAt ? `${day(proposal.sentAt)} by ${proposal.sentBy}` : '—'}</p>
          <p><span className="text-gray-500">Views:</span> {proposal.viewCount}{proposal.lastViewedAt ? ` (last ${day(proposal.lastViewedAt)})` : ''}</p>
          <p><span className="text-gray-500">Signed:</span> {proposal.signedAt ? `${proposal.signedBy}, ${day(proposal.signedAt)}` : proposal.requiresSignature ? 'awaiting' : 'not required'}</p>
          {proposal.customerFeedback && <p className="whitespace-pre-line"><span className="text-gray-500">Feedback:</span> {proposal.customerFeedback}</p>}
        </aside>

        <div className="lg:col-span-3 space-y-3">
          <div className="bg-white rounded-xl border border-gray-200 p-4">
            <h3 className="font-semibold text-gray-900 mb-2">Cover letter</h3>
            {editable ? (
              <textarea rows={4} className={inputCls} value={coverLetter} onChange={(e) => { setCoverLetter(e.target.value); setDirty(true); }} />
            ) : (
              <p className="text-sm text-gray-700 whitespace-pre-line">{coverLetter || '—'}</p>
            )}
            <h3 className="font-semibold text-gray-900 mt-3 mb-2">Executive summary</h3>
            {editable ? (
              <textarea rows={4} className={inputCls} value={summary} onChange={(e) => { setSummary(e.target.value); setDirty(true); }} />
            ) : (
              <p className="text-sm text-gray-700 whitespace-pre-line">{summary || '—'}</p>
            )}
          </div>

          {sections.map((s, i) => (
            <div key={s.sectionId} className={`bg-white rounded-xl border border-gray-200 p-4 ${s.isVisible ? '' : 'opacity-60 print:hidden'}`}>
              {editable ? (
                <>
                  <div className="flex items-center gap-2 mb-2">
                    <input className="flex-1 border rounded px-2 py-1 font-semibold" value={s.title} onChange={(e) => change(sections.map((x) => (x.sectionId === s.sectionId ? { ...x, title: e.target.value } : x)))} />
                    <button aria-label="Move up" onClick={() => move(i, -1)} className="p-1 hover:bg-gray-100 rounded"><MoveUp className="h-4 w-4" /></button>
                    <button aria-label="Move down" onClick={() => move(i, 1)} className="p-1 hover:bg-gray-100 rounded"><MoveDown className="h-4 w-4" /></button>
                    <button aria-label={s.isVisible ? 'Hide' : 'Show'} onClick={() => change(sections.map((x) => (x.sectionId === s.sectionId ? { ...x, isVisible: !x.isVisible } : x)))} className="p-1 hover:bg-gray-100 rounded">
                      {s.isVisible ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
                    </button>
                    <button aria-label="Remove section" onClick={() => change(sections.filter((x) => x.sectionId !== s.sectionId))} className="p-1 text-red-600 hover:bg-red-50 rounded"><Trash2 className="h-4 w-4" /></button>
                  </div>
                  <textarea rows={6} className={inputCls} value={s.content} onChange={(e) => change(sections.map((x) => (x.sectionId === s.sectionId ? { ...x, content: e.target.value } : x)))} />
                </>
              ) : (
                <>
                  <h3 className="font-semibold text-gray-900 mb-1">{s.title}</h3>
                  <p className="text-sm text-gray-700 whitespace-pre-line">{s.content}</p>
                </>
              )}
            </div>
          ))}
          {editable && (
            <div className="flex gap-2 print:hidden">
              <button className={`${btn} bg-white border-gray-300`}
                onClick={() => change([...sections, { sectionId: `sec-${Date.now()}`, title: 'New section', content: '', order: sections.length + 1, isVisible: true }])}>
                <Plus className="w-4 h-4" /> Add section
              </button>
              <button className={`${btn} bg-white border-gray-300`} onClick={() => setDialog('library')}>
                <BookOpen className="w-4 h-4" /> Insert from content library
              </button>
            </div>
          )}
        </div>
      </div>

      {dialog === 'return' && (
        <ReasonDialog title={`Return ${proposal.proposalNumber}`} label="What needs to change" submitLabel="Return to author" onClose={() => setDialog(null)}
          onSubmit={async (t) => { await cpqProposalService.returnProposal(proposal.id, t); setNotice({ kind: 'ok', text: 'Returned to the author' }); await load(); }} />
      )}
      {dialog === 'accept' && (
        <ReasonDialog title="Customer accepted" label="Feedback / reference" required={false} submitLabel="Record acceptance" onClose={() => setDialog(null)}
          onSubmit={async (t) => { await cpqProposalService.recordProposalResponse(proposal.id, true, t || undefined); setNotice({ kind: 'ok', text: 'Acceptance recorded' }); await load(); }} />
      )}
      {dialog === 'decline' && (
        <ReasonDialog title="Customer declined" label="Why the customer declined" submitLabel="Record decline" onClose={() => setDialog(null)}
          onSubmit={async (t) => { await cpqProposalService.recordProposalResponse(proposal.id, false, t); setNotice({ kind: 'ok', text: 'Decline recorded' }); await load(); }} />
      )}
      {dialog === 'sign' && (
        <ReasonDialog title="Record the customer's signature" label="Signed by (name and title)" submitLabel="Record signature" onClose={() => setDialog(null)}
          onSubmit={async (t) => { await cpqProposalService.signProposal(proposal.id, t); setNotice({ kind: 'ok', text: 'Signature recorded' }); await load(); }} />
      )}
      {dialog === 'delete' && (
        <ConfirmDialog title={`Delete ${proposal.proposalNumber}`} message="This draft proposal will be deleted. This cannot be undone." confirmLabel="Delete" onClose={() => setDialog(null)}
          onConfirm={async () => { await cpqProposalService.deleteProposal(proposal.id); router.push('/cpq/proposals/builder'); }} />
      )}
      {dialog === 'library' && (
        <LibraryPicker onClose={() => setDialog(null)}
          onPick={(item) => change([...sections, { sectionId: `lib-${item.id}-${Date.now()}`, title: item.name, content: item.content ?? item.fileUrl ?? '', order: sections.length + 1, isVisible: true }])} />
      )}
    </div>
  );
}

function LibraryPicker({ onClose, onPick }: { onClose: () => void; onPick: (i: ContentLibraryItem) => void }) {
  const [items, setItems] = useState<ContentLibraryItem[]>([]);
  const [choice, setChoice] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    cpqProposalService.findAllContentLibraryItems({ isActive: true }).then(setItems).catch((e) => setError(errorText(e)));
  }, []);
  return (
    <Shell title="Insert from the content library" onClose={onClose} busy={busy} error={error} submitLabel="Insert"
      onSubmit={async () => {
        const item = items.find((i) => i.id === choice);
        if (!item) return setError('Pick an item');
        setBusy(true);
        try {
          await cpqProposalService.useContentLibraryItem(item.id);
          onPick(item);
          onClose();
        } catch (err) {
          setError(errorText(err));
        } finally {
          setBusy(false);
        }
      }}>
      <select className={inputCls} value={choice} onChange={(e) => setChoice(e.target.value)}>
        <option value="">Select…</option>
        {items.map((i) => <option key={i.id} value={i.id}>{i.name} ({(i.contentType ?? '').replace('_', ' ')})</option>)}
      </select>
      {!items.length && <p className="text-sm text-gray-500">The content library is empty.</p>}
    </Shell>
  );
}
