import { redirect } from 'next/navigation';

/** A status has one form; old links to the edit page open it. */
export default async function EditStatusPage({ params }: { params: Promise<{ id: string }> }) {
  redirect(`/crm/settings/statuses/configure/${(await params).id}`);
}
