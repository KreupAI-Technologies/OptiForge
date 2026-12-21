'use client';

import OnboardingBoard from './onboarding/OnboardingBoard';

/** Every open joiner with their staged onboarding checklist (hr/onboarding). */
export default function OnboardingWorkflow() {
  return (
    <OnboardingBoard
      title="Onboarding pipeline"
      subtitle="Joiners from offer acceptance to completion, with each stage's checklist."
      showSummary
      allowNew
    />
  );
}
