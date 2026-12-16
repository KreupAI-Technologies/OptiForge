import ExitsBoard from '@/components/hr/exits/ExitsBoard';

export default function HrOffboardingFnfLeavePage() {
  return (
    <ExitsBoard
      title="Leave encashment"
      subtitle="Encashable leave balance at basic / 26 per day, part of the full & final settlement."
      stages={["clearance", "settlement", "ready_to_exit"]}
      focus="settlement"
    />
  );
}
