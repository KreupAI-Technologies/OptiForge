import ExitsBoard from '@/components/hr/exits/ExitsBoard';

export default function HrOffboardingClearanceAssetsPage() {
  return (
    <ExitsBoard
      title="Asset return"
      subtitle="List the assets the employee holds and record each as returned, damaged or missing, with the amount to recover."
      stages={["clearance"]}
      focus="clearance"
      department="IT"
    />
  );
}
