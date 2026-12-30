import type { ProductionLine } from '@/components/production/AndonBoard';
import type { QualityAlertData, QuickDowntimeData, SupervisorCallData } from './ShopFloorActionModals';

/** The categories the API keeps, for the ones the terminal and its dialogs use. */
const DOWNTIME_CATEGORY: Record<string, string> = {
  breakdown: 'Machine Breakdown',
  material: 'Material Shortage',
  tool: 'Tool Failure',
  quality: 'Quality Issue',
  power: 'Power Failure',
  setup: 'Changeover',
  changeover: 'Changeover',
  maintenance: 'Planned Maintenance',
  operator: 'Operator Absence',
};

export function toDowntimeCategory(category: string): string {
  const key = Object.keys(DOWNTIME_CATEGORY).find((k) => category.toLowerCase().includes(k));
  return key ? DOWNTIME_CATEGORY[key] : 'Other';
}

export const quickDowntimeBody = (d: QuickDowntimeData) => ({
  category: toDowntimeCategory(d.category),
  minutes: Number(d.estimatedDuration) || 0,
  reason: d.description || d.category,
  remarks: (d.immediateActions ?? []).filter(Boolean).join('; '),
});

type Alert = NonNullable<ProductionLine['alerts']>[number];

let made = 0;

const alert = (type: Alert['type'], severity: Alert['severity'], message: string): Alert => ({
  id: `${Date.now().toString(36)}-${++made}`,
  type,
  severity,
  message,
  timestamp: new Date(),
  acknowledged: false,
});

const sentence = (...parts: unknown[]) => parts.map((p) => String(p ?? '').trim()).filter(Boolean).join('. ');

export const qualityAlert = (d: QualityAlertData): Alert =>
  alert(
    'quality',
    d.stopProduction || d.severity === 'critical' || d.severity === 'high' ? 'critical' : 'warning',
    sentence(d.alertType, d.description, d.affectedParts ? `${d.affectedParts} parts affected` : '', d.immediateAction)
  );

export const supervisorAlert = (d: SupervisorCallData): Alert =>
  alert(
    'general',
    d.priority === 'emergency' ? 'critical' : d.priority === 'urgent' ? 'warning' : 'info',
    sentence(`Supervisor needed: ${d.requestType}`, d.description, d.estimatedImpact, d.additionalNotes)
  );
