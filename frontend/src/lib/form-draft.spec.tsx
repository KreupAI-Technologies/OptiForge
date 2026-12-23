import { fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { setPath, useFormDraft, withSaved } from './form-draft';

describe('setPath / withSaved', () => {
  it('sets a nested value without touching the original', () => {
    const before = { address: { city: 'Pune', zip: '1' } };
    expect(setPath(before, 'address.city', 'Goa')).toEqual({ address: { city: 'Goa', zip: '1' } });
    expect(before.address.city).toBe('Pune');
    expect(setPath({}, 'a.b.c', 1)).toEqual({ a: { b: { c: 1 } } });
  });

  it('keeps defaults for what was never saved', () => {
    const base = { type: 'Main', budget: { annual: 0, currency: 'INR' }, tags: ['x'] };
    expect(withSaved(base, { budget: { annual: 5 }, tags: [] })).toEqual({
      type: 'Main',
      budget: { annual: 5, currency: 'INR' },
      tags: [],
    });
    expect(withSaved(base, null)).toBe(base);
  });
});

function Form({ onSave }: { onSave: (d: unknown) => void }) {
  const { draft, onFieldChange } = useFormDraft<any>();
  const [tab, setTab] = useState(1);
  return (
    <>
      <div onChange={onFieldChange}>
        {tab === 1 && (
          <input aria-label="city" data-field="address.city" defaultValue={draft?.address?.city} />
        )}
        {tab === 2 && (
          <>
            <input aria-label="area" type="number" data-field="area" />
            <textarea aria-label="lines" data-field="lines" data-list />
            <input aria-label="hr" type="checkbox" data-field="depts" data-option="HR" />
            <input aria-label="it" type="checkbox" data-field="depts" data-option="IT" />
            <input aria-label="on" type="checkbox" data-field="enabled" />
          </>
        )}
      </div>
      <button onClick={() => setTab(3 - tab)}>tab</button>
      <button onClick={() => onSave(draft)}>save</button>
    </>
  );
}

it('collects every kind of field and keeps it across tabs', () => {
  const onSave = jest.fn();
  render(<Form onSave={onSave} />);
  fireEvent.change(screen.getByLabelText('city'), { target: { value: 'Goa' } });
  fireEvent.click(screen.getByText('tab'));
  fireEvent.change(screen.getByLabelText('area'), { target: { value: '12.5' } });
  fireEvent.change(screen.getByLabelText('lines'), { target: { value: 'ovens, sinks,' } });
  for (const box of ['hr', 'it', 'hr', 'on']) fireEvent.click(screen.getByLabelText(box));
  fireEvent.click(screen.getByText('tab'));
  expect(screen.getByLabelText('city')).toHaveValue('Goa');
  fireEvent.click(screen.getByText('save'));
  expect(onSave).toHaveBeenCalledWith({
    address: { city: 'Goa' },
    area: 12.5,
    lines: ['ovens', 'sinks'],
    depts: ['IT'],
    enabled: true,
  });
});
