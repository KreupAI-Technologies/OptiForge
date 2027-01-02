/**
 * What a client does from a link, without an account: answer a drawing and
 * sign the handover. Plain fetch on purpose: there is no session to renew.
 */
const BASE = `${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001/api/v1'}/api/public-approvals`;

export interface DrawingApproval {
  reference: string;
  company: string;
  projectName: string | null;
  fileName: string | null;
  category: string | null;
  version: number | null;
  hasFile: boolean;
  sentAt: string;
  expiresAt: string | null;
  expired: boolean;
  status: 'SENT' | 'VIEWED' | 'APPROVED' | 'REJECTED';
  answeredBy: string | null;
  answeredAt: string | null;
  comments: string | null;
}

export interface HandoverApproval {
  reference: string;
  company: string;
  projectName: string | null;
  status: 'pending' | 'signed' | 'archived';
  createdAt: string;
  signedAt: string | null;
  signedBy: string | null;
  checks: { label: string; open: number }[];
}

async function call<T>(path: string, body?: unknown): Promise<T> {
  const response = await fetch(`${BASE}/${path}`, {
    ...(body
      ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }
      : {}),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    const said = Array.isArray(data?.message) ? data.message.join('. ') : data?.message;
    throw new Error(said || 'This could not be opened. Please try again.');
  }
  return data as T;
}

export const clientApprovalService = {
  drawing: (token: string) => call<DrawingApproval>(encodeURIComponent(token)),
  fileUrl: (token: string) => `${BASE}/${encodeURIComponent(token)}/file`,
  answer: (
    token: string,
    body: { status: 'APPROVED' | 'REJECTED'; signatory: string; title?: string; comments?: string; signatureData?: string },
  ) => call<{ status: string; answeredBy: string }>(`${encodeURIComponent(token)}/answer`, body),
  handover: (id: string) => call<HandoverApproval>(`handover/${encodeURIComponent(id)}`),
  signHandover: (id: string, body: { signatory: string; title: string; signatureData?: string }) =>
    call<{ status: string; signedAt: string }>(`handover/${encodeURIComponent(id)}/sign`, body),
};
