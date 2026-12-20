'use client';

import EmployeeSelfService from '@/components/hr/EmployeeSelfService';

/**
 * The signed-in employee's own portal. Everything it reads and writes goes
 * through hr/me, so it works for every employee, not only HR users.
 */
export default function SelfServicePortal() {
  return <EmployeeSelfService />;
}
