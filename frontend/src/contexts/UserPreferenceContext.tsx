"use client";

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { usePathname } from "next/navigation";
import { applyPalette, isPaletteId, type PaletteId } from "@/lib/palette";
import { ItAdminService } from "@/services/it-admin.service";

export type Density = "compact" | "comfortable";

export interface Appearance {
    /** null until the user picks one: then the company colour or the default applies. */
    palette: PaletteId | null;
    density: Density;
    sidebarCollapsed: boolean;
}

interface UserPreferenceContextType {
    preferences: Appearance;
    /** The palette on screen now, after the fallbacks. */
    activePalette: PaletteId;
    companyColor: string | null;
    setCompanyColor: (hex: string | null) => void;
    /** Applies at once and saves to the user's account. Rejects if saving fails. */
    updateAppearance: (change: Partial<Appearance>) => Promise<void>;
}

export const APPEARANCE_KEY = "preferences.appearance";
/** Also read by the inline script in app/layout.tsx, before the first paint. */
export const APPEARANCE_STORAGE_KEY = "optiforge-appearance";

const DEFAULTS: Appearance = { palette: null, density: "compact", sidebarCollapsed: false };

function parse(value: unknown): Partial<Appearance> {
    if (!value || typeof value !== "object") return {};
    const v = value as Record<string, unknown>;
    const out: Partial<Appearance> = {};
    if (isPaletteId(v.palette)) out.palette = v.palette;
    if (v.density === "compact" || v.density === "comfortable") out.density = v.density;
    if (typeof v.sidebarCollapsed === "boolean") out.sidebarCollapsed = v.sidebarCollapsed;
    return out;
}

const UserPreferenceContext = createContext<UserPreferenceContextType | undefined>(undefined);

export function UserPreferenceProvider({ children }: { children: React.ReactNode }) {
    const [preferences, setPreferences] = useState<Appearance>(DEFAULTS);
    const [companyColor, setCompanyColor] = useState<string | null>(null);
    const [activePalette, setActivePalette] = useState<PaletteId>("sapphire");
    const [ready, setReady] = useState(false);

    // This device's copy first (no flash), then the account's.
    useEffect(() => {
        try {
            const saved = localStorage.getItem(APPEARANCE_STORAGE_KEY);
            if (saved) setPreferences((p) => ({ ...p, ...parse(JSON.parse(saved)) }));
        } catch {
            // unreadable copy: the account's copy or the defaults apply
        }
        setReady(true);
    }, []);

    // This provider outlives sign-in, so the account's copy is read again on leaving the login page.
    // It replaces what an earlier user of this device had picked.
    const signedOut = usePathname() === "/login";
    useEffect(() => {
        if (signedOut) return;
        ItAdminService.getMySetting(APPEARANCE_KEY)
            .then((res) => setPreferences({ ...DEFAULTS, ...parse(res?.value) }))
            .catch(() => {
                // signed out or no company picked: this device's copy stands
            });
    }, [signedOut]);

    useEffect(() => {
        if (!ready) return;
        setActivePalette(applyPalette(preferences.palette, companyColor));
        document.documentElement.dataset.density = preferences.density;
        try {
            localStorage.setItem(APPEARANCE_STORAGE_KEY, JSON.stringify(preferences));
        } catch {
            // storage full or blocked: the account's copy still works
        }
    }, [preferences, companyColor, ready]);

    const updateAppearance = useCallback(
        async (change: Partial<Appearance>) => {
            const next = { ...preferences, ...change };
            setPreferences(next);
            await ItAdminService.setMySetting(APPEARANCE_KEY, next);
        },
        [preferences],
    );

    const value = useMemo(
        () => ({ preferences, activePalette, companyColor, setCompanyColor, updateAppearance }),
        [preferences, activePalette, companyColor, updateAppearance],
    );

    return <UserPreferenceContext.Provider value={value}>{children}</UserPreferenceContext.Provider>;
}

export function useUserPreference() {
    const context = useContext(UserPreferenceContext);
    if (context === undefined) {
        throw new Error("useUserPreference must be used within a UserPreferenceProvider");
    }
    return context;
}

/** For components that can also render outside the provider (tests, previews). */
export function useUserPreferenceOptional() {
    return useContext(UserPreferenceContext);
}
