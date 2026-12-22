'use client';

import { useState } from 'react';
import { useAuth } from '@/context/AuthContext';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001/api/v1';

/**
 * Forced password change. The backend blocks every other API route for a user
 * flagged mustChangePassword (for example the initial admin) until this
 * succeeds.
 */
export default function ChangePasswordPage() {
    const { user, login, logout } = useAuth();
    const [currentPassword, setCurrentPassword] = useState('');
    const [newPassword, setNewPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [error, setError] = useState('');
    const [saving, setSaving] = useState(false);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setError('');
        if (!user) {
            setError('Your session has expired. Please sign in again.');
            return;
        }
        if (newPassword !== confirmPassword) {
            setError('The new passwords do not match.');
            return;
        }
        setSaving(true);
        try {
            const res = await fetch(`${API_URL}/it-admin/users/${user.id}/change-password`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'include',
                body: JSON.stringify({ currentPassword, newPassword, confirmPassword }),
            });
            if (!res.ok) {
                const body = await res.json().catch(() => ({}));
                const message = Array.isArray(body.message) ? (body.message ?? []).join(' ') : body.message;
                throw new Error(message || 'Could not change the password.');
            }
            // Re-issue the session cookies so the token no longer carries the
            // must-change flag, then continue into the app.
            const refreshed = await fetch(`${API_URL}/auth/refresh`, { method: 'POST', credentials: 'include' });
            if (!refreshed.ok) {
                await logout();
                return;
            }
            const data = await refreshed.json();
            login(data.user);
        } catch (err: any) {
            setError(err.message);
        } finally {
            setSaving(false);
        }
    };

    const inputClass =
        'appearance-none relative block w-full px-3 py-2 border border-gray-300 placeholder-gray-500 text-gray-900 rounded-md focus:outline-none focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm';

    return (
        <div className="min-h-screen flex items-center justify-center bg-gray-50 py-12 px-3">
            <div className="max-w-md w-full space-y-6">
                <div>
                    <h2 className="mt-6 text-center text-3xl font-extrabold text-gray-900">Change your password</h2>
                    <p className="mt-2 text-center text-sm text-gray-600">
                        You need to set a new password before continuing. Use at least 8 characters with upper and
                        lower case letters, a number and a symbol.
                    </p>
                </div>
                <form className="space-y-3" onSubmit={handleSubmit}>
                    <input
                        type="password"
                        name="currentPassword"
                        autoComplete="current-password"
                        required
                        className={inputClass}
                        placeholder="Current password"
                        value={currentPassword}
                        onChange={(e) => setCurrentPassword(e.target.value)}
                    />
                    <input
                        type="password"
                        name="newPassword"
                        autoComplete="new-password"
                        required
                        className={inputClass}
                        placeholder="New password"
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                    />
                    <input
                        type="password"
                        name="confirmPassword"
                        autoComplete="new-password"
                        required
                        className={inputClass}
                        placeholder="Confirm new password"
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                    />
                    {error && <div className="text-red-500 text-sm text-center">{error}</div>}
                    <button
                        type="submit"
                        disabled={saving}
                        className="w-full flex justify-center py-2 px-4 border border-transparent text-sm font-medium rounded-md text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500"
                    >
                        {saving ? 'Saving…' : 'Change password'}
                    </button>
                </form>
            </div>
        </div>
    );
}
