'use client';

import { useEffect, useState } from 'react';
import { Eye, EyeOff, Key, Save, ShieldCheck } from 'lucide-react';
import apiClient from '@/lib/api-client';

const message = (e: any, fallback: string): string => {
  const m = e?.response?.data?.message ?? e?.message;
  return Array.isArray(m) ? m.join(' ') : m || fallback;
};

interface MfaStatus {
  enabled: boolean;
  required: boolean;
  recoveryCodesLeft: number;
}

/** Self-service password change and two-factor sign-in enrolment. */
export default function SecurityPanel() {
  const [userId, setUserId] = useState<string | null>(null);
  const [show, setShow] = useState(false);
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [pwBusy, setPwBusy] = useState(false);
  const [pwMsg, setPwMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const [mfa, setMfa] = useState<MfaStatus | null>(null);
  const [setup, setSetup] = useState<{ secret: string; otpauthUrl: string; setupToken: string } | null>(null);
  const [code, setCode] = useState('');
  const [mfaBusy, setMfaBusy] = useState(false);
  const [mfaMsg, setMfaMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [recoveryCodes, setRecoveryCodes] = useState<string[] | null>(null);

  useEffect(() => {
    apiClient
      .get('/auth/profile')
      .then(({ data }) => setUserId(data?.id ?? null))
      .catch(() => setUserId(null));
    apiClient
      .get<MfaStatus>('/auth/mfa/status')
      .then(({ data }) => setMfa(data))
      .catch(() => setMfa(null));
  }, []);

  const changePassword = async () => {
    setPwMsg(null);
    if (!userId) return setPwMsg({ ok: false, text: 'Your session has expired. Please sign in again.' });
    if (!current || !next) return setPwMsg({ ok: false, text: 'Enter your current and new password.' });
    if (next !== confirm) return setPwMsg({ ok: false, text: 'The new passwords do not match.' });
    setPwBusy(true);
    try {
      await apiClient.patch(`/it-admin/users/${userId}/change-password`, {
        currentPassword: current,
        newPassword: next,
        confirmPassword: confirm,
      });
      setCurrent('');
      setNext('');
      setConfirm('');
      setPwMsg({ ok: true, text: 'Password changed.' });
    } catch (e) {
      setPwMsg({ ok: false, text: message(e, 'Could not change the password.') });
    } finally {
      setPwBusy(false);
    }
  };

  const startMfa = async () => {
    setMfaMsg(null);
    setMfaBusy(true);
    try {
      const { data } = await apiClient.post('/auth/mfa/setup/me', {});
      setSetup(data);
    } catch (e) {
      setMfaMsg({ ok: false, text: message(e, 'Could not start two-factor setup.') });
    } finally {
      setMfaBusy(false);
    }
  };

  const finishMfa = async () => {
    if (!setup) return;
    setMfaMsg(null);
    setMfaBusy(true);
    try {
      const { data } = await apiClient.post('/auth/mfa/enable', { setupToken: setup.setupToken, code: code.trim() });
      setRecoveryCodes(Array.isArray(data?.recoveryCodes) ? data.recoveryCodes : []);
      setSetup(null);
      setCode('');
      setMfa((m) => ({ required: m?.required ?? false, enabled: true, recoveryCodesLeft: data?.recoveryCodes?.length ?? 0 }));
      setMfaMsg({ ok: true, text: 'Two-factor sign-in is on.' });
    } catch (e) {
      setMfaMsg({ ok: false, text: message(e, 'That code was not accepted.') });
    } finally {
      setMfaBusy(false);
    }
  };

  const field = 'w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500';
  const note = (m: { ok: boolean; text: string } | null) =>
    m && <p className={`text-sm ${m.ok ? 'text-green-700' : 'text-red-600'}`}>{m.text}</p>;

  return (
    <>
      <div className="space-y-2">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-2">Current Password</label>
          <div className="relative">
            <Key className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
            <input
              type={show ? 'text' : 'password'}
              value={current}
              onChange={(e) => setCurrent(e.target.value)}
              autoComplete="current-password"
              placeholder="Enter current password"
              className={`${field} pl-10 pr-12`}
            />
            <button
              type="button"
              onClick={() => setShow(!show)}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
            >
              {show ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
            </button>
          </div>
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-2">New Password</label>
          <input type="password" value={next} onChange={(e) => setNext(e.target.value)} autoComplete="new-password" placeholder="Enter new password" className={field} />
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-2">Confirm New Password</label>
          <input type="password" value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="new-password" placeholder="Confirm new password" className={field} />
        </div>
        {note(pwMsg)}
        <button
          onClick={changePassword}
          disabled={pwBusy}
          className="flex items-center gap-2 px-6 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors disabled:opacity-50"
        >
          <Save className="w-4 h-4" />
          {pwBusy ? 'Changing…' : 'Change Password'}
        </button>
      </div>

      <div className="border-t border-gray-200 pt-6 space-y-2">
        <h3 className="font-semibold text-gray-900 mb-2">Two-Factor Authentication</h3>
        {mfa?.enabled ? (
          <p className="flex items-center gap-2 text-green-700">
            <ShieldCheck className="w-5 h-5" /> Two-factor sign-in is on ({mfa.recoveryCodesLeft} recovery codes left).
          </p>
        ) : setup ? (
          <div className="space-y-2">
            <p className="text-gray-600">
              Add this account to your authenticator app with the key below (or open the setup link on your phone), then enter the 6-digit code it shows.
            </p>
            <code className="block rounded bg-gray-100 px-3 py-2 text-sm break-all">{setup.secret}</code>
            <a href={setup.otpauthUrl} className="text-sm text-blue-600 hover:underline">Open in authenticator app</a>
            <div className="flex gap-2">
              <input
                value={code}
                onChange={(e) => setCode(e.target.value)}
                inputMode="numeric"
                autoComplete="one-time-code"
                placeholder="123456"
                className={`${field} max-w-[10rem]`}
              />
              <button onClick={finishMfa} disabled={mfaBusy || code.trim().length < 6} className="px-6 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 disabled:opacity-50">
                Verify & Enable
              </button>
            </div>
          </div>
        ) : (
          <>
            <p className="text-gray-600 mb-2">
              Add an extra layer of security to your account by enabling two-factor authentication.
              {mfa?.required && ' Your role requires it.'}
            </p>
            <button onClick={startMfa} disabled={mfaBusy} className="px-6 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors disabled:opacity-50">
              Enable 2FA
            </button>
          </>
        )}
        {note(mfaMsg)}
        {recoveryCodes && recoveryCodes.length > 0 && (
          <div className="rounded-lg border border-yellow-200 bg-yellow-50 p-3 text-sm">
            <p className="font-medium text-yellow-900 mb-1">Recovery codes — store them somewhere safe; each works once and they are not shown again.</p>
            <div className="grid grid-cols-2 gap-1 font-mono">
              {recoveryCodes.map((c) => (
                <span key={c}>{c}</span>
              ))}
            </div>
          </div>
        )}
      </div>
    </>
  );
}
