'use client';

import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { useAuth } from '@/context/AuthContext';

type Step =
    | { kind: 'password' }
    | { kind: 'sso' }
    | { kind: 'code'; mfaToken: string }
    | { kind: 'enrol'; mfaToken: string }
    | { kind: 'scan'; secret: string; otpauthUrl: string; setupToken: string }
    | { kind: 'recovery'; codes: string[]; user: any };

const inputClass =
    'appearance-none relative block w-full px-3 py-2 border border-gray-300 placeholder-gray-500 text-gray-900 rounded-md focus:outline-none focus:ring-indigo-500 focus:border-indigo-500 focus:z-10 sm:text-sm';
const buttonClass =
    'group relative w-full flex justify-center py-2 px-4 border border-transparent text-sm font-medium rounded-md text-white bg-indigo-600 hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500 disabled:opacity-50';

export default function LoginPage() {
    const [username, setUsername] = useState('');
    const [password, setPassword] = useState('');
    const [code, setCode] = useState('');
    const [error, setError] = useState('');
    const [busy, setBusy] = useState(false);
    const [step, setStep] = useState<Step>({ kind: 'password' });
    const [qr, setQr] = useState('');
    const [ssoEmail, setSsoEmail] = useState('');
    const { login } = useAuth();

    // Single sign-on comes back here with ?sso_error=... when it fails.
    useEffect(() => {
        const params = new URLSearchParams(window.location.search);
        const ssoError = params.get('sso_error');
        if (ssoError) {
            setStep({ kind: 'sso' });
            setError(ssoError);
        }
    }, []);

    // Hit the same backend the rest of the app uses (NEXT_PUBLIC_API_URL), so
    // the HttpOnly auth cookies it sets are the ones every later request relies
    // on. `credentials: 'include'` lets the browser store the Set-Cookie.
    const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001/api/v1';

    const post = async (path: string, body: unknown) => {
        const response = await fetch(`${apiUrl}${path}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'include',
            body: JSON.stringify(body),
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) {
            const message = Array.isArray(data?.message) ? data.message[0] : data?.message;
            throw new Error(message || 'Request failed');
        }
        return data;
    };

    useEffect(() => {
        if (step.kind === 'scan') {
            QRCode.toDataURL(step.otpauthUrl, { margin: 1, width: 200 })
                .then(setQr)
                .catch(() => setQr(''));
        }
    }, [step]);

    /** Full-page navigation: the API redirects to the company's identity provider. */
    const startSso = (e: React.FormEvent) => {
        e.preventDefault();
        const params = new URLSearchParams(window.location.search);
        const next = params.get('callbackUrl') || '/dashboard';
        const query = new URLSearchParams({ email: ssoEmail.trim(), next });
        window.location.assign(`${apiUrl}/auth/sso/start?${query.toString()}`);
    };

    const run = (fn: () => Promise<void>) => async (e: React.FormEvent) => {
        e.preventDefault();
        setError('');
        setBusy(true);
        try {
            await fn();
        } catch (err: any) {
            if (/expired/i.test(err.message ?? '') && step.kind !== 'password') {
                // The sign-in or enrolment token ran out (10 minutes): start
                // over from the password, which issues a fresh one.
                setStep({ kind: 'password' });
                setCode('');
                setError('That took too long and the sign-in step expired. Please sign in again.');
            } else {
                setError(err.message);
            }
        } finally {
            setBusy(false);
        }
    };

    const submitPassword = run(async () => {
        let data: any;
        try {
            data = await post('/auth/login', { username, password });
        } catch {
            throw new Error('Invalid username or password. After 5 failed attempts the account is locked for 15 minutes.');
        }
        if (data.mfaRequired) {
            setCode('');
            setStep({ kind: 'code', mfaToken: data.mfaToken });
        } else if (data.mfaSetupRequired) {
            setStep({ kind: 'enrol', mfaToken: data.mfaToken });
        } else {
            // Tokens are in HttpOnly cookies; the body only carries the profile.
            login(data.user);
        }
    });

    const submitCode = run(async () => {
        if (step.kind !== 'code') return;
        const data = await post('/auth/mfa/verify', { mfaToken: step.mfaToken, code });
        login(data.user);
    });

    const startEnrol = run(async () => {
        if (step.kind !== 'enrol') return;
        const data = await post('/auth/mfa/setup', { mfaToken: step.mfaToken });
        setCode('');
        setStep({ kind: 'scan', ...data });
    });

    const finishEnrol = run(async () => {
        if (step.kind !== 'scan') return;
        const data = await post('/auth/mfa/enable', { setupToken: step.setupToken, code });
        setStep({ kind: 'recovery', codes: data.recoveryCodes, user: data.user });
    });

    const backToPassword = () => {
        setStep({ kind: 'password' });
        setCode('');
        setError('');
    };

    return (
        <div className="min-h-screen flex items-center justify-center bg-gray-50 py-12 px-3">
            <div className="max-w-md w-full space-y-8">
                <div>
                    <h2 className="mt-6 text-center text-3xl font-extrabold text-gray-900">
                        Sign in to OptiForge
                    </h2>
                </div>

                {step.kind === 'password' && (
                    <form className="mt-8 space-y-3" onSubmit={submitPassword}>
                        <div className="rounded-md shadow-sm -space-y-px">
                            <div>
                                <input
                                    type="text"
                                    name="username"
                                    autoComplete="username"
                                    required
                                    className={`${inputClass} rounded-none rounded-t-md`}
                                    placeholder="Username"
                                    value={username}
                                    onChange={(e) => setUsername(e.target.value)}
                                />
                            </div>
                            <div>
                                <input
                                    type="password"
                                    name="password"
                                    autoComplete="current-password"
                                    required
                                    className={`${inputClass} rounded-none rounded-b-md`}
                                    placeholder="Password"
                                    value={password}
                                    onChange={(e) => setPassword(e.target.value)}
                                />
                            </div>
                        </div>
                        {error && <div className="text-red-500 text-sm text-center">{error}</div>}
                        <button type="submit" disabled={busy} className={buttonClass}>
                            Sign in
                        </button>
                        <button
                            type="button"
                            onClick={() => {
                                setError('');
                                setStep({ kind: 'sso' });
                            }}
                            className="w-full text-sm text-indigo-600 hover:underline"
                        >
                            Sign in with SSO
                        </button>
                    </form>
                )}

                {step.kind === 'sso' && (
                    <form className="mt-8 space-y-3" onSubmit={startSso}>
                        <p className="text-sm text-gray-700">
                            Enter your work email. You will continue at your company&apos;s sign-in page.
                        </p>
                        <input
                            type="email"
                            name="email"
                            autoComplete="email"
                            required
                            className={`${inputClass} rounded-md`}
                            placeholder="you@company.com"
                            value={ssoEmail}
                            onChange={(e) => setSsoEmail(e.target.value)}
                        />
                        {error && <div className="text-red-500 text-sm text-center">{error}</div>}
                        <button type="submit" className={buttonClass}>
                            Continue
                        </button>
                        <button
                            type="button"
                            onClick={() => {
                                setError('');
                                setStep({ kind: 'password' });
                            }}
                            className="w-full text-sm text-gray-600 hover:underline"
                        >
                            Sign in with a password instead
                        </button>
                    </form>
                )}

                {step.kind === 'code' && (
                    <form className="mt-8 space-y-3" onSubmit={submitCode}>
                        <p className="text-sm text-gray-700 text-center">
                            Enter the 6-digit code from your authenticator app, or one of your recovery codes.
                        </p>
                        <input
                            type="text"
                            name="code"
                            inputMode="numeric"
                            autoComplete="one-time-code"
                            autoFocus
                            required
                            maxLength={32}
                            className={inputClass}
                            placeholder="123456"
                            value={code}
                            onChange={(e) => setCode(e.target.value)}
                        />
                        {error && <div className="text-red-500 text-sm text-center">{error}</div>}
                        <button type="submit" disabled={busy} className={buttonClass}>
                            Verify
                        </button>
                        <button type="button" onClick={backToPassword} className="w-full text-sm text-gray-600 hover:underline">
                            Back
                        </button>
                    </form>
                )}

                {step.kind === 'enrol' && (
                    <form className="mt-8 space-y-3" onSubmit={startEnrol}>
                        <p className="text-sm text-gray-700">
                            Your account has administrator rights, so it needs two-factor sign-in. You will need an
                            authenticator app such as Google Authenticator, Microsoft Authenticator or 1Password.
                        </p>
                        {error && <div className="text-red-500 text-sm text-center">{error}</div>}
                        <button type="submit" disabled={busy} className={buttonClass}>
                            Set up two-factor sign-in
                        </button>
                        <button type="button" onClick={backToPassword} className="w-full text-sm text-gray-600 hover:underline">
                            Back
                        </button>
                    </form>
                )}

                {step.kind === 'scan' && (
                    <form className="mt-8 space-y-3" onSubmit={finishEnrol}>
                        <p className="text-sm text-gray-700">
                            Scan this code with your authenticator app, then enter the 6-digit code it shows.
                        </p>
                        {qr && (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={qr} alt="QR code for your authenticator app" className="mx-auto h-48 w-48" />
                        )}
                        <p className="text-xs text-gray-500 text-center break-all">
                            Can&apos;t scan? Enter this key: <span className="font-mono">{step.secret}</span>
                        </p>
                        <input
                            type="text"
                            name="code"
                            inputMode="numeric"
                            autoComplete="one-time-code"
                            required
                            maxLength={6}
                            className={inputClass}
                            placeholder="123456"
                            value={code}
                            onChange={(e) => setCode(e.target.value)}
                        />
                        {error && <div className="text-red-500 text-sm text-center">{error}</div>}
                        <button type="submit" disabled={busy} className={buttonClass}>
                            Turn on two-factor sign-in
                        </button>
                        <button type="button" onClick={backToPassword} className="w-full text-sm text-gray-600 hover:underline">
                            Start again
                        </button>
                    </form>
                )}

                {step.kind === 'recovery' && (
                    <div className="mt-8 space-y-3">
                        <p className="text-sm text-gray-700">
                            Two-factor sign-in is on. Save these recovery codes somewhere safe. Each one works once if
                            you lose your phone. They will not be shown again.
                        </p>
                        <pre className="bg-gray-100 rounded-md p-3 text-sm font-mono grid grid-cols-2 gap-1">
                            {(step.codes ?? []).map((c) => (
                                <span key={c}>{c}</span>
                            ))}
                        </pre>
                        <button type="button" onClick={() => login(step.user)} className={buttonClass}>
                            I have saved them, continue
                        </button>
                    </div>
                )}
            </div>
        </div>
    );
}
