import OnboardingBoard from '@/components/hr/onboarding/OnboardingBoard';

export default function HrOnboardingPage() {
  return (
    <OnboardingBoard
      title="Onboarding"
      subtitle="New joiners from offer to orientation. Hiring a candidate starts their onboarding."
      showSummary
      allowNew
    />
  );
}
