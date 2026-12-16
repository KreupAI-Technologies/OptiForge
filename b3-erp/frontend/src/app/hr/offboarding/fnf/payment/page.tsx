import ExitsBoard from '@/components/hr/exits/ExitsBoard';

export default function HrOffboardingFnfPaymentPage() {
  return (
    <ExitsBoard
      title="Final payment"
      subtitle="Approved settlements are paid once clearance is complete; then the exit can be closed."
      stages={["settlement", "ready_to_exit"]}
      focus="settlement"
    />
  );
}
