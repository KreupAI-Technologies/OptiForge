'use client';

import React, { useState } from 'react';
import { crmService, asArray, type CrmActivityRecord } from '@/services/crm.service';
import { ActivityRecordDialog, type ActivityKind, type ActivityRecordInput } from './ActivityRecordDialog';

/** The CRM record an activity is logged against. */
export interface ActivityTarget {
  relatedType: 'lead' | 'contact' | 'opportunity' | 'customer' | 'interaction';
  relatedId: string;
  /** Display name of the record (shown in activity lists). */
  relatedTo: string;
  contactName?: string | null;
  contactId?: string | null;
  customerId?: string | null;
}

/**
 * "Log call / Schedule meeting / Add note / Log email" on a CRM record page:
 * open(kind) shows the activity dialog, and saving stores a
 * crm_activity_records row linked to the record. Render `dialog` once.
 */
export function useRecordActivity(
  target: ActivityTarget | null,
  onSaved?: (kind: ActivityKind, data: ActivityRecordInput) => void | Promise<void>,
) {
  const [kind, setKind] = useState<ActivityKind | null>(null);
  const [prefill, setPrefill] = useState<Partial<ActivityRecordInput>>({});

  const open = (k: ActivityKind, initial: Partial<ActivityRecordInput> = {}) => {
    setPrefill(initial);
    setKind(k);
  };

  const save = async (data: ActivityRecordInput) => {
    if (!target) return;
    await crmService.activityRecords.create({
      ...data,
      relatedType: target.relatedType,
      relatedId: target.relatedId,
      relatedTo: target.relatedTo,
      contactName: data.contactName ?? target.contactName ?? null,
      ...(target.contactId ? { contactId: target.contactId } : {}),
      ...(target.customerId ? { customerId: target.customerId } : {}),
    });
    const saved = kind;
    setKind(null);
    if (saved) await onSaved?.(saved, data);
  };

  const dialog =
    kind && target ? (
      <ActivityRecordDialog
        mode="create"
        type={kind}
        subtitle={target.relatedTo}
        initial={{ relatedType: target.relatedType, relatedTo: target.relatedTo, contactName: target.contactName ?? null, ...prefill }}
        onClose={() => setKind(null)}
        onSave={save}
      />
    ) : null;

  return { open, dialog };
}

/** Opens the user's mail client addressed to `email` (no-op without one). */
export function openMailTo(email?: string | null, subject?: string): boolean {
  if (!email) return false;
  const q = subject ? `?subject=${encodeURIComponent(subject)}` : '';
  window.location.href = `mailto:${email}${q}`;
  return true;
}

/** Starts a call through the device's dialler (no-op without a number). */
export function openTel(phone?: string | null): boolean {
  const digits = (phone ?? '').replace(/[^+\d]/g, '');
  if (!digits) return false;
  window.location.href = `tel:${digits}`;
  return true;
}

/** The activity records linked to a CRM record, newest first; reloads when `reloadKey` changes. */
export function useLinkedActivities(relatedType: ActivityTarget['relatedType'], relatedId: string | undefined, reloadKey = 0) {
  const [rows, setRows] = useState<CrmActivityRecord[]>([]);
  React.useEffect(() => {
    if (!relatedId) return;
    let live = true;
    crmService.activityRecords
      .getAll({ relatedType, relatedId } as any)
      .then((r) => {
        const list = asArray<CrmActivityRecord>(r).sort((a: any, b: any) =>
          String(b.scheduledAt ?? b.createdAt ?? '').localeCompare(String(a.scheduledAt ?? a.createdAt ?? '')),
        );
        if (live) setRows(list);
      })
      .catch(() => live && setRows([]));
    return () => {
      live = false;
    };
  }, [relatedType, relatedId, reloadKey]);
  return rows;
}
