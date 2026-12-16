import ExitsBoard from '@/components/hr/exits/ExitsBoard';

export default function HrEmployeesSeparationsPage() {
  return (
    <ExitsBoard
      title="Separations"
      subtitle="Employee exits from resignation to the last day."
      showSummary
      allowNew
    />
  );
}
