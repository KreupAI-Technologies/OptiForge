type Bag = Record<string, any>;

export interface RecordShape {
  /** Names the screens use, and the column the API keeps each one under. */
  names?: Record<string, string>;
  /** Column holding a JSON object for the fields that have no column of their own. */
  bag?: string;
  extras?: string[];
}

const isBag = (v: unknown): v is Bag => typeof v === 'object' && v !== null && !Array.isArray(v);

/**
 * What to send for a form. The API drops any field it has no column for, so a
 * screen's own names are translated and the rest goes into the JSON column.
 */
export function toRecord({ names = {}, bag, extras = [] }: RecordShape, form: Bag): Bag {
  const out: Bag = {};
  const extra: Bag = {};
  for (const [key, value] of Object.entries(form)) {
    if (value === undefined) continue;
    if (bag && extras.includes(key)) extra[key] = value;
    else if (!names[key]) out[key] = value;
    else if (form[names[key]] === undefined) out[names[key]] = value;
  }
  if (bag && Object.keys(extra).length)
    out[bag] = { ...(isBag(form[bag]) ? form[bag] : {}), ...extra };
  return out;
}

/** A record with the screens' names and the JSON column's fields added; its own columns win. */
export function fromRecord<T>({ names = {}, bag, extras = [] }: RecordShape, record: T): T {
  if (!isBag(record)) return record;
  const row: Bag = record;
  const out: Bag = { ...row };
  const kept = bag && isBag(row[bag]) ? row[bag] : {};
  for (const key of extras) if (kept[key] !== undefined) out[key] = kept[key];
  for (const [name, column] of Object.entries(names)) out[name] ??= row[column];
  return out as T;
}

/** An update that keeps the JSON fields this form does not show. */
export async function toRecordUpdate(
  shape: RecordShape,
  form: Bag,
  load: () => Promise<Bag>
): Promise<Bag> {
  const out = toRecord(shape, form);
  const { bag } = shape;
  if (!bag || out[bag] === undefined) return out;
  const saved = (await load())?.[bag];
  return { ...out, [bag]: { ...(isBag(saved) ? saved : {}), ...out[bag] } };
}
