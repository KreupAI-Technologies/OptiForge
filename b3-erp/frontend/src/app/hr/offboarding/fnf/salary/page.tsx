import ExitsBoard from '@/components/hr/exits/ExitsBoard';

export default function HrOffboardingFnfSalaryPage() {
  return (
    <ExitsBoard
      title="Final salary"
      subtitle="Salary for the days worked in the last month, part of the full & final settlement."
      stages={["clearance", "settlement", "ready_to_exit"]}
      focus="settlement"
    />
  );
}
