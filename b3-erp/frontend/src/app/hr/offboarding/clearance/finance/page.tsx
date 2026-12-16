import ExitsBoard from '@/components/hr/exits/ExitsBoard';

export default function HrOffboardingClearanceFinancePage() {
  return (
    <ExitsBoard
      title="Finance clearance"
      subtitle="Advances, loans and expense claims settled."
      stages={["clearance"]}
      focus="clearance"
      department="Finance"
    />
  );
}
