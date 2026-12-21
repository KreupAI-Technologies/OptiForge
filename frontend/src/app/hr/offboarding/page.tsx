import ExitsBoard from '@/components/hr/exits/ExitsBoard';

export default function HrOffboardingPage() {
  return (
    <ExitsBoard
      title="Offboarding"
      subtitle="Every exit from resignation to the last day: acceptance, clearance, exit interview, full & final and documents."
      showSummary
      allowNew
    />
  );
}
