import OnboardingBoard from '@/components/hr/onboarding/OnboardingBoard';

export default function HrOnboardingTrainingPage() {
  return (
    <OnboardingBoard
      title="Initial training"
      subtitle="Schedule the joiner's first training."
      stages={["orientation"]}
      focus={["training"]}
    />
  );
}
