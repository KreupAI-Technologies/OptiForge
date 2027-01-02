'use client';

import { isClientPage, sessionFetch } from '@/lib/session';
import * as React from 'react';
import { createContext, useContext, useState, useEffect, useCallback, ReactNode } from 'react';
import { useRouter } from 'next/navigation';

export interface User {
    id: string;
    username: string;
    email: string;
    firstName: string;
    lastName: string;
    fullName: string;
    userType: string;
    companyId: string;         // required for multi-tenant API calls
    isSystemAdmin?: boolean;
    permissions?: string[];
    mustChangePassword?: boolean;  // set for the initial admin until changed
}

interface AuthContextType {
    user: User | null;
    isAuthenticated: boolean;
    isLoading: boolean;
    login: (userData: User) => void;
    logout: () => void;
    refreshUser: () => Promise<void>;
    hasPermission: (permission: string) => boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001/api/v1';

// DEMO MODE: when enabled (baked into the deployed image), auth is bypassed —
// the app treats the visitor as a system admin and never calls the auth API.
// Off by default so local dev keeps the real login flow. See middleware.ts.
const DEMO_MODE = process.env.NEXT_PUBLIC_DEMO_MODE === 'true';
const DEMO_USER: User = {
    // Same as DEMO_ADMIN_ID in the backend; user ids go into uuid columns.
    id: 'b3000000-0000-4000-8000-0000000000ad',
    username: 'admin',
    email: 'admin@manufacturingos.com',
    firstName: 'Demo',
    lastName: 'Admin',
    fullName: 'Demo Admin',
    userType: 'admin',
    companyId: 'b3000000-0000-4000-8000-000000000001', // B3 MACBIS (core_companies)
    isSystemAdmin: true,
    permissions: ['*'],
};

export const AuthProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
    const [user, setUser] = useState<User | null>(DEMO_MODE ? DEMO_USER : null);
    const [isLoading, setIsLoading] = useState(!DEMO_MODE);
    const router = useRouter();

    const logout = useCallback(async () => {
        if (DEMO_MODE) {
            // No real session to end in demo — stay signed in as the demo admin.
            router.push('/dashboard');
            return;
        }
        try {
            await fetch(`${API_URL}/auth/logout`, { method: 'POST', credentials: 'include' });
        } catch {
            // best-effort
        }
        localStorage.removeItem('user');
        setUser(null);
        router.push('/login');
    }, [router]);

    const refreshUser = useCallback(async () => {
        if (DEMO_MODE) return; // no auth API in demo mode
        try {
            const response = await sessionFetch(`${API_URL}/auth/profile`, { credentials: 'include' });
            if (response.ok) {
                const latestUser: User = await response.json();
                setUser(latestUser);
                localStorage.setItem('user', JSON.stringify(latestUser));
            } else if (response.status === 401) {
                await logout();
            }
        } catch {
            // network error — keep current user state
        }
    }, [logout]);

    useEffect(() => {
        if (DEMO_MODE) {
            // Seed localStorage so service clients that read the cached user
            // (e.g. companyId for API calls) work without a real login.
            localStorage.setItem('user', JSON.stringify(DEMO_USER));
            setIsLoading(false);
            return;
        }
        if (isClientPage(window.location.pathname)) {
            setIsLoading(false);
            return;
        }
        const initAuth = async () => {
            const saved = localStorage.getItem('user');
            if (saved) {
                try {
                    setUser(JSON.parse(saved));
                    await refreshUser();  // sync with server on every app load
                } catch {
                    // malformed localStorage data
                }
            } else {
                // Signed in without this page's login form (single sign-on
                // redirect): the session cookie is there, the cached user isn't.
                try {
                    const response = await sessionFetch(`${API_URL}/auth/profile`, { credentials: 'include' });
                    if (response.ok) {
                        const latestUser: User = await response.json();
                        setUser(latestUser);
                        localStorage.setItem('user', JSON.stringify(latestUser));
                    }
                } catch {
                    // not signed in
                }
            }
            setIsLoading(false);
        };
        initAuth();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const login = (userData: User) => {
        // Only the (non-secret) user profile is cached for fast reloads. The auth
        // tokens live exclusively in HttpOnly cookies set by the backend — never
        // in localStorage, so they are not reachable by injected scripts.
        localStorage.setItem('user', JSON.stringify(userData));
        setUser(userData);
        router.push(userData.mustChangePassword ? '/change-password' : '/dashboard');
    };

    const hasPermission = (permission: string): boolean => {
        if (!user) return false;
        if (user.isSystemAdmin || user.permissions?.includes('SUPER_ADMIN') || user.permissions?.includes('*')) return true;
        const granted = user.permissions ?? [];
        if (granted.includes(permission)) return true;
        // Wildcards, as on the server: HR_* covers HR_CONFIDENTIAL_VIEW.
        const parts = permission.split('_');
        for (let i = 1; i < parts.length; i++) {
            if (granted.includes(`${parts.slice(0, i).join('_')}_*`)) return true;
        }
        return false;
    };

    return (
        <AuthContext.Provider value={{ user, isAuthenticated: !!user, isLoading, login, logout, refreshUser, hasPermission }}>
            {children}
        </AuthContext.Provider>
    );
};

export const useAuth = () => {
    const context = useContext(AuthContext);
    if (context === undefined) {
        throw new Error('useAuth must be used within an AuthProvider');
    }
    return context;
};
