'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeft, AlertTriangle, Split, RefreshCw, Calendar, User, ArrowRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { ModalWrapper } from '@/components/ui/ModalWrapper';
import { apiError, pmPlanningService, ResourceAllocation, ResourceConflict } from '@/services/pm-planning.service';
import { planConflictResolution } from '@/lib/pm-conflict-resolution';

const nextDay = (d: string) => {
  const x = new Date(d);
  x.setDate(x.getDate() + 1);
  return x.toISOString().slice(0, 10);
};
const proj = (a: ResourceAllocation) => a.projectName || a.projectPhase || 'Unassigned';

/** Over-allocations detected by the backend from active resource allocations. */
export default function ConflictResolutionPage() {
  const router = useRouter();
  const [selected, setSelected] = useState<ResourceConflict | null>(null);
  const [conflicts, setConflicts] = useState<ResourceConflict[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [reassignTo, setReassignTo] = useState('');
  const [people, setPeople] = useState<Array<{ id: string; name: string }>>([]);

  const load = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      setConflicts(await pmPlanningService.listConflicts());
    } catch (e) {
      setError(apiError(e, 'Failed to load'));
      setConflicts([]);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
    pmPlanningService.listPeople().then(setPeople);
  }, [load]);

  const severityCounts = useMemo(
    () => ({
      high: conflicts.filter((c) => c.severity === 'High').length,
      medium: conflicts.filter((c) => c.severity === 'Medium').length,
      low: conflicts.filter((c) => c.severity === 'Low').length,
    }),
    [conflicts],
  );

  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
      setSelected(null);
      await load();
    } catch (e) {
      setError(apiError(e));
    } finally {
      setBusy(false);
    }
  };

  const plan = selected ? planConflictResolution(selected.allocations) : null;
  const target = plan?.target as ResourceAllocation;
  const othersEnd = plan?.othersEnd;
  const splitTo = plan?.splitTo ?? 0;

  const reschedule = () =>
    run(async () => {
      const start = nextDay(othersEnd!);
      const length = new Date(target.endDate!).getTime() - new Date(target.startDate!).getTime();
      const end = new Date(new Date(start).getTime() + length).toISOString().slice(0, 10);
      await pmPlanningService.updateAllocation(target.id, { startDate: start, endDate: end });
    });
  const split = () =>
    run(async () => {
      if (splitTo <= 0) throw new Error('The other bookings already fill 100%; reschedule or reassign this one instead');
      await pmPlanningService.updateAllocation(target.id, { allocation: splitTo });
    });
  const reassign = () =>
    run(async () => {
      if (!reassignTo.trim()) throw new Error('Choose who takes over the booking');
      const person = people.find((p) => p.name === reassignTo);
      await pmPlanningService.updateAllocation(target.id, { resourceName: reassignTo.trim(), resourceId: person?.id ?? '' });
    });
  // A cumulative conflict has three or more allocations: acknowledge every pair.
  const ignore = (c: ResourceConflict) =>
    run(async () => {
      for (let i = 0; i < (c.allocations ?? []).length; i++) {
        for (let j = i + 1; j < (c.allocations ?? []).length; j++) {
          await pmPlanningService.acknowledgeConflict(c.allocations[i].id, c.allocations[j].id);
        }
      }
    });

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col">
      <div className="bg-white border-b border-gray-200 sticky top-0 z-10">
        <div className=" px-3 py-4">
          <div className="flex items-center gap-2">
            <Button variant="ghost" size="sm" onClick={() => router.back()}>
              <ArrowLeft className="h-4 w-4 mr-2" />
              Back
            </Button>
            <div>
              <h1 className="text-xl font-bold text-gray-900">Conflict Resolution</h1>
              <p className="text-sm text-gray-500">People booked over 100% on overlapping dates</p>
            </div>
          </div>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-3 sm:p-6 lg:p-8">
        <div className=" space-y-3">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
            {(
              [
                ['High', severityCounts.high, ['bg-red-50 border-red-100', 'bg-red-100', 'text-red-600', 'text-red-900', 'text-red-700']],
                ['Medium', severityCounts.medium, ['bg-orange-50 border-orange-100', 'bg-orange-100', 'text-orange-600', 'text-orange-900', 'text-orange-700']],
                ['Low', severityCounts.low, ['bg-yellow-50 border-yellow-100', 'bg-yellow-100', 'text-yellow-600', 'text-yellow-900', 'text-yellow-700']],
              ] as const
            ).map(([name, count, c]) => (
              <Card key={name} className={c[0]}>
                <CardContent className="p-6 flex items-center gap-2">
                  <div className={`p-3 rounded-full ${c[1]}`}>
                    <AlertTriangle className={`h-6 w-6 ${c[2]}`} />
                  </div>
                  <div>
                    <p className={`text-sm font-medium ${c[3]}`}>{name} Severity</p>
                    <h3 className={`text-2xl font-bold ${c[4]}`}>{count}</h3>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>

          <Card>
            <CardHeader>
              <CardTitle>Active Conflicts</CardTitle>
              <CardDescription>High: 150%+ booked; Medium: over 120%; Low: just over 100%</CardDescription>
            </CardHeader>
            <CardContent>
              {isLoading && <div className="text-sm text-gray-500 py-4">Loading conflicts…</div>}
              {error && !selected && <div className="text-sm text-red-600 py-4">{error}</div>}
              {!isLoading && !error && conflicts.length === 0 && (
                <div className="text-sm text-gray-500 py-4">No over-allocated resources.</div>
              )}
              <div className="space-y-2">
                {conflicts.map((conflict) => (
                  <div
                    key={conflict.id}
                    className="flex flex-col md:flex-row items-start md:items-center justify-between p-3 bg-white border border-gray-200 rounded-lg hover:shadow-sm transition-shadow"
                  >
                    <div className="flex items-start gap-2 mb-2 md:mb-0">
                      <div
                        className={`p-2 rounded-lg ${
                          conflict.severity === 'High'
                            ? 'bg-red-100 text-red-600'
                            : conflict.severity === 'Medium'
                              ? 'bg-orange-100 text-orange-600'
                              : 'bg-yellow-100 text-yellow-600'
                        }`}
                      >
                        <AlertTriangle className="h-5 w-5" />
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <h3 className="font-semibold text-gray-900">{conflict.resource}</h3>
                          {conflict.role && <span className="text-sm text-gray-500">• {conflict.role}</span>}
                        </div>
                        <p className="text-sm font-medium text-gray-900 mt-1">
                          {conflict.type} · {conflict.totalAllocation}%
                        </p>
                        <p className="text-sm text-gray-500 mt-1">{conflict.description}</p>
                        <div className="flex items-center gap-2 mt-2 text-xs text-gray-500">
                          <span className="flex items-center gap-1">
                            <Calendar className="h-3 w-3" />
                            {conflict.overlapStart} – {conflict.overlapEnd}
                          </span>
                          <span className="flex items-center gap-1">
                            <User className="h-3 w-3" />
                            Affected: {(conflict.projects ?? []).join(', ')}
                          </span>
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 w-full md:w-auto">
                      <Button
                        variant="outline"
                        size="sm"
                        className="flex-1 md:flex-none"
                        onClick={() => {
                          setReassignTo('');
                          setError(null);
                          setSelected(conflict);
                        }}
                      >
                        Resolve
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="text-gray-400 hover:text-gray-600"
                        disabled={busy}
                        title="Accept this overlap as intended"
                        onClick={() => ignore(conflict)}
                      >
                        Ignore
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </div>
      </div>

      <ModalWrapper isOpen={!!selected} onClose={() => setSelected(null)} title="Resolve Conflict" size="lg">
        {selected && plan && (
          <div className="space-y-3">
            <div className="bg-gray-50 p-3 rounded-lg">
              <h4 className="font-medium text-gray-900 mb-2">Conflict Details</h4>
              <p className="text-sm text-gray-600">{selected.description}</p>
            </div>
            {error && <p className="text-sm text-red-600">{error}</p>}
            <div className="grid grid-cols-1 gap-2">
              <div className="flex items-start gap-2 p-3 border border-gray-200 rounded-lg">
                <div className="p-2 bg-blue-100 text-blue-600 rounded-lg">
                  <RefreshCw className="h-5 w-5" />
                </div>
                <div className="flex-1">
                  <h5 className="font-medium text-gray-900">Reassign</h5>
                  <p className="text-sm text-gray-500 mt-1">Give the {proj(target)} booking to someone else.</p>
                  <input
                    list="pm-conflict-people"
                    className="mt-2 w-full px-3 py-2 border border-gray-300 rounded-lg text-sm"
                    placeholder="Person"
                    value={reassignTo}
                    onChange={(e) => setReassignTo(e.target.value)}
                  />
                  <datalist id="pm-conflict-people">
                    {people.map((p) => (
                      <option key={p.id} value={p.name} />
                    ))}
                  </datalist>
                </div>
                <Button size="sm" disabled={busy} onClick={reassign}>
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </div>

              <button
                disabled={busy || !othersEnd}
                onClick={reschedule}
                className="flex items-start gap-2 p-3 border border-gray-200 rounded-lg hover:bg-green-50 hover:border-green-200 transition-colors text-left group"
              >
                <div className="p-2 bg-green-100 text-green-600 rounded-lg group-hover:bg-green-200">
                  <Calendar className="h-5 w-5" />
                </div>
                <div>
                  <h5 className="font-medium text-gray-900">Reschedule</h5>
                  <p className="text-sm text-gray-500 mt-1">
                    Move the {proj(target)} booking to start {othersEnd ? nextDay(othersEnd) : '—'}, keeping its length.
                  </p>
                </div>
                <ArrowRight className="h-5 w-5 text-gray-400 ml-auto group-hover:text-green-500" />
              </button>

              <button
                disabled={busy || splitTo <= 0}
                onClick={split}
                className="flex items-start gap-2 p-3 border border-gray-200 rounded-lg hover:bg-purple-50 hover:border-purple-200 transition-colors text-left group"
              >
                <div className="p-2 bg-purple-100 text-purple-600 rounded-lg group-hover:bg-purple-200">
                  <Split className="h-5 w-5" />
                </div>
                <div>
                  <h5 className="font-medium text-gray-900">Split Allocation</h5>
                  <p className="text-sm text-gray-500 mt-1">
                    {splitTo > 0
                      ? `Cut the ${proj(target)} booking to ${splitTo}% so the total is 100%.`
                      : `The other bookings already fill 100%; the ${proj(target)} booking cannot be split.`}
                  </p>
                </div>
                <ArrowRight className="h-5 w-5 text-gray-400 ml-auto group-hover:text-purple-500" />
              </button>
            </div>
          </div>
        )}
      </ModalWrapper>
    </div>
  );
}
