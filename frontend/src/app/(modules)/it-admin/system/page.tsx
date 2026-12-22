'use client';

import Link from 'next/link';
import {
  Building2,
  Database,
  KeyRound,
  Mail,
  Monitor,
  Palette,
  Plug,
  Shield,
  ShieldCheck,
  Timer,
  Webhook,
  Bell,
  Globe,
  Code,
} from 'lucide-react';

type Item = { title: string; href: string; what: string; Icon: typeof Building2 };

/**
 * Where each setting is changed. Every screen listed here is read by the
 * server when it acts (sign-in, email, sessions, backups...), so nothing on
 * this page is a stored value that nothing uses.
 */
const GROUPS: Array<{ name: string; items: Item[] }> = [
  {
    name: 'Company',
    items: [
      { title: 'Company profile', href: '/it-admin/system/company', what: 'Name, address, tax ids and logo used on documents', Icon: Building2 },
      { title: 'Branding', href: '/it-admin/customization/branding', what: 'Colours and logo in everyone’s app', Icon: Palette },
      { title: 'Licence', href: '/it-admin/license', what: 'Plan, seats and modules', Icon: KeyRound },
    ],
  },
  {
    name: 'Sign-in and security',
    items: [
      { title: 'Password policy', href: '/it-admin/security/password', what: 'Length, complexity, expiry and lockout', Icon: Shield },
      { title: 'Two-factor sign-in', href: '/it-admin/security/2fa', what: 'Who must use an authenticator app', Icon: ShieldCheck },
      { title: 'Sessions', href: '/it-admin/security/sessions', what: 'Idle timeout and signed-in devices', Icon: Timer },
      { title: 'IP allow-list', href: '/it-admin/security/ip-whitelist', what: 'Addresses allowed to sign in', Icon: Globe },
      { title: 'Single sign-on', href: '/it-admin/security/sso', what: 'Sign in with your identity provider', Icon: KeyRound },
    ],
  },
  {
    name: 'Messages and connections',
    items: [
      { title: 'Email', href: '/it-admin/system/email', what: 'Mail server, sender and delivery log', Icon: Mail },
      { title: 'Notifications', href: '/it-admin/system/notifications', what: 'What is delivered and how', Icon: Bell },
      { title: 'Integrations', href: '/it-admin/system/integrations', what: 'State of each connector', Icon: Plug },
      { title: 'Webhooks', href: '/it-admin/system/webhooks', what: 'Events sent to other systems', Icon: Webhook },
      { title: 'API', href: '/it-admin/system/api', what: 'Endpoints and how to call them', Icon: Code },
    ],
  },
  {
    name: 'Data and servers',
    items: [
      { title: 'Backup and export', href: '/it-admin/database/backup', what: 'Company export and backup state', Icon: Database },
      { title: 'Servers', href: '/it-admin/servers', what: 'Running instances and resource use', Icon: Monitor },
    ],
  },
];

export default function SystemSettingsPage() {
  return (
    <div className="w-full h-full px-3 py-2 space-y-4">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">System settings</h1>
        <p className="text-sm text-gray-600 mt-1">Where each setting is changed. Pick a screen to see and edit its current values.</p>
      </div>
      {GROUPS.map((g) => (
        <section key={g.name} className="space-y-2">
          <h2 className="text-sm font-semibold text-gray-700 uppercase tracking-wide">{g.name}</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {(g.items ?? []).map((i) => (
              <Link
                key={i.href}
                href={i.href}
                className="flex items-start gap-3 bg-white border border-gray-200 rounded-lg p-4 hover:border-blue-400 hover:bg-blue-50"
              >
                <i.Icon className="w-5 h-5 text-gray-600 mt-0.5" />
                <div>
                  <div className="font-medium text-gray-900">{i.title}</div>
                  <div className="text-sm text-gray-600">{i.what}</div>
                </div>
              </Link>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
