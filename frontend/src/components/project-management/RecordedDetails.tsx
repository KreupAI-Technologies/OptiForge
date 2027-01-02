import { dateText } from '@/lib/date-text';

const show = (value: unknown): string => {
  if (value === true) return 'Yes';
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}/.test(value)) return dateText(value);
  return String(value);
};

/** The fields of a record that have a value, by their labels. A list is shown one entry per line. */
export default function RecordedDetails({ title, row, labels }: { title: string; row: object; labels: Record<string, string> }) {
  const values = row as Record<string, unknown>;
  const filled = Object.entries(labels).filter(([key]) => {
    const v = values[key];
    return v !== undefined && v !== null && v !== '' && v !== false && !(Array.isArray(v) && v.length === 0);
  });
  if (!filled.length) return null;
  return (
    <div>
      <h3 className="mb-2 text-sm font-semibold text-gray-900">{title}</h3>
      <dl className="grid grid-cols-1 gap-2 rounded-lg border border-gray-200 bg-white p-3 sm:grid-cols-2">
        {filled.map(([key, label]) => {
          const v = values[key];
          return (
            <div key={key}>
              <dt className="text-xs text-gray-600">{label}</dt>
              <dd className="whitespace-pre-line text-sm text-gray-900">{Array.isArray(v) ? v.map(show).join('\n') : show(v)}</dd>
            </div>
          );
        })}
      </dl>
    </div>
  );
}
