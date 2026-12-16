import OnboardingBoard from '@/components/hr/onboarding/OnboardingBoard';

export default function HrOnboardingDocumentsPage() {
  return (
    <OnboardingBoard
      title="Document collection"
      subtitle="Record each joining document as received, then verify or reject it. The documents step completes when every mandatory one is verified."
      stages={["pre_joining"]}
      focus={["documents"]}
    />
  );
}
