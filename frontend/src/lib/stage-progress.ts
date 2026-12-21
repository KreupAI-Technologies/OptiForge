export type StageState = 'completed' | 'current' | 'pending';

/**
 * Where a record stands on a linear flow: stages before its status are done,
 * its status is current, the rest are pending. Reaching the last stage
 * completes every stage. A status off the flow (lost, rejected, cancelled)
 * only counts the first stage as done.
 */
export function stageState(flow: readonly string[], status: string, stage: string): StageState {
  const at = flow.indexOf(status);
  const i = flow.indexOf(stage);
  if (at === flow.length - 1) return 'completed';
  if (at < 0) return i === 0 ? 'completed' : 'pending';
  return i < at ? 'completed' : i === at ? 'current' : 'pending';
}
