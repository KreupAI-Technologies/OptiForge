import ExitsBoard from '@/components/hr/exits/ExitsBoard';

export default function HrOffboardingClearanceItPage() {
  return (
    <ExitsBoard
      title="IT clearance"
      subtitle="Devices returned and access revoked. IT signs off once every asset is accounted for."
      stages={["clearance"]}
      focus="clearance"
      department="IT"
    />
  );
}
