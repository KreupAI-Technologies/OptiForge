/**
 * What a project's delivery looks like from its shipments and delivery
 * coordination, and the pickup / site notification written from it. Only
 * recorded values are used; missing ones are left out of the message.
 */
export interface NotifyShipment {
  shipmentNumber: string;
  status: string;
  totalPackages?: number | string | null;
  totalWeight?: number | string | null;
  destinationName?: string | null;
  destinationCity?: string | null;
  destinationState?: string | null;
  plannedPickupDate?: string | null;
  plannedDeliveryDate?: string | null;
  transportCompanyName?: string | null;
}

export interface NotifyCoordination {
  siteAddress?: string | null;
  preferredDate?: string | null;
  preferredTime?: string | null;
  timeSlot?: string | null;
  contactName?: string | null;
  contactPhone?: string | null;
}

export interface DeliverySummary {
  shipments: string[];
  packages: number;
  weightKg: number;
  destination: string;
  pickupDate: string | null;
  deliveryDate: string | null;
  deliveryWindow: string;
  carriers: string[];
}

const num = (v: unknown) => Number(v ?? 0) || 0;
const earliest = (dates: Array<string | null | undefined>) =>
  dates.filter((d): d is string => !!d).sort()[0] ?? null;
const fmtDate = (iso: string | null) =>
  iso ? new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '';

export function deliverySummary(shipments: NotifyShipment[], c?: NotifyCoordination | null): DeliverySummary {
  const open = shipments.filter((s) => s.status !== 'Cancelled');
  const first = open[0];
  const place = first ? [first.destinationCity, first.destinationState].filter(Boolean).join(', ') : '';
  return {
    shipments: open.map((s) => s.shipmentNumber),
    packages: open.reduce((t, s) => t + num(s.totalPackages), 0),
    weightKg: Math.round(open.reduce((t, s) => t + num(s.totalWeight), 0) * 100) / 100,
    destination: c?.siteAddress || place || first?.destinationName || '',
    pickupDate: earliest(open.map((s) => s.plannedPickupDate)),
    deliveryDate: c?.preferredDate || earliest(open.map((s) => s.plannedDeliveryDate)),
    deliveryWindow: [c?.timeSlot, c?.preferredTime].filter(Boolean).join(' '),
    carriers: [...new Set(open.map((s) => s.transportCompanyName).filter((x): x is string => !!x))],
  };
}

export function notifyMessage(
  audience: 'transporter' | 'site',
  project: { name: string; clientName: string; projectCode?: string },
  d: DeliverySummary,
  company: string,
): { subject: string; message: string } {
  const ref = project.projectCode ? `${project.name} (${project.projectCode})` : project.name;
  const lines: string[] = [];
  if (audience === 'transporter') {
    lines.push('Dear Transporter,', '', 'Please arrange pickup for the following shipment.', '');
  } else {
    lines.push('Hello,', '', `Materials for ${ref} are scheduled for delivery to site. Please plan the installation.`, '');
  }
  lines.push(`Project: ${ref}`, `Customer: ${project.clientName}`);
  if (d.shipments.length) lines.push(`Shipments: ${d.shipments.join(', ')}`);
  if (audience === 'transporter' && d.pickupDate) lines.push(`Pickup date: ${fmtDate(d.pickupDate)}`);
  if (d.deliveryDate) lines.push(`Delivery date: ${fmtDate(d.deliveryDate)}${d.deliveryWindow ? `, ${d.deliveryWindow}` : ''}`);
  if (d.destination) lines.push(`Destination: ${d.destination}`);
  if (d.packages) lines.push(`Packages: ${d.packages}`);
  if (d.weightKg) lines.push(`Total weight: ${d.weightKg} kg`);
  lines.push('');
  lines.push(audience === 'transporter' ? 'Please confirm and share the vehicle and driver details.' : 'Please confirm the team and schedule.');
  lines.push('', 'Regards,', company ? `Logistics team, ${company}` : 'Logistics team');
  return {
    subject: audience === 'transporter' ? `Pickup request - ${ref}` : `Delivery to site - ${ref}`,
    message: lines.join('\n'),
  };
}
