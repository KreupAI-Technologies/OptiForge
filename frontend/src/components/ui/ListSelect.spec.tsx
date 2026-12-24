import { fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { ListSelect } from './ListSelect';
import { setOptionLists, type OptionList } from '@/lib/option-lists';

const list = (key: string, defaultValue: string | null = null): OptionList => ({
  key,
  name: key,
  module: 'Test',
  locked: false,
  source: null,
  defaultValue,
  values: [
    { value: 'low', label: 'Low', isActive: true },
    { value: 'high', label: 'High', isActive: true },
    { value: 'old', label: 'Old one', isActive: false },
  ],
});

function Form({ of, value = '', keepEmpty = false }: { of: string; value?: string; keepEmpty?: boolean }) {
  const [form, setForm] = useState({ a: value });
  return (
    <ListSelect list={of} keepEmpty={keepEmpty} aria-label="a" value={form.a} onChange={(e) => setForm({ ...form, a: e.target.value })}>
      <option value="">Choose</option>
    </ListSelect>
  );
}
const field = () => screen.getByLabelText('a') as HTMLSelectElement;

describe('ListSelect', () => {
  beforeEach(() => setOptionLists([list('plain'), list('preset', 'high')]));

  it('starts on the first value, or on the default the company set', () => {
    const { unmount } = render(<Form of="plain" />);
    expect(field().value).toBe('low');
    unmount();
    render(<Form of="preset" />);
    expect(field().value).toBe('high');
  });

  it('leaves a filter or a record being edited as it is', () => {
    const { unmount } = render(<Form of="preset" keepEmpty />);
    expect(field().value).toBe('');
    unmount();
    render(<Form of="preset" value="low" />);
    expect(field().value).toBe('low');
  });

  it('still shows a stored value that is hidden or unknown, but offers no hidden one', () => {
    const { unmount } = render(<Form of="plain" value="old" />);
    expect(field().selectedOptions[0].text).toBe('Old one');
    fireEvent.change(field(), { target: { value: 'high' } });
    expect(screen.queryByText('Old one')).toBeNull();
    unmount();
    render(<Form of="plain" value="custom" />);
    expect(field().selectedOptions[0].text).toBe('custom');
  });
});
