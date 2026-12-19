/**
 * GST on a purchase or sale is CGST+SGST when supplier and recipient are in
 * the same state, IGST otherwise. The first two digits of a GSTIN are the
 * state code, so two GSTINs decide it. Null when either GSTIN is missing or
 * malformed: the user picks the tax type then.
 */
export function gstSupplyType(
  ourGstin?: string | null,
  theirGstin?: string | null,
): 'CGST+SGST' | 'IGST' | null {
  const code = (g?: string | null) => {
    const m = /^\s*(\d{2})[A-Z0-9]{13}\s*$/i.exec(g ?? '');
    return m ? m[1] : null;
  };
  const ours = code(ourGstin);
  const theirs = code(theirGstin);
  if (!ours || !theirs) return null;
  return ours === theirs ? 'CGST+SGST' : 'IGST';
}
