import { BadRequestException } from '@nestjs/common';
import { assertNoPrototypePollution, sanitizeBody } from '../../../../src/common/request-integrity';

describe('sanitizeBody', () => {
  const user = { id: 'u1', username: 'asha' };

  it('keeps an id on POST (lookup reference) but drops it on PUT/PATCH', () => {
    const post: any = { id: 'r1' };
    sanitizeBody(post, user, undefined, false, 'POST');
    expect(post.id).toBe('r1');
    const put: any = { id: 'r1' };
    sanitizeBody(put, user, undefined, false, 'PATCH');
    expect(put.id).toBeUndefined();
  });

  it('fills the actor implied by the action only for untyped bodies', () => {
    const loose: any = {};
    sanitizeBody(loose, user, 'post', false);
    expect(loose.postedBy).toBe('u1');
    const strict: any = {};
    sanitizeBody(strict, user, 'post', true);
    expect(strict.postedBy).toBeUndefined();
  });

  it('keeps a business version field', () => {
    const body: any = { version: '2.1', createdAt: 'x' };
    sanitizeBody(body, user, undefined, false, 'PUT');
    expect(body).toEqual({ version: '2.1' });
  });

  it('records the creator on a plain create but never an approval', () => {
    const body: any = { createdBy: 'boss', createdByName: 'Boss', approvedBy: 'boss' };
    sanitizeBody(body, user, undefined, false, 'POST');
    expect(body).toEqual({ createdBy: 'u1', createdByName: 'asha' });
  });

  it('does not rewrite history on an edit: only the editor is stamped', () => {
    const body: any = {
      name: 'x',
      createdBy: 'original',
      createdByName: 'Original',
      approvedBy: 'mgr',
      updatedBy: 'someone',
    };
    sanitizeBody(body, user, undefined, false, 'PUT');
    expect(body).toEqual({ name: 'x', updatedBy: 'u1' });
  });

  it('stamps the actor of an action endpoint and drops the others', () => {
    const body: any = { approvedBy: 'someone', approverName: 'Someone', createdBy: 'orig' };
    sanitizeBody(body, user, 'approve', false, 'PATCH');
    expect(body).toEqual({ approvedBy: 'u1', approverName: 'asha' });
  });

  it('leaves actor fields alone when there is no user', () => {
    const body: any = { createdBy: 'x', updatedAt: 'y' };
    sanitizeBody(body, undefined, 'approve', false);
    expect(body).toEqual({ createdBy: 'x' });
  });
});

describe('assertNoPrototypePollution', () => {
  it('accepts ordinary nested data', () => {
    expect(() => assertNoPrototypePollution({ a: [{ b: { c: 1 } }] })).not.toThrow();
  });

  it.each(['__proto__', 'constructor', 'prototype'])('rejects %s', (key) => {
    expect(() => assertNoPrototypePollution(JSON.parse(`{"x":[{"${key}":{}}]}`))).toThrow(
      BadRequestException,
    );
  });
});
