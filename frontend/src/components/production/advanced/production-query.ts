/**
 * Answers plain-language production questions from live backend data
 * (OEE records, downtime, maintenance, inspections, NCRs, work orders).
 * Keyword routing, no language model: every number in an answer is computed
 * from records the user can open elsewhere in the app. GAP-23.
 */
import type { QueryResult } from '@/components/industry4/NaturalLanguageQuery';
import { ProductionAdvancedService as api } from '@/services/production/production-advanced.service';

const n = (v: unknown) => {
  const x = Number(v);
  return Number.isFinite(x) ? x : 0;
};
const mean = (xs: unknown[]) => {
  const v = xs.map(Number).filter(Number.isFinite);
  return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
};
const pct = (v: number | null) => (v == null ? 'n/a' : `${v.toFixed(1)}%`);

function result(query: string, answer: string, extra: Partial<QueryResult> = {}): QueryResult {
  return { id: `${Date.now()}`, query, answer, confidence: 100, timestamp: new Date(), ...extra };
}

export async function answerProductionQuery(query: string): Promise<QueryResult> {
  const q = query.toLowerCase();

  if (/(oee|efficien|availability|performance)/.test(q)) {
    const rows = await api.getOeeRecords();
    if (!rows.length) return result(query, 'There are no OEE records yet.');
    const byMachine = new Map<string, any[]>();
    for (const r of rows) {
      const k = r.machineName ?? r.workCenterName ?? 'Unassigned';
      byMachine.set(k, [...(byMachine.get(k) ?? []), r]);
    }
    const table = Array.from(byMachine.entries())
      .map(([Machine, list]) => ({ Machine, OEE: Number((mean(list.map((x) => x.oee)) ?? 0).toFixed(1)) }))
      .sort((a, b) => a.OEE - b.OEE);
    return result(
      query,
      `Across ${rows.length} OEE records, OEE averages ${pct(mean(rows.map((r) => r.oee)))}: availability ${pct(mean(rows.map((r) => r.availability)))}, performance ${pct(mean(rows.map((r) => r.performance)))}, quality ${pct(mean(rows.map((r) => r.quality)))}.`,
      {
        visualType: 'table',
        data: table,
        insights: table.length ? [`Lowest OEE: ${table[0].Machine} at ${table[0].OEE}%`] : [],
        relatedQueries: ['Show downtime by reason', 'Which machines need maintenance?'],
      },
    );
  }

  if (/downtime|stoppage|breakdown/.test(q)) {
    const rows = await api.getDowntimeRecords();
    if (!rows.length) return result(query, 'No downtime has been recorded.');
    const byReason = new Map<string, number>();
    for (const r of rows) {
      const k = r.category ?? r.reason ?? 'Other';
      byReason.set(k, (byReason.get(k) ?? 0) + n(r.durationMinutes));
    }
    const table = Array.from(byReason.entries())
      .map(([Reason, Minutes]) => ({ Reason, Minutes }))
      .sort((a, b) => b.Minutes - a.Minutes);
    const total = table.reduce((s, r) => s + r.Minutes, 0);
    return result(query, `${rows.length} downtime events totalling ${total.toLocaleString()} minutes.`, {
      visualType: 'table',
      data: table,
      insights: table.length ? [`Largest cause: ${table[0].Reason} (${table[0].Minutes} min)`] : [],
      relatedQueries: ['What is our OEE?', 'Which machines need maintenance?'],
    });
  }

  if (/maint|machine|equipment|repair/.test(q)) {
    const [requests, pm] = await Promise.all([api.getMaintenanceRequests(), api.getPreventiveMaintenance()]);
    const open = requests.filter((r) => !['completed', 'rejected'].includes(String(r.status)));
    const today = new Date().toISOString().slice(0, 10);
    const overdue = pm.filter((p) => p.nextDue && p.nextDue < today && p.status !== 'completed');
    return result(
      query,
      `${open.length} maintenance requests are open and ${overdue.length} of ${pm.length} preventive tasks are overdue.`,
      {
        visualType: 'list',
        data: [
          ...open.slice(0, 5).map((r) => ({ Item: `${r.equipmentName ?? r.equipmentCode}: ${r.description ?? r.requestType}`, Status: String(r.status) })),
          ...overdue.slice(0, 5).map((p) => ({ Item: `${p.equipmentName ?? p.equipmentCode}: ${p.taskType}`, Status: `overdue since ${p.nextDue}` })),
        ],
        relatedQueries: ['Show downtime by reason', 'What is our OEE?'],
      },
    );
  }

  if (/defect|quality|reject|ncr|inspection/.test(q)) {
    const [inspections, ncrs] = await Promise.all([api.getInspections(), api.getNcrs()]);
    const rate = mean(inspections.map((i) => i.defectRate));
    const openNcrs = ncrs.filter((x) => x.status !== 'closed');
    return result(
      query,
      `${inspections.length} inspections with an average defect rate of ${pct(rate)}; ${openNcrs.length} NCRs are open.`,
      {
        visualType: 'list',
        data: openNcrs.slice(0, 8).map((x) => ({ NCR: x.ncrNumber ?? x.title, Severity: x.severity, Product: x.productName ?? '—' })),
        relatedQueries: ['What is our OEE?', 'Show downtime by reason'],
      },
    );
  }

  const orders = await api.getWorkOrders();
  const counts = new Map<string, number>();
  for (const w of orders) counts.set(w.status, (counts.get(w.status) ?? 0) + 1);
  const now = Date.now();
  const late = orders.filter(
    (w) => !['Completed', 'Closed', 'Cancelled'].includes(w.status) && w.plannedEndDate && new Date(w.plannedEndDate).getTime() < now,
  );
  return result(query, `${orders.length} work orders on record; ${late.length} open ones are past their planned end date.`, {
    visualType: 'table',
    data: Array.from(counts.entries()).map(([Status, Count]) => ({ Status, Count })),
    insights: late.slice(0, 5).map((w) => `${w.workOrderNumber} (${w.itemName}) planned to end ${String(w.plannedEndDate).slice(0, 10)}`),
    relatedQueries: ['What is our OEE?', 'Show downtime by reason', 'Which machines need maintenance?', 'What is our defect rate?'],
  });
}
