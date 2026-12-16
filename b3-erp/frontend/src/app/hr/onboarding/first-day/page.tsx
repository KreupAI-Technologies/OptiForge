import OnboardingBoard from '@/components/hr/onboarding/OnboardingBoard';

export default function HrOnboardingFirstDayPage() {
  return (
    <OnboardingBoard
      title="First day setup"
      subtitle="Record the joining day, then the workstation, laptop and buddy."
      stages={["joining"]}
      focus={["firstDay"]}
    />
  );
}
