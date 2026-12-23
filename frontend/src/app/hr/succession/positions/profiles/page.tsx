'use client';

import { Button } from '@/components/ui/button';
import { useState } from 'react';

import type { SuccessionPosition } from '@/services/hr-talent.service';
import { PageState, PlanFieldsDialog, usePositions } from '@/components/hr/succession/PositionsKit';

function Chips({ title, items }: { title: string; items: string[] }) {
  return (
    <div>
      <p className="text-xs font-medium text-gray-500 capitalize">{title}</p>
      {items.length ? (
        <div className="mt-1 flex flex-wrap gap-1">
          {items.map((i) => (
            <span key={i} className="rounded bg-gray-100 px-2 py-0.5 text-xs text-gray-800">
              {i}
            </span>
          ))}
        </div>
      ) : (
        <p className="text-sm text-gray-400">Not defined</p>
      )}
    </div>
  );
}

export default function Page() {
  const { rows, loading, error, reload } = usePositions();
  const [editing, setEditing] = useState<SuccessionPosition | null>(null);
  const defined = rows.filter((r) => (r.profile.requiredSkills ?? []).length || (r.profile.keyCompetencies ?? []).length || r.profile.requiredExperience !== null).length;

  return (
    <div className="p-3">
      <div className="mb-2">
        <h1 className="text-xl font-semibold text-gray-900 flex items-center gap-2">
          Position Profiles
        </h1>
        <p className="text-sm text-gray-600 mt-1">
          What a successor needs for each planned position. {rows.length ? `${defined} of ${rows.length} profiles defined.` : ''}
        </p>
      </div>

      <PageState loading={loading} error={error} empty={!loading && !error && rows.length === 0} />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-2">
        {rows.map((p) => (
          <div key={p.id} className="bg-white rounded-lg border border-gray-200 p-3 space-y-2">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-gray-900">{p.positionTitle}</h3>
                <p className="text-sm text-gray-600">
                  {p.department}
                  {p.profile.reportingTo ? ` · reports to ${p.profile.reportingTo}` : ''}
                  {p.profile.directReports !== null ? ` · ${p.profile.directReports} direct reports` : ''}
                  {p.profile.requiredExperience !== null ? ` · ${p.profile.requiredExperience}+ years` : ''}
                </p>
              </div>
              <Button variant="outline" type="button" onClick={() => setEditing(p)}>
                Edit profile
              </Button>
            </div>
            <Chips title="Required skills" items={p.profile.requiredSkills} />
            <Chips title="Key competencies" items={p.profile.keyCompetencies} />
            <Chips title="Education" items={p.profile.requiredEducation} />
            <Chips title="Preferred certifications" items={p.profile.preferredCertifications} />
          </div>
        ))}
      </div>

      {editing && (
        <PlanFieldsDialog
          title="Position profile"
          position={editing}
          initial={editing.profile as unknown as Record<string, unknown>}
          fields={[
            { key: 'reportingTo', label: 'Reports to', kind: 'text' },
            { key: 'directReports', label: 'Direct reports', kind: 'number' },
            { key: 'requiredExperience', label: 'Required experience (years)', kind: 'number' },
            { key: 'requiredSkills', label: 'Required skills', kind: 'list' },
            { key: 'keyCompetencies', label: 'Key competencies', kind: 'list' },
            { key: 'requiredEducation', label: 'Education', kind: 'list' },
            { key: 'preferredCertifications', label: 'Preferred certifications', kind: 'list' },
          ]}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            reload();
          }}
        />
      )}
    </div>
  );
}
