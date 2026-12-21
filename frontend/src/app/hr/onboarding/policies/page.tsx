import OnboardingBoard from '@/components/hr/onboarding/OnboardingBoard';

export default function HrOnboardingPoliciesPage() {
  return (
    <OnboardingBoard
      title="Policy acknowledgment"
      subtitle="The joiner acknowledges the company policies; the last orientation step."
      stages={["orientation"]}
      focus={["policies"]}
    />
  );
}
