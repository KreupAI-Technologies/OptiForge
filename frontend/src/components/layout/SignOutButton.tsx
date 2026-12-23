'use client';

import { LogOut } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';

/** Ends the session on the server and returns to the sign-in page. */
export default function SignOutButton() {
  const { logout } = useAuth();
  // The demo has no session to end.
  if (process.env.NEXT_PUBLIC_DEMO_MODE === 'true') return null;
  return (
    <button
      type="button"
      onClick={logout}
      title="Sign out"
      aria-label="Sign out"
      className="inline-flex h-8 w-8 flex-shrink-0 items-center justify-center rounded text-gray-600 hover:bg-gray-100 hover:text-gray-900"
    >
      <LogOut className="h-[18px] w-[18px]" />
    </button>
  );
}
