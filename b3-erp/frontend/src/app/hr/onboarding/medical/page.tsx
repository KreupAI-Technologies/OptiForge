import OnboardingBoard from '@/components/hr/onboarding/OnboardingBoard';

export default function HrOnboardingMedicalPage() {
  return (
    <OnboardingBoard
      title="Medical checkup"
      subtitle="Record the pre-employment medical outcome; unfit puts onboarding on hold."
      stages={["pre_joining"]}
      focus={["medical"]}
    />
  );
}
