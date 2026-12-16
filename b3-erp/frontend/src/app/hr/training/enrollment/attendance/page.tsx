'use client';

import { TrainingDataPage } from '@/components/hr/training/TrainingDataPage';
import { EnrolmentTable } from '@/components/hr/training/TrainingPanels';

export default function AttendancePage() {
  return (
    <TrainingDataPage title="Training Attendance" subtitle="Record each session for approved participants and complete them with their score.">
      {({ enrollments, refresh }) => (
        <EnrolmentTable title="Participants" enrollments={enrollments.filter((e) => ['approved', 'in_progress'].includes(e.status))} onChanged={refresh} />
      )}
    </TrainingDataPage>
  );
}
