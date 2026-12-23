import { namesFrom } from './names';

const ID = '0423d9b1-f777-4ba4-9df7-5a908b78958c';

describe('namesFrom', () => {
  const nameOf = namesFrom(new Map([[ID, 'Welding']]));

  it('turns an id into the name of its record', () => expect(nameOf(ID)).toBe('Welding'));
  it('keeps text that is already a name', () => expect(nameOf('Assembly')).toBe('Assembly'));
  it('never shows an id it cannot name', () => expect(nameOf('11111111-f777-4ba4-9df7-5a908b78958c')).toBe(''));
  it('gives an empty text for a missing value', () => expect(nameOf(undefined)).toBe(''));
});
