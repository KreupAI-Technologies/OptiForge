'use client';

import { dateText } from '@/lib/date-text';
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Bell, AlertCircle, Clock, RefreshCw } from 'lucide-react';
import { HRComplianceService, type ComplianceAlert } from '@/services/hr-compliance.service';

/** Where each kind of alert is dealt with. */
function alertHref(a: ComplianceAlert): string {
  switch (a.alertType) {
    case 'licence':
      return '/hr/compliance/licenses/master';
    case 'return':
      return ['pf', 'esi', 'tds', 'pt', 'lwf'].includes(a.referenceType ?? '') ? `/hr/compliance/returns/${a.referenceType}` : '/hr/compliance/returns/pf';
    case 'grievance':
      return '/hr/compliance/diversity/grievance';
    case 'register':
      return '/hr/compliance/labor/tracker';
    case 'audit':
      return '/hr/compliance/audit/audits';
    default:
      return '/hr/hr-compliance';
  }
}

const tone = (severity: string) =>
  severity === 'critical'
    ? { box: 'bg-red-50 border-red-600', icon: 'text-red-700', pill: 'bg-red-100 text-red-800' }
    : severity === 'high'
      ? { box: 'bg-orange-50 border-orange-500', icon: 'text-orange-600', pill: 'bg-orange-100 text-orange-700' }
      : { box: 'bg-yellow-50 border-yellow-500', icon: 'text-yellow-600', pill: 'bg-yellow-100 text-yellow-700' };

export default function Page() {
  const [alerts, setAlerts] = useState<ComplianceAlert[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      setAlerts(await HRComplianceService.getComplianceAlerts());
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Failed to load compliance alerts');
      setAlerts([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <div className="w-full h-full px-3 py-2">
      <div className="flex items-center justify-between mb-3">
        <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
          <Bell className="h-6 w-6 text-red-600" />
          Compliance Alerts
        </h1>
        <button onClick={load} className="flex items-center gap-2 px-3 py-2 border border-gray-300 rounded-lg text-sm text-gray-700 hover:bg-gray-50">
          <RefreshCw className="h-4 w-4" />
          Refresh
        </button>
      </div>
      <p className="text-sm text-gray-600 mb-3">
        Licences expiring within 60 days, returns due within 15 days, grievances at their target date, registers due within a week and audits past their date.
      </p>
      {loading && (
        <div className="mb-3 flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-700">
          <div className="h-4 w-4 animate-spin rounded-full border-2 border-blue-300 border-t-blue-600" />
          Loading compliance alerts…
        </div>
      )}
      {loadError && !loading && (
        <div className="mb-3 flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          <AlertCircle className="h-4 w-4" />
          {loadError}
        </div>
      )}
      {!loading && !loadError && alerts.length === 0 && (
        <div className="rounded-lg border border-green-200 bg-green-50 px-4 py-6 text-center text-sm text-green-700">Nothing needs attention.</div>
      )}
      <div className="space-y-2">
        {alerts.map((a) => {
          const t = tone(a.severity);
          return (
            <div key={a.id} className={`p-6 rounded-lg border-l-4 ${t.box}`}>
              <div className="flex items-start justify-between">
                <div className="flex-1">
                  <div className="flex items-center gap-3 mb-2">
                    <AlertCircle className={`h-5 w-5 ${t.icon}`} />
                    <h3 className="font-bold text-gray-900">{a.alertTitle}</h3>
                    <span className={`px-2 py-1 text-xs rounded ${t.pill}`}>{(a.severity ?? '').toUpperCase()}</span>
                  </div>
                  <p className="text-sm text-gray-700 mb-2">{a.alertMessage}{a.actionRequired ? ` · ${a.actionRequired}` : ''}</p>
                  {a.dueDate && (
                    <p className="text-xs text-gray-600 flex items-center gap-1">
                      <Clock className="h-3 w-3" />
                      {dateText(a.dueDate, 'en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
                    </p>
                  )}
                </div>
                <Link href={alertHref(a)} className="px-4 py-2 bg-gray-600 text-white rounded-lg hover:bg-gray-700 text-sm">
                  View
                </Link>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
