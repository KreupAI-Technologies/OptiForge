/**
 * Which BOM lines can be reserved from stock for a project. Free stock per
 * item = available stock minus quantities other pending reservations hold.
 * Lines this project already reserved are skipped; a line is reserved in
 * full or not at all (the shortfall goes to a purchase requisition).
 */
export function planReservations(
  projectId: string,
  lines: { id: string; itemId: string; quantity: number }[],
  available: Map<string, number>,
  held: { projectId: string; bomDetailId: string | null; itemId: string; quantity: number }[],
): { bomDetailId: string; itemId: string; quantity: number }[] {
  const free = new Map(available);
  for (const h of held) free.set(h.itemId, (free.get(h.itemId) ?? 0) - h.quantity);
  const already = new Set(
    held.filter((h) => h.projectId === projectId && h.bomDetailId).map((h) => h.bomDetailId),
  );
  const out: { bomDetailId: string; itemId: string; quantity: number }[] = [];
  for (const line of lines) {
    if (!line.itemId || line.quantity <= 0 || already.has(line.id)) continue;
    const left = free.get(line.itemId) ?? 0;
    if (left < line.quantity) continue;
    free.set(line.itemId, left - line.quantity);
    out.push({ bomDetailId: line.id, itemId: line.itemId, quantity: line.quantity });
  }
  return out;
}
