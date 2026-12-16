import ExitsBoard from '@/components/hr/exits/ExitsBoard';

export default function HrOffboardingEarlyReleasePage() {
  return (
    <ExitsBoard
      title="Early release"
      subtitle="Request an earlier last day for an accepted resignation; another user approves or denies it. An approved early release waives the notice shortfall."
      stages={["early_release_requested", "clearance", "settlement"]}
    />
  );
}
