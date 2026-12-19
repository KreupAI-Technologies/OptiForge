/**
 * Figures for the personalized production dashboard, from the same records
 * the role views read: work orders, OEE records, maintenance requests, NCRs
 * and operator workstations. Null means "no records to measure from".
 */
export interface DashboardAlert {
  level: 'critical' | 'warning' | 'info';
  message: string;
}

export interface DashboardFigures {
  avgOee: number | null;
  produced: number;
  planned: number;
  qualityRate: number | null;
  defectRate: number | null;
  onTimeRate: number | null;
  openOrders: number;
  inProgress: number;
  lateOrders: number;
  openNcrs: number;
  machines: { name: string; status: 'running' | 'idle' | 'warning' | 'offline' }[];
  maintenance: { title: string; detail: string }[];
  alerts: DashboardAlert[];
}

const OPEN_WO = ['Released', 'In Progress', 'On Hold'];
const num = (v: unknown) => (Number.isFinite(Number(v)) ? Number(v) : 0);

function machineStatus(status: unknown): DashboardFigures['machines'][number]['status'] {
  const s = String(status ?? '').toLowerCase();
  if (/run|busy|active|occupied|in.?use/.test(s)) return 'running';
  if (/maint|break|fault|error|down/.test(s)) return 'warning';
  if (/off|inactive|disabled/.test(s)) return 'offline';
  return 'idle';
}

export function dashboardFigures(
  workOrders: any[],
  oee: any[],
  maintenance: any[],
  ncrs: any[],
  stations: any[],
  now = new Date(),
): DashboardFigures {
  const open = workOrders.filter((w) => OPEN_WO.includes(w.status));
  const done = workOrders.filter((w) => ['Completed', 'Closed'].includes(w.status));
  const late = open.filter((w) => w.plannedEndDate && new Date(w.plannedEndDate) < now);
  const producedAll = workOrders.reduce((s, w) => s + num(w.producedQuantity), 0);
  const rejected = workOrders.reduce((s, w) => s + num(w.rejectedQuantity), 0);
  const oeeValues = oee.map((r) => Number(r.oee)).filter(Number.isFinite);
  const onTime = done.filter((w) => w.actualEndDate && w.plannedEndDate && new Date(w.actualEndDate) <= new Date(w.plannedEndDate));
  const openMaint = maintenance.filter((m) => !['completed', 'rejected', 'cancelled'].includes(String(m.status).toLowerCase()));
  const openNcrs = ncrs.filter((x) => !['closed', 'cancelled'].includes(String(x.status).toLowerCase()));
  const round1 = (v: number) => Math.round(v * 10) / 10;

  const alerts: DashboardAlert[] = [
    ...openNcrs
      .filter((x) => ['critical', 'major'].includes(String(x.severity).toLowerCase()))
      .map((x) => ({
        level: String(x.severity).toLowerCase() === 'critical' ? ('critical' as const) : ('warning' as const),
        message: `NCR ${x.ncrNumber ?? ''} ${x.title ?? x.productName ?? ''}`.replace(/\s+/g, ' ').trim(),
      })),
    ...late.map((w) => ({ level: 'warning' as const, message: `${w.workOrderNumber} is past its planned end` })),
    ...openMaint
      .filter((m) => ['urgent', 'critical', 'high'].includes(String(m.priority).toLowerCase()))
      .map((m) => ({ level: 'info' as const, message: `Maintenance: ${m.title ?? m.requestNumber ?? m.equipmentName ?? 'request'} (${m.priority})` })),
  ].slice(0, 5);

  return {
    avgOee: oeeValues.length ? round1(oeeValues.reduce((a, b) => a + b, 0) / oeeValues.length) : null,
    produced: open.reduce((s, w) => s + num(w.producedQuantity), 0),
    planned: open.reduce((s, w) => s + num(w.plannedQuantity), 0),
    qualityRate: producedAll ? round1(((producedAll - rejected) / producedAll) * 100) : null,
    defectRate: producedAll ? round1((rejected / producedAll) * 100) : null,
    onTimeRate: done.length ? round1((onTime.length / done.length) * 100) : null,
    openOrders: open.length,
    inProgress: workOrders.filter((w) => w.status === 'In Progress').length,
    lateOrders: late.length,
    openNcrs: openNcrs.length,
    machines: stations.slice(0, 12).map((s) => ({
      name: s.workstationCode ?? s.workstationName ?? '',
      status: machineStatus(s.status),
    })),
    maintenance: openMaint.slice(0, 5).map((m) => ({
      title: m.title ?? m.requestNumber ?? m.equipmentName ?? 'Maintenance request',
      detail: [m.priority, m.scheduledDate ?? m.requestedDate].filter(Boolean).join(' · '),
    })),
    alerts,
  };
}
