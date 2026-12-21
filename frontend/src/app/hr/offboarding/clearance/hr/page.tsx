import ExitsBoard from '@/components/hr/exits/ExitsBoard';

export default function HrOffboardingClearanceHrPage() {
  return (
    <ExitsBoard
      title="HR clearance"
      subtitle="ID cards returned and personnel file closed."
      stages={["clearance"]}
      focus="clearance"
      department="HR"
    />
  );
}
