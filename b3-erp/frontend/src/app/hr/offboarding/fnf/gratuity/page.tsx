import ExitsBoard from '@/components/hr/exits/ExitsBoard';

export default function HrOffboardingFnfGratuityPage() {
  return (
    <ExitsBoard
      title="Gratuity"
      subtitle="Basic x 15/26 x completed years, from five years of service, capped at 20 lakh."
      stages={["clearance", "settlement", "ready_to_exit"]}
      focus="settlement"
    />
  );
}
