import { requireFields } from '../../../../src/common/validation/require-fields';

describe('requireFields', () => {
  it('accepts a body with every field', () => {
    expect(() => requireFields({ code: 'A', qty: 0 }, 'code', 'qty')).not.toThrow();
  });

  it('names what is missing', () => {
    expect(() => requireFields({ planNumber: '' }, 'planNumber')).toThrow(
      'A required field is missing: plan number',
    );
    const dto: { code?: string; name?: string | null } = { name: null };
    expect(() => requireFields(dto, 'code', 'name')).toThrow(
      'Required fields are missing: code, name',
    );
  });
});
