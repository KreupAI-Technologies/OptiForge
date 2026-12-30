import { collect } from './RecordDialogs';

const fields = [{ name: 'driver', label: 'Driver' }, { name: 'km', label: 'Km', type: 'number' as const }, { name: 'note', label: 'Note' }];

it('sends a field emptied while editing as null', () => {
  expect(collect(fields, { driver: '', km: '12', note: '' }, { id: 'r1', driver: 'Ravi', km: 10, note: null })).toEqual({ driver: null, km: 12 });
});

it('leaves blanks out of a new record', () => {
  expect(collect(fields, { driver: '', km: '', note: 'x' })).toEqual({ note: 'x' });
});
