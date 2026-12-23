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
      className="p-2 flex-shrink-0 text-gray-600 hover:bg-gray-50 rounded-xl transition-colors"
    >
      <LogOut className="h-5 w-5" />
    </button>
  );
}
