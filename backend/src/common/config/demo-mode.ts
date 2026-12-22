/**
 * Demo mode lets anonymous callers through the global JWT guard as a stub
 * system admin, so the public demo UI works without a login. It must never be
 * active on a real deployment.
 *
 * Demo mode is only honoured when BOTH of these are set:
 *   DEMO_MODE=true
 *   DEPLOYMENT_ENV=demo
 *
 * If DEMO_MODE=true is set anywhere else (a production or staging deployment,
 * or an unlabelled one), the app refuses to start rather than silently
 * running with authentication switched off.
 */
export const DEMO_DEPLOYMENT_ENV = 'demo';

/**
 * Id of the stand-in user. A real UUID, because user ids are looked up in and
 * written to uuid columns.
 */
export const DEMO_ADMIN_ID = 'b3000000-0000-4000-8000-0000000000ad';

type Env = Record<string, string | undefined>;

export function isDemoModeEnabled(env: Env = process.env): boolean {
  return env.DEMO_MODE === 'true' && env.DEPLOYMENT_ENV === DEMO_DEPLOYMENT_ENV;
}

export function assertDemoModeAllowed(env: Env = process.env): void {
  if (env.DEMO_MODE === 'true' && env.DEPLOYMENT_ENV !== DEMO_DEPLOYMENT_ENV) {
    throw new Error(
      `Refusing to start: DEMO_MODE=true disables authentication and is only allowed when ` +
        `DEPLOYMENT_ENV=${DEMO_DEPLOYMENT_ENV} (got DEPLOYMENT_ENV=${env.DEPLOYMENT_ENV ?? '<unset>'}). ` +
        `Remove DEMO_MODE for a real deployment.`,
    );
  }
}
