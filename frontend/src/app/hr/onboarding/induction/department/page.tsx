import OnboardingBoard from '@/components/hr/onboarding/OnboardingBoard';

export default function HrOnboardingInductionDepartmentPage() {
  return (
    <OnboardingBoard
      title="Department induction"
      subtitle="Introduction to the team and the work."
      stages={["orientation"]}
      focus={["deptInduction"]}
    />
  );
}
