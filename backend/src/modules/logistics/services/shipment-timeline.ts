/**
 * The tracking timeline of a shipment, from what was recorded: its tracking
 * events (status changes, GPS arrivals, checkpoints, exceptions) and the dates
 * stored on the shipment itself. A milestone is only marked reached when an
 * event or a stored date says so; nothing is inferred from the current status
 * alone.
 */

export interface TimelineEventInput {
  eventType: string;
  eventTimestamp: Date | string;
  locationName?: string | null;
  description?: string | null;
  severity?: string | null;
  isException?: boolean | null;
  isResolved?: boolean | null;
  vehicleNumber?: string | null;
  driverName?: string | null;
  recordedBy?: string | null;
  dataSource?: string | null;
}

export interface TimelineShipmentInput {
  status: string;
  createdAt?: Date | string | null;
  dispatchedDate?: Date | string | null;
  actualPickupDate?: Date | string | null;
  actualDeliveryDate?: Date | string | null;
  estimatedDeliveryDate?: Date | string | null;
  plannedDeliveryDate?: Date | string | null;
  originName?: string | null;
  destinationName?: string | null;
  cancellationReason?: string | null;
}

export type MilestoneKey = 'created' | 'dispatched' | 'in_transit' | 'delivered' | 'cancelled';

export interface TimelineMilestone {
  key: MilestoneKey;
  label: string;
  reached: boolean;
  /** When it happened (or, for delivery not yet made, the expected date). */
  at: string | null;
  expected: boolean;
  location: string | null;
  detail: string | null;
}

export interface ShipmentTimeline {
  milestones: TimelineMilestone[];
  /** Every recorded event, oldest first. */
  events: Array<TimelineEventInput & { eventTimestamp: string }>;
  currentLocation: string | null;
  lastUpdate: string | null;
  openExceptions: number;
}

const iso = (d: Date | string | null | undefined): string | null => {
  if (!d) return null;
  const t = new Date(d);
  return Number.isNaN(t.getTime()) ? null : t.toISOString();
};

const EVENT_FOR: Record<Exclude<MilestoneKey, 'cancelled'>, string[]> = {
  created: ['Shipment Created'],
  dispatched: ['Dispatched', 'Picked Up'],
  in_transit: [
    'In Transit',
    'Checkpoint Reached',
    'Location Update',
    'Out for Delivery',
    'Warehouse Departure',
    'Warehouse Arrival',
  ],
  delivered: ['Delivered'],
};

export function buildShipmentTimeline(
  shipment: TimelineShipmentInput,
  rawEvents: TimelineEventInput[],
): ShipmentTimeline {
  const events = rawEvents
    .map((e) => ({ ...e, eventTimestamp: iso(e.eventTimestamp) }))
    .filter((e): e is TimelineEventInput & { eventTimestamp: string } => !!e.eventTimestamp)
    .sort((a, b) => a.eventTimestamp.localeCompare(b.eventTimestamp));

  const first = (types: string[]) => events.find((e) => types.includes(e.eventType));

  const createdEv = first(EVENT_FOR.created);
  const dispatchedEv = first(EVENT_FOR.dispatched);
  const transitEv = first(EVENT_FOR.in_transit);
  const deliveredEv = first(EVENT_FOR.delivered);
  const cancelledEv = first(['Cancelled']);

  const createdAt = createdEv?.eventTimestamp ?? iso(shipment.createdAt);
  const dispatchedAt =
    dispatchedEv?.eventTimestamp ?? iso(shipment.dispatchedDate) ?? iso(shipment.actualPickupDate);
  const deliveredAt = deliveredEv?.eventTimestamp ?? iso(shipment.actualDeliveryDate);
  const expectedAt = iso(shipment.estimatedDeliveryDate) ?? iso(shipment.plannedDeliveryDate);

  const milestones: TimelineMilestone[] = [
    {
      key: 'created',
      label: 'Shipment created',
      reached: !!createdAt,
      at: createdAt,
      expected: false,
      location: createdEv?.locationName ?? shipment.originName ?? null,
      detail: createdEv?.description ?? null,
    },
    {
      key: 'dispatched',
      label: 'Dispatched',
      reached: !!dispatchedAt,
      at: dispatchedAt,
      expected: false,
      location: dispatchedEv?.locationName ?? (dispatchedAt ? (shipment.originName ?? null) : null),
      detail: dispatchedEv
        ? [dispatchedEv.vehicleNumber, dispatchedEv.driverName].filter(Boolean).join(' · ') ||
          dispatchedEv.description ||
          null
        : null,
    },
    {
      key: 'in_transit',
      label: 'In transit',
      reached: !!transitEv,
      at: transitEv?.eventTimestamp ?? null,
      expected: false,
      location: transitEv?.locationName ?? null,
      detail: transitEv?.description ?? null,
    },
  ];

  if (shipment.status === 'Cancelled' || cancelledEv) {
    milestones.push({
      key: 'cancelled',
      label: 'Cancelled',
      reached: true,
      at: cancelledEv?.eventTimestamp ?? null,
      expected: false,
      location: null,
      detail: cancelledEv?.description ?? shipment.cancellationReason ?? null,
    });
  } else {
    milestones.push({
      key: 'delivered',
      label: 'Delivered',
      reached: !!deliveredAt,
      at: deliveredAt ?? expectedAt,
      expected: !deliveredAt && !!expectedAt,
      location:
        deliveredEv?.locationName ?? (deliveredAt ? (shipment.destinationName ?? null) : null),
      detail: deliveredEv?.description ?? null,
    });
  }

  const located = [...events].reverse().find((e) => e.locationName);
  const last = events[events.length - 1];
  return {
    milestones,
    events,
    currentLocation: located?.locationName ?? null,
    lastUpdate: last?.eventTimestamp ?? null,
    openExceptions: events.filter((e) => e.isException && !e.isResolved).length,
  };
}
