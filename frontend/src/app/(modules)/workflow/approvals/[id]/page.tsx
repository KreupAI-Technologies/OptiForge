import ApprovalPage from '@/components/workflow/inbox/ApprovalPage';

/** One approval on a page of its own; `id` is its id or the number of its record. */
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <ApprovalPage reference={decodeURIComponent(id)} />;
}
