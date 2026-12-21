import ExitsBoard from '@/components/hr/exits/ExitsBoard';

export default function HrOffboardingDocsServicePage() {
  return (
    <ExitsBoard
      title="Service certificates"
      subtitle="Issued from the last working day."
      stages={["clearance", "settlement", "ready_to_exit", "exited"]}
      focus="documents"
    />
  );
}
