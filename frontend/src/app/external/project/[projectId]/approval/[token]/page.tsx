import { redirect } from 'next/navigation';

/** Older address of the client approval page. */
export default async function OldClientApprovalLink({
  params,
}: {
  params: Promise<{ projectId: string; token: string }>;
}) {
  const { token } = await params;
  redirect(`/public/approval/${encodeURIComponent(token)}`);
}
