import ExitsBoard from '@/components/hr/exits/ExitsBoard';

export default function HrOffboardingClearanceChecklistPage() {
  return (
    <ExitsBoard
      title="Clearance checklist"
      subtitle="Each department completes its items and signs off; clearance is complete when all five have."
      stages={["clearance", "settlement", "ready_to_exit"]}
      focus="clearance"
    />
  );
}
