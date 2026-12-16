import OnboardingBoard from '@/components/hr/onboarding/OnboardingBoard';

export default function HrOnboardingVerificationPage() {
  return (
    <OnboardingBoard
      title="Background verification"
      subtitle="Record the background check outcome; a discrepancy puts onboarding on hold."
      stages={["pre_joining"]}
      focus={["bgv"]}
    />
  );
}
