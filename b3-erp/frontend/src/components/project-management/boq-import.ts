import type { BoqLineInput } from '@/services/pm-execution.service';

/** Map a spreadsheet row (any common header spelling) to a BOQ line. */
export function boqRowToLine(row: Record<string, unknown>): BoqLineInput | null {
  const get = (...keys: string[]) => {
    for (const k of Object.keys(row)) {
      if (keys.includes(k.toLowerCase().replace(/[^a-z]/g, ''))) return String(row[k] ?? '').trim();
    }
    return '';
  };
  const description = get('description', 'item', 'itemdescription', 'name');
  if (!description) return null;
  const num = (v: string) => Number(v.replace(/,/g, ''));
  return {
    description,
    quantity: num(get('quantity', 'qty')),
    rate: num(get('rate', 'unitprice', 'price')),
    unit: get('unit', 'uom') || 'PCS',
    category: get('category') || undefined,
    specifications: get('specifications', 'specs', 'remarks') || undefined,
    itemCode: get('itemcode', 'code', 'sku') || undefined,
  };
}

/** What the API would refuse (or what is clearly a typo) on one line. */
export function boqLineIssues(line: Pick<BoqLineInput, 'description' | 'quantity' | 'rate'>): string[] {
  const issues: string[] = [];
  if (!line.description.trim()) issues.push('Description is empty');
  if (line.description.length > 500) issues.push('Description is over 500 characters');
  if (!Number.isFinite(line.quantity)) issues.push('Quantity is not a number');
  else if (line.quantity <= 0) issues.push('Quantity must be above 0');
  if (!Number.isFinite(line.rate)) issues.push('Rate is not a number');
  else if (line.rate < 0) issues.push('Rate cannot be negative');
  return issues;
}

/** BOQ name from the upload form: version plus the optional description. */
export function boqName(version: string, description: string): string {
  const v = version.trim() || '1.0';
  const d = description.trim();
  return d ? `BOQ v${v} - ${d}`.slice(0, 255) : `BOQ v${v}`;
}

export const isSpreadsheet = (fileName: string) => /\.(xlsx|xls|csv)$/i.test(fileName);
