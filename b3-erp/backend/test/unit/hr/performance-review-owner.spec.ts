import { ForbiddenException } from '@nestjs/common';
import { TenantContext } from '../../../src/common/tenancy/tenant-context';
import { PerformanceWorkflowService } from '../../../src/modules/hr/performance/performance-workflow.service';
import { ReviewStatus } from '../../../src/modules/hr/entities/performance-review.entity';

// Employee codes resolve to themselves, as if the login carried employee codes.
const ds: any = {
  getRepository: () => ({
    findOne: async ({ where }: any) => ({
      id: (Array.isArray(where) ? where[1] : where).employeeCode,
    }),
  }),
};

const rows = [
  {
    id: 'r1',
    employeeId: 'e-ravi',
    employeeName: 'Ravi',
    reviewerId: 'e-mgr',
    status: ReviewStatus.MANAGER_REVIEW,
  },
  {
    id: 'r2',
    employeeId: 'e-asha',
    employeeName: 'Asha',
    reviewerId: 'e-other',
    status: ReviewStatus.MANAGER_REVIEW,
  },
  {
    id: 'r3',
    employeeId: 'e-mgr',
    employeeName: 'Meera',
    reviewerId: 'e-mgr',
    status: ReviewStatus.MANAGER_REVIEW,
  },
  {
    id: 'r4',
    employeeId: 'e-ravi',
    employeeName: 'Ravi',
    reviewerId: 'e-mgr',
    status: ReviewStatus.COMPLETED,
  },
];

function service() {
  const reviews: any = {
    findOne: jest.fn(async ({ where }: any) => rows.find((r) => r.id === where.id) ?? null),
    find: jest.fn(async ({ where }: any) =>
      rows.filter((r) => Object.entries(where).every(([k, v]) => (r as any)[k] === v)),
    ),
    save: jest.fn(async (r: any) => r),
  };
  return new PerformanceWorkflowService({} as any, reviews, {} as any, ds);
}

const as = <T>(employeeId: string | undefined, fn: () => Promise<T>) =>
  TenantContext.run(
    { companyId: 'c1', userId: 'u', username: 'u', employeeId, isSystemAdmin: false } as any,
    fn,
  );

describe('performance review ownership', () => {
  it('refuses another employee submitting the self-assessment', async () => {
    await expect(
      as('e-asha', () => service().selfAssessment('r1', { rating: 4, comments: 'x' } as any)),
    ).rejects.toThrow(ForbiddenException);
  });

  it('refuses another employee acknowledging', async () => {
    await expect(as('e-asha', () => service().acknowledge('r4'))).rejects.toThrow(
      ForbiddenException,
    );
    await expect(as('e-ravi', () => service().acknowledge('r4'))).resolves.toMatchObject({
      isEmployeeAcknowledged: true,
    });
  });

  it('lists only my reviews', async () => {
    expect((await as('e-ravi', () => service().myReviews())).map((r) => r.id)).toEqual([
      'r1',
      'r4',
    ]);
    expect(await as(undefined, () => service().myReviews())).toEqual([]);
  });

  it('gives a manager the reviews assigned to them, never their own', async () => {
    expect((await as('e-mgr', () => service().managerQueue())).map((r) => r.id)).toEqual(['r1']);
    expect((await as(undefined, () => service().managerQueue(true))).map((r) => r.id)).toEqual([
      'r1',
      'r2',
      'r3',
    ]);
  });

  it('gives a login with no employee and no HR access nothing', async () => {
    expect(await as(undefined, () => service().managerQueue())).toEqual([]);
    await expect(
      as(undefined, () => service().selfAssessment('r1', { rating: 4, comments: 'x' } as any)),
    ).rejects.toThrow(ForbiddenException);
    await expect(as(undefined, () => service().acknowledge('r4'))).rejects.toThrow(
      ForbiddenException,
    );
  });

  it('lets only the assigned reviewer (or HR) write the manager review', async () => {
    await expect(
      as('e-asha', () => service().managerReview('r1', { rating: 4, comments: 'x' } as any)),
    ).rejects.toThrow(ForbiddenException);
    await expect(
      as(undefined, () => service().managerReview('r1', { rating: 4, comments: 'x' } as any)),
    ).rejects.toThrow(ForbiddenException);
  });
});

describe('peer feedback', () => {
  function withGoals(existing: any[] = []) {
    const reviews: any = {
      findOne: jest.fn(async ({ where }: any) => rows.find((r) => r.id === where.id) ?? null),
      find: jest.fn(async () => rows.filter((r) => r.status === ReviewStatus.MANAGER_REVIEW)),
    };
    const goals: any = {
      find: jest.fn(async () => existing),
      create: jest.fn((x: any) => x),
      save: jest.fn(async (x: any) => x),
    };
    return new PerformanceWorkflowService({} as any, reviews, goals, ds);
  }
  const body = { teamwork: 4, technical: 4, communication: 3, reliability: 5, comments: 'Solid' };

  it('records feedback from a colleague', async () => {
    const g: any = await as('e-asha', () => withGoals().peerFeedback('r1', body as any));
    expect(g.data).toMatchObject({ reviewId: 'r1', fromEmployeeId: 'e-asha', teamwork: 4 });
  });

  it('refuses own review, closed review and duplicates', async () => {
    await expect(as('e-ravi', () => withGoals().peerFeedback('r1', body as any))).rejects.toThrow(
      /own review/,
    );
    await expect(as('e-asha', () => withGoals().peerFeedback('r4', body as any))).rejects.toThrow(
      /closed/,
    );
    const dup = [{ data: { reviewId: 'r1', fromUserId: 'u' } }];
    await expect(
      as('e-asha', () => withGoals(dup).peerFeedback('r1', body as any)),
    ).rejects.toThrow(/already/);
  });

  it("lists colleagues' open reviews with given flag", async () => {
    const list = await as('e-ravi', () =>
      withGoals([{ data: { reviewId: 'r2', fromUserId: 'u' } }]).peerRequests(),
    );
    expect(list.map((r) => [r.id, r.feedbackGiven])).toEqual([
      ['r2', true],
      ['r3', false],
    ]);
    expect(Object.keys(list[0])).not.toContain('reviewerId');
  });

  it('shows peer feedback on a review only to its reviewer or HR', async () => {
    const fb = [{ data: { reviewId: 'r1', fromUserId: 'x' } }];
    await expect(as('e-asha', () => withGoals(fb).reviewPeerFeedback('r1'))).rejects.toThrow(
      ForbiddenException,
    );
    expect(await as('e-mgr', () => withGoals(fb).reviewPeerFeedback('r1'))).toHaveLength(1);
    expect(await as(undefined, () => withGoals(fb).reviewPeerFeedback('r1', true))).toHaveLength(1);
  });
});
