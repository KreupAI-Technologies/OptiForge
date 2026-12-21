import OnboardingBoard from '@/components/hr/onboarding/OnboardingBoard';

export default function HrOnboardingWelcomeKitPage() {
  return (
    <OnboardingBoard
      title="Welcome kit"
      subtitle="Hand over the welcome kit on the joining day."
      stages={["joining"]}
      focus={["welcomeKit"]}
    />
  );
}
