import ExitsBoard from '@/components/hr/exits/ExitsBoard';

export default function HrOffboardingDocsExperiencePage() {
  return (
    <ExitsBoard
      title="Experience certificates"
      subtitle="Issued from the last working day."
      stages={["clearance", "settlement", "ready_to_exit", "exited"]}
      focus="documents"
    />
  );
}
