import ExitsBoard from '@/components/hr/exits/ExitsBoard';

export default function HrOffboardingFnfPage() {
  return (
    <ExitsBoard
      title="Full & final settlement"
      subtitle="Calculated from pay, encashable leave, gratuity, notice shortfall and recoveries; approved by another user and paid once clearance is complete."
      stages={["clearance", "settlement", "ready_to_exit"]}
      focus="settlement"
    />
  );
}
