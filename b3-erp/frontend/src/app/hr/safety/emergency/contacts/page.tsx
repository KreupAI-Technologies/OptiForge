'use client';

import EmergencyBoard from '@/components/hr/safety/EmergencyBoard';

export default function EmergencyContactsPage() {
  return (
    <EmergencyBoard
      view="contacts"
      title="Emergency Contacts Registry"
      subtitle="Internal responders and external emergency services, with click-to-call numbers"
    />
  );
}
