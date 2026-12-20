import { readdirSync, readFileSync, statSync } from 'fs';
import { join } from 'path';

/**
 * Ratchet: a controller must not pass an actor field taken from the request
 * body (approvedBy, rejectedBy, ...) straight to a service. Wrap it in
 * actorOr(...) so the signed-in user is recorded, or take the user from
 * TenantContext.
 */
const ROOT = join(__dirname, '../../../src/modules');
const FIELD = /(?<!actorOr\()\b(?:body|data|dto)\??\.(approvedBy|rejectedBy|verifiedBy|closedBy|submittedBy|createdBy|issuedBy)\b/g;

function controllers(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    if (statSync(p).isDirectory()) return controllers(p);
    return n.endsWith('.controller.ts') ? [p] : [];
  });
}

describe('controllers take the actor from the session', () => {
  it('pass no body actor field without actorOr()', () => {
    const hits = controllers(ROOT).flatMap((f) =>
      readFileSync(f, 'utf8')
        .split('\n')
        .map((line, i) => ({ line, i }))
        .filter(({ line }) => FIELD.test(line) && ((FIELD.lastIndex = 0), true))
        .map(({ line, i }) => `${f.slice(ROOT.length + 1)}:${i + 1}: ${line.trim()}`),
    );
    expect(hits).toEqual([]);
  });
});
