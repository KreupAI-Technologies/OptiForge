'use client';

import { useEmployeeOptions, withValue } from '@/lib/use-employee-options';

/**
 * <option> rows for a native <select> of the company's employees. The option
 * value is the employee's name (screens that store a display name) or id.
 * A saved value that is not an employee (left company, or a team name) stays
 * selectable so editing a record never silently drops it.
 */
export function EmployeeOptions({
  value,
  valueKey = 'name',
  extra = [],
}: {
  /** The select's current value, kept as an option if not in the list. */
  value?: string | null;
  valueKey?: 'name' | 'id';
  /** Non-person choices offered after the employees, e.g. a team. */
  extra?: string[];
}) {
  const employees = useEmployeeOptions();
  if (valueKey === 'id') {
    const known = employees.some((e) => e.id === value);
    return (
      <>
        {value && !known && <option value={value}>{value}</option>}
        {employees.map((e) => (
          <option key={e.id} value={e.id}>
            {e.name}
            {e.designation ? ` - ${e.designation}` : ''}
          </option>
        ))}
      </>
    );
  }
  const names = withValue([...employees.map((e) => e.name), ...extra.filter((x) => !employees.some((e) => e.name === x))], value);
  return (
    <>
      {names.map((n) => (
        <option key={n} value={n}>
          {n}
        </option>
      ))}
    </>
  );
}
