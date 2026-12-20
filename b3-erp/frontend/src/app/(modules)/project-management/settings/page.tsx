'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, FileText, Hash, Layers, ListChecks, Shield, Workflow } from 'lucide-react';
import { projectManagementService, type PmSettings } from '@/services/ProjectManagementService';

/** Where each part of project set-up is managed. */
const SCREENS = [
  { href: '/project-management/project-types', title: 'Project types', note: 'Types offered when a project is created.', icon: Layers },
  { href: '/project-management/templates', title: 'Project templates', note: 'Phases, milestones and tasks to start a project from.', icon: FileText },
  { href: '/project-management/milestone-templates', title: 'Milestone templates', note: 'Standard milestone sets to add to a project.', icon: ListChecks },
  { href: '/project-management/change-orders', title: 'Change orders', note: 'Submitted, approved by someone other than the requester, then implemented.', icon: Workflow },
  { href: '/it-admin/roles', title: 'Who can do what', note: 'Project permissions are part of each role.', icon: Shield },
];

export default function ProjectSettingsPage() {
  const [settings, setSettings] = useState<PmSettings | null>(null);
  const [prefix, setPrefix] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    projectManagementService
      .getPmSettings()
      .then((s) => {
        setSettings(s);
        setPrefix(s.defaultProjectPrefix);
      })
      .catch((e) => setError(e instanceof Error ? e.message : 'Could not load project settings'));
  }, []);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSaved(false);
    setSaving(true);
    try {
      const s = await projectManagementService.savePmSettings({ defaultProjectPrefix: prefix.trim().toUpperCase() });
      setSettings(s);
      setPrefix(s.defaultProjectPrefix);
      setSaved(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save project settings');
    } finally {
      setSaving(false);
    }
  };

  const changed = settings && prefix.trim().toUpperCase() !== settings.defaultProjectPrefix;

  return (
    <div className="w-full min-h-screen bg-gray-50 px-3 py-2 space-y-3">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Project settings</h1>
        <p className="text-sm text-gray-600">Settings for this company&apos;s projects, and where the rest of project set-up lives.</p>
      </div>

      <form onSubmit={save} className="bg-white rounded-xl border border-gray-200 p-4 max-w-xl space-y-3">
        <div className="flex items-center gap-2">
          <Hash className="w-5 h-5 text-gray-500" />
          <h2 className="font-semibold text-gray-900">Project numbers</h2>
        </div>
        <p className="text-sm text-gray-600">New projects are numbered PREFIX-YEAR-NNNN. Existing projects keep their numbers.</p>
        <label className="block text-sm text-gray-700">
          Prefix (1 to 10 letters or digits)
          <input
            value={prefix}
            onChange={(e) => {
              setPrefix(e.target.value);
              setSaved(false);
            }}
            maxLength={10}
            className="mt-1 w-40 border border-gray-300 rounded-lg px-3 py-2 uppercase"
            disabled={!settings}
          />
        </label>
        {settings && (
          <p className="text-sm text-gray-700">
            Next project number: <span className="font-mono font-medium">{settings.nextProjectNumber}</span>
            {changed && <span className="text-gray-500"> (saving changes it)</span>}
          </p>
        )}
        {error && <p className="text-sm text-red-600">{error}</p>}
        {saved && <p className="text-sm text-green-700">Saved.</p>}
        <button
          type="submit"
          disabled={!changed || saving}
          className="px-4 py-2 bg-blue-600 text-white rounded-lg text-sm disabled:opacity-50"
        >
          {saving ? 'Saving…' : 'Save'}
        </button>
      </form>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
        {SCREENS.map(({ href, title, note, icon: Icon }) => (
          <Link key={href} href={href} className="bg-white rounded-xl border border-gray-200 p-4 hover:border-blue-300 group">
            <div className="flex items-center gap-2">
              <Icon className="w-5 h-5 text-gray-500" />
              <span className="font-medium text-gray-900 flex-1">{title}</span>
              <ArrowRight className="w-4 h-4 text-gray-400 group-hover:text-blue-600" />
            </div>
            <p className="text-sm text-gray-600 mt-1">{note}</p>
          </Link>
        ))}
      </div>
    </div>
  );
}
