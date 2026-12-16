import ExitsBoard from '@/components/hr/exits/ExitsBoard';

export default function HrOffboardingDocsRelievingPage() {
  return (
    <ExitsBoard
      title="Relieving letters"
      subtitle="Issued once clearance is complete and the settlement is paid."
      stages={["ready_to_exit", "exited"]}
      focus="documents"
    />
  );
}
