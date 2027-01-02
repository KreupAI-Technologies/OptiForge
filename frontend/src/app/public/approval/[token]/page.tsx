'use client';

import { useCallback, useEffect, useState } from 'react';
import { useParams, useSearchParams } from 'next/navigation';
import { CheckCircle2, Download, FileText, MessageSquare } from 'lucide-react';
import { Button, buttonVariants } from '@/components/ui/button';
import { SignatureCanvas } from '@/components/ui/SignatureCanvas';
import { dateText } from '@/lib/date-text';
import {
  clientApprovalService,
  type DrawingApproval,
  type HandoverApproval,
} from '@/services/client-approval.service';

const field = 'h-9 w-full rounded border border-gray-300 bg-white px-2 text-sm';
const messageOf = (e: unknown) => (e instanceof Error ? e.message : 'This did not work. Please try again.');

/** What a client sees after opening the link in an approval mail; no account needed. */
export default function ClientApprovalPage() {
  const { token } = useParams() as { token: string };
  const handover = useSearchParams().get('type') === 'handover';

  const [drawing, setDrawing] = useState<DrawingApproval | null>(null);
  const [certificate, setCertificate] = useState<HandoverApproval | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [name, setName] = useState('');
  const [title, setTitle] = useState('');
  const [comments, setComments] = useState('');
  const [signature, setSignature] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      if (handover) setCertificate(await clientApprovalService.handover(token));
      else setDrawing(await clientApprovalService.drawing(token));
      setLoadError('');
    } catch (e) {
      setLoadError(messageOf(e));
    } finally {
      setLoading(false);
    }
  }, [token, handover]);

  useEffect(() => {
    void load();
  }, [load]);

  const send = async (status: 'APPROVED' | 'REJECTED') => {
    if (!name.trim()) return setError('Enter your name.');
    if (handover && !title.trim()) return setError('Enter your position.');
    if (status === 'APPROVED' && !signature) return setError('Draw your signature and press Confirm.');
    if (status === 'REJECTED' && !comments.trim()) return setError('Write what should change.');
    setSending(true);
    setError('');
    try {
      const signatureData = signature || undefined;
      if (handover) await clientApprovalService.signHandover(token, { signatory: name, title, signatureData });
      else await clientApprovalService.answer(token, { status, signatory: name, title, comments, signatureData });
      await load();
    } catch (e) {
      setError(messageOf(e));
    } finally {
      setSending(false);
    }
  };

  const data = handover ? certificate : drawing;
  if (loading || !data) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-gray-50 p-4 text-sm text-gray-600">
        {loading ? 'Loading...' : loadError}
      </main>
    );
  }

  const signed = handover ? certificate!.status !== 'pending' : drawing!.status === 'APPROVED';
  const changesAsked = !handover && drawing!.status === 'REJECTED';
  const expired = !handover && drawing!.expired;
  const facts: [string, string][] = [
    ['Project', data.projectName || '—'],
    ['Reference', data.reference],
    ...(drawing
      ? ([
          ['Type', [drawing.category, drawing.version && `version ${drawing.version}`].filter(Boolean).join(', ') || '—'],
          ['Sent', dateText(drawing.sentAt)],
          ['Answer by', dateText(drawing.expiresAt)],
        ] as [string, string][])
      : ([['Prepared', dateText(certificate!.createdAt)]] as [string, string][])),
  ];

  return (
    <main className="min-h-screen bg-gray-50 p-4 sm:py-10">
      <div className="mx-auto max-w-2xl space-y-4">
        <div>
          <p className="text-sm text-gray-600">{data.company}</p>
          <h1 className="text-xl font-semibold text-gray-900">
            {handover ? 'Project handover certificate' : 'Drawing for your approval'}
          </h1>
        </div>

        <section className="space-y-3 rounded-lg border border-gray-200 bg-white p-4">
          {drawing && (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="flex items-center gap-2 text-sm font-semibold text-gray-900">
                <FileText className="h-4 w-4 text-gray-400" />
                {drawing.fileName || 'The drawing was removed'}
              </p>
              {drawing.hasFile && !expired ? (
                <a href={clientApprovalService.fileUrl(token)} className={buttonVariants({ variant: 'outline' })}>
                  <Download /> Download
                </a>
              ) : (
                <span className="text-xs text-gray-500">File not available online</span>
              )}
            </div>
          )}
          <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-3">
            {facts.map(([label, value]) => (
              <div key={label}>
                <dt className="text-xs text-gray-500">{label}</dt>
                <dd className="text-gray-900">{value}</dd>
              </div>
            ))}
          </dl>
          {certificate && (
            <ul className="space-y-1 border-t border-gray-100 pt-3 text-sm text-gray-700">
              {certificate.checks.map((c) => (
                <li key={c.label} className="flex justify-between">
                  <span>{c.label}</span>
                  <span className={c.open ? 'text-amber-700' : 'text-gray-500'}>{c.open || 'None'}</span>
                </li>
              ))}
            </ul>
          )}
        </section>

        {signed || changesAsked ? (
          <section className="rounded-lg border border-gray-200 bg-white p-4 text-sm text-gray-700">
            <p className="flex items-center gap-2 font-semibold text-gray-900">
              {signed ? <CheckCircle2 className="h-4 w-4 text-green-600" /> : <MessageSquare className="h-4 w-4 text-amber-600" />}
              {handover ? 'Signed' : signed ? 'Approved' : 'Changes requested'}
              {' by '}
              {(handover ? certificate!.signedBy : drawing!.answeredBy) || 'the client'}
              {', '}
              {dateText(handover ? certificate!.signedAt : drawing!.answeredAt)}
            </p>
            {drawing?.comments && <p className="mt-2 whitespace-pre-line">{drawing.comments}</p>}
            <p className="mt-2 text-gray-500">You can close this page.</p>
          </section>
        ) : expired ? (
          <section className="rounded-lg border border-gray-200 bg-white p-4 text-sm text-gray-700">
            This link expired on {dateText(drawing!.expiresAt)}. Ask {data.company} for a new one.
          </section>
        ) : (
          <section className="space-y-3 rounded-lg border border-gray-200 bg-white p-4">
            <p className="text-sm text-gray-700">
              {handover
                ? 'By signing you accept the installation as complete.'
                : 'Approve the drawing so production can start, or say what should change.'}
            </p>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="space-y-1 text-xs text-gray-600">
                Your name
                <input className={field} value={name} maxLength={120} onChange={(e) => setName(e.target.value)} />
              </label>
              <label className="space-y-1 text-xs text-gray-600">
                {handover ? 'Position' : 'Position (optional)'}
                <input className={field} value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} />
              </label>
            </div>
            {!handover && (
              <label className="block space-y-1 text-xs text-gray-600">
                Comments
                <textarea
                  className="w-full rounded border border-gray-300 bg-white p-2 text-sm"
                  rows={3}
                  maxLength={4000}
                  value={comments}
                  onChange={(e) => setComments(e.target.value)}
                />
              </label>
            )}
            <div className="space-y-1 text-xs text-gray-600">
              Signature
              <SignatureCanvas onSave={setSignature} onClear={() => setSignature('')} />
            </div>
            {error && (
              <p role="alert" className="text-sm text-red-600">
                {error}
              </p>
            )}
            <div className="flex flex-wrap justify-end gap-2">
              {!handover && (
                <Button variant="outline" disabled={sending} onClick={() => void send('REJECTED')}>
                  Ask for changes
                </Button>
              )}
              <Button disabled={sending} onClick={() => void send('APPROVED')}>
                {sending ? 'Sending...' : handover ? 'Sign the handover' : 'Approve'}
              </Button>
            </div>
          </section>
        )}
      </div>
    </main>
  );
}
