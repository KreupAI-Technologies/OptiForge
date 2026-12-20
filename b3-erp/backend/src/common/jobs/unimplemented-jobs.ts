/**
 * Workflow steps the code queues but no processor handles: Bull would fail
 * each one three times and keep it forever. JobsService skips them with a
 * warning instead. Remove a name here when its @Process handler is written;
 * a unit test keeps this list equal to the queued names without a handler.
 */
export const UNIMPLEMENTED_JOBS: ReadonlySet<string> = new Set<string>([
]);
