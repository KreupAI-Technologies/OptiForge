import OnboardingBoard from '@/components/hr/onboarding/OnboardingBoard';

export default function HrOnboardingChecklistPage() {
  return (
    <OnboardingBoard
      title="Onboarding checklist"
      subtitle="Every joiner's staged checklist."
      allowNew
    />
  );
}
