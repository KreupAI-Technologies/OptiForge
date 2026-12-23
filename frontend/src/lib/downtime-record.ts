import type { LogDowntimeData } from '@/components/production/downtime/DowntimeEventModals';

const API_CATEGORY: Record<string, string> = {
  'material-shortage': 'material_shortage',
  'no-operator': 'operator_unavailable',
  'quality-issue': 'quality_issue',
  'power-outage': 'other',
};

type LogForm = Omit<LogDowntimeData, 'estimatedDuration'> & { estimatedDuration: number | string };

/** The log form as the downtime record the API stores. The API gives the record its number. */
export const downtimeToApi = (data: LogForm) => ({
  downtimeType: data.category === 'maintenance' || data.category === 'changeover' ? 'planned' : 'unplanned',
  category: API_CATEGORY[data.category] ?? data.category,
  machineName: data.equipment,
  startTime: data.startTime ? new Date(data.startTime).toISOString() : new Date().toISOString(),
  durationMinutes: Number(data.estimatedDuration) || null,
  reason: data.category === 'power-outage' ? 'Power outage' : data.description,
  description: [
    data.severity && `Severity: ${data.severity}`,
    data.affectedWO && `Work order: ${data.affectedWO}`,
    data.description,
  ]
    .filter(Boolean)
    .join('\n'),
  reportedBy: data.reportedBy,
});
