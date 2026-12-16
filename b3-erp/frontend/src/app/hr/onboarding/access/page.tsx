import OnboardingBoard from '@/components/hr/onboarding/OnboardingBoard';

export default function HrOnboardingAccessPage() {
  return (
    <OnboardingBoard
      title="System access"
      subtitle="Email and ERP access for joiners who have reported."
      stages={["joining"]}
      focus={["access"]}
    />
  );
}
