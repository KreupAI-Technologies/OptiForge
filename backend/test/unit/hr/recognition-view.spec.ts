import { canSee, recognitionView } from '../../../src/modules/hr/services/recognition.service';

const actor = { userId: 'u1', employeeId: 'e1', name: 'Me' };

describe('recognition visibility and likes', () => {
  it('shows private recognitions only to sender and recipient', () => {
    const r = { visibility: 'private', fromEmployeeId: 'e2', toEmployeeId: 'e3' };
    expect(canSee(r as any, actor)).toBe(false);
    expect(canSee({ ...r, toEmployeeId: 'e1' } as any, actor)).toBe(true);
    expect(canSee({ ...r, visibility: 'public' } as any, actor)).toBe(true);
    expect(canSee(r as any, { userId: 'u9', employeeId: null, name: 'hr' })).toBe(false);
  });

  it('hides liker ids and reports likedByMe and mine', () => {
    const v = recognitionView(
      { id: 'r', fromEmployeeId: 'e1', likedBy: ['u1', 'u2'], likes: 7 } as any,
      actor,
    );
    expect(v).toMatchObject({ likes: 2, likedByMe: true, mine: true });
    expect('likedBy' in v).toBe(false);
  });
});
