'use client';

import { dateTimeText } from '@/lib/date-text';
import React, { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, Clock, MapPin, CheckCircle, RefreshCw } from 'lucide-react';
import { gpsTrackingService, type TrackingException } from '@/services/gps-tracking.service';
import { errorMessage } from './RecordDialogs';

const severityColor = (severity: string) => {
  switch (severity) {
    case 'Critical': return 'bg-red-100 text-red-800 border-red-300';
    case 'Error': return 'bg-orange-100 text-orange-800 border-orange-300';
    case 'Warning': return 'bg-yellow-100 text-yellow-800 border-yellow-300';
    default: return 'bg-blue-100 text-blue-800 border-blue-300';
  }
};

const statusColor = (status: string) => {
  switch (status) {
    case 'Resolved': return 'bg-green-100 text-green-800';
    case 'Acknowledged': return 'bg-blue-100 text-blue-800';
    case 'Escalated': return 'bg-purple-100 text-purple-800';
    default: return 'bg-red-100 text-red-800';
  }
};

/** Tracking exceptions (delays, silent GPS, short deliveries...) and their workflow. */
export default function ExceptionHandling() {
  const [exceptions, setExceptions] = useState<TrackingException[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setExceptions(await gpsTrackingService.exceptions('all'));
      setError(null);
    } catch (e) {
      setError(errorMessage(e));
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const act = async (e: TrackingException, kind: 'acknowledge' | 'resolve' | 'escalate') => {
    let run: () => Promise<unknown>;
    if (kind === 'acknowledge') run = () => gpsTrackingService.acknowledge(e.id);
    else if (kind === 'resolve') {
      const resolution = window.prompt(`How was ${e.eventNumber} resolved?`);
      if (!resolution?.trim()) return;
      run = () => gpsTrackingService.resolve(e.id, resolution.trim());
    } else {
      const to = window.prompt(`Escalate ${e.eventNumber} to (name or role)?`);
      if (!to?.trim()) return;
      run = () => gpsTrackingService.escalate(e.id, to.trim());
    }
    setBusy(e.id);
    try {
      await run();
      await load();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(null);
    }
  };

  const today = new Date().toISOString().slice(0, 10);
  const active = exceptions.filter((e) => e.exceptionStatus !== 'Resolved' || String(e.resolvedAt ?? '').startsWith(today));

  return (
    <div className="w-full h-full bg-gradient-to-br from-gray-50 via-red-50 to-orange-50 p-3">
      <div className="">
        <div className="mb-3 flex justify-between items-start">
          <div>
            <h1 className="text-3xl font-bold text-gray-900 mb-2">Exception Handling & Alerts</h1>
            <p className="text-gray-600">Real-time exception monitoring and resolution</p>
          </div>
          <button onClick={load} className="px-3 py-2 bg-white border rounded-lg text-sm flex items-center gap-1 hover:bg-gray-50">
            <RefreshCw className="w-4 h-4" /> Refresh
          </button>
        </div>
        {error && <div className="mb-3 bg-red-50 border border-red-200 text-red-700 px-4 py-2 rounded-lg text-sm">{error}</div>}

        <div className="grid grid-cols-1 md:grid-cols-4 gap-2 mb-3">
          <div className="bg-white rounded-xl shadow-lg p-3 border border-red-200">
            <p className="text-sm text-gray-600 mb-1">Open Exceptions</p>
            <p className="text-3xl font-bold text-red-600">{exceptions.filter((e) => e.exceptionStatus === 'Open').length}</p>
          </div>
          <div className="bg-white rounded-xl shadow-lg p-3 border border-orange-200">
            <p className="text-sm text-gray-600 mb-1">Critical</p>
            <p className="text-3xl font-bold text-orange-600">
              {exceptions.filter((e) => e.severity === 'Critical' && e.exceptionStatus !== 'Resolved').length}
            </p>
          </div>
          <div className="bg-white rounded-xl shadow-lg p-3 border border-blue-200">
            <p className="text-sm text-gray-600 mb-1">Acknowledged / Escalated</p>
            <p className="text-3xl font-bold text-blue-600">
              {exceptions.filter((e) => e.exceptionStatus === 'Acknowledged' || e.exceptionStatus === 'Escalated').length}
            </p>
          </div>
          <div className="bg-white rounded-xl shadow-lg p-3 border border-green-200">
            <p className="text-sm text-gray-600 mb-1">Resolved Today</p>
            <p className="text-3xl font-bold text-green-600">
              {exceptions.filter((e) => e.exceptionStatus === 'Resolved' && String(e.resolvedAt ?? '').startsWith(today)).length}
            </p>
          </div>
        </div>

        <div className="bg-white rounded-xl shadow-lg border border-gray-200 p-3">
          <h2 className="text-2xl font-bold text-gray-900 mb-3">Active Exceptions</h2>
          {active.length === 0 && <p className="text-sm text-gray-500">No open exceptions.</p>}
          <div className="space-y-2">
            {active.map((exception) => (
              <div key={exception.id} className={`rounded-lg p-3 border-2 ${severityColor(exception.severity)}`}>
                <div className="flex items-start justify-between mb-2">
                  <div className="flex items-center gap-3">
                    <AlertTriangle className="w-6 h-6 text-red-600" />
                    <div>
                      <div className="flex items-center gap-2 mb-1">
                        <h3 className="font-semibold text-gray-900">{(exception.exceptionType ?? exception.eventType).toUpperCase()}</h3>
                        <span className={`px-2 py-1 rounded text-xs font-medium ${severityColor(exception.severity)}`}>
                          {(exception.severity ?? '').toUpperCase()}
                        </span>
                      </div>
                      <p className="text-sm text-gray-600">
                        {exception.eventNumber} · {exception.shipmentNumber ? `Shipment ${exception.shipmentNumber}` : exception.tripNumber ? `Trip ${exception.tripNumber}` : ''}
                        {exception.customerName ? ` · ${exception.customerName}` : ''}
                      </p>
                    </div>
                  </div>
                  <span className={`px-3 py-1 rounded-full text-sm font-medium ${statusColor(exception.exceptionStatus)}`}>
                    {(exception.exceptionStatus ?? '').toUpperCase()}
                  </span>
                </div>

                <p className="text-gray-900 mb-3">{exception.description}</p>

                <div className="grid grid-cols-2 md:grid-cols-3 gap-2 text-sm mb-3">
                  <div className="flex items-center gap-2 text-gray-600">
                    <MapPin className="w-4 h-4" />
                    {exception.locationName ?? exception.city ?? '—'}
                  </div>
                  <div className="flex items-center gap-2 text-gray-600">
                    <Clock className="w-4 h-4" />
                    {dateTimeText(exception.eventTimestamp)}
                  </div>
                  {(exception.escalatedTo || exception.acknowledgedBy) && (
                    <div className="text-gray-600">
                      {exception.escalatedTo ? `Escalated to: ${exception.escalatedTo}` : `Acknowledged by: ${exception.acknowledgedBy}`}
                    </div>
                  )}
                </div>

                {exception.resolutionAction && (
                  <div className="bg-green-50 border border-green-200 rounded p-3 text-sm">
                    <p className="flex items-center gap-2 text-green-800">
                      <CheckCircle className="w-4 h-4" />
                      <strong>Resolution:</strong> {exception.resolutionAction}
                    </p>
                  </div>
                )}

                {exception.exceptionStatus !== 'Resolved' && (
                  <div className="flex gap-2 mt-3">
                    {exception.exceptionStatus === 'Open' && (
                      <button disabled={busy === exception.id} onClick={() => act(exception, 'acknowledge')} className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 text-sm disabled:opacity-50">
                        Acknowledge
                      </button>
                    )}
                    <button disabled={busy === exception.id} onClick={() => act(exception, 'resolve')} className="px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 text-sm disabled:opacity-50">
                      Resolve
                    </button>
                    {exception.exceptionStatus !== 'Escalated' && (
                      <button disabled={busy === exception.id} onClick={() => act(exception, 'escalate')} className="px-4 py-2 bg-gray-200 text-gray-700 rounded-lg hover:bg-gray-300 text-sm disabled:opacity-50">
                        Escalate
                      </button>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
