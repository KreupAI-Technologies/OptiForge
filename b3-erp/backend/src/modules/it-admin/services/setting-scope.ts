/**
 * Who a settings key belongs to.
 * - user: personal preferences (each user their own value);
 * - company: settings a company administrator sets for their company;
 * - platform: everything else in it_system_configs, changed only by a system
 *   administrator because it applies to every company.
 */
export type SettingScope = 'user' | 'company' | 'platform';

const USER_PREFIXES = ['preferences.'];
const COMPANY_PREFIXES = ['regional.', 'fiscal.', 'notification.'];
const COMPANY_KEYS = new Set([
  'it.branding',
  'it.session.settings',
  'it.sso.config',
  'it.backup.settings',
  'company.logo',
]);

export function settingScope(key: string): SettingScope {
  if (USER_PREFIXES.some((p) => key.startsWith(p))) return 'user';
  if (COMPANY_KEYS.has(key) || COMPANY_PREFIXES.some((p) => key.startsWith(p))) return 'company';
  return 'platform';
}

/** Keys that may be stored per company/user without a platform catalogue row. */
export const SETTING_KEY = /^[a-z][a-z0-9_]*(\.[a-z0-9_]+){1,4}$/;
