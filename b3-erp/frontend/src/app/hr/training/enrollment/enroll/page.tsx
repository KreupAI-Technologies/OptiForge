'use client';

import { TrainingDataPage } from '@/components/hr/training/TrainingDataPage';
import { EnrolForm, EnrolmentTable } from '@/components/hr/training/TrainingPanels';

export default function EnrollmentPage() {
  return (
    <TrainingDataPage title="Training Enrollment" subtitle="Enrol employees on open programs; requests wait for approval, a full batch puts them on the waitlist.">
      {({ programs, batches, enrollments, refresh }) => (
        <>
          <EnrolForm programs={programs} batches={batches} onDone={refresh} />
          <EnrolmentTable title="Awaiting approval" enrollments={enrollments.filter((e) => e.status === 'pending')} onChanged={refresh} />
        </>
      )}
    </TrainingDataPage>
  );
}
