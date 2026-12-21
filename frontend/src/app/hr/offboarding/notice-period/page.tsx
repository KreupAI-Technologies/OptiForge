import ExitsBoard from '@/components/hr/exits/ExitsBoard';

export default function HrOffboardingNoticePeriodPage() {
  return (
    <ExitsBoard
      title="Notice period"
      subtitle="Employees serving notice, with days to their last working day and any shortfall."
      stages={["early_release_requested", "clearance", "settlement", "ready_to_exit"]}
    />
  );
}
