import { BadRequestException } from '@nestjs/common';

/**
 * Status changes a plain edit may make, by current status. Anything else
 * (submitting, approving, posting) belongs to that action's endpoint, which
 * checks the permission, the previous state and separation of duties.
 */
export type EditableStatusMoves<S extends string> = Partial<Record<S, readonly S[]>>;

/**
 * The status an edit may set: `requested` when it is unchanged or listed for
 * `current` in `moves`; otherwise a 400 that names the action to use.
 */
export function editableStatus<S extends string>(
  current: S,
  requested: S | undefined | null,
  moves: EditableStatusMoves<S>,
  record = 'record',
): S | undefined {
  if (requested === undefined || requested === null || requested === current) return undefined;
  if ((moves[current] ?? []).includes(requested)) return requested;
  throw new BadRequestException(
    `A ${record} can't go from ${current} to ${requested} by editing it; use its submit, approve or post action`,
  );
}
