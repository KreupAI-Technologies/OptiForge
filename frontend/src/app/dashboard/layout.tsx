'use client';

import DashboardLayout from '@/components/DashboardLayout';
import { NotificationProvider } from '@/context/NotificationContext';

export default function OverviewLayout({ children }: { children: React.ReactNode }) {
  return (
    <NotificationProvider>
      <DashboardLayout>{children}</DashboardLayout>
    </NotificationProvider>
  );
}
