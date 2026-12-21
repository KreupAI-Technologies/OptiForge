import ExitsBoard from '@/components/hr/exits/ExitsBoard';

export default function HrOffboardingExitInterviewPage() {
  return (
    <ExitsBoard
      title="Exit interviews"
      subtitle="Schedule the exit interview and record the employee's responses."
      stages={["clearance", "settlement", "ready_to_exit", "exited"]}
      focus="interview"
    />
  );
}
