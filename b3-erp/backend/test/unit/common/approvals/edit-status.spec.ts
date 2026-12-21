import { BadRequestException } from '@nestjs/common';
import { EditableStatusMoves, editableStatus } from '../../../../src/common/approvals/edit-status';

describe('editableStatus', () => {
  type S = 'Draft' | 'Submitted' | 'Active' | 'Inactive';
  const moves: EditableStatusMoves<S> = { Active: ['Inactive'], Submitted: ['Draft'] };
  const st = (v: S) => v;
  it('ignores a missing or unchanged status', () => {
    expect(editableStatus(st('Draft'), undefined, moves)).toBeUndefined();
    expect(editableStatus(st('Draft'), st('Draft'), moves)).toBeUndefined();
  });
  it('allows the listed moves', () => {
    expect(editableStatus(st('Active'), st('Inactive'), moves)).toBe('Inactive');
    expect(editableStatus(st('Submitted'), st('Draft'), moves)).toBe('Draft');
  });
  it('refuses approving or posting by edit', () => {
    expect(() => editableStatus(st('Draft'), st('Active'), moves, 'BOM')).toThrow(
      BadRequestException,
    );
    expect(() => editableStatus(st('Submitted'), st('Active'), moves)).toThrow(/approve/);
  });
});
