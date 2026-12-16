import ExitsBoard from '@/components/hr/exits/ExitsBoard';

export default function HrOffboardingAcceptancePage() {
  return (
    <ExitsBoard
      title="Resignation acceptance"
      subtitle="Resignations waiting for a decision. Accepting fixes the last working day and starts clearance; the employee cannot accept their own."
      stages={["submitted"]}
    />
  );
}
