import OnboardingBoard from '@/components/hr/onboarding/OnboardingBoard';

export default function HrOnboardingInductionHrPage() {
  return (
    <OnboardingBoard
      title="HR induction"
      subtitle="HR orientation for joiners who have completed the joining steps."
      stages={["orientation"]}
      focus={["hrInduction"]}
    />
  );
}
