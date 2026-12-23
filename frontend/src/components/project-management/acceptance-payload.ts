/** Turns what the customer acceptance dialogs collect into the fields the record is saved under. */

type Row = Record<string, unknown>;

const filled = (rows: Row[], key: string) => rows.filter((r) => String(r[key] ?? '').trim() !== '');

export function criteriaPayload(criteria: Row[]) {
  const kept = filled(criteria, 'criterion');
  const met = kept.filter((c) => c.status === 'Met').length;
  const waived = kept.filter((c) => c.status === 'Waived').length;
  return {
    acceptanceCriteria: kept,
    totalCriteria: kept.length,
    criteriaMet: met,
    criteriaPending: kept.length - met - waived,
  };
}

export function documentationPayload(docs: Row[]) {
  const kept = filled(docs, 'documentName');
  const pending = kept.filter((d) => d.status === 'Pending' || d.status === 'Rejected').length;
  return {
    documentation: kept,
    totalDocuments: kept.length,
    docsSubmitted: kept.length - pending,
    docsPending: pending,
  };
}

/** New punch items go after the ones the record already has. */
export function punchListPayload(
  saved: { defectsList?: unknown[] | null; punchListItems?: number; completedPunchItems?: number },
  items: Row[],
) {
  const added = filled(items, 'item');
  return {
    defectsList: [...(saved.defectsList ?? []), ...added],
    punchListItems: (Number(saved.punchListItems) || 0) + added.length,
    completedPunchItems:
      (Number(saved.completedPunchItems) || 0) + added.filter((i) => i.status === 'Completed').length,
  };
}

export function trainingPayload(details: Row | null | undefined, form: Row) {
  const { completed, ...training } = form;
  return { trainingCompleted: Boolean(completed), details: { ...details, training } };
}

export function warrantyPayload(details: Row | null | undefined, form: Row) {
  const { amcCost, terms, ...columns } = form;
  return { ...columns, details: { ...details, warranty: { amcCost, terms } } };
}

export function signingPayload(details: Row | null | undefined, form: Row) {
  const { designation, witnessDesignation, ...columns } = form;
  return {
    ...columns,
    signedByDesignation: designation,
    overallStatus: 'Accepted',
    details: { ...details, witnessDesignation },
  };
}
