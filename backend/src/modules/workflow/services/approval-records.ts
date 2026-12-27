import { WorkflowApproval } from '../entities/workflow-approval.entity';
import { ApprovalCaller } from './approval-access';
import type { ApprovalRecord } from './approval-record';

/** A record that is approved in levels has passed one and waits for the next. */
export interface NextLevel {
  /** approverId of the step to add. */
  approverId: string;
  /** User ids of the people it means, to tell them. */
  notify: string[];
}

/**
 * What the approval engine needs from the business modules. It is implemented
 * in modules/approval-routing, which knows every module; the engine itself
 * does not import them.
 */
export interface ApprovalRecords {
  /**
   * Carries the final outcome of an approval out on its record. Throws when the
   * record refuses it; the approval then stays open. Returns the next level when
   * the record needs one more approval.
   */
  apply(
    approval: WorkflowApproval,
    outcome: 'approved' | 'rejected',
    caller: ApprovalCaller | undefined,
    comment?: string,
  ): Promise<NextLevel | null>;

  /** Throws when this user's role may not decide on the approval's record. */
  assertMayDecide(approval: WorkflowApproval, userId: string): Promise<void>;

  /** The record for the preview pane, or null when the approval has none. */
  describe(
    approval: WorkflowApproval,
    caller: ApprovalCaller,
  ): Promise<{ record: ApprovalRecord | null; hidden: boolean } | null>;
}
