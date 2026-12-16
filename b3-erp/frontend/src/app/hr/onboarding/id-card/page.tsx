import OnboardingBoard from '@/components/hr/onboarding/OnboardingBoard';

export default function HrOnboardingIdCardPage() {
  return (
    <OnboardingBoard
      title="ID card"
      subtitle="Issue the joiner's ID card after the joining day."
      stages={["joining"]}
      focus={["idCard"]}
    />
  );
}
