import ExitsBoard from '@/components/hr/exits/ExitsBoard';

export default function HrOffboardingDocsPage() {
  return (
    <ExitsBoard
      title="Exit documents"
      subtitle="Relieving letter, experience and service certificates."
      stages={["clearance", "settlement", "ready_to_exit", "exited"]}
      focus="documents"
    />
  );
}
